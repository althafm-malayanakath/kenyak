import React, { useState } from 'react';
import { X, CheckCircle, MessageCircle, ShoppingBag, ChevronDown, ChevronUp, ArrowRight, AlertCircle } from 'lucide-react';
import { db, isFirebaseConfigured } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

const WHATSAPP_NUMBER = '919292172862';

export default function CheckoutModal({ isOpen, onClose, cart, onClearCart, freeShippingThreshold = 199 }) {
  const [shipping, setShipping] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    pincode: ''
  });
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

    return [
      `*NEW ORDER — KENYAK.*`,
      `Order ID: #${order.id}`,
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

  const handleWhatsAppCheckout = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = shipping.name.trim();
    const cleanPhone = shipping.phone.trim();
    const cleanAddress = shipping.address.trim();
    const cleanCity = shipping.city.trim();
    const cleanPincode = shipping.pincode.trim();

    if (!cleanName || !cleanPhone || !cleanAddress || !cleanCity || !cleanPincode) {
      setErrorMsg('Please fill in all delivery details.');
      return;
    }

    const digitsOnlyPhone = cleanPhone.replace(/\D/g, '');
    if (digitsOnlyPhone.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp or phone number.');
      return;
    }

    if (!/^[0-9]{6}$/.test(cleanPincode)) {
      setErrorMsg('Please enter a valid 6-digit pincode.');
      return;
    }

    const generatedId = `KN-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder = {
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
      paymentMethod: 'WhatsApp',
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
      status: 'Pending'
    };

    const message = buildWhatsAppMessage(newOrder);
    const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

    // Launch WhatsApp synchronously inside user gesture so mobile/desktop browsers don't block it
    window.open(waLink, '_blank', 'noopener,noreferrer');

    try {
      const existingOrders = JSON.parse(localStorage.getItem('kenyak_orders') || '[]');
      localStorage.setItem('kenyak_orders', JSON.stringify([newOrder, ...existingOrders]));
      window.dispatchEvent(new CustomEvent('kenyak_order_placed', { detail: newOrder }));

      if (isFirebaseConfigured && db) {
        setDoc(doc(db, 'orders', generatedId), newOrder).catch((fbErr) => {
          console.warn('Could not save order to Firestore:', fbErr);
        });
      }
    } catch (err) {
      console.error('Order persistence error:', err);
    }

    setWhatsappUrl(waLink);
    setSubmittedOrder(newOrder);
  };

  const handleCloseAfterOrder = () => {
    setSubmittedOrder(null);
    setWhatsappUrl('');
    onClearCart();
    onClose();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content">
        {/* Clean Header */}
        <div className="modal-header">
          <h2>
            {submittedOrder ? (
              <>
                <CheckCircle size={18} /> Order Ready
              </>
            ) : (
              <>
                <MessageCircle size={18} /> Express WhatsApp Order
              </>
            )}
          </h2>
          {!submittedOrder && (
            <button onClick={onClose} className="modal-close-btn" aria-label="Close checkout">
              <X size={20} />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="modal-body">
          {!submittedOrder ? (
            <form onSubmit={handleWhatsAppCheckout} className="checkout-express-form">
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

              <div className="checkout-wa-note">
                <MessageCircle size={15} style={{ flexShrink: 0 }} />
                <span>
                  Online payment isn&apos;t required here. Tapping below sends your order straight to our WhatsApp (<strong>+91 92921 72862</strong>) to confirm.
                </span>
              </div>

              <button type="submit" className="btn-bw-primary" style={{ width: '100%' }}>
                Order on WhatsApp • ₹{finalTotal} <ArrowRight size={16} />
              </button>
            </form>
          ) : (
            <div className="success-screen">
              <div className="success-icon-wrapper">
                <CheckCircle size={52} strokeWidth={2.2} />
              </div>

              <h3>Redirected to WhatsApp!</h3>
              <p>Tap &ldquo;Send&rdquo; inside WhatsApp to confirm your sticker pack with us.</p>

              <div className="receipt-box">
                <div className="receipt-row-split">
                  <div>
                    <label>Order ID</label>
                    <p>#{submittedOrder.id}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <label>Channel</label>
                    <p>WhatsApp</p>
                  </div>
                </div>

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
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-bw-primary"
                  style={{ width: '100%' }}
                >
                  <MessageCircle size={16} /> Open WhatsApp Again
                </a>
                <button
                  type="button"
                  onClick={handleCloseAfterOrder}
                  className="btn-bw-secondary"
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
