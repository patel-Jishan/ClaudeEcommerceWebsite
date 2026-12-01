import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { refreshSocket } from '../services/socket';
import { useApi, useSocket } from '../hooks';
import { useToast } from './Toast';

const Ctx = createContext(null);
export const useShop = () => useContext(Ctx);
export function ShopProvider({ children }) {
  const toast = useToast(), navigate = useNavigate(), location = useLocation();
  const [user, setUser] = useState(undefined);
  const [cart, setCart] = useState(null);
  const [wishlist, setWishlist] = useState([]);
  const [drawer, setDrawer] = useState(false);
  const settings = useApi('/store/settings', { live: ['catalog:changed'] }).data;
  const categories = useApi('/categories', { live: ['catalog:changed'] }).data || [];

  useEffect(() => { api('/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null)); }, []);
  const loadCart = useCallback(() => api('/cart').then(setCart).catch(() => {}), []);
  useEffect(() => {
    if (user) { loadCart(); api('/wishlist').then(setWishlist).catch(() => {}); }
    else { setCart(null); setWishlist([]); }
  }, [user?._id, loadCart]);
  useSocket('catalog:changed', () => user && loadCart());
  useSocket('notification', (n) => user && n.audience === 'user' && toast(`${n.title}: ${n.message}`));

  const signedIn = () => {
    if (user) return true;
    toast('Sign in to continue');
    navigate('/login', { state: { from: location.pathname + location.search } });
    return false;
  };
  const run = async (fn) => { try { await fn(); return true; } catch (e) { toast(e.message, 'error'); return false; } };
  const value = {
    user, setUser, cart, setCart, loadCart, wishlist, settings, categories, drawer, setDrawer, signedIn, run,
    signIn(u) { setUser(u); refreshSocket(); },
    async logout() { await run(async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); refreshSocket(); navigate('/'); }); },
    async addToCart(productId, variantId, qty = 1, openDrawer = true) {
      if (!signedIn()) return false;
      return run(async () => { setCart(await api('/cart/items', { method: 'POST', body: { productId, variantId: variantId || null, qty } })); if (openDrawer) setDrawer(true); });
    },
    updateQty: (id, qty) => run(async () => setCart(await api(`/cart/items/${id}`, { method: 'PUT', body: { qty } }))),
    removeItem: (id) => run(async () => setCart(await api(`/cart/items/${id}`, { method: 'DELETE' }))),
    wished: (id) => wishlist.some((p) => p._id === id),
    async toggleWish(id) {
      if (!signedIn()) return;
      const has = wishlist.some((p) => p._id === id);
      await run(async () => { setWishlist(await api(`/wishlist/${id}`, { method: has ? 'DELETE' : 'PUT' })); toast(has ? 'Removed from wishlist' : 'Saved to wishlist'); });
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
