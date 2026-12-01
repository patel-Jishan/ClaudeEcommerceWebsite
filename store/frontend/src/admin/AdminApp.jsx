import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutDashboard, Package, FolderTree, ListTree, ReceiptText, Users, TicketPercent, Image, PartyPopper, Boxes, Star, CreditCard, Truck, Bell, Settings, ShieldCheck, LogOut, PanelLeft, Moon, Sun, ExternalLink } from 'lucide-react';
import { api } from '../services/api';
import { refreshSocket } from '../services/socket';
import { useApi, useSocket, useTitle } from '../hooks';
import { Spinner, Form, Empty } from '../components/ui';
import { useToast } from '../context/Toast';
import { AdminCtx, allows } from './kit';
import Resource from './Resource';
import { configs } from './configs';
import Dashboard from './Dashboard';
import Orders from './Orders';
import { Customers, Inventory, Reviews, Payments, Notifications, StoreSettingsPage } from './Pages';

// [path, label, icon, permission, element]
const NAV = [
  ['', 'Dashboard', LayoutDashboard, 'dashboard', <Dashboard />],
  ['products', 'Products', Package, 'catalog', <Resource key="p" config={configs.products} />],
  ['categories', 'Categories', FolderTree, 'catalog', <Resource key="c" config={configs.categories} />],
  ['subcategories', 'Subcategories', ListTree, 'catalog', <Resource key="s" config={configs.subcategories} />],
  ['orders', 'Orders', ReceiptText, 'orders', <Orders key="o" />],
  ['customers', 'Customers', Users, 'customers', <Customers />],
  ['coupons', 'Coupons', TicketPercent, 'marketing', <Resource key="cp" config={configs.coupons} />],
  ['banners', 'Homepage Banners', Image, 'marketing', <Resource key="b" config={configs.banners} />],
  ['campaigns', 'Festival Campaigns', PartyPopper, 'marketing', <Resource key="cm" config={configs.campaigns} />],
  ['inventory', 'Inventory', Boxes, 'inventory', <Inventory />],
  ['reviews', 'Reviews', Star, 'reviews', <Reviews />],
  ['payments', 'Payments', CreditCard, 'payments', <Payments />],
  ['shipping', 'Shipping', Truck, 'shipping', <Orders key="sh" shipping />],
  ['notifications', 'Notifications', Bell, 'notifications', <Notifications />],
  ['settings', 'Store Settings', Settings, 'settings', <StoreSettingsPage />],
  ['users', 'Admin Users', ShieldCheck, 'admins', <Resource key="u" config={configs.users} />],
];
const pref = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } } };

function SignIn({ onSignIn }) {
  return <div className="grid min-h-screen place-items-center bg-ink p-4"><div className="w-full max-w-sm bg-paper p-8"><h1 className="display mb-6 text-4xl">Store admin</h1><Form className="grid gap-4" fields={[{ name: 'email', label: 'Email', type: 'email', auto: 'username' }, { name: 'password', label: 'Password', type: 'password', auto: 'current-password' }]} submitLabel="Sign in" onSubmit={async (body) => onSignIn((await api('/admin/auth/login', { method: 'POST', body })).admin)} /></div></div>;
}

function Shell({ admin, onLogout, dark, setDark }) {
  const location = useLocation(), navigate = useNavigate(), toast = useToast();
  const [collapsed, setCollapsed] = useState(pref.get('vyra_admin_nav') === '1'), [mobile, setMobile] = useState(false), [bell, setBell] = useState(false), [find, setFind] = useState(''), [scope, setScope] = useState('orders');
  const items = NAV.filter((n) => allows(admin, n[3]));
  const notes = useApi('/admin/notifications?limit=8', { live: ['notification', 'notification:read'] });
  useSocket('notification', (n) => n.audience === 'admin' && toast(`${n.title}: ${n.message}`));
  useEffect(() => { setMobile(false); setBell(false); }, [location.pathname, location.search]);
  const scopes = ['orders', 'products', 'customers'].filter((s) => items.some((i) => i[0] === s));
  const side = (wide) => (
    <nav aria-label="Admin" className="flex h-full flex-col gap-0.5 overflow-y-auto p-2" data-lenis-prevent>
      <p className="display px-3 py-3 text-2xl text-white">{wide ? 'VYRA admin' : 'V'}</p>
      {items.map(([path, label, Icon]) => <NavLink key={path} to={`/admin/${path}`} end={!path} title={label} className={({ isActive }) => `relative flex items-center gap-3 rounded-sm px-3 py-2 text-sm ${isActive ? 'text-white' : 'text-white/60 hover:text-white'}`}>{({ isActive }) => <>{isActive && <motion.span layoutId={wide ? 'nav-active' : 'nav-active-mini'} className="absolute inset-0 rounded-sm bg-volt" />}<Icon size={18} className="relative shrink-0" /><span className={wide ? 'relative' : 'sr-only'}>{label}</span></>}</NavLink>)}
      <button onClick={onLogout} title="Logout" className="flex items-center gap-3 rounded-sm px-3 py-2 text-sm text-white/60 hover:text-white"><LogOut size={18} /><span className={wide ? '' : 'sr-only'}>Logout</span></button>
    </nav>
  );
  const iconBtn = 'relative rounded-sm p-2 hover:bg-black/5 dark:hover:bg-white/10';
  return (
    <div className="flex min-h-screen bg-[#eeefec] text-ink dark:bg-[#131418] dark:text-white">
      <aside className={`sticky top-0 hidden h-screen shrink-0 bg-ink transition-[width] lg:block ${collapsed ? 'w-16' : 'w-60'}`}>{side(!collapsed)}</aside>
      <AnimatePresence>{mobile && <div className="fixed inset-0 z-50 flex lg:hidden"><motion.aside initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }} className="relative z-10 w-64 bg-ink">{side(true)}</motion.aside><button className="flex-1 bg-black/50" aria-label="Close menu" onClick={() => setMobile(false)} /></div>}</AnimatePresence>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-black/10 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#1c1d22]">
          <button className={iconBtn} aria-label="Toggle sidebar" onClick={() => { if (window.innerWidth < 1024) setMobile(true); else { setCollapsed(!collapsed); pref.set('vyra_admin_nav', collapsed ? '0' : '1'); } }}><PanelLeft size={19} /></button>
          {scopes.length > 0 && <form role="search" className="flex min-w-0 gap-1" onSubmit={(e) => { e.preventDefault(); navigate(`/admin/${scopes.includes(scope) ? scope : scopes[0]}?search=${encodeURIComponent(find)}`, { state: Date.now() }); }}><select className="field !w-auto max-sm:!hidden" aria-label="Search in" value={scope} onChange={(e) => setScope(e.target.value)}>{scopes.map((s) => <option key={s}>{s}</option>)}</select><input className="field min-w-0 sm:!w-72" placeholder="Search, then press Enter" aria-label="Search" value={find} onChange={(e) => setFind(e.target.value)} /></form>}
          <div className="ml-auto flex items-center gap-1">
            <Link className={`${iconBtn} max-sm:hidden`} to="/" target="_blank" aria-label="Open storefront"><ExternalLink size={18} /></Link>
            <button className={iconBtn} onClick={() => setDark(!dark)} aria-label={dark ? 'Use light mode' : 'Use dark mode'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div className="relative"><button className={iconBtn} onClick={() => setBell(!bell)} aria-expanded={bell} aria-label={`Notifications, ${notes.data?.unread || 0} unread`}><Bell size={18} />{notes.data?.unread > 0 && <span className="absolute top-0 right-0 min-w-4 rounded-full bg-volt px-1 text-[10px] font-bold text-white">{notes.data.unread}</span>}</button>
              <AnimatePresence>{bell && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute right-0 mt-2 w-80 max-w-[85vw] rounded-md border border-black/10 bg-white p-2 shadow-2xl dark:border-white/10 dark:bg-[#26272d]">{notes.data?.items.map((n) => <Link key={n._id} to={n.link || '/admin/notifications'} className={`block rounded-sm p-2 text-sm hover:bg-black/5 dark:hover:bg-white/10 ${n.read ? 'opacity-60' : ''}`}><b>{n.title}</b><p className="truncate">{n.message}</p></Link>)}{!notes.data?.items.length && <p className="p-3 text-sm">No notifications yet.</p>}<Link to="/admin/notifications" className="block p-2 text-center text-sm font-semibold text-volt dark:text-volt-soft">See all</Link></motion.div>}</AnimatePresence></div>
            <div className="flex items-center gap-2 pl-2"><span className="grid size-8 place-items-center rounded-full bg-volt text-sm font-bold text-white">{admin.name[0]}</span><div className="text-xs leading-tight max-md:hidden"><b>{admin.name}</b><p className="opacity-60">{admin.role}</p></div></div>
          </div>
        </header>
        <main className="p-3 sm:p-6">
          <motion.div key={location.pathname + (location.state || '')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <Routes>{items.map(([path, , , , el]) => <Route key={path} path={path || '/'} element={el} />)}<Route path="*" element={<Empty title="Not available">This page does not exist or your role cannot open it.</Empty>} /></Routes>
          </motion.div>
        </main>
      </div>
    </div>
  );
}

export default function AdminApp() {
  useTitle('Admin');
  const [admin, setAdmin] = useState(undefined);
  const [dark, setDarkState] = useState(pref.get('vyra_admin_dark') === '1');
  const toast = useToast();
  const setDark = (v) => { setDarkState(v); pref.set('vyra_admin_dark', v ? '1' : '0'); };
  useEffect(() => { api('/admin/auth/me').then((r) => { setAdmin(r.admin); refreshSocket(); }).catch(() => setAdmin(null)); }, []);
  // Dialogs render outside the shell, so the theme class sits on <html> while the admin app is open
  useEffect(() => { document.documentElement.classList.toggle('dark', dark && !!admin); return () => document.documentElement.classList.remove('dark'); }, [dark, admin]);
  if (admin === undefined) return <Spinner className="min-h-screen" />;
  if (!admin) return <SignIn onSignIn={(a) => { setAdmin(a); refreshSocket(); }} />;
  return <AdminCtx.Provider value={{ admin, dark }}><Shell admin={admin} dark={dark} setDark={setDark} onLogout={async () => { try { await api('/admin/auth/logout', { method: 'POST' }); setAdmin(null); refreshSocket(); } catch (e) { toast(e.message, 'error'); } }} /></AdminCtx.Provider>;
}
