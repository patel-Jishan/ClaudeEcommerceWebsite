import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { connectDb } from '../config/db.js';
import { env } from '../config/env.js';
import * as M from '../models/index.js';
import { slugify } from './helpers.js';
import { art, bannerArt } from './demoArt.js';

const CATS = [
  ['Electronics', 'headphones', ['Audio', 'Mobiles']], ['Fashion', 'bag', ['Bags']], ["Men's Clothing", 'tee', ['T-Shirts']], ["Women's Clothing", 'dress', ['Dresses']],
  ['Kids & Baby', 'blocks', ['Learning']], ['Home & Kitchen', 'pot', ['Cookware', 'Lighting']], ['Beauty & Personal Care', 'bottle', ['Skin Care']],
  ['Sports & Fitness', 'ball', ['Team Sports']], ['Footwear', 'shoe', ['Sneakers']], ['Watches & Accessories', 'watch', ['Watches']],
  ['Toys & Games', 'blocks', ['Building Sets']], ['Grocery', 'jar', ['Pantry']], ['Automotive Accessories', 'car', ['Car Care']],
];
// name, category index, subcategory, brand (fictional), price, discounted price, shape, flags, sizes, colors
const P = [
  ['Halo Wireless Headphones', 0, 'Audio', 'Sonora', 12999, 8999, 'headphones', 'ft', [], ['Graphite', 'Ultraviolet']],
  ['Pulse Studio Earphones', 0, 'Audio', 'Sonora', 4999, 3499, 'headphones', 't'],
  ['Nova 5G Smartphone', 0, 'Mobiles', 'Orbit', 32999, 28999, 'phone', 'f'],
  ['Orbit Lite Smartphone', 0, 'Mobiles', 'Orbit', 15999, 13499, 'phone', ''],
  ['Meridian Leather Tote', 1, 'Bags', 'Atelier Nine', 6499, 4999, 'bag', 'ft'],
  ['Transit Weekender Bag', 1, 'Bags', 'Atelier Nine', 5499, 0, 'bag', ''],
  ['Heavyweight Cotton Tee', 2, 'T-Shirts', 'Fold', 1299, 899, 'tee', 't', ['S', 'M', 'L', 'XL'], ['Charcoal', 'Stone']],
  ['Merino Everyday Tee', 2, 'T-Shirts', 'Fold', 2499, 1999, 'tee', '', ['M', 'L', 'XL'], ['Slate']],
  ['Bias-Cut Evening Dress', 3, 'Dresses', 'Maison Ira', 7999, 5599, 'dress', 'ft', ['XS', 'S', 'M', 'L'], ['Wine']],
  ['Linen Day Dress', 3, 'Dresses', 'Maison Ira', 3999, 2999, 'dress', '', ['S', 'M', 'L'], ['Sand']],
  ['Wooden Counting Blocks', 4, 'Learning', 'Little Grove', 1499, 1199, 'blocks', ''],
  ['Tri-Ply Steel Cookpot', 5, 'Cookware', 'Hearth', 4299, 3199, 'pot', 't'],
  ['Arc Ambient Table Lamp', 5, 'Lighting', 'Lumen House', 3599, 2499, 'lamp', 'ft'],
  ['Daily Renewal Face Serum', 6, 'Skin Care', 'Verd', 1199, 949, 'bottle', 't'],
  ['Mineral Sunscreen SPF 50', 6, 'Skin Care', 'Verd', 799, 0, 'bottle', ''],
  ['Match Grade Football', 7, 'Team Sports', 'Striker', 1999, 1499, 'ball', ''],
  ['Aero Knit Running Sneakers', 8, 'Sneakers', 'Kinetic', 6999, 4799, 'shoe', 'ft', ['7', '8', '9', '10'], ['Ultraviolet', 'Graphite']],
  ['Court Classic Sneakers', 8, 'Sneakers', 'Kinetic', 4499, 3599, 'shoe', '', ['7', '8', '9'], ['Stone']],
  ['Atlas Automatic Watch', 9, 'Watches', 'Tempo', 18999, 14999, 'watch', 'ft'],
  ['Field Quartz Watch', 9, 'Watches', 'Tempo', 5999, 4499, 'watch', ''],
  ['Magnetic Builder Set', 10, 'Building Sets', 'Little Grove', 2299, 1699, 'blocks', 't'],
  ['Cold-Pressed Groundnut Oil 1L', 11, 'Pantry', 'Farmstead', 449, 379, 'jar', ''],
  ['Wild Forest Honey 500g', 11, 'Pantry', 'Farmstead', 599, 499, 'jar', ''],
  ['Ceramic Car Care Kit', 12, 'Car Care', 'Roadcraft', 2199, 1599, 'car', ''],
];

// Invented customers and orders so charts and Best Sellers have something to show. Order numbers start with SAMPLE-.
export async function seedSampleSales() {
  const products = await M.Product.find({ stock: { $gt: 0 } });
  const hash = await bcrypt.hash(crypto.randomBytes(18).toString('hex'), 10); // nobody can sign in as a sample customer
  const day = 86400e3, now = Date.now();
  // Fixed pseudo-random sequence, so every run gives the same picture
  let x = 7;
  const rand = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
  const people = Array.from({ length: 14 }, (_, i) => ({ _id: new mongoose.Types.ObjectId(), name: `Sample Customer ${i + 1}`, email: `sample${i + 1}@example.com`, phone: '9000000000', password: hash, active: true, tokenVersion: 0, whatsappOptIn: false, marketingOptIn: false, createdAt: new Date(now - (330 - i * 23) * day), updatedAt: new Date(now) }));
  await M.User.collection.insertMany(people);
  const orders = [], sold = new Map();
  for (let i = 0; i < 90; i++) {
    // Weighted towards recent weeks so the daily chart is readable
    const age = i < 45 ? rand(30) : 30 + rand(300);
    const createdAt = new Date(now - age * day - rand(day / 2));
    const joined = people.filter((p) => p.createdAt < createdAt);
    const user = joined.length ? joined[rand(joined.length)] : people[0];
    const items = Array.from({ length: 1 + rand(2) }, () => products[rand(products.length)]).map((p) => ({ product: p._id, name: p.name, sku: p.sku, image: p.images[0], category: p.category, price: p.sellingPrice, qty: 1 + (rand(5) === 0 ? 1 : 0) }));
    const subtotal = items.reduce((a, l) => a + l.price * l.qty, 0), shipping = subtotal >= 1499 ? 0 : 99;
    const status = age > 7 ? (rand(10) === 0 ? 'Cancelled' : 'Delivered') : ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery'][rand(4)];
    if (status !== 'Cancelled') for (const l of items) sold.set(String(l.product), (sold.get(String(l.product)) || 0) + l.qty);
    orders.push({ number: `SAMPLE-${String(i + 1).padStart(4, '0')}`, user: user._id, items, address: { name: user.name, phone: user.phone, line1: 'Sample address', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
      amounts: { mrp: subtotal, subtotal, productDiscount: 0, couponDiscount: 0, shipping, total: subtotal + shipping }, paymentMethod: 'cod', paymentStatus: status === 'Delivered' ? 'paid' : 'pending', status,
      history: [{ status, note: 'Sample data', at: createdAt }], stockHeld: false, createdAt, updatedAt: createdAt });
  }
  await M.Order.collection.insertMany(orders);
  await M.Product.bulkWrite([...sold].map(([id, n]) => ({ updateOne: { filter: { _id: id }, update: { $set: { sold: n } } } })));
}

export async function seed({ adminEmail, adminPassword, sampleSales } = {}) {
  await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const cats = [], subs = {};
  for (const [i, [name, shape, children]] of CATS.entries()) {
    const c = await M.Category.create({ name, slug: slugify(name), order: i, image: art(`cat-${slugify(name)}`, shape, i), description: `Explore ${name.toLowerCase()}.` });
    cats.push(c);
    for (const [j, s] of children.entries()) subs[`${i}:${s}`] = await M.Subcategory.create({ category: c._id, name: s, slug: slugify(s), order: j });
  }
  const products = [];
  for (const [i, [name, ci, sub, brand, price, dp, shape, flags, sizes = [], colors = []]] of P.entries()) {
    const slug = slugify(name), sku = `VY-${String(i + 1).padStart(4, '0')}`;
    const variants = (sizes.length || colors.length) ? (sizes.length ? sizes : ['']).flatMap((size) => (colors.length ? colors : ['']).map((color) => ({ size, color, stock: 6, sku: slugify(`${sku} ${size} ${color}`).toUpperCase() }))) : [];
    products.push(await M.Product.create({
      name, slug, sku, brand, price, discountPrice: dp || undefined, category: cats[ci]._id, subcategory: subs[`${ci}:${sub}`]._id,
      description: `${name} by ${brand}. This is sample catalogue copy: replace it with the real product description in the admin panel.`,
      images: [0, 1, 2].map((v) => art(`${slug}-${v}`, shape, i, v)), variants, stock: i === 5 ? 3 : i === 14 ? 0 : 25,
      specifications: [{ key: 'Brand', value: brand }, { key: 'Type', value: sub }],
      featured: flags.includes('f'), trending: flags.includes('t'),
    }));
  }
  const day = 86400e3, now = Date.now(), at = (d) => new Date(now + d * day);
  const [flash, season] = await M.Campaign.create([
    { name: 'Flash Sale', type: 'flash-sale', tagline: 'Marked-down picks while the clock runs', products: [0, 12, 16, 18, 4, 8].map((i) => products[i]._id), startsAt: at(-1), endsAt: at(3) },
    { name: 'Christmas Sale', type: 'christmas', tagline: 'Gifts worth unwrapping', products: [4, 18, 12, 8].map((i) => products[i]._id), startsAt: at(-1), endsAt: at(27) },
  ]);
  const wide = (f, a, b, s) => bannerArt(f, a, b, s);
  await M.Banner.create([
    { placement: 'announcement', title: 'Free delivery on orders above ₹1,499', ctaUrl: '/products', ctaText: 'Shop now' },
    { placement: 'hero', order: 0, title: 'Objects with a point of view', subtitle: 'The winter edit', description: 'Considered electronics, fashion and home pieces, delivered across India.', ctaText: 'Shop the edit', ctaUrl: '/products?sort=newest' },
    { placement: 'hero', order: 1, title: 'Christmas, well wrapped', subtitle: 'Christmas Sale', description: 'Gifts picked for the people who notice details.', ctaText: 'See gifts', ctaUrl: '/products?sort=discount', campaign: season._id },
    { placement: 'promo', order: 0, title: 'Sound, without the noise', subtitle: 'Audio', ctaText: 'Shop audio', ctaUrl: '/category/electronics/audio', desktopImage: wide('promo-audio', '#17181c', '#5a3df0', ['headphones', 'phone']) },
    { placement: 'promo', order: 1, title: 'Move lighter', subtitle: 'Footwear', ctaText: 'Shop sneakers', ctaUrl: '/category/footwear', desktopImage: wide('promo-shoe', '#23262b', '#7d68ff', ['shoe', 'ball']) },
    { placement: 'collection', order: 0, title: 'The Atelier collection', description: 'Leather and travel pieces', ctaText: 'View collection', ctaUrl: '/products?brand=Atelier%20Nine', desktopImage: wide('col-atelier', '#2d2925', '#b7a58c', ['bag', 'watch']) },
    { placement: 'collection', order: 1, title: 'A warmer home', description: 'Lighting and cookware', ctaText: 'View collection', ctaUrl: '/category/home-and-kitchen', desktopImage: wide('col-home', '#14302d', '#4da398', ['lamp', 'pot']) },
  ]);
  await M.Coupon.create([
    { code: 'WELCOME10', type: 'percentage', value: 10, maxDiscount: 1000, minOrder: 999, perCustomerLimit: 1, startsAt: at(-1), expiresAt: at(90) },
    { code: 'FLAT500', type: 'fixed', value: 500, minOrder: 4999, perCustomerLimit: 3, expiresAt: at(30) },
  ]);
  await M.StoreSettings.create({ key: 'main' });
  const email = adminEmail || process.env.ADMIN_EMAIL || 'admin@example.com';
  const password = adminPassword || process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url') + '7a';
  await M.Admin.create({ name: 'Store Owner', email, password: await bcrypt.hash(password, 12), role: 'superadmin' });
  if (sampleSales) await seedSampleSales();
  return { email, password, flash };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (env.prod && !process.argv.includes('--force')) { console.error('Refusing to wipe a production database. Use --force only on a new, empty database.'); process.exit(1); }
  await connectDb();
  if ((await M.Product.countDocuments()) && !process.argv.includes('--force')) { console.error('This database already has products. Seeding erases everything; run again with --force to confirm.'); process.exit(1); }
  const r = await seed({ sampleSales: process.argv.includes('--sample-sales') });
  console.log(`Seeded demo data.\nAdmin sign-in: ${r.email} / ${r.password}\nStore this password now; it is not shown again.`);
  await mongoose.disconnect();
}
