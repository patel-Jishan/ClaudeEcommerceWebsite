import { Coupon, Order, StoreSettings, Product } from '../models/index.js';
import { AppError } from '../utils/helpers.js';

export const getSettings = async (session) => StoreSettings.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, session });

// Resolve cart rows against live product data. Prices never come from the client.
export async function resolveItems(items, session) {
  const products = await Product.find({ _id: { $in: items.map((i) => i.product) } }).session(session || null);
  const byId = new Map(products.map((p) => [String(p._id), p]));
  return items.map((row) => {
    const p = byId.get(String(row.product));
    const v = p && row.variantId ? p.variants.id(row.variantId) : null;
    let problem = null;
    if (!p || !p.active) problem = 'No longer available';
    else if ((p.variants.length && !v) || (row.variantId && !v)) problem = 'Selected option is no longer available';
    else if ((v ? v.stock : p.stock) < row.qty) problem = (v ? v.stock : p.stock) ? `Only ${v ? v.stock : p.stock} left` : 'Out of stock';
    return { rowId: row._id, product: p, variant: v, qty: row.qty, problem };
  });
}

export async function evaluateCoupon(code, lines, userId, session) {
  const c = await Coupon.findOne({ code: String(code).trim().toUpperCase() }).session(session || null);
  const now = new Date();
  const fail = (m) => { throw new AppError(400, m); };
  if (!c || !c.active) fail('That coupon code is not valid');
  if (c.startsAt && c.startsAt > now) fail('This coupon is not active yet');
  if (c.expiresAt && c.expiresAt < now) fail('This coupon has expired');
  if (c.usageLimit && c.usedCount >= c.usageLimit) fail('This coupon has reached its usage limit');
  if (c.perCustomerLimit) {
    const used = await Order.countDocuments({ user: userId, couponCode: c.code, stockHeld: true }).session(session || null);
    if (used >= c.perCustomerLimit) fail('You have already used this coupon');
  }
  const subtotal = lines.reduce((a, l) => a + l.product.sellingPrice * l.qty, 0);
  if (subtotal < c.minOrder) fail(`Add ₹${c.minOrder - subtotal} more to use this coupon`);
  const restricted = c.categories.length || c.products.length;
  const eligible = lines.filter((l) => !restricted || c.categories.some((x) => x.equals(l.product.category)) || c.products.some((x) => x.equals(l.product._id)))
    .reduce((a, l) => a + l.product.sellingPrice * l.qty, 0);
  if (!eligible) fail('This coupon does not apply to the items in your bag');
  let discount = c.type === 'percentage' ? Math.floor((eligible * c.value) / 100) : c.value;
  if (c.maxDiscount) discount = Math.min(discount, c.maxDiscount);
  return { coupon: c, discount: Math.min(discount, eligible) };
}

export async function quote(lines, couponCode, userId, session) {
  const ok = lines.filter((l) => !l.problem);
  const settings = await getSettings(session);
  const mrp = ok.reduce((a, l) => a + l.product.price * l.qty, 0);
  const subtotal = ok.reduce((a, l) => a + l.product.sellingPrice * l.qty, 0);
  let couponDiscount = 0, coupon = null, couponError = null;
  if (couponCode && ok.length) {
    try { ({ discount: couponDiscount, coupon } = await evaluateCoupon(couponCode, ok, userId, session)); }
    catch (e) { if (!e.status) throw e; couponError = e.message; }
  }
  const afterCoupon = subtotal - couponDiscount;
  const shipping = !ok.length || afterCoupon >= settings.freeShippingAbove ? 0 : settings.shippingFee;
  return { amounts: { mrp, subtotal, productDiscount: mrp - subtotal, couponDiscount, shipping, total: afterCoupon + shipping }, coupon, couponError, settings };
}
