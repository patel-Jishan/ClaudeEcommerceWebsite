import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApi } from '../hooks';
import { API, api, qs } from '../services/api';
import { Overlay, Pager, Spinner, ErrorBox } from '../components/ui';
import { inr, dateTime } from '../utils/format';
import { Panel, Title, Table, Badge, SearchInput, Select, LinkButton, useAction, send, useAdmin, allows } from './kit';

const STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Refund Initiated', 'Refunded'];
const dialog = 'dark:!bg-[#1c1d22] dark:!text-white';

export function ShipmentActions({ order, onDone }) {
  const [run, busy] = useAction(onDone);
  const [tracking, setTracking] = useState(null);
  const [parcel, setParcel] = useState({ length: 20, breadth: 15, height: 10, weight: 0.5 });
  const s = order.shipment || {};
  const open = ['Confirmed', 'Processing'].includes(order.status);
  const post = (a, msg, body) => run(() => send(`/shipping/${order._id}/${a}`, 'POST', body), msg);
  return (
    <div className="space-y-2 text-sm">
      {s.shipmentId && <p>Shipment {s.shipmentId}. AWB {s.awb || 'not assigned'}{s.courier && ` (${s.courier})`}</p>}
      {!s.shipmentId && open && <div className="flex flex-wrap items-end gap-2">{[['length', 'Length cm'], ['breadth', 'Breadth cm'], ['height', 'Height cm'], ['weight', 'Weight kg']].map(([k, l]) => <label key={k} className="text-xs">{l}<input className="field !w-24" type="number" min="0.1" step="0.1" value={parcel[k]} onChange={(e) => setParcel({ ...parcel, [k]: e.target.value })} /></label>)}<button className="btn-volt !py-2" disabled={busy} onClick={() => post('create', 'Shipment created', parcel)}>Create shipment</button></div>}
      {!s.shipmentId && !open && <p className="opacity-60">No shipment for this order.</p>}
      {s.shipmentId && <div className="flex flex-wrap gap-2">
        {!s.awb && <button className="btn-volt !py-2" disabled={busy} onClick={() => post('awb', 'AWB generated')}>Assign courier and AWB</button>}
        {s.awb && <button className="btn-line !py-2" disabled={busy} onClick={() => post('label', 'Label ready')}>Generate label</button>}
        {s.labelUrl && <a className="btn-line !py-2" href={s.labelUrl} target="_blank" rel="noreferrer">Download label</a>}
        {s.awb && <button className="btn-line !py-2" disabled={busy} onClick={() => run(async () => setTracking(await send(`/shipping/${order._id}/track`, 'GET')))}>Track</button>}
        {open && <button className="btn !py-2 text-red-700 underline dark:text-red-400" disabled={busy} onClick={() => window.confirm('Cancel this shipment?') && post('cancel', 'Shipment cancelled')}>Cancel shipment</button>}
      </div>}
      {tracking && <ul className="max-h-48 overflow-y-auto border-t border-black/10 pt-2">{(tracking.tracking_data?.shipment_track_activities || []).map((a, i) => <li key={i}>{a.date}: {a.activity} ({a.location})</li>)}{!tracking.tracking_data?.shipment_track_activities?.length && <li>No tracking scans yet.</li>}</ul>}
    </div>
  );
}

// Fetched with the session cookie, then printed in a sandboxed frame
function printInvoice(id) {
  return fetch(`${API}/api/admin/orders/${id}/invoice`, { credentials: 'include' }).then(async (r) => {
    if (!r.ok) throw new Error('Could not generate the invoice');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
    frame.srcdoc = await r.text();
    frame.onload = () => { frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); };
    document.body.appendChild(frame);
  });
}

export function OrderDrawer({ id, onClose, onChanged }) {
  const { admin } = useAdmin();
  const { data, error, reload } = useApi(`/admin/orders/${id}`, { live: ['order:updated'] });
  const [run, busy] = useAction(() => { reload(); onChanged?.(); });
  const [next, setNext] = useState(''), [reference, setReference] = useState('');
  const o = data?.order;
  const refundable = o && o.paymentStatus === 'paid' && ['Cancelled', 'Delivered'].includes(o.status);
  const H = ({ children }) => <h3 className="mt-6 mb-2 border-t border-black/10 pt-4 font-semibold dark:border-white/10">{children}</h3>;
  return (
    <Overlay open onClose={onClose} title={o ? o.number : 'Order'} className={dialog}>
      {error ? <ErrorBox error={error} /> : !o ? <Spinner /> : <div className="text-sm">
        <div className="flex flex-wrap items-center gap-3"><Badge>{o.status}</Badge><Badge>{o.paymentStatus}</Badge><span className="opacity-60">{dateTime(o.createdAt)}</span><button className="btn-line ml-auto !py-1.5" onClick={() => run(() => printInvoice(o._id))}>Print invoice</button></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2"><p><b>Customer</b><br />{o.user?.name}<br />{o.user?.email}<br />{o.user?.phone}</p><p><b>Ship to</b><br />{o.address.name}, {o.address.phone}<br />{o.address.line1} {o.address.line2}<br />{o.address.city}, {o.address.state} {o.address.pincode}</p></div>
        <H>Items</H><ul>{o.items.map((i, k) => <li key={k} className="flex justify-between gap-3 py-1"><span>{i.qty} × {i.name} {[i.color, i.size].filter(Boolean).join(' / ')} <span className="opacity-60">{i.sku}</span></span><span>{inr(i.price * i.qty)}</span></li>)}</ul>
        <p className="mt-2 text-right">Subtotal {inr(o.amounts.subtotal)}. Coupon −{inr(o.amounts.couponDiscount)}. Delivery {inr(o.amounts.shipping)}.<br /><b className="text-lg">Total {inr(o.amounts.total)}</b></p>
        <H>Update status</H>
        {data.nextStatuses.length ? <div className="flex gap-2"><Select all="Choose new status" options={data.nextStatuses} value={next} onChange={setNext} /><button className="btn-volt !py-2" disabled={!next || busy} onClick={() => (next !== 'Cancelled' || window.confirm('Cancel this order and restore stock?')) && run(() => send(`/orders/${o._id}/status`, 'PUT', { status: next }), 'Order updated').then((ok) => ok && setNext(''))}>Update</button></div> : <p className="opacity-60">No further status changes are available.</p>}
        {allows(admin, 'payments') && refundable && <><H>Refund {inr(o.amounts.total)}</H><div className="flex flex-wrap gap-2">{o.paymentMethod === 'cod' && <input className="field !w-64" placeholder="Bank or UPI transfer reference" aria-label="Transfer reference" value={reference} onChange={(e) => setReference(e.target.value)} />}<button className="btn-dark !py-2" disabled={busy} onClick={() => window.confirm(o.paymentMethod === 'cod' ? 'Record this refund as paid?' : 'Send a full refund through Razorpay?') && run(() => send(`/orders/${o._id}/refund`, 'POST', { reference }), 'Refund recorded')}>{o.paymentMethod === 'cod' ? 'Record refund' : 'Refund through Razorpay'}</button></div></>}
        {allows(admin, 'shipping') && <><H>Shipping</H><ShipmentActions order={o} onDone={reload} /></>}
        <H>Payment records</H>{data.payments.length ? data.payments.map((p) => <p key={p._id}>{p.provider}: {inr(p.amount)} <Badge>{p.status}</Badge><br /><span className="opacity-60">{p.providerOrderId} {p.providerPaymentId} {p.refundId} {p.error}</span></p>) : <p>{o.paymentMethod === 'cod' ? 'Cash on Delivery' : 'No payment attempt recorded.'}</p>}
        <H>History</H><ul>{[...o.history].reverse().map((h, i) => <li key={i}>{dateTime(h.at)}: <b>{h.status}</b> {h.note}</li>)}</ul>
      </div>}
    </Overlay>
  );
}

export default function Orders({ shipping }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || ''), [status, setStatus] = useState(''), [payment, setPayment] = useState(''), [page, setPage] = useState(1);
  const { data, error, reload } = useApi(`/admin/${shipping ? 'shipping' : 'orders'}${qs({ search, status, paymentStatus: payment, page, limit: 15 })}`, { live: ['order:new', 'order:updated'] });
  const openId = params.get('open');
  const open = (id) => setParams(id ? { open: id } : {});
  return (
    <>
      <Title>{shipping ? 'Shipping' : 'Orders'}</Title>
      <Panel>
        {!shipping && <div className="mb-3 flex flex-wrap gap-2"><SearchInput placeholder="Order, name, phone or AWB" value={search} onChange={(v) => { setSearch(v); setPage(1); }} /><Select all="All statuses" options={STATUSES} value={status} onChange={(v) => { setStatus(v); setPage(1); }} /><Select all="Any payment" options={['pending', 'paid', 'refund_pending', 'refunded']} value={payment} onChange={(v) => { setPayment(v); setPage(1); }} /></div>}
        {error ? <ErrorBox error={error} retry={reload} /> : !data ? <Spinner /> : <><Table rows={data.items} empty="No orders match." columns={[
          { label: 'Order', render: (o) => <><b>{o.number}</b><p className="text-xs opacity-60">{dateTime(o.createdAt)}</p></> },
          { label: 'Customer', render: (o) => <>{o.address.name}<p className="text-xs opacity-60">{o.address.city} {o.address.pincode}</p></> },
          ...(shipping ? [{ label: 'AWB', render: (o) => o.shipment?.awb || '—' }, { label: 'Courier', render: (o) => o.shipment?.courier || '—' }] : [{ label: 'Total', render: (o) => inr(o.amounts.total) }, { label: 'Payment', render: (o) => <>{o.paymentMethod.toUpperCase()} <Badge>{o.paymentStatus}</Badge></> }]),
          { label: 'Status', render: (o) => <Badge>{o.status}</Badge> }, { label: '', render: (o) => <LinkButton onClick={() => open(o._id)}>{shipping ? 'Manage' : 'View'}</LinkButton> }]} /><Pager {...data} onChange={setPage} /></>}
      </Panel>
      {openId && <OrderDrawer id={openId} onClose={() => open(null)} onChanged={reload} />}
    </>
  );
}
