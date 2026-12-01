import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Star, Loader2 } from 'lucide-react';
import { useToast } from '../context/Toast';

export const Spinner = ({ className = 'py-24' }) => <div className={`grid place-items-center ${className}`}><Loader2 className="animate-spin text-volt" aria-label="Loading" /></div>;
export const Empty = ({ title, children }) => <div className="px-4 py-20 text-center"><h2 className="display text-3xl">{title}</h2><div className="mx-auto mt-4 max-w-md text-stone">{children}</div></div>;
export const ErrorBox = ({ error, retry }) => <Empty title="This did not load">{error.message}{retry && <div><button className="btn-dark mt-6" onClick={retry}>Try again</button></div>}</Empty>;
export const Stars = ({ value = 0, size = 14 }) => <span className="inline-flex" role="img" aria-label={`${value} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} className={i <= Math.round(value) ? 'fill-volt text-volt' : 'text-stone/40'} />)}</span>;

export function Overlay({ open, onClose, children, side, title, className = '' }) {
  const panel = useRef();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const key = (e) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const f = panel.current?.querySelectorAll('a[href],button:not(:disabled),input,select,textarea');
      if (!f?.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; before?.focus?.(); };
  }, [open]);
  const drawer = side === 'right' ? { x: '100%' } : side === 'left' ? { x: '-100%' } : { y: 24, opacity: 0 };
  return (
    <AnimatePresence>
      {open && (
        <div className={`fixed inset-0 z-[80] flex ${side === 'right' ? 'justify-end' : side === 'left' ? 'justify-start' : 'items-center justify-center p-3'}`}>
          <motion.div className="absolute inset-0 bg-black/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-lenis-prevent initial={drawer} animate={{ x: 0, y: 0, opacity: 1 }} exit={drawer} transition={{ type: 'tween', duration: 0.28 }}
            className={`relative flex flex-col overflow-y-auto bg-paper text-ink outline-none ${side ? 'h-full w-[min(440px,100%)]' : 'max-h-[92vh] w-full max-w-3xl rounded-[4px]'} ${className}`}>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-black/10 bg-inherit px-5 py-4"><h2 className="font-display text-xl font-semibold">{title}</h2><button onClick={onClose} aria-label="Close" className="p-1"><X size={20} /></button></div>
            <div className="flex-1 p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Pager({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3 text-sm"><button className="btn-line !py-2" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button className="btn-line !py-2" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button></nav>;
}

// Small schema-driven form used by account, checkout and auth screens
export function Form({ fields, initial = {}, onSubmit, submitLabel, children, className = 'grid gap-4 sm:grid-cols-2', reset, buttonClass = 'btn-dark' }) {
  const toast = useToast();
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? (f.type === 'checkbox' ? false : '')])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await onSubmit(values); if (reset) setValues(Object.fromEntries(fields.map((f) => [f.name, f.type === 'checkbox' ? false : '']))); }
    catch (err) { setError(err.message); toast(err.message, 'error'); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className={className}>
      {fields.map((f) => {
        const set = (v) => setValues((s) => ({ ...s, [f.name]: v }));
        if (f.type === 'checkbox') return <label key={f.name} className="col-span-full flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-volt" checked={values[f.name]} onChange={(e) => set(e.target.checked)} />{f.label}</label>;
        const Tag = f.type === 'textarea' ? 'textarea' : 'input';
        return <label key={f.name} className={f.full || f.type === 'textarea' ? 'col-span-full' : ''}><span className="label">{f.label}</span><Tag className="field" type={f.type === 'textarea' ? undefined : f.type || 'text'} rows={f.type === 'textarea' ? 4 : undefined} required={f.required !== false} autoComplete={f.auto} value={values[f.name]} onChange={(e) => set(e.target.value)} /></label>;
      })}
      {error && <p role="alert" className="col-span-full text-sm text-red-700">{error}</p>}
      <div className="col-span-full flex flex-wrap items-center gap-4"><button className={buttonClass} disabled={busy}>{busy ? 'Please wait…' : submitLabel}</button>{children}</div>
    </form>
  );
}
