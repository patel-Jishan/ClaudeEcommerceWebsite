import { Router } from 'express';
import { env } from '../config/env.js';
import { Payment, Order } from '../models/index.js';
import { hmac, safeEqual } from '../services/razorpay.js';
import { markPaid, setStatus } from '../services/orders.js';
import { notifyAdmins } from '../services/notify.js';
const router = Router();

router.post('/razorpay', async (req, res) => {
  const secret = env.razorpay.webhookSecret;
  if (!secret || !req.rawBody || !safeEqual(req.get('x-razorpay-signature'), hmac(req.rawBody, secret))) return res.status(401).json({ message: 'Invalid signature' });
  const { event, payload } = req.body;
  const p = payload?.payment?.entity;
  if (event === 'payment.captured' && p) {
    const payment = await Payment.findOne({ providerOrderId: p.order_id });
    if (payment && p.amount === Math.round(payment.amount * 100)) await markPaid(payment, p.id);
  } else if (event === 'payment.failed' && p) {
    await Payment.updateOne({ providerOrderId: p.order_id, status: 'created' }, { status: 'failed', error: p.error_description });
  } else if (event === 'refund.processed') {
    const r = payload.refund.entity;
    const payment = await Payment.findOne({ providerPaymentId: r.payment_id });
    // Only a full refund closes the order
    if (payment && r.amount === Math.round(payment.amount * 100) && payment.status !== 'refunded') {
      await Payment.updateOne({ _id: payment._id }, { status: 'refunded', refundId: r.id });
      const order = await Order.findById(payment.order);
      if (order && order.status !== 'Refunded') await setStatus(order, 'Refunded', `Razorpay refund ${r.id}`, { paymentStatus: 'refunded' });
    }
  } else if (event === 'refund.failed') {
    const r = payload.refund.entity;
    // Reopen the refund so an admin can retry it. The claim makes repeated events harmless.
    const payment = await Payment.findOneAndUpdate({ providerPaymentId: r.payment_id, refundId: r.id, status: 'refund_pending' }, { status: 'paid', error: `Refund ${r.id} failed`, $unset: { refundId: 1 } });
    const order = payment && (await Order.findById(payment.order));
    if (order?.status === 'Refund Initiated') {
      const previous = [...order.history].reverse().find((x) => ['Cancelled', 'Delivered'].includes(x.status))?.status || 'Cancelled';
      await setStatus(order, previous, `Razorpay refund ${r.id} failed. Refund still due.`, { paymentStatus: 'paid' });
      await notifyAdmins('payment', 'Refund failed', `${order.number}: retry the refund`, `/admin/orders?open=${order._id}`);
    }
  }
  res.json({ received: true });
});

const RANK = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
const MAP = { 'PICKED UP': 'Shipped', SHIPPED: 'Shipped', 'IN TRANSIT': 'Shipped', 'OUT FOR DELIVERY': 'Out for Delivery', DELIVERED: 'Delivered' };
// The path avoids the provider's name because Shiprocket rejects webhook URLs that contain it
router.post('/logistics', async (req, res) => {
  const token = env.shiprocket.webhookToken;
  if (!token || !safeEqual(req.get('x-api-key'), token)) return res.status(401).json({ message: 'Invalid token' });
  const awb = String(req.body?.awb || '');
  const raw = String(req.body?.current_status || '').toUpperCase();
  const order = awb && (await Order.findOne({ 'shipment.awb': awb }));
  if (order) {
    order.shipment.trackingStatus = raw; await order.save();
    const next = MAP[raw];
    // Move forward only, so late or repeated events are ignored
    if (next && RANK.includes(order.status) && RANK.indexOf(next) > RANK.indexOf(order.status)) {
      await setStatus(order, next, `Courier update: ${raw}`, next === 'Delivered' && order.paymentMethod === 'cod' ? { paymentStatus: 'paid' } : {});
    }
  }
  res.json({ received: true });
});
export default router;
