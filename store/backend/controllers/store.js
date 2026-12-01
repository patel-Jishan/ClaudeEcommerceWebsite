import { Product, Category, Subcategory, Banner, Campaign, Review, Order, Coupon, Newsletter } from '../models/index.js';
import { AppError, escapeRegex, paging } from '../utils/helpers.js';
import { getSettings } from '../services/pricing.js';
import { razorpayConfigured } from '../services/razorpay.js';
import { shiprocketConfigured, serviceability } from '../services/shiprocket.js';
import { notifyAdmins } from '../services/notify.js';

// Active and inside its schedule right now
export const live = (start = 'startsAt', end = 'endsAt', now = new Date()) => ({
  active: true,
  $and: [{ $or: [{ [start]: null }, { [start]: { $lte: now } }] }, { $or: [{ [end]: null }, { [end]: { $gt: now } }] }],
});
async function visibleCategories() {
  const [cats, subs] = await Promise.all([Category.find({ active: true }).sort('order name').lean(), Subcategory.find({ active: true }).sort('order name').lean()]);
  return cats.map((c) => ({ ...c, subcategories: subs.filter((s) => String(s.category) === String(c._id)) }));
}
// Products in a hidden category are hidden everywhere
async function visible() { return { active: true, category: { $in: await Category.find({ active: true }).distinct('_id') } }; }
async function liveBanners() {
  const campaigns = await Campaign.find(live()).distinct('_id');
  return Banner.find({ ...live(), campaign: { $in: [null, ...campaigns] } }).populate('campaign', 'name type endsAt').sort('order -createdAt').lean();
}

export const categories = async (_req, res) => res.json(await visibleCategories());
export async function settings(_req, res) {
  const s = await getSettings();
  const announcement = (await liveBanners()).filter((b) => b.placement === 'announcement');
  res.json({ storeName: s.storeName, supportEmail: s.supportEmail, supportPhone: s.supportPhone, address: s.address, codEnabled: s.codEnabled, shippingFee: s.shippingFee, freeShippingAbove: s.freeShippingAbove, onlinePayment: razorpayConfigured(), announcement });
}

export async function home(_req, res) {
  const base = await visible();
  const find = (filter, sort, n = 10) => Product.find({ ...base, ...filter }).sort(sort).limit(n).lean();
  const [banners, cats, trending, bestSellers, newArrivals, deals, recommended, campaigns, brands] = await Promise.all([
    liveBanners(), visibleCategories(),
    find({ trending: true }, '-updatedAt'), find({ sold: { $gt: 0 } }, '-sold'), find({}, '-createdAt'),
    find({ discountPercent: { $gt: 0 }, stock: { $gt: 0 } }, '-discountPercent', 8), find({ featured: true }, '-rating -createdAt', 8),
    Campaign.find(live()).populate({ path: 'products', match: base }).sort('endsAt').lean(),
    Product.aggregate([{ $match: { ...base, brand: { $nin: [null, ''] } } }, { $group: { _id: '$brand', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 12 }]),
  ]);
  const flashSale = campaigns.find((c) => c.type === 'flash-sale' && c.endsAt && c.products.length) || null;
  res.json({ banners, categories: cats, trending, bestSellers, newArrivals, deals, recommended, flashSale,
    festivals: campaigns.filter((c) => !['flash-sale', 'other'].includes(c.type)), brands: brands.map((b) => ({ name: b._id, count: b.count })) });
}

const SORTS = { newest: '-createdAt', 'price-asc': 'sellingPrice _id', 'price-desc': '-sellingPrice _id', rating: '-rating -reviewCount _id', popular: '-sold _id', discount: '-discountPercent _id' };
export async function products(req, res) {
  const q = req.query;
  const one = (k) => (typeof q[k] === 'string' ? q[k] : '');
  const filter = await visible();
  const scope = {};
  if (one('category')) {
    const c = await Category.findOne({ slug: one('category'), active: true });
    if (!c) return res.json({ items: [], total: 0, page: 1, pages: 1, brands: [] });
    scope.category = c._id;
    if (one('subcategory')) {
      const s = await Subcategory.findOne({ category: c._id, slug: one('subcategory'), active: true });
      scope.subcategory = s?._id || null;
    }
  }
  Object.assign(filter, scope);
  if (one('search')) {
    const words = one('search').slice(0, 80).split(/\s+/).filter(Boolean);
    filter.$and = words.map((w) => { const r = new RegExp(escapeRegex(w), 'i'); return { $or: [{ name: r }, { brand: r }, { description: r }] }; });
  }
  const facetFilter = { ...filter };
  if (one('brand')) filter.brand = { $in: one('brand').split(',') };
  const min = Number(one('minPrice')), max = Number(one('maxPrice'));
  if (min || max) filter.sellingPrice = { ...(min && { $gte: min }), ...(max && { $lte: max }) };
  if (Number(one('rating'))) filter.rating = { $gte: Number(one('rating')) };
  if (one('inStock') === '1') filter.stock = { $gt: 0 };
  if (one('ids')) filter._id = { $in: one('ids').split(',').filter((i) => /^[a-f\d]{24}$/i.test(i)).slice(0, 30) };
  const { page, limit, skip } = paging({ limit: 12, ...q }, 48);
  const [items, total, brands] = await Promise.all([
    Product.find(filter).sort(SORTS[one('sort')] || SORTS.newest).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter), Product.distinct('brand', facetFilter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) || 1, brands: brands.filter(Boolean).sort() });
}
export async function suggest(req, res) {
  const term = String(req.query.q || '').trim().slice(0, 60);
  if (term.length < 2) return res.json([]);
  const r = new RegExp(escapeRegex(term), 'i');
  res.json(await Product.find({ ...(await visible()), $or: [{ name: r }, { brand: r }] }).select('name slug brand images sellingPrice').limit(6).lean());
}
export async function productBySlug(req, res) {
  const base = await visible();
  const product = await Product.findOne({ ...base, slug: req.params.slug }).populate('category subcategory', 'name slug').lean();
  if (!product) throw new AppError(404, 'Product not found');
  const [related, reviews] = await Promise.all([
    Product.find({ ...base, category: product.category._id, _id: { $ne: product._id } }).sort('-sold').limit(8).lean(),
    Review.find({ product: product._id, status: 'approved' }).populate('user', 'name').sort('-createdAt').limit(30).lean(),
  ]);
  res.json({ product, related, reviews });
}
export async function addReview(req, res) {
  const product = await Product.findOne({ _id: req.params.id, active: true });
  if (!product) throw new AppError(404, 'Product not found');
  const verifiedPurchase = !!(await Order.exists({ user: req.user._id, status: 'Delivered', 'items.product': product._id }));
  if (await Review.exists({ product: product._id, user: req.user._id })) throw new AppError(409, 'You have already reviewed this product');
  await Review.create({ ...req.body, product: product._id, user: req.user._id, verifiedPurchase });
  notifyAdmins('review', 'Review awaiting approval', product.name, '/admin/reviews').catch(console.error);
  res.status(201).json({ message: 'Thanks. Your review will appear after approval.' });
}
export async function pincode(req, res) {
  const pin = req.params.pin;
  if (!/^[1-9]\d{5}$/.test(pin)) throw new AppError(400, 'Enter a valid 6-digit pincode');
  if (!shiprocketConfigured()) return res.json({ checked: false, message: 'Live delivery check is not set up yet. Serviceability for this pincode has not been confirmed.' });
  const data = await serviceability(pin, false);
  const couriers = data.data?.available_courier_companies || [];
  if (!couriers.length) return res.json({ checked: true, serviceable: false, message: `We cannot deliver to ${pin} yet.` });
  const days = Math.min(...couriers.map((c) => Number(c.estimated_delivery_days) || 99));
  res.json({ checked: true, serviceable: true, message: `Delivery available to ${pin}${days < 99 ? ` in about ${days} days` : ''}.` });
}
export async function publicCoupons(_req, res) {
  res.json(await Coupon.find(live('startsAt', 'expiresAt')).select('code type value minOrder maxDiscount expiresAt').limit(10));
}
export async function subscribe(req, res) {
  await Newsletter.updateOne({ email: req.body.email }, { $setOnInsert: { email: req.body.email } }, { upsert: true });
  res.json({ message: 'You are on the list.' });
}
export async function contact(req, res) {
  await notifyAdmins('contact', `Message from ${req.body.name}`, `${req.body.email}: ${req.body.message}`, '/admin/notifications');
  res.json({ message: 'Your message has reached our team.' });
}
