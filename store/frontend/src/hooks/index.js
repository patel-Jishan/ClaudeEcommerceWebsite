import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';

export function useSocket(event, handler) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const s = getSocket(), fn = (d) => ref.current(d);
    s.on(event, fn);
    return () => { s.off(event, fn); };
  }, [event]);
}
// GET with loading and error state. `live` lists socket events that trigger a silent refetch.
export function useApi(path, { live = [] } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const controller = useRef();
  const load = useCallback(async (silent) => {
    controller.current?.abort();
    if (!path) return;
    const c = (controller.current = new AbortController());
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await api(path, { signal: c.signal });
      if (!c.signal.aborted) setState({ data, error: null, loading: false });
    } catch (e) {
      if (c.signal.aborted || e.name === 'AbortError') return;
      // A failed background refresh keeps what is already on screen
      setState((s) => (silent && s.data ? { ...s, loading: false } : { data: null, error: e, loading: false }));
    }
  }, [path]);
  useEffect(() => { load(); return () => controller.current?.abort(); }, [load]);
  const key = live.join();
  useEffect(() => {
    if (!key) return;
    const s = getSocket(), fn = () => load(true), events = key.split(',');
    events.forEach((e) => s.on(e, fn));
    const onFocus = () => load(true);
    window.addEventListener('focus', onFocus);
    return () => { events.forEach((e) => s.off(e, fn)); window.removeEventListener('focus', onFocus); };
  }, [key, load]);
  return { ...state, reload: () => load(true) };
}
export function useTitle(t) { useEffect(() => { document.title = t ? `${t} | VYRA` : 'VYRA'; }, [t]); }
export const useReducedMotionPref = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
