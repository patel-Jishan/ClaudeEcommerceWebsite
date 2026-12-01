import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Order, Product, Cart, Coupon, Address, Payment, InventoryHistory } from '../models/index.js';
import { AppError } from '../utils/helpers.js';
import { resolveItems, quote } from './pricing.js';
import { notifyAdmins, orderEvent } from './notify.js';
import { toAdmins, toUser, toAll } from './realtime.js';
import { refundPayment } from './razorpay.js';

export const PAYMENT_WINDOW_MIN = 30;
const tx = async (fn) => { const s = await mongoose.startSession(); try { return await s.withTransaction(() => fn(s)); } finally { await s.endSession(); } };

export function publish(order) {
  const data = { id: order._id, number: order.number, status: order.status };
  toUser(order.user, 'order:updated', data);
  toAdmins('order:updated', data);
}
async function checkLowStock(ids) {
  const low = await Product.find({ _id: { $in: ids }, $expr: { $lte: ['$stock', '$lowStockThreshold'] } });
  for (const p of low) await notifyAdmins('inventory', p.stock ? 'Low stock' : 'Out of stock', `${p.name} (${p.sku}): ${p.stock} left`, '/admin/inventory');
}

// Atomic, guarded stock change: it can never go below zero
export async function changeStock({ productId, variantId, change, reason, order, admin, sold = 0 }, session) {
  const filter = { _id: productId };
  const inc = { stock: change, sold };
  if (variantId) {
    filter.variants = { $elemMatch: { _id: variantId, ...(change < 0 && { stock: { $gte: -change } }) } };
    inc['variants.$.stock'] = change;
  } else {
    filter['variants.0'] = { $exists: false };
    if (change < 0) filter.stock = { $gte: -change };
  }
  const p = await Product.findOneAndUpdate(filter, { $inc: inc }, { returnDocument: 'after', session });
  if (!p) return null;
  const v = variantId && p.variants.id(variantId);
  await InventoryHistory.create([{ product: p._id, variantId, sku: v?.sku || p.sku, change, stockAfter: v ? v.stock : p.stock, reason, order, admin }], { session });
  return p;
}

export async function placeOrder(user, { addressId, paymentMethod }) {
  const order = await tx(async (session) => {
    // Operations sharing a transaction session must run one at a time
    const address = await Address.findOne({ _id: addressId, user: user._id }).session(session);
    const cart = await Cart.findOne({ user: user._id }).session(session);
    if (!address) throw new AppError(400, 'Choose a delivery address');
    if (!cart?.items.length) throw new AppError(400, 'Your bag is empty');
    const lines = await resolveItems(cart.items, session);
    const bad = lines.find((l) => l.problem);
    if (bad) throw new AppError(409, `${bad.product?.name || 'An item'}: ${bad.problem}`);
    const { amounts, coupon, couponError, settings } = await quote(lines, cart.couponCode, user._id, session);
    if (couponError) throw new AppError(400, couponError);
    if (paymentMethod === 'cod' && !settings.codEnabled) throw new AppError(400, 'Cash on Delivery is not available');
    const _id = new mongoose.Types.ObjectId();
    const number = `VY${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    for (const l of lines) {
      const done = await changeStock({ productId: l.product._id, variantId: l.variant?._id, change: -l.qty, sold: l.qty, reason: 'Order placed', order: _id }, session);
      if (!done) throw new AppError(409, `${l.product.name} just sold out`);
    }
    // Writing to the coupon inside the transaction also serialises concurrent redemptions
    if (coupon) await Coupon.updateOne({ _id: coupon._id }, { $inc: { usedCount: 1 } }, { session });
    const cod = paymentMethod === 'cod';
    const status = cod ? 'Confirmed' : 'Pending';
    const [created] = await Order.create([{
      _id, number, user: user._id, paymentMethod, amounts, couponCode: coupon?.code, status,
      history: [{ status, note: cod ? 'Cash on Delivery order' : 'Awaiting payment' }],
      expiresAt: cod ? undefined : new Date(Date.now() + PAYMENT_WINDOW_MIN * 60e3),
      address: address.toObject(),
      items: lines.map((l) => ({ product: l.product._id, variantId: l.variant?._id, name: l.product.name, sku: l.variant?.sku || l.product.sku, image: l.product.images[0], size: l.variant?.size, color: l.variant?.color, category: l.product.category, price: l.product.sellingPrice, qty: l.qty })),
    }], { session });
    // For online payment the bag is kept until payment is verified
    if (cod) await Cart.updateOne({ user: user._id }, { items: [], $unset: { couponCode: 1 } }, { session });
    return created;
  });
  if (order.paymentMethod === 'cod') { announceNewOrder(order); orderEvent(order, 'placed'); }
  toAll('catalog:changed');
  checkLowStock(order.items.map((i) => i.product)).catch(console.error);
  return order;
}
function announceNewOrder(order) {
  notifyAdmins('order', 'New order', `${order.number} · ₹${order.amounts.total}`, `/admin/orders?open=${order._id}`).catch(console.error);
  toAdmins('order:new', { id: order._id, number: order.number });
}

// Returns stock and coupon usage exactly once
export async function releaseOrder(order, session, reason) {
  const claimed = await Order.findOneAndUpdate({ _id: order._id, stockHeld: true }, { stockHeld: false }, { session });
  if (!claimed) return;
  for (const i of order.items) {
    // The product or variant may since have been deleted
    await changeStock({ productId: i.product, variantId: i.variantId, change: i.qty, sold: -i.qty, reason, order: order._id }, session);
  }
  if (order.couponCode) await Coupon.updateOne({ code: order.couponCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
}

export const TRANSITIONS = {
  Pending: ['Cancelled'],
  Confirmed: ['Processing', 'Shipped', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  Delivered: [], Cancelled: [], 'Refund Initiated': [], Refunded: [],
};
const EVENT_FOR = { Shipped: 'shipped', Delivered: 'delivered', Cancelled: 'cancelled', 'Refund Initiated': 'refund', Refunded: 'refund' };

// Compare-and-set on the previous status so two updates cannot both apply
export async function setStatus(order, status, note, extra = {}) {
  const updated = await Order.findOneAndUpdate({ _id: order._id, status: order.status }, { status, ...extra, $push: { history: { status, note } } }, { returnDocument: 'after' });
  if (!updated) throw new AppError(409, 'This order changed in the meantime. Reload and try again.');
  publish(updated);
  if (EVENT_FOR[status]) orderEvent(updated, EVENT_FOR[status]);
  return updated;
}

export async function transition(order, status, note) {
  if (!TRANSITIONS[order.status]?.includes(status)) throw new AppError(400, `Cannot change ${order.status} to ${status}`);
  if (status === 'Cancelled') return cancelOrder(order, note);
  const extra = status === 'Delivered' && order.paymentMethod === 'cod' ? { paymentStatus: 'paid' } : {};
  return setStatus(order, status, note, extra);
}

export async function cancelOrder(order, note = 'Cancelled') {
  if (!TRANSITIONS[order.status]?.includes('Cancelled')) throw new AppError(400, `An order that is ${order.status.toLowerCase()} cannot be cancelled`);
  const updated = await tx(async (session) => {
    const u = await Order.findOneAndUpdate({ _id: order._id, status: order.status, paymentStatus: order.paymentStatus }, { status: 'Cancelled', $push: { history: { status: 'Cancelled', note } } }, { returnDocument: 'after', session });
    if (!u) throw new AppError(409, 'This order changed in the meantime. Reload and try again.');
    await releaseOrder(u, session, 'Order cancelled');
    return u;
  });
  publish(updated);
  orderEvent(updated, 'cancelled');
  toAll('catalog:changed');
  if (updated.paymentStatus === 'paid') await notifyAdmins('payment', 'Refund due', `${updated.number} was cancelled after payment`, `/admin/orders?open=${updated._id}`);
  return updated;
}

// Idempotent: reached from both checkout verification and the Razorpay webhook
export async function markPaid(payment, providerPaymentId) {
  const claimed = await Payment.findOneAndUpdate({ _id: payment._id, status: { $in: ['created', 'failed'] } }, { status: 'paid', providerPaymentId, $unset: { error: 1 } }, { returnDocument: 'after' });
  if (!claimed) return Order.findById(payment.order);
  let order = await Order.findOneAndUpdate({ _id: payment.order, status: 'Pending' },
    { status: 'Confirmed', paymentStatus: 'paid', $unset: { expiresAt: 1 }, $push: { history: { status: 'Confirmed', note: 'Payment verified' } } }, { returnDocument: 'after' });
  if (order) {
    await Cart.updateOne({ user: order.user }, { items: [], $unset: { couponCode: 1 } });
    announceNewOrder(order); publish(order);
    orderEvent(order, 'placed'); orderEvent(order, 'paid');
    return order;
  }
  // Money arrived after the order expired or was cancelled: flag it for refund
  order = await Order.findByIdAndUpdate(payment.order, { paymentStatus: 'paid', $push: { history: { status: 'Cancelled', note: 'Payment received after cancellation. Refund due.' } } }, { returnDocument: 'after' });
  await notifyAdmins('payment', 'Refund due', `Late payment for cancelled order ${order.number}`, `/admin/orders?open=${order._id}`);
  return order;
}

export async function refundOrder(order, reference) {
  if (order.paymentStatus !== 'paid') throw new AppError(400, 'Only a paid order can be refunded');
  if (!['Cancelled', 'Delivered'].includes(order.status)) throw new AppError(400, 'Cancel the order first (or refund after delivery)');
  if (order.paymentMethod === 'cod') {
    if (!reference) throw new AppError(400, 'COD refunds are paid outside Razorpay. Enter the transfer reference.');
    return setStatus(order, 'Refunded', `Manual refund, reference ${reference}`, { paymentStatus: 'refunded' });
  }
  // Claim first so a double click cannot send two refunds
  const claim = await Order.findOneAndUpdate({ _id: order._id, paymentStatus: 'paid' }, { paymentStatus: 'refund_pending' });
  if (!claim) throw new AppError(409, 'A refund is already in progress');
  const payment = await Payment.findOne({ order: order._id, status: 'paid' });
  let result;
  try {
    if (!payment) throw new AppError(400, 'No captured payment found');
    result = await refundPayment(payment.providerPaymentId, payment.amount);
  } catch (e) { await Order.updateOne({ _id: order._id }, { paymentStatus: 'paid' }); throw e; }
  const done = result.status === 'processed';
  await Payment.updateOne({ _id: payment._id }, { refundId: result.id, status: done ? 'refunded' : 'refund_pending' });
  return setStatus(order, done ? 'Refunded' : 'Refund Initiated', `Razorpay refund ${result.id}`, { paymentStatus: done ? 'refunded' : 'refund_pending' });
}

export async function expireUnpaidOrders() {
  const stale = await Order.find({ status: 'Pending', paymentMethod: 'razorpay', expiresAt: { $lt: new Date() } }).limit(50);
  for (const o of stale) await cancelOrder(o, 'Payment window expired').catch((e) => console.error(e.message));
  return stale.length;
}
