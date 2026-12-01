import { env } from '../config/env.js';
import { AppError } from '../utils/helpers.js';
const BASE = 'https://apiv2.shiprocket.in/v1/external';
export const shiprocketConfigured = () => !!(env.shiprocket.email && env.shiprocket.password);
let cached = { token: null, until: 0 };
async function call(path, { method = 'GET', body, auth = true } = {}) {
  if (!shiprocketConfigured()) throw new AppError(503, 'Shiprocket is not set up yet. Add the Shiprocket variables on the server.');
  const headers = { 'content-type': 'application/json' };
  if (auth) {
    if (Date.now() > cached.until) {
      const r = await call('/auth/login', { method: 'POST', auth: false, body: { email: env.shiprocket.email, password: env.shiprocket.password } });
      cached = { token: r.token, until: Date.now() + 8 * 86400e3 };
    }
    headers.authorization = `Bearer ${cached.token}`;
  }
  const res = await fetch(BASE + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { if (res.status === 401) cached.until = 0; throw new AppError(502, `Shiprocket: ${data.message || res.status}`); }
  return data;
}
export const serviceability = (pincode, cod, weight = 0.5) => call(`/courier/serviceability/?${new URLSearchParams({ pickup_postcode: env.shiprocket.pickupPincode, delivery_postcode: pincode, cod: cod ? 1 : 0, weight })}`);
export function createShipment(order, email, parcel) {
  const [first, ...rest] = order.address.name.split(' ');
  return call('/orders/create/adhoc', { method: 'POST', body: {
    order_id: order.number, order_date: order.createdAt.toISOString().slice(0, 16).replace('T', ' '), pickup_location: env.shiprocket.pickupLocation,
    billing_customer_name: first, billing_last_name: rest.join(' '), billing_address: order.address.line1, billing_address_2: order.address.line2 || '',
    billing_city: order.address.city, billing_pincode: order.address.pincode, billing_state: order.address.state, billing_country: 'India', billing_email: email, billing_phone: order.address.phone,
    shipping_is_billing: true,
    order_items: order.items.map((i) => ({ name: i.name, sku: i.sku, units: i.qty, selling_price: i.price })),
    payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid', shipping_charges: order.amounts.shipping, total_discount: order.amounts.couponDiscount,
    sub_total: order.amounts.subtotal, ...parcel,
  } });
}
export const assignAwb = (shipmentId) => call('/courier/assign/awb', { method: 'POST', body: { shipment_id: shipmentId } });
export const generateLabel = (shipmentId) => call('/courier/generate/label', { method: 'POST', body: { shipment_id: [shipmentId] } });
export const trackAwb = (awb) => call(`/courier/track/awb/${encodeURIComponent(awb)}`);
export const cancelShipmentOrder = (orderId) => call('/orders/cancel', { method: 'POST', body: { ids: [Number(orderId)] } });
