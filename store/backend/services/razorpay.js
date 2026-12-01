import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/helpers.js';
export const razorpayConfigured = () => !!(env.razorpay.keyId && env.razorpay.keySecret);
async function api(path, body) {
  if (!razorpayConfigured()) throw new AppError(503, 'Online payment is not set up yet. Add the Razorpay keys on the server.');
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { authorization: 'Basic ' + Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString('base64'), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AppError(502, `Razorpay: ${data.error?.description || res.status}`);
  return data;
}
export const createRazorpayOrder = (order) => api('/orders', { amount: Math.round(order.amounts.total * 100), currency: 'INR', receipt: order.number });
export const refundPayment = (paymentId, amount) => api(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount: Math.round(amount * 100) });
export const safeEqual = (a, b) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const hmac = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('hex');
