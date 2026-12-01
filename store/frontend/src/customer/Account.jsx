import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { api, asset, qs } from '../services/api';
import { useApi, useTitle } from '../hooks';
import { useShop } from '../context/Shop';
import { useToast } from '../context/Toast';
import { Form, Spinner, ErrorBox, Empty, Pager } from '../components/ui';
import { inr, day, dateTime } from '../utils/format';
import { payOnline } from '../services/razorpay';

export const addressFields = [
  { name: 'name', label: 'Full name', auto: 'name' }, { name: 'phone', label: 'Mobile number', type: 'tel', auto: 'tel-national' },
  { name: 'line1', label: 'House, street, area', full: true, auto: 'address-line1' }, { name: 'line2', label: 'Landmark (optional)', full: true, required: false, auto: 'address-line2' },
  { name: 'city', label: 'City', auto: 'address-level2' }, { name: 'state', label: 'State', auto: 'address-level1' }, { name: 'pincode', label: 'Pincode', auto: 'postal-code' },
  { name: 'isDefault', label: 'Use as my default address', type: 'checkbox' },
];

export function AccountLayout() {
  const { user, logout } = useShop();
  return (
    <div className="wrap pt-10"><h1 className="display text-4xl sm:text-6xl">Hello, {user.name.split(' ')[0]}</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Account sections" className="flex gap-1 overflow-x-auto lg:flex-col">{[['/account', 'Overview'], ['/account/orders', 'My orders'], ['/account/addresses', 'Addresses'], ['/account/settings', 'Settings'], ['/wishlist', 'Wishlist']].map(([to, l]) => <NavLink key={to} to={to} end={to === '/account'} className={({ isActive }) => `shrink-0 px-4 py-2.5 text-sm font-medium ${isActive ? 'bg-ink text-white' : 'hover:bg-white'}`}>{l}</NavLink>)}<button onClick={logout} className="shrink-0 px-4 py-2.5 text-left text-sm font-medium text-red-700">Sign out</button></nav>
        <div className="min-w-0"><Outlet /></div>
      </div></div>
  );
}
function OrderList({ orders }) {
  return <ul className="space-y-3">{orders.map((o) => <li key={o._id}><Link to={`/account/orders/${o._id}`} className="flex flex-wrap items-center gap-4 bg-white p-4 hover:ring-1 hover:ring-volt"><img src={asset(o.items[0]?.image)} alt="" className="h-20 w-16 bg-mist object-cover" /><div className="flex-1"><p className="font-semibold">{o.number}</p><p className="text-sm text-stone">{day(o.createdAt)}, {o.items.length} item{o.items.length > 1 ? 's' : ''}</p></div><span className="text-sm font-semibold text-volt">{o.status}</span><span className="font-semibold">{inr(o.amounts.total)}</span></Link></li>)}</ul>;
}
export function Overview() {
  useTitle('My account');
  const { user } = useShop();
  const orders = useApi('/orders?limit=3', { live: ['order:updated'] });
  const notes = useApi('/account/notifications', { live: ['notification'] }).data;
  return <div className="space-y-10"><section className="bg-white p-6"><h2 className="font-display text-2xl font-semibold">{user.name}</h2><p className="text-stone">{user.email}<br />{user.phone}<br />Member since {day(user.createdAt)}</p></section>
    <section><h2 className="mb-3 font-display text-2xl font-semibold">Recent orders</h2>{!orders.data ? <Spinner className="py-8" /> : orders.data.items.length ? <OrderList orders={orders.data.items} /> : <p className="text-stone">No orders yet. <Link className="text-volt underline" to="/products">Start shopping</Link></p>}</section>
    {notes?.length > 0 && <section><h2 className="mb-3 font-display text-2xl font-semibold">Updates</h2><ul className="divide-y divide-black/10 bg-white px-4">{notes.slice(0, 8).map((n) => <li key={n._id} className="py-3 text-sm"><Link to={n.link || '#'}><b>{n.title}</b>. {n.message} <span className="text-stone">{dateTime(n.createdAt)}</span></Link></li>)}</ul></section>}</div>;
}
export function Orders() {
  useTitle('My orders');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useApi(`/orders${qs({ page, limit: 10 })}`, { live: ['order:updated'] });
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data) return <Spinner />;
  return data.items.length ? <><OrderList orders={data.items} /><Pager {...data} onChange={setPage} /></> : <Empty title="No orders yet"><Link className="btn-dark" to="/products">Start shopping</Link></Empty>;
}

function Tracking({ order }) {
  const steps = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
  const stopped = ['Cancelled', 'Refund Initiated', 'Refunded'].includes(order.status);
  const at = steps.indexOf(order.status);
  return (
    <section className="bg-white p-6" aria-label="Order tracking"><h2 className="font-display text-2xl font-semibold">Tracking</h2>
      {stopped ? <p className="mt-3">Current status: <b>{order.status}</b></p> : <ol className="mt-5 grid gap-4 sm:grid-cols-5">{steps.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-2 border-t-4 pt-3 text-sm max-sm:border-t-0 max-sm:pt-0 ${i <= at ? 'border-volt font-semibold' : 'border-mist text-stone'}`}>{i <= at && <Check size={15} />}{s}</li>)}</ol>}
      {order.shipment?.awb && <p className="mt-4 text-sm">Courier: <b>{order.shipment.courier || 'Assigned'}</b>. AWB: <b>{order.shipment.awb}</b>{order.shipment.trackingStatus && `. Latest courier update: ${order.shipment.trackingStatus}`}</p>}
      <ul className="mt-5 space-y-2 border-t border-black/10 pt-4 text-sm">{[...order.history].reverse().map((h, i) => <li key={i} className="flex gap-4"><span className="w-32 shrink-0 text-stone">{dateTime(h.at)}</span><span><b>{h.status}</b>{h.note && `. ${h.note}`}</span></li>)}</ul></section>
  );
}
export function OrderDetails({ trackingOnly }) {
  const { id } = useParams(), { state } = useLocation(), toast = useToast(), { settings, loadCart } = useShop();
  const { data: o, error, reload } = useApi(`/orders/${id}`, { live: ['order:updated'] });
  useTitle(o ? `Order ${o.number}` : 'Order');
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!o) return <Spinner />;
  const act = async (fn) => { try { await fn(); } catch (e) { toast(e.message, 'error'); } reload(); };
  return (
    <div className="space-y-6">
      {state?.placed && o.status === 'Confirmed' && <div role="status" className="bg-volt p-6 text-white"><h2 className="display text-3xl">Order confirmed</h2><p className="mt-2">We have your order {o.number}.</p></div>}
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="display text-3xl">{o.number}</h2><p className="text-stone">Placed {dateTime(o.createdAt)}. <b className="text-ink">{o.status}</b></p></div>
        <div className="flex flex-wrap gap-2">{!trackingOnly ? <Link className="btn-line !py-2" to={`/account/orders/${o._id}/tracking`}>Track order</Link> : <Link className="btn-line !py-2" to={`/account/orders/${o._id}`}>Order details</Link>}
          {o.status === 'Pending' && o.paymentMethod === 'razorpay' && <button className="btn-volt !py-2" onClick={() => act(async () => { const r = await api(`/orders/${o._id}/pay`, { method: 'POST' }); await payOnline(r.order, r.payment, settings?.storeName); await loadCart(); })}>Complete payment</button>}
          {['Pending', 'Confirmed', 'Processing'].includes(o.status) && <button className="btn !py-2 text-red-700 underline" onClick={() => window.confirm('Cancel this order?') && act(() => api(`/orders/${o._id}/cancel`, { method: 'POST' }))}>Cancel order</button>}</div></div>
      <Tracking order={o} />
      {!trackingOnly && <>
        <section className="bg-white p-6"><h2 className="font-display text-2xl font-semibold">Items</h2><ul className="divide-y divide-black/10">{o.items.map((i, k) => <li key={k} className="flex gap-4 py-4"><img src={asset(i.image)} alt="" className="h-20 w-16 bg-mist object-cover" /><div className="flex-1 text-sm"><p className="font-semibold">{i.name}</p><p className="text-stone">{[i.color, i.size].filter(Boolean).join(', ')} Qty {i.qty}</p></div><b className="text-sm">{inr(i.price * i.qty)}</b></li>)}</ul></section>
        <section className="grid gap-6 sm:grid-cols-2"><div className="bg-white p-6 text-sm"><h2 className="mb-2 font-display text-xl font-semibold">Delivery address</h2>{o.address.name}<br />{o.address.line1} {o.address.line2}<br />{o.address.city}, {o.address.state} {o.address.pincode}<br />{o.address.phone}</div>
          <div className="space-y-1 bg-white p-6 text-sm"><h2 className="mb-2 font-display text-xl font-semibold">Payment</h2><p>{o.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online'}: {o.paymentStatus.replace('_', ' ')}</p>{[['Subtotal', o.amounts.subtotal], ['Coupon', -o.amounts.couponDiscount], ['Delivery', o.amounts.shipping], ['Total', o.amounts.total]].map(([l, v]) => <p key={l} className="flex justify-between"><span>{l}</span><span>{v < 0 ? '−' : ''}{inr(Math.abs(v))}</span></p>)}</div></section></>}
    </div>
  );
}
export function Addresses() {
  useTitle('Addresses');
  const { data, reload } = useApi('/account/addresses');
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  if (!data) return <Spinner />;
  return <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2">{data.map((a) => <div key={a._id} className="bg-white p-5 text-sm"><b>{a.name}</b>{a.isDefault && <span className="ml-2 text-volt">Default</span>}<p>{a.line1} {a.line2}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p><div className="mt-3 flex gap-4"><button className="text-volt underline" onClick={() => setEdit(a)}>Edit</button><button className="text-red-700 underline" onClick={async () => { if (!window.confirm('Delete this address?')) return; try { await api(`/account/addresses/${a._id}`, { method: 'DELETE' }); reload(); } catch (e) { toast(e.message, 'error'); } }}>Delete</button></div></div>)}</div>
    {edit ? <div className="bg-white p-6"><h2 className="mb-4 font-display text-xl font-semibold">{edit._id ? 'Edit address' : 'New address'}</h2><Form key={edit._id || 'new'} fields={addressFields} initial={edit} submitLabel="Save address" onSubmit={async (body) => { await api(`/account/addresses${edit._id ? `/${edit._id}` : ''}`, { method: edit._id ? 'PUT' : 'POST', body }); setEdit(null); reload(); toast('Address saved'); }}><button type="button" className="text-sm underline" onClick={() => setEdit(null)}>Cancel</button></Form></div> : <button className="btn-dark" onClick={() => setEdit({})}>Add address</button>}</div>;
}
export function Settings() {
  useTitle('Account settings');
  const { user, setUser } = useShop(), toast = useToast();
  return <div className="space-y-6"><section className="bg-white p-6"><h2 className="mb-4 font-display text-2xl font-semibold">Profile and preferences</h2><Form fields={[{ name: 'name', label: 'Full name' }, { name: 'phone', label: 'Mobile number' }, { name: 'whatsappOptIn', type: 'checkbox', label: 'Send me order updates on WhatsApp' }, { name: 'marketingOptIn', type: 'checkbox', label: 'Email me offers and new arrivals' }]} initial={user} submitLabel="Save changes" onSubmit={async (body) => { setUser((await api('/account/profile', { method: 'PUT', body })).user); toast('Changes saved'); }} /></section>
    <section className="bg-white p-6"><h2 className="mb-4 font-display text-2xl font-semibold">Change password</h2><Form reset fields={[{ name: 'currentPassword', label: 'Current password', type: 'password', auto: 'current-password' }, { name: 'password', label: 'New password', type: 'password', auto: 'new-password' }]} submitLabel="Change password" onSubmit={async (body) => toast((await api('/account/password', { method: 'PUT', body })).message)} /></section></div>;
}
