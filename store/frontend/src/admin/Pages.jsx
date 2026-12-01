import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApi } from '../hooks';
import { api, qs } from '../services/api';
import { Overlay, Pager, Spinner, ErrorBox, Stars, Form } from '../components/ui';
import { inr, day, dateTime } from '../utils/format';
import { useToast } from '../context/Toast';
import { Panel, Title, Table, Badge, SearchInput, Select, LinkButton, OpenLink, useAction, send, useAdmin } from './kit';

const dialog = 'dark:!bg-[#1c1d22] dark:!text-white';
function useList(path, params, live) {
  const [page, setPage] = useState(1);
  const r = useApi(`/admin/${path}${qs({ ...params, page, limit: 15 })}`, { live });
  return { ...r, setPage };
}
const Body = ({ list, children }) => (list.error ? <ErrorBox error={list.error} retry={list.reload} /> : !list.data ? <Spinner /> : <>{children(list.data.items)}<Pager {...list.data} onChange={list.setPage} /></>);

function CustomerProfile({ id, onClose }) {
  const { data } = useApi(`/admin/customers/${id}`);
  return <Overlay open onClose={onClose} title={data?.user.name || 'Customer'} className={dialog}>{!data ? <Spinner /> : <div className="space-y-4 text-sm"><p>{data.user.email}<br />{data.user.phone}<br />Registered {day(data.user.createdAt)}<br />{data.orders.length} orders. Total spending {inr(data.totalSpent)}</p>
    <h3 className="font-semibold">Addresses</h3>{data.addresses.map((a) => <p key={a._id}>{a.line1}, {a.city}, {a.state} {a.pincode}</p>)}{!data.addresses.length && <p className="opacity-60">None saved.</p>}
    <h3 className="font-semibold">Order history</h3><Table rows={data.orders} columns={[{ label: 'Order', render: (o) => <OpenLink to={`/admin/orders?open=${o._id}`}>{o.number}</OpenLink> }, { label: 'Date', render: (o) => day(o.createdAt) }, { label: 'Total', render: (o) => inr(o.amounts.total) }, { label: 'Status', render: (o) => <Badge>{o.status}</Badge> }]} /></div>}</Overlay>;
}
export function Customers() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || ''), [open, setOpen] = useState(null);
  const list = useList('customers', { search });
  const [run] = useAction(list.reload);
  const { admin } = useAdmin();
  const canEdit = admin.permissions.includes('*') || admin.permissions.includes('customers');
  return <><Title>Customers</Title><Panel><div className="mb-3"><SearchInput placeholder="Name, email or phone" value={search} onChange={(v) => { setSearch(v); list.setPage(1); }} /></div>
    <Body list={list}>{(rows) => <Table rows={rows} columns={[{ label: 'Customer', render: (u) => <><b>{u.name}</b><p className="text-xs opacity-60">{u.email}</p></> }, { label: 'Phone', key: 'phone' }, { label: 'Registered', render: (u) => day(u.createdAt) }, { label: 'Orders', key: 'totalOrders' }, { label: 'Spent', render: (u) => inr(u.totalSpent) }, { label: 'Status', render: (u) => <Badge>{u.active ? 'Active' : 'Inactive'}</Badge> },
      { label: '', render: (u) => <span className="whitespace-nowrap"><LinkButton onClick={() => setOpen(u._id)}>Profile</LinkButton>{canEdit && <LinkButton danger={u.active} onClick={() => window.confirm(`${u.active ? 'Deactivate' : 'Activate'} ${u.name}?`) && run(() => send(`/customers/${u._id}/active`, 'PUT', { active: !u.active }), 'Account updated')}>{u.active ? 'Deactivate' : 'Activate'}</LinkButton>}</span> }]} />}</Body></Panel>
    {open && <CustomerProfile id={open} onClose={() => setOpen(null)} />}</>;
}

function Adjust({ product, onClose, onSaved }) {
  const [run, busy] = useAction(onSaved);
  const [variantId, setVariant] = useState(''), [change, setChange] = useState(''), [reason, setReason] = useState('');
  return <Overlay open onClose={onClose} title={`Adjust stock: ${product.name}`} className={dialog}><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => send(`/inventory/${product._id}/adjust`, 'POST', { variantId: variantId || null, change: Number(change), reason }), 'Stock updated')) onClose(); }}>
    {product.variants.length > 0 && <label className="block"><span className="label">Variant</span><select required className="field" value={variantId} onChange={(e) => setVariant(e.target.value)}><option value="">Choose…</option>{product.variants.map((v) => <option key={v._id} value={v._id}>{[v.color, v.size].filter(Boolean).join(' / ')} ({v.sku}): {v.stock} in stock</option>)}</select></label>}
    <label className="block"><span className="label">Change (use a minus sign to remove units)</span><input className="field" type="number" required value={change} onChange={(e) => setChange(e.target.value)} /></label>
    <label className="block"><span className="label">Reason</span><input className="field" required placeholder="Restock, damaged, stock count" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
    <button className="btn-volt" disabled={busy}>Save adjustment</button></form></Overlay>;
}
export function Inventory() {
  const [tab, setTab] = useState('stock'), [search, setSearch] = useState(''), [level, setLevel] = useState(''), [item, setItem] = useState(null);
  const stock = useList('inventory', { search, level }, ['catalog:changed']);
  const history = useList('inventory/history', {}, ['catalog:changed']);
  return <><Title action={<div className="flex gap-2">{[['stock', 'Stock levels'], ['history', 'History']].map(([k, l]) => <button key={k} aria-pressed={tab === k} className={tab === k ? 'btn-volt !py-2' : 'btn-line !py-2'} onClick={() => setTab(k)}>{l}</button>)}</div>}>Inventory</Title>
    <Panel>{tab === 'stock' ? <><div className="mb-3 flex gap-2"><SearchInput placeholder="Product or SKU" value={search} onChange={(v) => { setSearch(v); stock.setPage(1); }} /><Select all="All stock levels" options={[['low', 'Low stock'], ['out', 'Out of stock']]} value={level} onChange={(v) => { setLevel(v); stock.setPage(1); }} /></div>
      <Body list={stock}>{(rows) => <Table rows={rows} columns={[{ label: 'Product', key: 'name' }, { label: 'SKU', render: (p) => <>{p.sku}{p.variants.length > 0 && <p className="text-xs opacity-60">{p.variants.map((v) => `${v.sku}: ${v.stock}`).join(', ')}</p>}</> }, { label: 'Stock', key: 'stock' }, { label: 'Level', render: (p) => <Badge>{!p.stock ? 'Out' : p.stock <= p.lowStockThreshold ? 'Low' : 'Healthy'}</Badge> }, { label: '', render: (p) => <LinkButton onClick={() => setItem(p)}>Adjust</LinkButton> }]} />}</Body></>
      : <Body list={history}>{(rows) => <Table rows={rows} columns={[{ label: 'When', render: (h) => dateTime(h.createdAt) }, { label: 'Product', render: (h) => h.product?.name || 'Deleted product' }, { label: 'SKU', key: 'sku' }, { label: 'Change', render: (h) => (h.change > 0 ? `+${h.change}` : h.change) }, { label: 'Stock after', key: 'stockAfter' }, { label: 'Reason', key: 'reason' }, { label: 'By', render: (h) => h.admin?.name || h.order?.number || 'System' }]} />}</Body>}</Panel>
    {item && <Adjust product={item} onClose={() => setItem(null)} onSaved={() => { stock.reload(); history.reload(); }} />}</>;
}

export function Reviews() {
  const [status, setStatus] = useState(''), [product, setProduct] = useState('');
  const list = useList('reviews', { status, product });
  const products = useApi('/admin/products?limit=100').data?.items || [];
  const [run] = useAction(list.reload);
  const set = (r, s) => run(() => send(`/reviews/${r._id}`, 'PUT', { status: s }), `Review ${s}`);
  // Support staff cannot read the product list, so the filter appears only when it loads
  return <><Title>Reviews</Title><Panel><div className="mb-3 flex flex-wrap gap-2"><Select all="All statuses" options={['pending', 'approved', 'rejected']} value={status} onChange={(v) => { setStatus(v); list.setPage(1); }} />{products.length > 0 && <Select all="All products" options={products.map((p) => [p._id, p.name])} value={product} onChange={(v) => { setProduct(v); list.setPage(1); }} />}</div>
    <Body list={list}>{(rows) => <Table rows={rows} columns={[{ label: 'Product', render: (r) => r.product?.name || 'Deleted' }, { label: 'Rating', render: (r) => <Stars value={r.rating} /> }, { label: 'Review', render: (r) => <div className="max-w-sm"><b>{r.title}</b><p>{r.comment}</p><p className="text-xs opacity-60">{r.user?.name}{r.verifiedPurchase && ', verified purchase'}</p></div> }, { label: 'Status', render: (r) => <Badge>{r.status}</Badge> }, { label: '', render: (r) => <span className="whitespace-nowrap">{r.status !== 'approved' && <LinkButton onClick={() => set(r, 'approved')}>Approve</LinkButton>}{r.status !== 'rejected' && <LinkButton onClick={() => set(r, 'rejected')}>Reject</LinkButton>}<LinkButton danger onClick={() => window.confirm('Delete this review?') && run(() => send(`/reviews/${r._id}`, 'DELETE'), 'Review deleted')}>Delete</LinkButton></span> }]} />}</Body></Panel></>;
}

export function Payments() {
  const [status, setStatus] = useState('');
  const list = useList('payments', { status }, ['order:updated']);
  return <><Title>Payments</Title><p className="mb-4 text-sm opacity-60">Online payment history. Cash on Delivery orders are listed under Orders. Refunds are issued from the order view.</p><Panel><div className="mb-3"><Select all="All statuses" options={['created', 'paid', 'failed', 'refund_pending', 'refunded']} value={status} onChange={(v) => { setStatus(v); list.setPage(1); }} /></div>
    <Body list={list}>{(rows) => <Table rows={rows} empty="No online payments yet." columns={[{ label: 'Date', render: (p) => dateTime(p.createdAt) }, { label: 'Order', render: (p) => p.order && <OpenLink to={`/admin/orders?open=${p.order._id}`}>{p.order.number}</OpenLink> }, { label: 'Customer', render: (p) => p.user?.name }, { label: 'Amount', render: (p) => inr(p.amount) }, { label: 'Razorpay reference', render: (p) => <span className="text-xs">{p.providerPaymentId || p.providerOrderId}</span> }, { label: 'Status', render: (p) => <Badge>{p.status}</Badge> }]} />}</Body></Panel></>;
}

export function Notifications() {
  const [log, setLog] = useState(false);
  const list = useList('notifications', { log: log ? '1' : '' }, ['notification', 'notification:read']);
  const [run] = useAction(list.reload);
  return <><Title action={<button className="btn-line !py-2" onClick={() => run(() => send('/notifications/read', 'PUT'), 'All marked as read')}>Mark all as read</button>}>Notifications</Title><Panel><div className="mb-3"><Select label="View" options={[['', 'Store alerts'], ['1', 'Email and WhatsApp delivery log']]} value={log ? '1' : ''} onChange={(v) => { setLog(!!v); list.setPage(1); }} /></div>
    <Body list={list}>{(rows) => <Table rows={rows} columns={[{ label: 'When', render: (n) => dateTime(n.createdAt) }, { label: 'Alert', render: (n) => <div className={!n.read && !log ? 'font-semibold' : ''}>{n.title}<p className="font-normal opacity-70">{n.message}</p></div> }, ...(log ? [{ label: 'Channel', key: 'channel' }, { label: 'Delivery', render: (n) => <Badge>{n.delivery}</Badge> }] : [{ label: '', render: (n) => <>{n.link && n.link !== '/admin/notifications' && <span className="mr-3"><OpenLink to={n.link}>Open</OpenLink></span>}{!n.read && <LinkButton onClick={() => run(() => send(`/notifications/${n._id}/read`, 'PUT'))}>Mark read</LinkButton>}</> }])]} />}</Body></Panel></>;
}

export function StoreSettingsPage() {
  const { data } = useApi('/admin/settings'), integrations = useApi('/admin/integrations').data, toast = useToast();
  if (!data) return <Spinner />;
  const fields = [{ name: 'storeName', label: 'Store name' }, { name: 'supportEmail', label: 'Support email', type: 'email', required: false }, { name: 'supportPhone', label: 'Support phone', required: false }, { name: 'address', label: 'Business address', required: false }, { name: 'shippingFee', label: 'Delivery fee (₹)', type: 'number' }, { name: 'freeShippingAbove', label: 'Free delivery from (₹)', type: 'number' }, { name: 'codEnabled', label: 'Allow Cash on Delivery', type: 'checkbox' }];
  return <><Title>Store settings</Title><div className="grid gap-4 xl:grid-cols-[2fr_1fr]"><Panel><Form fields={fields} initial={data} submitLabel="Save settings" onSubmit={async (b) => { await api('/admin/settings', { method: 'PUT', body: { ...b, shippingFee: Number(b.shippingFee), freeShippingAbove: Number(b.freeShippingAbove) } }); toast('Settings saved'); }} /></Panel>
    <Panel title="Integrations"><ul className="space-y-2">{integrations && Object.entries(integrations).map(([k, on]) => <li key={k} className="flex justify-between capitalize">{k}<Badge>{on ? 'Connected' : 'Not configured'}</Badge></li>)}</ul><p className="mt-3 text-xs opacity-60">“Connected” means the keys are present on the server; it does not test them. Keys are set as server environment variables and are never shown here.</p></Panel></div></>;
}
