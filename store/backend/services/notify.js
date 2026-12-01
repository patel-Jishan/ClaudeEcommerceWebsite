import { Notification, User } from '../models/index.js';
import { env } from '../config/env.js';
import { sendEmail, layout } from './email.js';
import { sendTemplate } from './whatsapp.js';
import { toAdmins, toUser } from './realtime.js';
import { escapeHtml as h } from '../utils/helpers.js';

export async function notifyAdmins(type, title, message, link) {
  const n = await Notification.create({ audience: 'admin', type, title, message, link });
  toAdmins('notification', n);
}
const EVENTS = {
  placed: { title: 'Order confirmed', text: (o) => `We have confirmed order ${o.number} for ₹${o.amounts.total}.`, wa: 'order_confirmation', params: (o) => [o.number, o.amounts.total] },
  paid: { title: 'Payment received', text: (o) => `Your payment of ₹${o.amounts.total} for order ${o.number} was received.`, wa: 'payment_confirmation', params: (o) => [o.number, o.amounts.total] },
  shipped: { title: 'Order shipped', text: (o) => `Order ${o.number} has shipped.${o.shipment?.awb ? ` Tracking number: ${o.shipment.awb} (${o.shipment.courier || 'courier'}).` : ''}`, wa: 'order_shipped', params: (o) => [o.number] },
  tracking: { title: 'Tracking details', text: (o) => `Track order ${o.number} with ${o.shipment?.courier || 'the courier'}, AWB ${o.shipment?.awb}.`, wa: 'tracking_update', params: (o) => [o.number, o.shipment?.courier || 'Courier', o.shipment?.awb], noEmail: true },
  delivered: { title: 'Order delivered', text: (o) => `Order ${o.number} has been delivered.`, wa: 'order_delivered', params: (o) => [o.number] },
  cancelled: { title: 'Order cancelled', text: (o) => `Order ${o.number} has been cancelled.`, wa: 'order_cancelled', params: (o) => [o.number] },
  refund: { title: 'Refund update', text: (o) => `Refund for order ${o.number}: ${o.status}.`, wa: 'refund_update', params: (o) => [o.number, o.status] },
};
// Delivery problems are logged and never fail the order itself
export async function orderEvent(order, key) {
  try {
    const ev = EVENTS[key];
    const user = await User.findById(order.user);
    if (!ev || !user) return;
    const link = `/account/orders/${order._id}`;
    const message = ev.text(order);
    const base = { audience: 'user', user: user._id, type: key, title: ev.title, message, link };
    toUser(user._id, 'notification', await Notification.create(base));
    const record = async (channel, fn) => {
      let delivery;
      try { delivery = await fn(); } catch (e) { console.error(e.message); delivery = 'failed'; }
      await Notification.create({ ...base, channel, delivery });
    };
    if (!ev.noEmail) await record('email', () => sendEmail({ to: user.email, name: user.name, subject: `${ev.title}: ${order.number}`, html: layout(ev.title, `<p>Hi ${h(user.name)},</p><p>${h(message)}</p>`, { label: 'View order', url: env.clientUrl + link }) }));
    if (user.whatsappOptIn && user.phone) await record('whatsapp', () => sendTemplate(user.phone, ev.wa, ev.params(order)));
  } catch (e) { console.error('Notification error:', e.message); }
}
