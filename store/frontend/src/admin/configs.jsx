import { asset } from '../services/api';
import { inr, day } from '../utils/format';
import { Badge } from './kit';

const f = (name, label, type, extra = {}) => ({ name, label, type, ...extra });
const activeField = f('active', 'Active', 'checkbox', { default: true });
const status = { label: 'Status', render: (r) => <Badge>{r.active ? 'Active' : 'Inactive'}</Badge> };
// What the storefront is doing with a scheduled item right now
const schedule = (start, end) => ({ label: 'Visibility', render: (r) => <Badge>{!r.active ? 'Inactive' : r[start] && new Date(r[start]) > new Date() ? 'Scheduled' : r[end] && new Date(r[end]) <= new Date() ? 'Expired' : 'Active'}</Badge> });
const thumb = (src) => (src ? <img src={asset(src)} alt="" className="h-11 w-11 shrink-0 bg-mist object-cover" /> : <span className="h-11 w-11 shrink-0 bg-mist" />);
const named = (img, title, sub) => <div className="flex items-center gap-3">{thumb(img)}<div><p className="font-semibold">{title}</p><p className="text-xs opacity-60">{sub}</p></div></div>;
const activeFilter = { name: 'active', all: 'Any status', options: [['true', 'Active'], ['false', 'Inactive']] };
export const CAMPAIGN_TYPES = [['diwali', 'Diwali Sale'], ['holi', 'Holi Offers'], ['navratri', 'Navratri Sale'], ['christmas', 'Christmas Sale'], ['new-year', 'New Year Sale'], ['republic-day', 'Republic Day Sale'], ['independence-day', 'Independence Day Sale'], ['valentines', 'Valentine’s Day'], ['summer', 'Summer Sale'], ['monsoon', 'Monsoon Sale'], ['flash-sale', 'Flash Sale'], ['end-of-season', 'End of Season Sale'], ['other', 'Other']];

export const configs = {
  products: {
    path: 'products', noun: 'Product', title: 'Products', filters: [{ name: 'category', all: 'All categories', source: 'categories' }, activeFilter, { name: 'featured', all: 'Featured: any', options: [['true', 'Featured']] }, { name: 'trending', all: 'Trending: any', options: [['true', 'Trending']] }],
    columns: [{ label: 'Product', render: (r) => named(r.images[0], r.name, r.sku) }, { label: 'Category', render: (r) => r.category?.name || '—' }, { label: 'Price', render: (r) => <>{inr(r.sellingPrice)}{r.discountPercent > 0 && <span className="ml-1 text-xs opacity-60">−{r.discountPercent}%</span>}</> }, { label: 'Stock', key: 'stock' }, status],
    fields: [f('name', 'Product name', 'text', { required: true, full: true }), f('description', 'Description', 'textarea', { required: true }),
      f('category', 'Category', 'select', { required: true, source: 'categories' }), f('subcategory', 'Subcategory', 'select', { source: 'subcategories', dependsOn: 'category', nullable: true }),
      f('brand', 'Brand', 'text'), f('sku', 'SKU', 'text', { required: true }), f('price', 'Price (₹)', 'number', { required: true }), f('discountPrice', 'Discounted price (₹)', 'number', { nullable: true, hint: 'Leave empty for no discount' }),
      f('stock', 'Stock quantity', 'number', { createOnly: true, hint: 'Ignored when variants exist. Change later in Inventory.' }), f('lowStockThreshold', 'Low stock alert at', 'number', { default: 5 }),
      f('images', 'Images (first is the main image)', 'images'), f('variants', 'Variants (sizes and colours)', 'variants'), f('specifications', 'Specifications', 'specs'),
      f('featured', 'Featured product', 'checkbox'), f('trending', 'Trending product', 'checkbox'), activeField],
  },
  categories: {
    path: 'categories', noun: 'Category', title: 'Categories',
    columns: [{ label: 'Category', render: (r) => named(r.image, r.name, `/${r.slug}`) }, { label: 'Display order', key: 'order' }, status],
    fields: [f('name', 'Name', 'text', { required: true }), f('order', 'Display order', 'number'), f('description', 'Description', 'textarea'), f('image', 'Category image', 'image'), activeField],
  },
  subcategories: {
    path: 'subcategories', noun: 'Subcategory', title: 'Subcategories',
    columns: [{ label: 'Subcategory', render: (r) => named(r.image, r.name, r.category?.name) }, { label: 'Display order', key: 'order' }, status],
    fields: [f('category', 'Parent category', 'select', { required: true, source: 'categories' }), f('name', 'Name', 'text', { required: true }), f('order', 'Display order', 'number'), f('image', 'Image', 'image'), activeField],
  },
  coupons: {
    path: 'coupons', noun: 'Coupon', title: 'Coupons',
    columns: [{ label: 'Code', render: (r) => <b>{r.code}</b> }, { label: 'Discount', render: (r) => (r.type === 'percentage' ? `${r.value}%` : inr(r.value)) }, { label: 'Minimum order', render: (r) => inr(r.minOrder) }, { label: 'Used', render: (r) => `${r.usedCount} / ${r.usageLimit || '∞'}` }, { label: 'Expires', render: (r) => day(r.expiresAt) }, schedule('startsAt', 'expiresAt')],
    fields: [f('code', 'Coupon code', 'text', { required: true }), f('type', 'Discount type', 'select', { required: true, options: [['percentage', 'Percentage'], ['fixed', 'Fixed amount']] }), f('value', 'Discount value (% or ₹)', 'number', { required: true }), f('maxDiscount', 'Maximum discount (₹)', 'number', { hint: '0 means no cap' }), f('minOrder', 'Minimum order (₹)', 'number'), f('usageLimit', 'Total usage limit', 'number', { hint: '0 means unlimited' }), f('perCustomerLimit', 'Per customer limit', 'number', { default: 1, hint: '0 means unlimited' }),
      f('startsAt', 'Starts', 'datetime-local'), f('expiresAt', 'Expires', 'datetime-local'), f('categories', 'Applicable categories (none selected = all)', 'multi', { source: 'categories' }), f('products', 'Applicable products', 'multi', { source: 'products' }), activeField],
  },
  banners: {
    path: 'banners', noun: 'Banner', title: 'Homepage banners', help: 'Changes appear on the storefront immediately. A banner shows only while it is active, inside its dates, and its campaign (if linked) is live.',
    filters: [{ name: 'placement', all: 'All placements', options: ['hero', 'promo', 'collection', 'announcement'] }, activeFilter],
    columns: [{ label: 'Banner', render: (r) => named(r.desktopImage, r.title, r.campaign?.name || r.subtitle) }, { label: 'Placement', key: 'placement' }, { label: 'Order', key: 'order' }, { label: 'Dates', render: (r) => `${r.startsAt ? day(r.startsAt) : 'Now'} to ${r.endsAt ? day(r.endsAt) : 'open'}` }, schedule('startsAt', 'endsAt')],
    fields: [f('title', 'Title', 'text', { required: true, full: true }), f('subtitle', 'Subtitle', 'text'), f('placement', 'Placement', 'select', { required: true, default: 'hero', options: [['hero', 'Hero slider'], ['promo', 'Promotional banner'], ['collection', 'Premium collection'], ['announcement', 'Announcement bar']] }), f('description', 'Description', 'textarea'), f('desktopImage', 'Desktop image', 'image'), f('mobileImage', 'Mobile image', 'image'), f('ctaText', 'Button text', 'text'), f('ctaUrl', 'Button destination', 'text', { hint: 'For example /category/electronics' }), f('campaign', 'Campaign', 'select', { source: 'campaigns', nullable: true }), f('order', 'Display order', 'number'), f('startsAt', 'Start date', 'datetime-local'), f('endsAt', 'Expiry date', 'datetime-local'), activeField],
  },
  campaigns: {
    path: 'campaigns', noun: 'Campaign', title: 'Festival campaigns', help: 'A live festival campaign gets its own homepage section, and turning it off hides its banners. A Flash Sale campaign with an end date and products shows a countdown. Campaigns showcase products; prices are set on each product or through coupons.',
    filters: [{ name: 'type', all: 'All types', options: CAMPAIGN_TYPES }, activeFilter],
    columns: [{ label: 'Campaign', render: (r) => <><b>{r.name}</b><p className="text-xs opacity-60">{r.tagline}</p></> }, { label: 'Type', render: (r) => CAMPAIGN_TYPES.find((t) => t[0] === r.type)?.[1] }, { label: 'Products', render: (r) => r.products.length }, { label: 'Ends', render: (r) => day(r.endsAt) }, schedule('startsAt', 'endsAt')],
    fields: [f('name', 'Name', 'text', { required: true }), f('type', 'Type', 'select', { required: true, options: CAMPAIGN_TYPES }), f('tagline', 'Tagline', 'text', { full: true }), f('startsAt', 'Starts', 'datetime-local'), f('endsAt', 'Ends', 'datetime-local'), f('products', 'Featured products', 'multi', { source: 'products' }), activeField],
  },
  users: {
    path: 'users', noun: 'Admin user', title: 'Admin users', search: false, help: 'Super admins can do everything. Managers cannot change store settings or admin users. Support can handle orders and reviews and view customers.',
    columns: [{ label: 'Name', key: 'name' }, { label: 'Email', key: 'email' }, { label: 'Role', render: (r) => <Badge>{r.role}</Badge> }, status],
    fields: [f('name', 'Name', 'text', { required: true }), f('email', 'Email', 'email', { required: true }), f('password', 'Password', 'password', { hint: 'When editing, leave empty to keep the current password' }), f('role', 'Role', 'select', { required: true, default: 'manager', options: [['superadmin', 'Super admin'], ['manager', 'Manager'], ['support', 'Support']] }), activeField],
  },
};
