/**
 * Vercel Serverless Function: Create a Razorpay order (INR) server-side.
 * Expects Vercel Environment Variables:
 *   - RAZORPAY_KEY_ID
 *   - RAZORPAY_KEY_SECRET
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (!keyId || !keySecret) {
    return res.status(503).json({
      code: 'RAZORPAY_NOT_CONFIGURED',
      error: 'Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel Environment Variables.'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body' });
    }
  }

  const amountRupees = Number(body?.amountInRupees);
  if (!Number.isFinite(amountRupees) || amountRupees < 1 || amountRupees > 100000) {
    return res.status(400).json({ error: 'Invalid order amount (must be between ₹1 and ₹1,00,000).' });
  }

  const amountPaise = Math.round(amountRupees * 100);
  const receipt = String(body?.receipt || `KN-${Date.now()}`).slice(0, 40);
  const notes = {};
  if (body?.notes && typeof body.notes === 'object' && !Array.isArray(body.notes)) {
    for (const [k, v] of Object.entries(body.notes).slice(0, 10)) {
      notes[String(k).slice(0, 40)] = String(v ?? '').slice(0, 120);
    }
  }

  try {
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        payment_capture: 1,
        notes
      })
    });

    const data = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !data?.id) {
      return res.status(rzpRes.status || 502).json({
        error: data?.error?.description || 'Failed to create Razorpay order.'
      });
    }

    return res.status(200).json({
      ok: true,
      keyId,
      order: {
        id: data.id,
        amount: data.amount,
        currency: data.currency,
        receipt: data.receipt
      }
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || 'Unexpected error communicating with Razorpay.'
    });
  }
}
