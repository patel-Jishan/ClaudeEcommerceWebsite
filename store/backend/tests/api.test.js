import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

// Test-only secrets so signature checks can be exercised. No request reaches a real provider.
Object.assign(process.env, { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'keysecret', RAZORPAY_WEBHOOK_SECRET: 'whsecret', SHIPROCKET_WEBHOOK_TOKEN: 'shiptoken', BREVO_API_KEY: '', WHATSAPP_ACCESS_TOKEN: '', SHIPROCKET_EMAIL: '' });
const URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/vyra_test?replicaSet=rs0';
if (!/test/.test(URI)) throw new Error('TEST_MONGODB_URI must name a test database; tests erase it');

const { app } = await import('../app.js');
const { connectDb } = await import('../config/db.js');
const { seed } = await import('../utils/seed.js');
const M = await import('../models/index.js');
const { expireUnpaidOrders } = await import('../services/orders.js');
const mongoose = (await import('mongoose')).default;

// Stub only the Razorpay HTTP API
const realFetch = globalThis.fetch;
let rpCount = 0;
globalThis.fetch = (url, opts) => String(url).startsWith('https://api.razorpay.com')
  ? Promise.resolve(new Response(JSON.stringify(String(url).includes('refund') ? { id: 'rfnd_1', status: 'pending' } : { id: `order_test_${++rpCount}` }), { status: 200 }))
  : realFetch(url, opts);

let server, base, creds;
const sign = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('hex');
function client() {
  const jar = {};
  return async (method, path, body, headers = {}) => {
    const res = await realFetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'vyra', cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) });
    for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
}
const guest = client(), alice = client(), bob = client(), admin = client();
const product = (slug) => M.Product.findOne({ slug });
let aliceAddr, bobAddr;

before(async () => {
  await connectDb(URI);
  creds = await seed({ adminEmail: 'owner@test.in', adminPassword: 'Testpass123' });
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await new Promise((r) => setTimeout(r, 300)); await mongoose.disconnect(); });

async function signUp(c, email) {
  const r = await c('POST', '/api/auth/register', { name: 'Test User', email, phone: '9876543210', password: 'Password123' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const a = await c('POST', '/api/account/addresses', { name: 'Test User', phone: '9876543210', line1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' });
  assert.equal(a.status, 201);
  return a.data._id;
}
const fill = async (c, slug, qty = 1) => { const p = await product(slug); return c('POST', '/api/cart/items', { productId: String(p._id), variantId: p.variants[0] ? String(p.variants[0]._id) : null, qty }); };

test('authentication, CSRF header and route protection', async () => {
  aliceAddr = await signUp(alice, 'alice@test.in');
  bobAddr = await signUp(bob, 'bob@test.in');
  assert.equal((await guest('GET', '/api/cart')).status, 401);
  assert.equal((await alice('GET', '/api/admin/analytics')).status, 401);
  assert.equal((await alice('POST', '/api/cart/items', {}, { 'x-requested-with': '' })).status, 403);
  assert.equal((await guest('POST', '/api/auth/login', { email: 'alice@test.in', password: 'wrong' })).status, 401);
  assert.equal((await guest('POST', '/api/auth/login', { email: { $ne: null }, password: 'x' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/auth/login', { email: creds.email, password: creds.password })).status, 200);
});

test('catalog filters and search', async () => {
  const all = (await guest('GET', '/api/products?limit=48')).data;
  assert.equal(all.total, 24);
  const f = (await guest('GET', '/api/products?category=footwear&maxPrice=4000&inStock=1')).data;
  assert.deepEqual(f.items.map((p) => p.slug), ['court-classic-sneakers']);
  assert.equal((await guest('GET', '/api/products?search=(.*')).status, 200);
  assert.ok((await guest('GET', '/api/products/suggest?q=watch')).data.length >= 2);
  const home = (await guest('GET', '/api/store/home')).data;
  assert.ok(home.banners.length && home.flashSale && home.festivals.length);
});

test('banner schedule and campaign state control the storefront', async () => {
  const titles = async () => (await guest('GET', '/api/store/home')).data.banners.map((b) => b.title);
  const body = { title: 'Diwali Sale', placement: 'hero', startsAt: new Date(Date.now() + 86400e3).toISOString(), active: true };
  const made = await admin('POST', '/api/admin/banners', body);
  assert.equal(made.status, 201, JSON.stringify(made.data));
  assert.ok(!(await titles()).includes('Diwali Sale'), 'future banner hidden');
  await admin('PUT', `/api/admin/banners/${made.data._id}`, { ...body, startsAt: null });
  assert.ok((await titles()).includes('Diwali Sale'));
  await admin('PUT', `/api/admin/banners/${made.data._id}`, { ...body, startsAt: null, active: false });
  assert.ok(!(await titles()).includes('Diwali Sale'));
  const xmas = await M.Campaign.findOne({ type: 'christmas' });
  await M.Campaign.updateOne({ _id: xmas._id }, { active: false });
  assert.ok(!(await titles()).includes('Christmas, well wrapped'));
  assert.equal((await admin('POST', '/api/admin/banners', { ...body, ctaUrl: 'javascript:alert(1)' })).status, 400);
});

test('admin product CRUD; stock changes only through inventory', async () => {
  const cat = await M.Category.findOne({ slug: 'electronics' });
  const body = { name: 'Test Speaker', description: 'Speaker', category: String(cat._id), sku: 'TST-1', price: 2000, discountPrice: 1500, stock: 4, images: [], variants: [], specifications: [] };
  const made = await admin('POST', '/api/admin/products', body);
  assert.equal(made.status, 201, JSON.stringify(made.data));
  assert.equal(made.data.discountPercent, 25);
  assert.equal((await admin('POST', '/api/admin/products', body)).status, 409);
  const upd = await admin('PUT', `/api/admin/products/${made.data._id}`, { ...body, stock: 999, price: 3000 });
  assert.equal(upd.data.stock, 4);
  assert.equal((await admin('POST', `/api/admin/inventory/${made.data._id}/adjust`, { change: -9, reason: 'x' })).status, 400);
  assert.equal((await admin('POST', `/api/admin/inventory/${made.data._id}/adjust`, { change: 6, reason: 'Restock' })).data.stock, 10);
  assert.equal((await admin('DELETE', `/api/admin/categories/${cat._id}`)).status, 409);
  assert.equal((await admin('DELETE', `/api/admin/products/${made.data._id}`)).status, 200);
});

test('COD order: server-side totals, coupon limit, stock restored on cancel', async () => {
  const start = (await product('atlas-automatic-watch')).stock;
  await fill(alice, 'atlas-automatic-watch');
  const c = await alice('POST', '/api/cart/coupon', { code: 'welcome10' });
  assert.deepEqual([c.data.amounts.subtotal, c.data.amounts.couponDiscount, c.data.amounts.shipping, c.data.amounts.total], [14999, 1000, 0, 13999]);
  const o = await alice('POST', '/api/orders', { addressId: aliceAddr, paymentMethod: 'cod', total: 1 });
  assert.equal(o.status, 201, JSON.stringify(o.data));
  assert.equal(o.data.order.amounts.total, 13999);
  assert.equal((await product('atlas-automatic-watch')).stock, start - 1);
  assert.equal((await alice('GET', '/api/cart')).data.items.length, 0);
  await fill(alice, 'atlas-automatic-watch');
  assert.equal((await alice('POST', '/api/cart/coupon', { code: 'WELCOME10' })).status, 400);
  assert.equal((await bob('GET', `/api/orders/${o.data.order._id}`)).status, 404, 'no cross-customer access');
  const x = await alice('POST', `/api/orders/${o.data.order._id}/cancel`);
  assert.equal(x.data.status, 'Cancelled');
  assert.equal((await alice('POST', `/api/orders/${o.data.order._id}/cancel`)).status, 400);
  assert.equal((await product('atlas-automatic-watch')).stock, start);
  assert.equal((await M.Coupon.findOne({ code: 'WELCOME10' })).usedCount, 0);
  const cart = (await alice('GET', '/api/cart')).data;
  await alice('DELETE', `/api/cart/items/${cart.items[0].id}`);
});

test('two buyers cannot both take the last unit', async () => {
  const p = await product('field-quartz-watch');
  await M.Product.updateOne({ _id: p._id }, { stock: 1 });
  await fill(alice, p.slug); await fill(bob, p.slug);
  const res = await Promise.all([alice('POST', '/api/orders', { addressId: aliceAddr, paymentMethod: 'cod' }), bob('POST', '/api/orders', { addressId: bobAddr, paymentMethod: 'cod' })]);
  assert.deepEqual(res.map((r) => r.status).sort(), [201, 409], JSON.stringify(res.map((r) => r.data)));
  assert.equal((await product(p.slug)).stock, 0);
  for (const c of [alice, bob]) for (const i of (await c('GET', '/api/cart')).data.items) await c('DELETE', `/api/cart/items/${i.id}`);
});

test('Razorpay: signature check, webhook, idempotency and refund', async () => {
  await fill(alice, 'arc-ambient-table-lamp');
  const o = await alice('POST', '/api/orders', { addressId: aliceAddr, paymentMethod: 'razorpay' });
  assert.equal(o.status, 201, JSON.stringify(o.data));
  const { order, payment } = o.data, rid = payment.razorpayOrderId;
  assert.equal(order.status, 'Pending');
  const bad = { razorpay_order_id: rid, razorpay_payment_id: 'pay_1', razorpay_signature: 'forged' };
  assert.equal((await alice('POST', `/api/orders/${order._id}/verify`, bad)).status, 400);
  assert.equal((await M.Order.findById(order._id)).paymentStatus, 'pending');
  const good = { ...bad, razorpay_signature: sign(`${rid}|pay_1`, 'keysecret') };
  assert.equal((await alice('POST', `/api/orders/${order._id}/verify`, good)).data.order.status, 'Confirmed');
  const hook = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: rid, amount: payment.amount } } } });
  assert.equal((await guest('POST', '/api/webhooks/razorpay', hook, { 'x-razorpay-signature': 'nope' })).status, 401);
  assert.equal((await guest('POST', '/api/webhooks/razorpay', hook, { 'x-razorpay-signature': sign(hook, 'whsecret') })).status, 200);
  assert.equal((await M.Order.findById(order._id)).history.filter((h) => h.status === 'Confirmed').length, 1);
  assert.equal((await admin('POST', `/api/admin/orders/${order._id}/refund`, {})).status, 400, 'must cancel first');
  await admin('PUT', `/api/admin/orders/${order._id}/status`, { status: 'Cancelled' });
  const rf = await admin('POST', `/api/admin/orders/${order._id}/refund`, {});
  assert.equal(rf.data.status, 'Refund Initiated', JSON.stringify(rf.data));
  assert.equal((await admin('POST', `/api/admin/orders/${order._id}/refund`, {})).status, 400);
  const failed = JSON.stringify({ event: 'refund.failed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: payment.amount } } } });
  for (let i = 0; i < 2; i++) await guest('POST', '/api/webhooks/razorpay', failed, { 'x-razorpay-signature': sign(failed, 'whsecret') });
  const reopened = await M.Order.findById(order._id);
  assert.equal(reopened.status, 'Cancelled');
  assert.equal(reopened.paymentStatus, 'paid');
  assert.equal((await admin('POST', `/api/admin/orders/${order._id}/refund`, {})).data.status, 'Refund Initiated', 'a failed refund can be retried');
  const done = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_1', amount: payment.amount } } } });
  await guest('POST', '/api/webhooks/razorpay', done, { 'x-razorpay-signature': sign(done, 'whsecret') });
  assert.equal((await M.Order.findById(order._id)).status, 'Refunded');
});

test('unpaid order expires and a late payment is flagged for refund', async () => {
  const start = (await product('nova-5g-smartphone')).stock;
  await fill(bob, 'nova-5g-smartphone');
  const o = await bob('POST', '/api/orders', { addressId: bobAddr, paymentMethod: 'razorpay' });
  await M.Order.updateOne({ _id: o.data.order._id }, { expiresAt: new Date(0) });
  assert.equal(await expireUnpaidOrders(), 1);
  assert.equal((await product('nova-5g-smartphone')).stock, start);
  const rid = o.data.payment.razorpayOrderId;
  const r = await bob('POST', `/api/orders/${o.data.order._id}/verify`, { razorpay_order_id: rid, razorpay_payment_id: 'pay_late', razorpay_signature: sign(`${rid}|pay_late`, 'keysecret') });
  assert.deepEqual([r.data.order.status, r.data.order.paymentStatus], ['Cancelled', 'paid']);
});

test('order lifecycle, courier webhook, invoice, review moderation and analytics', async () => {
  for (const i of (await bob('GET', '/api/cart')).data.items) await bob('DELETE', `/api/cart/items/${i.id}`);
  await fill(bob, 'heavyweight-cotton-tee', 2);
  const { order } = (await bob('POST', '/api/orders', { addressId: bobAddr, paymentMethod: 'cod' })).data;
  assert.equal((await admin('PUT', `/api/admin/orders/${order._id}/status`, { status: 'Delivered' })).status, 400);
  assert.equal((await admin('POST', `/api/admin/shipping/${order._id}/create`, {})).status, 503);
  await M.Order.updateOne({ _id: order._id }, { shipment: { awb: 'AWB1', shipmentId: '1', orderId: '1' } });
  const hook = (s) => guest('POST', '/api/webhooks/logistics', { awb: 'AWB1', current_status: s }, { 'x-api-key': 'shiptoken' });
  await hook('DELIVERED'); await hook('IN TRANSIT');
  const after = (await bob('GET', `/api/orders/${order._id}`)).data;
  assert.deepEqual([after.status, after.paymentStatus], ['Delivered', 'paid']);
  const inv = await admin('GET', `/api/admin/orders/${order._id}/invoice`);
  assert.match(inv.data, new RegExp(order.number));
  const p = await product('heavyweight-cotton-tee');
  assert.equal((await bob('POST', `/api/products/${p._id}/reviews`, { rating: 4, comment: 'Good' })).status, 201);
  assert.equal((await product(p.slug)).reviewCount, 0);
  const rv = await M.Review.findOne({ product: p._id });
  assert.ok(rv.verifiedPurchase);
  await admin('PUT', `/api/admin/reviews/${rv._id}`, { status: 'approved' });
  assert.equal((await product(p.slug)).rating, 4);
  const d = await admin('GET', '/api/admin/analytics');
  assert.equal(d.status, 200, JSON.stringify(d.data));
  assert.ok(d.data.cards.revenue >= order.amounts.total && d.data.daily.length && d.data.weekly.length && d.data.categorySales.length);
  const cu = (await admin('GET', '/api/admin/customers?search=bob')).data.items[0];
  assert.ok(cu.totalOrders >= 2 && cu.totalSpent > 0 && !cu.password);
});

test('every admin list endpoint responds; roles are enforced', async () => {
  for (const p of ['products', 'categories', 'subcategories', 'coupons', 'banners', 'campaigns', 'inventory', 'inventory/history', 'reviews', 'orders', 'payments', 'shipping', 'customers', 'notifications', 'notifications?log=1', 'settings', 'integrations', 'users', 'auth/me'])
    assert.equal((await admin('GET', `/api/admin/${p}`)).status, 200, p);
  await admin('POST', '/api/admin/users', { name: 'Sup', email: 'sup@test.in', password: 'Password123', role: 'support' });
  const sup = client();
  await sup('POST', '/api/admin/auth/login', { email: 'sup@test.in', password: 'Password123' });
  assert.equal((await sup('GET', '/api/admin/orders')).status, 200);
  assert.equal((await sup('GET', '/api/admin/customers')).status, 200);
  assert.equal((await sup('GET', '/api/admin/products')).status, 403);
  assert.equal((await sup('GET', '/api/admin/users')).status, 403);
  const me = await M.Admin.findOne({ email: creds.email });
  assert.equal((await admin('DELETE', `/api/admin/users/${me._id}`)).status, 409);
});

test('password change, reset and account deactivation revoke sessions', async () => {
  const other = client();
  await other('POST', '/api/auth/login', { email: 'alice@test.in', password: 'Password123' });
  assert.equal((await alice('PUT', '/api/account/password', { currentPassword: 'Password123', password: 'Newpass1234' })).status, 200);
  assert.equal((await other('GET', '/api/auth/me')).status, 401);
  const token = 'abc123';
  await M.User.updateOne({ email: 'alice@test.in' }, { resetTokenHash: crypto.createHash('sha256').update(token).digest('hex'), resetExpires: new Date(Date.now() + 60000) });
  assert.equal((await guest('POST', '/api/auth/reset-password', { token, password: 'Resetpass123' })).status, 200);
  assert.equal((await guest('POST', '/api/auth/reset-password', { token, password: 'Resetpass123' })).status, 400);
  const u = await M.User.findOne({ email: 'bob@test.in' });
  await admin('PUT', `/api/admin/customers/${u._id}/active`, { active: false });
  assert.equal((await bob('GET', '/api/auth/me')).status, 401);
});
