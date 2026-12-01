import { useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList } from 'recharts';
import { useApi } from '../hooks';
import { Spinner, ErrorBox } from '../components/ui';
import { inr, dateTime, day } from '../utils/format';
import { Panel, Title, Table, Badge, OpenLink, useAdmin } from './kit';

const compact = (n) => new Intl.NumberFormat('en-IN', { notation: 'compact' }).format(n);
function Chart({ title, data, x = 'label', y = 'revenue', kind = 'area', money = true, action }) {
  const { dark } = useAdmin();
  const color = dark ? '#8f7dff' : '#4a2ee8', grid = dark ? '#ffffff18' : '#00000012', text = dark ? '#b5b6bd' : '#62656c';
  const fmt = (v) => (money ? inr(v) : v);
  const tip = <Tooltip formatter={(v) => [fmt(v), money ? 'Revenue' : y === 'customers' ? 'New customers' : y === 'units' ? 'Units' : 'Orders']} contentStyle={{ background: dark ? '#26272d' : '#fff', border: `1px solid ${grid}`, borderRadius: 4, fontSize: 13 }} labelStyle={{ color: text }} itemStyle={{ color: dark ? '#fff' : '#151619' }} cursor={{ stroke: grid, fill: grid }} />;
  const axis = { tick: { fill: text, fontSize: 12 }, tickLine: false, axisLine: false };
  const horizontal = kind === 'rank';
  return (
    <Panel title={title} action={action}>
      {!data.length ? <p className="grid h-56 place-items-center text-sm opacity-60">No data in this period yet.</p> : (
        <ResponsiveContainer width="100%" height={horizontal ? Math.max(224, data.length * 38) : 224}>
          {horizontal ? <BarChart data={data} layout="vertical" margin={{ right: 56 }}><XAxis type="number" hide /><YAxis type="category" dataKey={x} width={130} {...axis} tickFormatter={(s) => (s.length > 18 ? s.slice(0, 17) + '…' : s)} />{tip}<Bar dataKey={y} fill={color} radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}><LabelList dataKey={y} position="right" fill={text} fontSize={12} formatter={(v) => (money ? '₹' + compact(v) : v)} /></Bar></BarChart>
            : kind === 'bar' ? <BarChart data={data}><CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey={x} {...axis} /><YAxis {...axis} width={48} tickFormatter={compact} allowDecimals={false} />{tip}<Bar dataKey={y} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} /></BarChart>
              : <AreaChart data={data}><CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey={x} {...axis} minTickGap={24} /><YAxis {...axis} width={48} tickFormatter={compact} />{tip}<Area dataKey={y} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12} dot={data.length < 3} /></AreaChart>}
        </ResponsiveContainer>)}
    </Panel>
  );
}

export default function Dashboard() {
  const { data: d, error, reload } = useApi('/admin/analytics', { live: ['order:new', 'order:updated', 'catalog:changed', 'notification'] });
  const [period, setPeriod] = useState('daily');
  if (error) return <ErrorBox error={error} retry={reload} />;
  if (!d) return <Spinner />;
  const c = d.cards;
  const periods = { daily: 'Daily sales, last 30 days', weekly: 'Weekly sales, last 12 weeks', monthly: 'Monthly revenue, last 12 months', yearly: 'Yearly revenue' };
  return (
    <div className="space-y-4">
      <Title>Dashboard</Title>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Total revenue', inr(c.revenue)], ['Total orders', c.totalOrders], ['Total products', c.totalProducts], ['Total customers', c.totalCustomers], ['Pending orders', c.pending], ['Delivered orders', c.delivered], ['Cancelled orders', c.cancelled], ['Low stock products', c.lowStock]].map(([l, v]) => <Panel key={l}><dt className="text-sm opacity-60">{l}</dt><dd className="mt-1 font-display text-3xl font-semibold">{v}</dd></Panel>)}</dl>
      <p className="text-xs opacity-60">Revenue includes confirmed orders (including unpaid Cash on Delivery) and excludes pending, cancelled and refunded orders.</p>
      <Chart title={periods[period]} data={d[period]} kind={period === 'daily' ? 'area' : 'bar'} action={<div className="flex gap-1" role="group" aria-label="Period">{Object.keys(periods).map((p) => <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)} className={`rounded-sm px-2.5 py-1 text-xs font-semibold capitalize ${p === period ? 'bg-volt text-white' : 'opacity-70'}`}>{p}</button>)}</div>} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Chart title="Category-wise sales" data={d.categorySales} x="name" kind="rank" />
        <Chart title="Top selling products (units)" data={d.topProducts} x="name" y="units" kind="rank" money={false} />
        <Chart title="Customer growth (new per month)" data={d.customerGrowth} y="customers" kind="bar" money={false} />
        <Chart title="Order status overview" data={d.orderStatus} x="name" y="count" kind="rank" money={false} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Recent orders" action={<OpenLink to="/admin/orders">View all</OpenLink>}><Table rows={d.recentOrders} columns={[{ label: 'Order', render: (o) => <OpenLink to={`/admin/orders?open=${o._id}`}>{o.number}</OpenLink> }, { label: 'Customer', render: (o) => o.address.name }, { label: 'Total', render: (o) => inr(o.amounts.total) }, { label: 'Status', render: (o) => <Badge>{o.status}</Badge> }]} /></Panel>
        <Panel title="Recent customers"><Table rows={d.recentCustomers} columns={[{ label: 'Name', key: 'name' }, { label: 'Email', key: 'email' }, { label: 'Joined', render: (u) => day(u.createdAt) }]} /></Panel>
        <Panel title="Best selling products"><Table rows={d.topProducts} columns={[{ label: 'Product', key: 'name' }, { label: 'Units', key: 'units' }, { label: 'Revenue', render: (p) => inr(p.revenue) }]} /></Panel>
        <Panel title="Low stock alerts" action={<OpenLink to="/admin/inventory">Inventory</OpenLink>}><Table rows={d.lowStock} empty="All stock levels look healthy." columns={[{ label: 'Product', key: 'name' }, { label: 'SKU', key: 'sku' }, { label: 'Left', render: (p) => <Badge>{p.stock ? 'Low' : 'Out'}</Badge> }, { label: 'Qty', key: 'stock' }]} /></Panel>
      </div>
      <Panel title="Recent activity"><ul className="divide-y divide-black/10 text-sm dark:divide-white/10">{d.activity.map((a) => <li key={a._id} className="flex flex-wrap justify-between gap-2 py-2"><span><b>{a.title}</b>. {a.message}</span><span className="opacity-60">{dateTime(a.createdAt)}</span></li>)}</ul>{!d.activity.length && <p className="text-sm opacity-60">No activity yet.</p>}</Panel>
    </div>
  );
}
