import crypto from 'node:crypto';

/**
 * Vercel Serverless Function: Verify Razorpay checkout payment signature (HMAC-SHA256).
 * Expects Vercel Environment Variable:
 *   - RAZORPAY_KEY_SECRET
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) {
    return res.status(503).json({
      verified: false,
      code: 'RAZORPAY_NOT_CONFIGURED',
      error: 'RAZORPAY_KEY_SECRET is missing in Vercel Environment Variables.'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ verified: false, error: 'Invalid JSON request body' });
    }
  }

  const razorpayOrderId = String(body?.razorpay_order_id || '').trim();
  const razorpayPaymentId = String(body?.razorpay_payment_id || '').trim();
  const razorpaySignature = String(body?.razorpay_signature || '').trim();

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return res.status(400).json({
      verified: false,
      error: 'Missing required Razorpay verification fields.'
    });
  }

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const receivedBuf = Buffer.from(razorpaySignature, 'utf8');

  const isMatch =
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf);

  if (!isMatch) {
    return res.status(400).json({
      verified: false,
      error: 'Payment signature verification failed.'
    });
  }

  return res.status(200).json({
    verified: true,
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId
  });
}
