import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Heart, ShoppingBag, User, Menu, Minus, Plus, Trash2 } from 'lucide-react';
import { ShopProvider, useShop } from '../context/Shop';
import { Overlay, Form } from '../components/ui';
import { api, asset } from '../services/api';
import { inr } from '../utils/format';
import { useSmoothScroll, ScrollTrigger } from '../animations';
import { useToast } from '../context/Toast';

function SearchBox({ onDone }) {
  const [term, setTerm] = useState(''), [list, setList] = useState([]), [open, setOpen] = useState(false), [at, setAt] = useState(-1);
  const navigate = useNavigate();
  useEffect(() => {
    if (term.trim().length < 2) return setList([]);
    const c = new AbortController();
    const t = setTimeout(() => api(`/products/suggest?q=${encodeURIComponent(term)}`, { signal: c.signal }).then((r) => { setList(r); setAt(-1); }).catch(() => {}), 220);
    return () => { clearTimeout(t); c.abort(); };
  }, [term]);
  const go = (path) => { setOpen(false); setTerm(''); onDone?.(); navigate(path); };
  return (
    <form role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); if (list[at]) go(`/product/${list[at].slug}`); else if (term.trim()) go(`/search?q=${encodeURIComponent(term.trim())}`); }}>
      <Search size={17} className="absolute top-1/2 left-3 -translate-y-1/2 text-stone" />
      <input className="field !pl-10" placeholder="Search products and brands" aria-label="Search products and brands" value={term} onChange={(e) => { setTerm(e.target.value); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(a + 1, list.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(a - 1, -1)); } if (e.key === 'Escape') setOpen(false); }} />
      <AnimatePresence>{open && list.length > 0 && (
        <motion.ul initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-full z-50 mt-1 border border-mist bg-white shadow-2xl">
          {list.map((p, i) => <li key={p._id}><button type="button" onMouseDown={() => go(`/product/${p.slug}`)} className={`flex w-full items-center gap-3 p-2 text-left text-sm hover:bg-paper ${i === at ? 'bg-paper' : ''}`}><img src={asset(p.images[0])} alt="" className="h-12 w-10 object-cover" /><span className="flex-1">{p.name}</span><span>{inr(p.sellingPrice)}</span></button></li>)}
        </motion.ul>)}</AnimatePresence>
    </form>
  );
}

export function CartLines({ onNavigate }) {
  const { cart, updateQty, removeItem } = useShop();
  return (
    <ul className="divide-y divide-black/10">
      {cart.items.map((i) => (
        <motion.li layout key={i.id} className="flex gap-4 py-4">
          {i.product ? <Link to={`/product/${i.product.slug}`} onClick={onNavigate}><img src={asset(i.product.image)} alt="" className="h-24 w-20 bg-mist object-cover" /></Link> : <div className="h-24 w-20 bg-mist" />}
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">{i.product?.name || 'Removed product'}</p>
            {i.variant && <p className="text-stone">{[i.variant.color, i.variant.size].filter(Boolean).join(', ')}</p>}
            {i.problem && <p className="text-red-700">{i.problem}</p>}
            <div className="mt-2 flex items-center gap-3">
              <div className="flex items-center border border-black/20"><button className="p-2 disabled:opacity-30" disabled={i.qty <= 1} onClick={() => updateQty(i.id, i.qty - 1)} aria-label="Decrease quantity"><Minus size={13} /></button><span className="w-7 text-center">{i.qty}</span><button className="p-2 disabled:opacity-30" disabled={i.qty >= 10} onClick={() => updateQty(i.id, i.qty + 1)} aria-label="Increase quantity"><Plus size={13} /></button></div>
              <button onClick={() => removeItem(i.id)} aria-label="Remove item" className="p-2 text-stone hover:text-red-700"><Trash2 size={16} /></button>
            </div>
          </div>
          <p className="text-sm font-semibold">{i.product && inr(i.product.sellingPrice * i.qty)}</p>
        </motion.li>
      ))}
    </ul>
  );
}

function Shell() {
  const { settings, categories, user, cart, wishlist, drawer, setDrawer } = useShop();
  const location = useLocation(), outlet = useOutlet(), toast = useToast();
  const [menu, setMenu] = useState(false), [hover, setHover] = useState(null);
  const closeTimer = useRef();
  useSmoothScroll();
  useEffect(() => { setMenu(false); setHover(null); setDrawer(false); window.__lenis ? window.__lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0); }, [location.pathname]);
  useEffect(() => { if (drawer || menu) window.__lenis?.stop(); else window.__lenis?.start(); }, [drawer, menu]);
  const count = cart?.items.reduce((a, i) => a + i.qty, 0) || 0;
  const open = categories.find((c) => c._id === hover);
  const name = settings?.storeName || 'VYRA';
  const Badge = ({ n }) => n > 0 && <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-volt px-1 text-[10px] font-bold text-white">{n}</span>;
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[200] focus:bg-white focus:p-3">Skip to content</a>
      {settings?.announcement?.[0] && <div className="bg-volt px-4 py-2 text-center text-sm text-white">{settings.announcement[0].title}{settings.announcement[0].ctaUrl && <Link className="ml-3 font-semibold underline" to={settings.announcement[0].ctaUrl}>{settings.announcement[0].ctaText || 'View'}</Link>}</div>}
      <header className="sticky top-0 z-40 border-b border-black/10 bg-paper/95 backdrop-blur" onMouseLeave={() => (closeTimer.current = setTimeout(() => setHover(null), 120))} onMouseEnter={() => clearTimeout(closeTimer.current)} onKeyDown={(e) => e.key === 'Escape' && setHover(null)}>
        <div className="wrap flex h-16 items-center gap-3 sm:gap-8">
          <button className="lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu /></button>
          <Link to="/" className="display text-3xl">{name}</Link>
          <div className="hidden max-w-xl flex-1 md:block"><SearchBox /></div>
          <nav aria-label="Account" className="ml-auto flex items-center gap-1">
            <Link to={user ? '/account' : '/login'} className="flex items-center gap-2 p-2 text-sm font-medium"><User size={20} /><span className="hidden xl:inline">{user ? user.name.split(' ')[0] : 'Sign in'}</span></Link>
            <Link to="/wishlist" className="relative p-2" aria-label={`Wishlist, ${wishlist.length} items`}><Heart size={20} /><Badge n={wishlist.length} /></Link>
            <button onClick={() => setDrawer(true)} className="relative p-2" aria-label={`Bag, ${count} items`}><ShoppingBag size={20} /><Badge n={count} /></button>
          </nav>
        </div>
        <div className="wrap pb-3 md:hidden"><SearchBox /></div>
        <nav aria-label="Categories" className="wrap hidden gap-6 overflow-x-auto text-sm lg:flex">
          <NavLink to="/products" className="shrink-0 py-2.5 font-semibold" onMouseEnter={() => setHover(null)}>All products</NavLink>
          {categories.map((c) => <NavLink key={c._id} to={`/category/${c.slug}`} onMouseEnter={() => setHover(c._id)} onFocus={() => setHover(c._id)} className={({ isActive }) => `shrink-0 border-b-2 py-2.5 ${isActive || hover === c._id ? 'border-volt' : 'border-transparent'}`}>{c.name}</NavLink>)}
        </nav>
        <AnimatePresence>{open?.subcategories.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-full hidden border-b border-black/10 bg-white shadow-xl lg:block">
            <div className="wrap flex gap-10 py-6"><p className="display w-72 text-3xl">{open.name}</p><ul className="grid flex-1 grid-cols-4 content-start gap-3">{open.subcategories.map((s) => <li key={s._id}><Link className="hover:text-volt" to={`/category/${open.slug}/${s.slug}`}>{s.name}</Link></li>)}</ul></div>
          </motion.div>)}</AnimatePresence>
      </header>

      <Overlay open={menu} onClose={() => setMenu(false)} side="left" title="Shop">
        <ul className="space-y-1"><li><Link className="block py-2 font-semibold" to="/products">All products</Link></li>
          {categories.map((c) => <li key={c._id}><Link className="block py-2 text-lg" to={`/category/${c.slug}`}>{c.name}</Link><div className="flex flex-wrap gap-x-4 text-sm text-stone">{c.subcategories.map((s) => <Link key={s._id} to={`/category/${c.slug}/${s.slug}`}>{s.name}</Link>)}</div></li>)}</ul>
      </Overlay>
      <Overlay open={drawer} onClose={() => setDrawer(false)} side="right" title="Your bag">
        {!cart?.items.length ? <p className="py-10 text-center text-stone">{user ? 'Your bag is empty.' : <><Link className="font-semibold text-volt underline" to="/login">Sign in</Link> to see your bag.</>}</p> : <>
          <CartLines />
          <div className="mt-4 flex justify-between border-t border-black/10 pt-4 font-semibold"><span>Subtotal</span><span>{inr(cart.amounts.subtotal)}</span></div>
          <p className="mt-1 text-xs text-stone">{cart.amounts.subtotal >= cart.freeShippingAbove ? 'Delivery is free on this order.' : `Add ${inr(cart.freeShippingAbove - cart.amounts.subtotal)} more for free delivery.`}</p>
          <div className="mt-4 grid grid-cols-2 gap-3"><Link className="btn-line" to="/cart" onClick={() => setDrawer(false)}>View bag</Link><Link className="btn-volt" to="/checkout" onClick={() => setDrawer(false)}>Checkout</Link></div>
        </>}
      </Overlay>

      <main id="main" className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onAnimationComplete={() => ScrollTrigger.refresh()}>{outlet}</motion.div>
        </AnimatePresence>
      </main>

      <footer className="mt-24 bg-ink text-white">
        <div className="wrap grid gap-10 py-16 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div><h2 className="display max-w-md text-4xl">New arrivals and offers, in your inbox.</h2>
            <Form className="mt-6 grid max-w-sm gap-3" fields={[{ name: 'email', label: 'Email address', type: 'email', auto: 'email' }]} submitLabel="Subscribe" buttonClass="btn bg-white text-ink hover:bg-volt hover:text-white" reset onSubmit={async (b) => toast((await api('/newsletter', { method: 'POST', body: b })).message)} /></div>
          {[['Shop', [['All products', '/products'], ['New arrivals', '/products?sort=newest'], ['Best offers', '/products?sort=discount'], ['Wishlist', '/wishlist']]],
            ['Help', [['My orders', '/account/orders'], ['Contact us', '/contact'], ['Returns and refunds', '/returns']]],
            ['Company', [['About us', '/about'], ['Privacy policy', '/privacy'], ['Terms and conditions', '/terms']]]].map(([title, links]) => (
            <nav key={title} aria-label={title}><h3 className="mb-4 font-semibold">{title}</h3><ul className="space-y-2 text-sm text-white/70">{links.map(([l, to]) => <li key={to}><Link className="hover:text-white" to={to}>{l}</Link></li>)}</ul></nav>))}
        </div>
        <div className="wrap overflow-hidden border-t border-white/10 py-6"><p className="display text-[22vw] leading-[0.8] text-white/10 select-none" aria-hidden="true">{name}</p><p className="mt-4 text-sm text-white/60">© {new Date().getFullYear()} {name}. Delivering within India.{settings?.supportEmail && ` ${settings.supportEmail}`}</p></div>
      </footer>
    </div>
  );
}
export default function CustomerLayout() { return <ShopProvider><Shell /></ShopProvider>; }
