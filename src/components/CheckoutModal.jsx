import React, { useState } from 'react';
import {
  X,
  CheckCircle,
  MessageCircle,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  AlertCircle,
  CreditCard,
  ShieldCheck,
  Loader2
} from 'lucide-react';
import { db, isFirebaseConfigured } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

const WHATSAPP_NUMBER = '919292172862';

/** Dynamically loads Razorpay Checkout JS once when the user initiates online payment. */
function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
  if (existing) {
    return new Promise((resolve) => {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
    });
  }

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutModal({ isOpen, onClose, cart, onClearCart, freeShippingThreshold = 199 }) {
  const [shipping, setShipping] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    pincode: ''
  });
  const [paymentMode, setPaymentMode] = useState('whatsapp'); // 'whatsapp' | 'razorpay'
  const [isProcessing, setIsProcessing] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState(null);
  const [whatsappUrl, setWhatsappUrl] = useState('');

  if (!isOpen) return null;

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingFee = subtotal >= freeShippingThreshold ? 0 : 49;
  const finalTotal = subtotal + shippingFee;

  const resolvePublicImageUrl = (img) => {
    if (!img) return '';
    if (img.startsWith('http://') || img.startsWith('https://')) return img;
    if (img.startsWith('/')) {
      const origin =
        typeof window !== 'undefined' &&
        window.location?.origin &&
        !window.location.origin.includes('localhost') &&
        !window.location.origin.includes('127.0.0.1')
          ? window.location.origin
          : 'https://kenyak.vercel.app';
      return `${origin}${img}`;
    }
    return '';
  };

  const buildWhatsAppMessage = (order) => {
    const itemLines = order.items
      .map((item, idx) => {
        const imgUrl = resolvePublicImageUrl(item.image);
        const lines = [
          `*${idx + 1}. ${item.name}* (ID #${item.id})`,
          `   Qty: *${item.quantity}* × ₹${item.price} = *₹${item.price * item.quantity}*`,
          imgUrl
            ? `   Photo: ${imgUrl}`
            : `   Photo: Open Order #${order.id} in Admin Panel`
        ];
        return lines.join('\n');
      })
      .join('\n\n');

    const paymentSummary =
      order.paymentMethod === 'Razorpay'
        ? `Payment: *PAID via Razorpay* (${order.razorpayPaymentId || 'Verified'})`
        : `Payment: *WhatsApp Confirmation*`;

    return [
      `*NEW ORDER — KENYAK.*`,
      `Order ID: #${order.id}`,
      paymentSummary,
      ``,
      `*Ordered Stickers (${totalItems} total):*`,
      itemLines,
      ``,
      `Subtotal: ₹${order.subtotal}`,
      `Delivery: ${order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}`,
      `*Grand Total: ₹${order.total}*`,
      ``,
      `*Delivery Details:*`,
      `Name: ${order.shipping.name}`,
      `Phone: ${order.shipping.phone}`,
      `Address: ${order.shipping.address}`,
      `City & Pincode: ${order.shipping.city} - ${order.shipping.pincode}`
    ].join('\n');
  };

  const buildValidatedOrderDraft = (method, extra = {}) => {
    const cleanName = shipping.name.trim();
    const cleanPhone = shipping.phone.trim();
    const cleanAddress = shipping.address.trim();
    const cleanCity = shipping.city.trim();
    const cleanPincode = shipping.pincode.trim();

    if (!cleanName || !cleanPhone || !cleanAddress || !cleanCity || !cleanPincode) {
      return { error: 'Please fill in all delivery details.' };
    }

    const digitsOnlyPhone = cleanPhone.replace(/\D/g, '');
    if (digitsOnlyPhone.length < 10) {
      return { error: 'Please enter a valid 10-digit WhatsApp or phone number.' };
    }

    if (!/^[0-9]{6}$/.test(cleanPincode)) {
      return { error: 'Please enter a valid 6-digit pincode.' };
    }

    const generatedId = `KN-${Math.floor(100000 + Math.random() * 900000)}`;
    return {
      order: {
        id: generatedId,
        createdAt: new Date().toISOString(),
        shipping: {
          name: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          city: cleanCity,
          pincode: cleanPincode,
          state: ''
        },
        paymentMethod: method,
        items: cart.map((item) => ({
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          image: item.image,
          category: item.category || 'tech'
        })),
        subtotal,
        shippingFee,
        total: finalTotal,
        status: 'Pending',
        ...extra
      }
    };
  };

  const persistOrder = async (newOrder) => {
    try {
      const existingOrders = JSON.parse(localStorage.getItem('kenyak_orders') || '[]');
      localStorage.setItem('kenyak_orders', JSON.stringify([newOrder, ...existingOrders]));
      window.dispatchEvent(new CustomEvent('kenyak_order_placed', { detail: newOrder }));

      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'orders', newOrder.id), newOrder);
      }
    } catch (err) {
      console.warn('Order persistence warning:', err);
    }
  };

  const handleWhatsAppCheckout = async () => {
    const { error, order: newOrder } = buildValidatedOrderDraft('WhatsApp');
    if (error) {
      setErrorMsg(error);
      return;
    }

    const message = buildWhatsAppMessage(newOrder);
    const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

    // Launch WhatsApp synchronously inside user gesture so mobile/desktop browsers don't block it
    window.open(waLink, '_blank', 'noopener,noreferrer');

    await persistOrder(newOrder);
    setWhatsappUrl(waLink);
    setSubmittedOrder(newOrder);
  };

  const handleRazorpayCheckout = async () => {
    const { error, order: draftOrder } = buildValidatedOrderDraft('Razorpay');
    if (error) {
      setErrorMsg(error);
      return;
    }

    setIsProcessing(true);
    try {
      const [scriptOk, createRes] = await Promise.all([
        loadRazorpayScript(),
        fetch('/api/razorpay/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountInRupees: finalTotal,
            receipt: draftOrder.id,
            notes: {
              customerName: draftOrder.shipping.name,
              customerPhone: draftOrder.shipping.phone,
              itemCount: String(totalItems)
            }
          })
        })
      ]);

      if (!scriptOk || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout. Check your internet connection or use Order on WhatsApp.');
      }

      const createPayload = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !createPayload?.order?.id || !createPayload?.keyId) {
        if (createPayload?.code === 'RAZORPAY_NOT_CONFIGURED') {
          throw new Error(
            'Online payment keys are not configured yet on Vercel. You can switch to Order on WhatsApp below.'
          );
        }
        throw new Error(createPayload?.error || 'Could not initiate Razorpay order. Please try again.');
      }

      const digitsPhone = draftOrder.shipping.phone.replace(/\D/g, '').slice(-10);

      const options = {
        key: createPayload.keyId,
        amount: createPayload.order.amount,
        currency: createPayload.order.currency || 'INR',
        name: 'KENYAK.',
        description: `${totalItems} Vinyl ${totalItems === 1 ? 'Sticker' : 'Stickers'} • #${draftOrder.id}`,
        order_id: createPayload.order.id,
        prefill: {
          name: draftOrder.shipping.name,
          contact: digitsPhone ? `+91${digitsPhone}` : draftOrder.shipping.phone
        },
        notes: {
          kenyakOrderId: draftOrder.id,
          city: draftOrder.shipping.city,
          pincode: draftOrder.shipping.pincode
        },
        theme: {
          color: '#000000'
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          }
        },
        handler: async (rzpResponse) => {
          try {
            const verifyRes = await fetch('/api/razorpay/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature
              })
            });
            const verifyData = await verifyRes.json().catch(() => ({}));

            if (!verifyRes.ok || !verifyData?.verified) {
              setErrorMsg(
                verifyData?.error ||
                  `Payment verification failed (Ref: ${rzpResponse.razorpay_payment_id || 'N/A'}). Please contact support.`
              );
              setIsProcessing(false);
              return;
            }

            const paidOrder = {
              ...draftOrder,
              paymentMethod: 'Razorpay',
              paymentStatus: 'Paid',
              status: 'Paid',
              razorpayOrderId: rzpResponse.razorpay_order_id,
              razorpayPaymentId: rzpResponse.razorpay_payment_id,
              razorpaySignatureVerified: true
            };

            await persistOrder(paidOrder);
            const message = buildWhatsAppMessage(paidOrder);
            setWhatsappUrl(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`);
            setSubmittedOrder(paidOrder);
          } catch (verifyErr) {
            setErrorMsg(verifyErr?.message || 'Could not verify payment. Please contact us with your Payment ID.');
          } finally {
            setIsProcessing(false);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        const desc = resp?.error?.description || 'Payment was declined or cancelled.';
        setErrorMsg(`${desc} You can retry or switch to Order on WhatsApp.`);
        setIsProcessing(false);
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to start Razorpay checkout.');
      setIsProcessing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isProcessing) return;
    setErrorMsg('');

    if (paymentMode === 'whatsapp') {
      await handleWhatsAppCheckout();
    } else {
      await handleRazorpayCheckout();
    }
  };

  const handleCloseAfterOrder = () => {
    setSubmittedOrder(null);
    setWhatsappUrl('');
    setIsProcessing(false);
    onClearCart();
    onClose();
  };

  const isPaidOrder = submittedOrder?.paymentMethod === 'Razorpay';

  return (
    <div className="modal-backdrop">
      <div className="modal-content">
        {/* Clean Header */}
        <div className="modal-header">
          <h2>
            {submittedOrder ? (
              <>
                <CheckCircle size={18} /> {isPaidOrder ? 'Payment Confirmed' : 'Order Ready'}
              </>
            ) : paymentMode === 'razorpay' ? (
              <>
                <CreditCard size={18} /> Checkout &amp; Pay
              </>
            ) : (
              <>
                <MessageCircle size={18} /> Express WhatsApp Order
              </>
            )}
          </h2>
          {!submittedOrder && (
            <button onClick={onClose} className="modal-close-btn" aria-label="Close checkout" disabled={isProcessing}>
              <X size={20} />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="modal-body">
          {!submittedOrder ? (
            <form onSubmit={handleSubmit} className="checkout-express-form">
              {/* Payment Method Selector */}
              <div className="checkout-method-tabs" role="tablist" aria-label="Payment Method">
                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMode === 'whatsapp'}
                  onClick={() => {
                    setErrorMsg('');
                    setPaymentMode('whatsapp');
                  }}
                  className={`checkout-method-btn ${paymentMode === 'whatsapp' ? 'active' : ''}`}
                >
                  <MessageCircle size={15} />
                  <span>WhatsApp Order</span>
                  <small>Direct Chat</small>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={paymentMode === 'razorpay'}
                  onClick={() => {
                    setErrorMsg('');
                    setPaymentMode('razorpay');
                  }}
                  className={`checkout-method-btn ${paymentMode === 'razorpay' ? 'active' : ''}`}
                >
                  <CreditCard size={15} />
                  <span>Pay Online</span>
                  <small>UPI / Card</small>
                </button>
              </div>
              {/* Collapsible Order Summary Strip */}
              <div className="checkout-summary-pill">
                <button
                  type="button"
                  className="checkout-summary-toggle"
                  onClick={() => setShowItems((prev) => !prev)}
                >
                  <span className="checkout-summary-left">
                    <ShoppingBag size={15} />
                    <strong>
                      {totalItems} {totalItems === 1 ? 'Item' : 'Items'} • ₹{finalTotal}
                    </strong>
                    <span className="checkout-shipping-tag">
                      {shippingFee === 0 ? 'Free Delivery' : `+₹${shippingFee} Delivery`}
                    </span>
                  </span>
                  <span className="checkout-summary-caret">
                    {showItems ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </span>
                </button>

                {showItems && (
                  <div className="checkout-summary-items">
                    {cart.map((item) => (
                      <div key={item.id} className="checkout-mini-item">
                        <span className="checkout-mini-left">
                          {item.image && (
                            <img src={item.image} alt="" className="checkout-mini-thumb" />
                          )}
                          <span className="checkout-mini-name">
                            {item.name} × {item.quantity}
                          </span>
                        </span>
                        <strong>₹{item.price * item.quantity}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="checkout-error-banner">
                  <AlertCircle size={15} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="form-group">
                <label>Full Name</label>
                <input
                  required
                  type="text"
                  value={shipping.name}
                  onChange={(e) => setShipping({ ...shipping, name: e.target.value })}
                  placeholder="Your full name"
                  className="input-field"
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Phone / WhatsApp</label>
                  <input
                    required
                    type="tel"
                    value={shipping.phone}
                    onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                    placeholder="10-digit number"
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Pincode</label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength="6"
                    value={shipping.pincode}
                    onChange={(e) => setShipping({ ...shipping, pincode: e.target.value.replace(/\D/g, '') })}
                    placeholder="682001"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>City / Town</label>
                <input
                  required
                  type="text"
                  value={shipping.city}
                  onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                  placeholder="City"
                  className="input-field"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '4px' }}>
                <label>Delivery Address</label>
                <textarea
                  required
                  rows="2"
                  value={shipping.address}
                  onChange={(e) => setShipping({ ...shipping, address: e.target.value })}
                  placeholder="House / Flat no., Street, Landmark"
                  className="input-field"
                />
              </div>

              {paymentMode === 'razorpay' ? (
                <>
                  <div className="checkout-wa-note">
                    <ShieldCheck size={15} style={{ flexShrink: 0 }} />
                    <span>
                      Pay securely via <strong>UPI, GPay, PhonePe, Cards, or Netbanking</strong> powered by Razorpay.
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="btn-bw-primary"
                    style={{ width: '100%' }}
                    disabled={isProcessing}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 size={16} className="spin" /> Opening Razorpay...
                      </>
                    ) : (
                      <>
                        Pay ₹{finalTotal} with Razorpay <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <div className="checkout-wa-note">
                    <MessageCircle size={15} style={{ flexShrink: 0 }} />
                    <span>
                      Online payment isn&apos;t required here. Tapping below sends your order straight to our WhatsApp (<strong>+91 92921 72862</strong>) to confirm.
                    </span>
                  </div>

                  <button type="submit" className="btn-bw-primary" style={{ width: '100%' }}>
                    Order on WhatsApp • ₹{finalTotal} <ArrowRight size={16} />
                  </button>
                </>
              )}
            </form>
          ) : (
            <div className="success-screen">
              <div className="success-icon-wrapper">
                <CheckCircle size={52} strokeWidth={2.2} />
              </div>

              <h3>{isPaidOrder ? 'Payment Received!' : 'Redirected to WhatsApp!'}</h3>
              <p>
                {isPaidOrder
                  ? 'Your sticker order is confirmed and paid via Razorpay.'
                  : 'Tap “Send” inside WhatsApp to confirm your sticker pack with us.'}
              </p>

              <div className="receipt-box">
                <div className="receipt-row-split">
                  <div>
                    <label>Order ID</label>
                    <p>#{submittedOrder.id}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <label>Payment</label>
                    <p>{isPaidOrder ? 'Razorpay (Paid)' : 'WhatsApp'}</p>
                  </div>
                </div>

                {submittedOrder.razorpayPaymentId && (
                  <div className="receipt-payment-id">
                    Payment Ref: <strong>{submittedOrder.razorpayPaymentId}</strong>
                  </div>
                )}

                <div className="receipt-items-scroller">
                  {submittedOrder.items.map((item) => (
                    <div key={item.id} className="receipt-item-row">
                      <span className="receipt-item-left">
                        {item.image && (
                          <img src={item.image} alt="" className="checkout-mini-thumb" />
                        )}
                        <span>
                          {item.name} <strong>×{item.quantity}</strong>
                        </span>
                      </span>
                      <span>₹{item.price * item.quantity}</span>
                    </div>
                  ))}
                </div>

                <div className="receipt-total-row">
                  <span>Order Total</span>
                  <strong>₹{submittedOrder.total}</strong>
                </div>

                <div className="receipt-address-box">
                  <strong>Deliver to:</strong> {submittedOrder.shipping.name}, {submittedOrder.shipping.phone} — {submittedOrder.shipping.address}, {submittedOrder.shipping.city} - {submittedOrder.shipping.pincode}
                </div>
              </div>

              <div className="checkout-success-actions">
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={isPaidOrder ? 'btn-bw-secondary' : 'btn-bw-primary'}
                    style={{ width: '100%' }}
                  >
                    <MessageCircle size={16} /> {isPaidOrder ? 'Send Order Copy on WhatsApp' : 'Open WhatsApp Again'}
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCloseAfterOrder}
                  className={isPaidOrder ? 'btn-bw-primary' : 'btn-bw-secondary'}
                  style={{ width: '100%' }}
                >
                  Done &amp; Continue Shopping
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
