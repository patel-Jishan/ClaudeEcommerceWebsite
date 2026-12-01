import { Cart, Wishlist, Order, Payment, Notification, Product } from '../models/index.js';
import { AppError, paginate } from '../utils/helpers.js';
import { resolveItems, quote, evaluateCoupon } from '../services/pricing.js';
import { placeOrder, cancelOrder, markPaid, publish } from '../services/orders.js';
import { createRazorpayOrder, razorpayConfigured, hmac, safeEqual } from '../services/razorpay.js';
import { env } from '../config/env.js';

const getCart = (user) => Cart.findOneAndUpdate({ user }, { $setOnInsert: { user } }, { upsert: true, returnDocument: 'after' });
async function cartView(userId) {
  const cart = await getCart(userId);
  const lines = await resolveItems(cart.items);
  const { amounts, coupon, couponError, settings } = await quote(lines, cart.couponCode, userId);
  return {
    items: lines.map((l) => ({ id: l.rowId, qty: l.qty, problem: l.problem, variant: l.variant && { _id: l.variant._id, size: l.variant.size, color: l.variant.color },
      product: l.product && { _id: l.product._id, name: l.product.name, slug: l.product.slug, brand: l.product.brand, image: l.product.images[0], price: l.product.price, sellingPrice: l.product.sellingPrice } })),
    amounts, couponCode: coupon?.code || cart.couponCode || null, couponError, freeShippingAbove: settings.freeShippingAbove,
  };
}
export const cart = async (req, res) => res.json(await cartView(req.user._id));
export async function addItem(req, res) {
  const { productId, variantId, qty } = req.body;
  const c = await getCart(req.user._id);
  const existing = c.items.find((i) => String(i.product) === productId && String(i.variantId || '') === (variantId || ''));
  const want = Math.min(10, (existing?.qty || 0) + qty);
  const [line] = await resolveItems([{ product: productId, variantId, qty: want }]);
  if (line.problem) throw new AppError(409, line.problem);
  if (existing) existing.qty = want;
  else { if (c.items.length >= 50) throw new AppError(400, 'Your bag is full'); c.items.push({ product: productId, variantId: variantId || undefined, qty }); }
  await c.save();
  res.json(await cartView(req.user._id));
}
export async function updateItem(req, res) {
  const c = await getCart(req.user._id);
  const row = c.items.id(req.params.id);
  if (!row) throw new AppError(404, 'Item is not in your bag');
  const [line] = await resolveItems([{ product: row.product, variantId: row.variantId, qty: req.body.qty }]);
  if (line.problem) throw new AppError(409, line.problem);
  row.qty = req.body.qty;
  await c.save();
  res.json(await cartView(req.user._id));
}
export async function removeItem(req, res) {
  await Cart.updateOne({ user: req.user._id }, { $pull: { items: { _id: req.params.id } } });
  res.json(await cartView(req.user._id));
}
export async function applyCoupon(req, res) {
  const c = await getCart(req.user._id);
  const lines = (await resolveItems(c.items)).filter((l) => !l.problem);
  if (!lines.length) throw new AppError(400, 'Add an item before applying a coupon');
  const { coupon } = await evaluateCoupon(req.body.code, lines, req.user._id);
  c.couponCode = coupon.code;
  await c.save();
  res.json(await cartView(req.user._id));
}
export async function removeCoupon(req, res) {
  await Cart.updateOne({ user: req.user._id }, { $unset: { couponCode: 1 } });
  res.json(await cartView(req.user._id));
}

const wishlistOf = async (user) => (await Wishlist.findOne({ user }).populate({ path: 'products', match: { active: true } }))?.products || [];
export const wishlist = async (req, res) => res.json(await wishlistOf(req.user._id));
export async function addWish(req, res) {
  if (!(await Product.exists({ _id: req.params.id, active: true }))) throw new AppError(404, 'Product not found');
  await Wishlist.updateOne({ user: req.user._id }, { $addToSet: { products: req.params.id } }, { upsert: true });
  res.json(await wishlistOf(req.user._id));
}
export async function removeWish(req, res) {
  await Wishlist.updateOne({ user: req.user._id }, { $pull: { products: req.params.id } });
  res.json(await wishlistOf(req.user._id));
}

const ownOrder = async (req) => {
  const o = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!o) throw new AppError(404, 'Order not found');
  return o;
};
async function paymentSession(order, user) {
  let payment = await Payment.findOne({ order: order._id, status: { $in: ['created', 'failed'] } });
  if (!payment) {
    const rp = await createRazorpayOrder(order);
    payment = await Payment.create({ order: order._id, user: user._id, providerOrderId: rp.id, amount: order.amounts.total });
  }
  return { key: env.razorpay.keyId, razorpayOrderId: payment.providerOrderId, amount: Math.round(payment.amount * 100), prefill: { name: user.name, email: user.email, contact: user.phone } };
}
export async function checkout(req, res) {
  if (req.body.paymentMethod === 'razorpay' && !razorpayConfigured()) throw new AppError(503, 'Online payment is not set up yet. Choose Cash on Delivery or try again later.');
  const order = await placeOrder(req.user, req.body);
  if (order.paymentMethod === 'cod') return res.status(201).json({ order });
  try { res.status(201).json({ order, payment: await paymentSession(order, req.user) }); }
  catch (e) { await cancelOrder(order, 'Payment could not be started'); throw e; }
}
export async function retryPayment(req, res) {
  const order = await ownOrder(req);
  if (order.status !== 'Pending' || order.paymentMethod !== 'razorpay' || order.expiresAt < new Date()) throw new AppError(400, 'This order can no longer be paid');
  res.json({ order, payment: await paymentSession(order, req.user) });
}
export async function verifyPayment(req, res) {
  const order = await ownOrder(req);
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body;
  const payment = await Payment.findOne({ order: order._id, providerOrderId: oid });
  if (!payment || !razorpayConfigured() || !safeEqual(sig, hmac(`${oid}|${pid}`, env.razorpay.keySecret))) throw new AppError(400, 'Payment could not be verified');
  res.json({ order: await markPaid(payment, pid) });
}
export async function paymentFailed(req, res) {
  const order = await ownOrder(req);
  // Informational only. The order stays payable until it expires; the webhook is authoritative.
  await Payment.updateOne({ order: order._id, status: 'created' }, { status: 'failed', error: String(req.body?.reason || 'Checkout failed').slice(0, 300) });
  publish(order);
  res.json({ ok: true });
}
export const myOrders = async (req, res) => res.json(await paginate(Order, { user: req.user._id }, req.query));
export const myOrder = async (req, res) => res.json(await ownOrder(req));
export async function cancelMine(req, res) { res.json(await cancelOrder(await ownOrder(req), 'Cancelled by customer')); }
export const myNotifications = async (req, res) => res.json(await Notification.find({ audience: 'user', user: req.user._id, channel: 'inapp' }).sort('-createdAt').limit(30));
