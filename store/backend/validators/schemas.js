import { z } from 'zod';
const str = z.string().trim();
const req = str.min(1, 'Required').max(300);
const opt = str.max(5000).optional();
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const optId = z.preprocess((v) => (v === '' ? null : v), id.nullable().optional());
const date = z.preprocess((v) => (v === '' || v === null ? null : v), z.coerce.date().nullable().optional());
const money = z.coerce.number().min(0).max(1e7);
const int = z.coerce.number().int().min(0).max(1e6);
const bool = z.boolean().optional();
const url = str.max(1000).refine((v) => !v || v.startsWith('/') && !v.startsWith('//') || /^https?:\/\//i.test(v), 'Use a path starting with / or an http(s) URL').optional();
const email = str.toLowerCase().email('Enter a valid email');
const password = z.string().min(8, 'Use at least 8 characters').max(72).regex(/(?=.*[A-Za-z])(?=.*\d)/, 'Include a letter and a number');
const phone = str.regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number');
const dateOrder = (a, b) => (o) => !o[a] || !o[b] || o[b] > o[a];

export const auth = {
  register: z.object({ name: req, email, phone, password, whatsappOptIn: bool, marketingOptIn: bool }),
  login: z.object({ email, password: z.string().min(1).max(72) }),
  forgot: z.object({ email }),
  reset: z.object({ token: req, password }),
  change: z.object({ currentPassword: z.string().min(1), password }),
  profile: z.object({ name: req, phone, whatsappOptIn: bool, marketingOptIn: bool }),
};
export const address = z.object({ name: req, phone, line1: req, line2: opt, city: req, state: req, pincode: str.regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit pincode'), isDefault: bool });
export const cartItem = z.object({ productId: id, variantId: optId, qty: z.coerce.number().int().min(1).max(10) });
export const cartQty = z.object({ qty: z.coerce.number().int().min(1).max(10) });
export const coupon = z.object({ code: str.max(30) });
export const checkout = z.object({ addressId: id, paymentMethod: z.enum(['razorpay', 'cod']) });
export const verifyPayment = z.object({ razorpay_order_id: req, razorpay_payment_id: req, razorpay_signature: req });
export const review = z.object({ rating: z.coerce.number().int().min(1).max(5), title: str.max(120).optional(), comment: str.max(2000).optional() });
export const contact = z.object({ name: req, email, message: str.min(10, 'Tell us a little more').max(2000) });
export const newsletter = z.object({ email });

export const category = z.object({ name: req, description: opt, image: url, order: int.optional(), active: bool });
export const subcategory = z.object({ category: id, name: req, image: url, order: int.optional(), active: bool });
export const product = z.object({
  name: req, description: str.min(1, 'Required').max(10000), category: id, subcategory: optId, brand: opt, sku: req,
  price: money.min(1), discountPrice: z.preprocess((v) => (v === '' || v === null || v === 0 ? null : v), money.min(1).nullable().optional()),
  stock: int, lowStockThreshold: int.optional(), images: z.array(url).max(10).default([]),
  variants: z.array(z.object({ _id: id.optional(), size: str.max(30).default(''), color: str.max(30).default(''), sku: opt, stock: int })).max(100).default([]),
  specifications: z.array(z.object({ key: req, value: req })).max(50).default([]),
  featured: bool, trending: bool, active: bool,
});
export const couponAdmin = z.object({
  code: str.toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, '3-30 letters or numbers'), type: z.enum(['percentage', 'fixed']), value: money.min(1),
  minOrder: money.optional(), maxDiscount: money.optional(), startsAt: date, expiresAt: date, usageLimit: int.optional(), perCustomerLimit: int.optional(),
  categories: z.array(id).default([]), products: z.array(id).default([]), active: bool,
}).refine((c) => c.type !== 'percentage' || c.value <= 90, { message: 'Percentage cannot exceed 90', path: ['value'] })
  .refine(dateOrder('startsAt', 'expiresAt'), { message: 'Expiry must be after start', path: ['expiresAt'] });
export const CAMPAIGN_TYPES = ['diwali', 'holi', 'navratri', 'christmas', 'new-year', 'republic-day', 'independence-day', 'valentines', 'summer', 'monsoon', 'flash-sale', 'end-of-season', 'other'];
export const campaign = z.object({ name: req, type: z.enum(CAMPAIGN_TYPES), tagline: opt, products: z.array(id).default([]), startsAt: date, endsAt: date, active: bool })
  .refine(dateOrder('startsAt', 'endsAt'), { message: 'End must be after start', path: ['endsAt'] });
export const banner = z.object({
  title: req, subtitle: opt, description: opt, placement: z.enum(['hero', 'promo', 'collection', 'announcement']), desktopImage: url, mobileImage: url,
  ctaText: str.max(40).optional(), ctaUrl: url, campaign: optId, order: int.optional(), startsAt: date, endsAt: date, active: bool,
}).refine(dateOrder('startsAt', 'endsAt'), { message: 'Expiry must be after start', path: ['endsAt'] });
export const settings = z.object({ storeName: req, supportEmail: z.union([email, z.literal('')]), supportPhone: opt, address: opt, codEnabled: z.boolean(), shippingFee: money, freeShippingAbove: money });
export const adminUser = z.object({ name: req, email, password: z.union([password, z.literal('')]).optional(), role: z.enum(['superadmin', 'manager', 'support']), active: bool });
export const stockAdjust = z.object({ variantId: optId, change: z.coerce.number().int().min(-100000).max(100000).refine((n) => n !== 0, 'Enter a non-zero change'), reason: req });
export const orderStatus = z.object({ status: req, note: str.max(300).optional() });
export const refund = z.object({ reference: str.max(100).optional() });
export const active = z.object({ active: z.boolean() });
export const reviewStatus = z.object({ status: z.enum(['approved', 'rejected', 'pending']) });
