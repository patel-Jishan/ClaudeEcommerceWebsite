import { api } from './api';
const load = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = resolve;
  s.onerror = () => { s.remove(); reject(new Error('Could not load the payment window. You can retry from your order.')); };
  document.body.appendChild(s);
});
// Resolves only after the server has verified the signature
export async function payOnline(order, p, storeName) {
  await load();
  return new Promise((resolve, reject) => {
    const rz = new window.Razorpay({
      key: p.key, order_id: p.razorpayOrderId, amount: p.amount, currency: 'INR', name: storeName, description: `Order ${order.number}`, prefill: p.prefill, theme: { color: '#4a2ee8' },
      handler: (resp) => api(`/orders/${order._id}/verify`, { method: 'POST', body: resp }).then(resolve).catch(() => reject(new Error('We could not verify the payment yet. Check the order status before paying again.'))),
      modal: { ondismiss: () => reject(new Error('Payment was not completed. You can retry from your order.')) },
    });
    rz.on('payment.failed', (r) => api(`/orders/${order._id}/payment-failed`, { method: 'POST', body: { reason: r.error?.description } }).catch(() => {}));
    rz.open();
  });
}
