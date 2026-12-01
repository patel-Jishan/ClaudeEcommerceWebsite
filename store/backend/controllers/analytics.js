import { Order, Product, User, Category, Notification } from '../models/index.js';

const TZ = 'Asia/Kolkata';
// Revenue counts money-earning orders: not awaiting payment, cancelled or refunded
const earning = { status: { $nin: ['Pending', 'Cancelled', 'Refund Initiated', 'Refunded'] } };
const series = (format, since) => Order.aggregate([
  { $match: { ...earning, createdAt: { $gte: since } } },
  { $group: { _id: { $dateToString: { format, date: '$createdAt', timezone: TZ } }, revenue: { $sum: '$amounts.total' }, orders: { $sum: 1 } } },
  { $sort: { _id: 1 } }, { $project: { _id: 0, label: '$_id', revenue: 1, orders: 1 } },
]);
export async function dashboard(req, res) {
  const ago = (days) => new Date(Date.now() - days * 86400e3);
  const lowExpr = { $expr: { $lte: ['$stock', '$lowStockThreshold'] } };
  const [revenue, totalOrders, totalProducts, totalCustomers, byStatus, lowCount, daily, weekly, monthly, yearly, categorySales, topProducts, growth, recentOrders, recentCustomers, lowStock, activity] = await Promise.all([
    Order.aggregate([{ $match: earning }, { $group: { _id: null, v: { $sum: '$amounts.total' } } }]),
    Order.countDocuments(), Product.countDocuments(), User.countDocuments(),
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Product.countDocuments(lowExpr),
    series('%Y-%m-%d', ago(30)), series('%G-W%V', ago(84)), series('%Y-%m', ago(365)), series('%Y', new Date(0)),
    Order.aggregate([{ $match: earning }, { $unwind: '$items' }, { $group: { _id: '$items.category', revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } } } }, { $sort: { revenue: -1 } }]),
    Order.aggregate([{ $match: earning }, { $unwind: '$items' }, { $group: { _id: '$items.product', name: { $first: '$items.name' }, units: { $sum: '$items.qty' }, revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } } } }, { $sort: { units: -1 } }, { $limit: 6 }]),
    User.aggregate([{ $match: { createdAt: { $gte: ago(365) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, customers: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Order.find().sort('-createdAt').limit(6).select('number address.name amounts.total status createdAt'),
    User.find().sort('-createdAt').limit(5).select('name email createdAt'),
    Product.find(lowExpr).sort('stock').limit(6).select('name sku stock'),
    Notification.find({ audience: 'admin' }).sort('-createdAt').limit(8),
  ]);
  const cats = await Category.find().select('name');
  const count = (s) => byStatus.find((x) => x._id === s)?.count || 0;
  res.json({
    cards: { revenue: revenue[0]?.v || 0, totalOrders, totalProducts, totalCustomers, pending: count('Pending'), delivered: count('Delivered'), cancelled: count('Cancelled'), lowStock: lowCount },
    daily, weekly, monthly, yearly, topProducts,
    categorySales: categorySales.map((c) => ({ name: cats.find((x) => String(x._id) === String(c._id))?.name || 'Removed category', revenue: c.revenue })),
    customerGrowth: growth.map((g) => ({ label: g._id, customers: g.customers })),
    orderStatus: byStatus.map((s) => ({ name: s._id, count: s.count })),
    recentOrders, recentCustomers, lowStock, activity,
  });
}
