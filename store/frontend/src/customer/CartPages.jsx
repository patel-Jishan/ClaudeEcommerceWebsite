import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useShop } from '../context/Shop';
import { useApi, useTitle } from '../hooks';
import { api } from '../services/api';
import { inr } from '../utils/format';
import { Empty, Spinner, Form } from '../components/ui';
import { CartLines } from '../layouts/CustomerLayout';
import ProductCard from './ProductCard';
import { payOnline } from '../services/razorpay';
import { useToast } from '../context/Toast';
import { addressFields } from './Account';

export function Summary({ cart, children }) {
  const a = cart.amounts;
  const Row = ({ l, v, strong }) => <div className={`flex justify-between ${strong ? 'border-t border-black/10 pt-3 text-xl font-semibold' : 'text-sm'}`}><span>{l}</span><span>{v}</span></div>;
  return (
    <aside className="h-fit space-y-3 bg-white p-6 lg:sticky lg:top-32"><h2 className="font-display text-2xl font-semibold">Order summary</h2>
      <Row l="Total MRP" v={inr(a.mrp)} />{a.productDiscount > 0 && <Row l="Product discount" v={`−${inr(a.productDiscount)}`} />}<Row l="Subtotal" v={inr(a.subtotal)} />
      {a.couponDiscount > 0 && <Row l={`Coupon ${cart.couponCode}`} v={`−${inr(a.couponDiscount)}`} />}<Row l="Delivery" v={a.shipping ? inr(a.shipping) : 'Free'} /><Row l="Total" v={inr(a.total)} strong />{children}</aside>
  );
}

function CouponBox() {
  const { cart, setCart, run } = useShop();
  const [code, setCode] = useState('');
  const offers = useApi('/coupons/available').data;
  const apply = (c) => run(async () => { setCart(await api('/cart/coupon', { method: 'POST', body: { code: c } })); setCode(''); });
  return (
    <div className="mt-6 border-t border-black/10 pt-6">
      {cart.couponCode ? <p className="text-sm">Coupon <b>{cart.couponCode}</b> {cart.couponError ? <span className="text-red-700">not applied: {cart.couponError}</span> : 'applied'} <button className="ml-3 text-volt underline" onClick={() => run(async () => setCart(await api('/cart/coupon', { method: 'DELETE' })))}>Remove</button></p>
        : <form className="flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); if (code) apply(code); }}><input className="field uppercase" placeholder="Coupon code" aria-label="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn-dark">Apply</button></form>}
      {!cart.couponCode && offers?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{offers.map((o) => <button key={o.code} onClick={() => apply(o.code)} className="border border-dashed border-volt px-3 py-1.5 text-left text-xs"><b>{o.code}</b>: {o.type === 'percentage' ? `${o.value}% off` : `${inr(o.value)} off`}{o.minOrder ? ` over ${inr(o.minOrder)}` : ''}</button>)}</div>}
    </div>
  );
}

export function CartPage() {
  useTitle('Your bag');
  const { cart, loadCart } = useShop();
  useEffect(() => { loadCart(); }, [loadCart]);
  if (!cart) return <Spinner />;
  if (!cart.items.length) return <Empty title="Your bag is empty">Things you add will wait for you here.<div><Link className="btn-dark mt-6" to="/products">Start shopping</Link></div></Empty>;
  const blocked = cart.items.some((i) => i.problem);
  return (
    <div className="wrap pt-10"><h1 className="display text-5xl sm:text-7xl">Your bag</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]"><div><CartLines /><CouponBox /></div>
        <Summary cart={cart}>{blocked ? <p className="text-sm text-red-700">Fix or remove the unavailable items to continue.</p> : <Link to="/checkout" className="btn-volt w-full !py-4">Proceed to checkout</Link>}</Summary></div></div>
  );
}

export function Checkout() {
  useTitle('Checkout');
  const { cart, loadCart, settings } = useShop();
  const addresses = useApi('/account/addresses');
  const [address, setAddress] = useState(''), [method, setMethod] = useState(''), [adding, setAdding] = useState(false), [busy, setBusy] = useState(false);
  const toast = useToast(), navigate = useNavigate();
  useEffect(() => { loadCart(); }, [loadCart]);
  const selected = address || addresses.data?.[0]?._id || '';
  const pay = method || (settings?.onlinePayment ? 'razorpay' : settings?.codEnabled ? 'cod' : '');
  if (!cart || !settings || !addresses.data) return <Spinner />;
  if (!cart.items.length) return <Empty title="Nothing to check out"><Link className="btn-dark" to="/products">Start shopping</Link></Empty>;
  const place = async () => {
    setBusy(true);
    try {
      const r = await api('/orders', { method: 'POST', body: { addressId: selected, paymentMethod: pay } });
      const done = `/account/orders/${r.order._id}`;
      if (pay === 'cod') { await loadCart(); navigate(done, { state: { placed: true } }); return; }
      try { await payOnline(r.order, r.payment, settings.storeName); await loadCart(); navigate(done, { state: { placed: true } }); }
      catch (e) { toast(e.message, 'error'); navigate(done); }
    } catch (e) { toast(e.message, 'error'); loadCart(); }
    finally { setBusy(false); }
  };
  const Option = ({ value, current, onPick, name, children }) => <label className={`flex cursor-pointer gap-3 border bg-white p-4 text-sm ${current === value ? 'border-volt ring-1 ring-volt' : 'border-mist'}`}><input type="radio" name={name} className="mt-1 accent-volt" checked={current === value} onChange={() => onPick(value)} /><span>{children}</span></label>;
  return (
    <div className="wrap pt-10"><h1 className="display text-5xl sm:text-7xl">Checkout</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]"><div className="space-y-10">
        <section><h2 className="mb-3 font-display text-2xl font-semibold">Delivery address</h2>
          <div className="grid gap-3 sm:grid-cols-2">{addresses.data.map((a) => <Option key={a._id} name="address" value={a._id} current={selected} onPick={setAddress}><b>{a.name}</b><br />{a.line1}{a.line2 && `, ${a.line2}`}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</Option>)}</div>
          {adding || !addresses.data.length ? <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 bg-white p-5"><Form fields={addressFields} submitLabel="Save address" onSubmit={async (b) => { const a = await api('/account/addresses', { method: 'POST', body: b }); setAddress(a._id); setAdding(false); addresses.reload(); }} /></motion.div> : <button className="mt-4 text-sm font-semibold text-volt underline" onClick={() => setAdding(true)}>Add a new address</button>}
        </section>
        <section><h2 className="mb-3 font-display text-2xl font-semibold">Payment</h2><div className="grid gap-3">
          {settings.onlinePayment ? <Option name="pay" value="razorpay" current={pay} onPick={setMethod}><b>Pay online</b><br />UPI, cards and net banking through Razorpay.</Option> : <p className="text-sm text-stone">Online payment is not available yet.</p>}
          {settings.codEnabled && <Option name="pay" value="cod" current={pay} onPick={setMethod}><b>Cash on Delivery</b><br />Pay when your order arrives.</Option>}
        </div></section>
      </div>
      <Summary cart={cart}>{cart.couponError && <p className="text-sm text-red-700">{cart.couponError}. <Link className="underline" to="/cart">Remove the coupon</Link></p>}<button className="btn-volt w-full !py-4" disabled={busy || !selected || !pay || !!cart.couponError || cart.items.some((i) => i.problem)} onClick={place}>{busy ? 'Please wait…' : pay === 'cod' ? 'Place order' : `Pay ${inr(cart.amounts.total)}`}</button>{cart.items.some((i) => i.problem) && <p className="text-sm text-red-700">Some items need attention. <Link className="underline" to="/cart">Review bag</Link></p>}</Summary></div></div>
  );
}

export function WishlistPage() {
  useTitle('Wishlist');
  const { wishlist } = useShop();
  if (!wishlist.length) return <Empty title="Your wishlist is empty">Tap the heart on any product to keep it here.<div><Link className="btn-dark mt-6" to="/products">Browse products</Link></div></Empty>;
  return <div className="wrap pt-10"><h1 className="display text-5xl sm:text-7xl">Wishlist</h1><div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">{wishlist.map((p) => <ProductCard key={p._id} product={p} />)}</div></div>;
}
