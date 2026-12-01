import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { Product, Category, Subcategory, Coupon, Banner, Campaign, Review, Order, ORDER_STATUSES, Payment, User, Admin, Address, Cart, Wishlist, Notification, InventoryHistory, StoreSettings } from '../models/index.js';
import { crud, withSlug } from './crud.js';
import { AppError, paginate, escapeRegex, slugify, escapeHtml as h } from '../utils/helpers.js';
import { changeStock, transition, cancelOrder, refundOrder, setStatus, TRANSITIONS, publish } from '../services/orders.js';
import { getSettings } from '../services/pricing.js';
import * as ship from '../services/shiprocket.js';
import { orderEvent, notifyAdmins } from '../services/notify.js';
import { toAll, toAdmins } from '../services/realtime.js';
import { uploadImage, cloudinaryConfigured } from '../services/upload.js';
import { razorpayConfigured } from '../services/razorpay.js';
import { emailConfigured } from '../services/email.js';
import { whatsappConfigured } from '../services/whatsapp.js';

const inUse = (message) => { throw new AppError(409, message); };
export const categories = crud(Category, { sort: 'order name', prepare: withSlug, async beforeDelete(c) {
  if (await Product.exists({ category: c._id })) inUse('Move or delete this category’s products first, or deactivate it instead');
  await Subcategory.deleteMany({ category: c._id });
} });
export const subcategories = crud(Subcategory, { sort: 'order name', populate: { path: 'category', select: 'name' }, filters: ['category'], prepare: withSlug,
  async beforeDelete(s) { if (await Product.exists({ subcategory: s._id })) inUse('Products still use this subcategory. Move them first or deactivate it.'); } });

async function prepareProduct(data, existing) {
  if (data.subcategory && !(await Subcategory.exists({ _id: data.subcategory, category: data.category }))) throw new AppError(400, 'That subcategory does not belong to the selected category');
  const out = { ...data };
  if (!existing) {
    out.slug = slugify(data.name);
    if (await Product.exists({ slug: out.slug })) out.slug += '-' + crypto.randomBytes(3).toString('hex');
  } else {
    // Stock of an existing product changes only through Inventory, so every change is recorded
    delete out.stock;
    out.variants = (data.variants || []).map((v) => ({ ...v, stock: (v._id && existing.variants.id(v._id)?.stock) ?? 0 }));
    if (existing.variants.length && !out.variants.length) out.stock = 0;
  }
  return out;
}
export const products = crud(Product, { search: ['name', 'sku', 'brand'], populate: { path: 'category subcategory', select: 'name' }, filters: ['category', 'active', 'featured', 'trending'], prepare: prepareProduct });
export const coupons = crud(Coupon, { search: ['code'] });
export const banners = crud(Banner, { search: ['title', 'subtitle'], sort: 'placement order', populate: { path: 'campaign', select: 'name' }, filters: ['placement', 'active'] });
export const campaigns = crud(Campaign, { filters: ['type', 'active'], async beforeDelete(c) {
  if (await Banner.exists({ campaign: c._id })) inUse('Banners are linked to this campaign. Unlink or delete them first.');
} });

export async function adjustStock(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError(404, 'Product not found');
  const { variantId, change, reason } = req.body;
  const updated = await changeStock({ productId: product._id, variantId, change, reason, admin: req.admin._id });
  if (!updated) throw new AppError(400, product.variants.length && !variantId ? 'Choose a variant' : 'Stock cannot go below zero');
  if (updated.stock <= updated.lowStockThreshold) await notifyAdmins('inventory', 'Low stock', `${updated.name}: ${updated.stock} left`, '/admin/inventory');
  toAll('catalog:changed');
  res.json(updated);
}
export async function inventory(req, res) {
  const f = {};
  const q = String(req.query.search || '').slice(0, 80);
  if (q) { const r = new RegExp(escapeRegex(q), 'i'); f.$or = [{ name: r }, { sku: r }, { 'variants.sku': r }]; }
  if (req.query.level === 'out') f.stock = 0;
  if (req.query.level === 'low') f.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] };
  res.json(await paginate(Product, f, req.query, { sort: 'stock name' }));
}
export const inventoryHistory = async (req, res) => res.json(await paginate(InventoryHistory, req.query.product ? { product: String(req.query.product) } : {}, req.query,
  { populate: [{ path: 'product', select: 'name' }, { path: 'admin', select: 'name' }, { path: 'order', select: 'number' }] }));

export async function reviews(req, res) {
  const f = {};
  if (req.query.status) f.status = String(req.query.status);
  if (req.query.product) f.product = String(req.query.product);
  res.json(await paginate(Review, f, req.query, { populate: [{ path: 'product', select: 'name' }, { path: 'user', select: 'name email' }] }));
}
async function recalcRating(productId) {
  const [r] = await Review.aggregate([{ $match: { product: productId, status: 'approved' } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
  await Product.updateOne({ _id: productId }, { rating: r ? Math.round(r.avg * 10) / 10 : 0, reviewCount: r?.n || 0 });
  toAll('catalog:changed');
}
export async function moderateReview(req, res) {
  const r = await Review.findByIdAndUpdate(req.params.id, { status: req.body.status }, { returnDocument: 'after' });
  if (!r) throw new AppError(404, 'Review not found');
  await recalcRating(r.product); res.json(r);
}
export async function deleteReview(req, res) {
  const r = await Review.findByIdAndDelete(req.params.id);
  if (r) await recalcRating(r.product);
  res.json({ ok: true });
}

export async function orders(req, res) {
  const f = {};
  if (ORDER_STATUSES.includes(req.query.status)) f.status = req.query.status;
  if (req.query.paymentStatus) f.paymentStatus = String(req.query.paymentStatus);
  const q = String(req.query.search || '').slice(0, 80);
  if (q) { const r = new RegExp(escapeRegex(q), 'i'); f.$or = [{ number: r }, { 'address.name': r }, { 'address.phone': r }, { 'shipment.awb': r }]; }
  res.json(await paginate(Order, f, req.query, { populate: { path: 'user', select: 'name email' } }));
}
const findOrder = async (id) => { const o = await Order.findById(id); if (!o) throw new AppError(404, 'Order not found'); return o; };
export async function orderDetail(req, res) {
  const order = await Order.findById(req.params.id).populate('user', 'name email phone');
  if (!order) throw new AppError(404, 'Order not found');
  res.json({ order, payments: await Payment.find({ order: order._id }).sort('-createdAt'), nextStatuses: TRANSITIONS[order.status] || [] });
}
export async function updateStatus(req, res) {
  const order = await findOrder(req.params.id);
  if (req.body.status === 'Cancelled' && order.shipment?.orderId) throw new AppError(400, 'Cancel the shipment first');
  res.json(await transition(order, req.body.status, req.body.note));
}
export async function refund(req, res) { res.json(await refundOrder(await findOrder(req.params.id), req.body.reference)); }

export async function invoice(req, res) {
  const o = await findOrder(req.params.id);
  const s = await getSettings();
  const money = (n) => '₹' + Number(n).toLocaleString('en-IN');
  res.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'");
  res.type('html').send(`<!doctype html><meta charset="utf-8"><title>Invoice ${h(o.number)}</title><style>body{font:14px Arial,sans-serif;color:#17181a;max-width:760px;margin:40px auto;padding:0 20px}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}td.n,th.n{text-align:right}</style>
<h1>${h(s.storeName)}</h1><p>${h(s.address)}<br>${h(s.supportEmail)}</p><h2>Invoice ${h(o.number)}</h2><p>Date: ${o.createdAt.toLocaleDateString('en-IN')}<br>Payment: ${h(o.paymentMethod.toUpperCase())} (${h(o.paymentStatus)})<br>Order status: ${h(o.status)}</p>
<p><b>Deliver to</b><br>${[o.address.name, o.address.line1, o.address.line2, `${o.address.city}, ${o.address.state} ${o.address.pincode}`, o.address.phone].filter(Boolean).map(h).join('<br>')}</p>
<table><tr><th>Item</th><th>SKU</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr>${o.items.map((i) => `<tr><td>${h(i.name)} ${h([i.size, i.color].filter(Boolean).join(' / '))}</td><td>${h(i.sku)}</td><td class="n">${i.qty}</td><td class="n">${money(i.price)}</td><td class="n">${money(i.price * i.qty)}</td></tr>`).join('')}</table>
<table><tr><td>Subtotal</td><td class="n">${money(o.amounts.subtotal)}</td></tr><tr><td>Coupon ${h(o.couponCode || '')}</td><td class="n">-${money(o.amounts.couponDiscount)}</td></tr><tr><td>Shipping</td><td class="n">${money(o.amounts.shipping)}</td></tr><tr><th>Total</th><th class="n">${money(o.amounts.total)}</th></tr></table>
<p>Prices include applicable taxes. This summary does not show a GST breakup and is not a GST tax invoice.</p>`);
}

// ---- shipping ----
export async function createShipment(req, res) {
  let order = await findOrder(req.params.id);
  if (!['Confirmed', 'Processing'].includes(order.status)) throw new AppError(400, 'Only confirmed or processing orders can be shipped');
  if (order.shipment?.orderId) throw new AppError(409, 'A shipment already exists for this order');
  const num = (k, d) => Math.max(0.1, Number(req.body?.[k]) || d);
  const user = await User.findById(order.user);
  const r = await ship.createShipment(order, user?.email, { length: num('length', 20), breadth: num('breadth', 15), height: num('height', 10), weight: num('weight', 0.5) });
  if (!r.shipment_id) throw new AppError(502, `Shiprocket did not create a shipment: ${r.message || 'unknown reason'}`);
  order.shipment = { orderId: String(r.order_id), shipmentId: String(r.shipment_id) };
  await order.save();
  if (order.status === 'Confirmed') order = await setStatus(order, 'Processing', 'Shipment created');
  res.json(order);
}
const needShipment = async (id) => { const o = await findOrder(id); if (!o.shipment?.shipmentId) throw new AppError(400, 'Create the shipment first'); return o; };
export async function awb(req, res) {
  const o = await needShipment(req.params.id);
  if (o.shipment.awb) throw new AppError(409, 'An AWB is already assigned');
  const r = await ship.assignAwb(o.shipment.shipmentId);
  const d = r.response?.data;
  if (!d?.awb_code) throw new AppError(502, `No courier could be assigned: ${d?.awb_assign_error || r.message || 'unknown reason'}`);
  o.shipment.awb = d.awb_code; o.shipment.courier = d.courier_name;
  await o.save(); publish(o); orderEvent(o, 'tracking');
  res.json(o);
}
export async function label(req, res) {
  const o = await needShipment(req.params.id);
  const r = await ship.generateLabel(o.shipment.shipmentId);
  if (!r.label_url) throw new AppError(502, 'Shiprocket did not return a label. Assign an AWB first.');
  o.shipment.labelUrl = r.label_url; await o.save(); res.json(o);
}
export async function track(req, res) {
  const o = await needShipment(req.params.id);
  if (!o.shipment.awb) throw new AppError(400, 'Assign an AWB first');
  res.json(await ship.trackAwb(o.shipment.awb));
}
export async function cancelShipment(req, res) {
  const o = await needShipment(req.params.id);
  if (!['Confirmed', 'Processing'].includes(o.status)) throw new AppError(400, 'A dispatched shipment cannot be cancelled here');
  await ship.cancelShipmentOrder(o.shipment.orderId);
  o.shipment = undefined; o.history.push({ status: o.status, note: 'Shipment cancelled' }); await o.save(); publish(o);
  res.json(o);
}
export const shipments = async (req, res) => res.json(await paginate(Order, { status: { $in: ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'] } }, req.query));
export const payments = async (req, res) => res.json(await paginate(Payment, req.query.status ? { status: String(req.query.status) } : {}, req.query, { populate: [{ path: 'order', select: 'number paymentStatus' }, { path: 'user', select: 'name email' }] }));

// ---- customers ----
const spendStages = [{ $match: { status: { $nin: ['Cancelled', 'Pending'] }, paymentStatus: { $ne: 'refunded' } } }, { $group: { _id: '$user', spent: { $sum: '$amounts.total' } } }];
export async function customers(req, res) {
  const f = {};
  const q = String(req.query.search || '').slice(0, 80);
  if (q) { const r = new RegExp(escapeRegex(q), 'i'); f.$or = [{ name: r }, { email: r }, { phone: r }]; }
  const page = await paginate(User, f, req.query);
  const ids = page.items.map((u) => u._id);
  const [counts, spend] = await Promise.all([
    Order.aggregate([{ $match: { user: { $in: ids } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { user: { $in: ids } } }, ...spendStages]),
  ]);
  const get = (list, id, k) => list.find((x) => String(x._id) === String(id))?.[k] || 0;
  res.json({ ...page, items: page.items.map((u) => ({ ...u.toObject(), totalOrders: get(counts, u._id, 'n'), totalSpent: get(spend, u._id, 'spent') })) });
}
export async function customer(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError(404, 'Customer not found');
  const [orderList, addresses, spend] = await Promise.all([Order.find({ user: user._id }).sort('-createdAt').limit(100), Address.find({ user: user._id }), Order.aggregate([{ $match: { user: user._id } }, ...spendStages])]);
  res.json({ user, orders: orderList, addresses, totalSpent: spend[0]?.spent || 0 });
}
export async function setCustomerActive(req, res) {
  const u = await User.findByIdAndUpdate(req.params.id, { active: req.body.active, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' });
  if (!u) throw new AppError(404, 'Customer not found');
  res.json(u);
}

// ---- notifications, settings, admins, upload ----
export async function notifications(req, res) {
  const f = { audience: req.query.log ? { $in: ['admin', 'user'] } : 'admin' };
  if (req.query.log) f.channel = { $in: ['email', 'whatsapp'] };
  const page = await paginate(Notification, f, req.query);
  res.json({ ...page, unread: await Notification.countDocuments({ audience: 'admin', read: false }) });
}
export async function markRead(req, res) {
  await Notification.updateMany({ audience: 'admin', ...(req.params.id && { _id: req.params.id }) }, { read: true });
  toAdmins('notification:read'); res.json({ ok: true });
}
export const readSettings = async (_req, res) => res.json(await getSettings());
export async function saveSettings(req, res) {
  const s = await StoreSettings.findOneAndUpdate({ key: 'main' }, req.body, { returnDocument: 'after', upsert: true, runValidators: true });
  toAll('catalog:changed'); res.json(s);
}
export const integrations = (_req, res) => res.json({ cloudinary: cloudinaryConfigured(), razorpay: razorpayConfigured(), shiprocket: ship.shiprocketConfigured(), brevo: emailConfigured(), whatsapp: whatsappConfigured() });
export const admins = async (req, res) => res.json(await paginate(Admin, {}, req.query));
export async function createAdmin(req, res) {
  if (!req.body.password) throw new AppError(400, 'Set a password for the new admin');
  const a = await Admin.create({ ...req.body, password: await bcrypt.hash(req.body.password, 12) });
  res.status(201).json({ _id: a._id });
}
async function guardLastSuper(target, next) {
  const losing = target.role === 'superadmin' && target.active && (!next || next.role !== 'superadmin' || next.active === false);
  if (losing && (await Admin.countDocuments({ role: 'superadmin', active: true })) <= 1) inUse('At least one active super admin is required');
}
export async function updateAdmin(req, res) {
  const a = await Admin.findById(req.params.id);
  if (!a) throw new AppError(404, 'Admin not found');
  await guardLastSuper(a, { role: req.body.role, active: req.body.active ?? a.active });
  const { password, ...rest } = req.body;
  a.set(rest);
  if (password) { a.password = await bcrypt.hash(password, 12); a.tokenVersion += 1; }
  await a.save(); res.json({ _id: a._id });
}
export async function removeAdmin(req, res) {
  const a = await Admin.findById(req.params.id);
  if (!a) throw new AppError(404, 'Admin not found');
  if (a._id.equals(req.admin._id)) inUse('You cannot delete your own account');
  await guardLastSuper(a, null);
  await a.deleteOne(); res.json({ ok: true });
}
export async function upload(req, res) {
  if (!req.file) throw new AppError(400, 'Choose an image to upload');
  res.json({ url: await uploadImage(req.file.buffer) });
}
