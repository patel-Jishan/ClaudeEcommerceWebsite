import { createContext, useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../services/api';
import { useToast } from '../context/Toast';

export const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);
export const allows = (admin, area) => !!area && (admin.permissions.includes('*') || admin.permissions.includes(area) || admin.permissions.includes(`${area}:read`));

export const Panel = ({ title, action, children, className = '' }) => (
  <section className={`min-w-0 rounded-md border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#1c1d22] ${className}`}>
    {title && <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-semibold">{title}</h2>{action}</div>}{children}
  </section>
);
export const Title = ({ children, action }) => <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl font-semibold tracking-tight">{children}</h1>{action}</div>;
const TONES = { good: 'bg-green-600/12 text-green-800 dark:text-green-300', warn: 'bg-amber-500/15 text-amber-800 dark:text-amber-300', bad: 'bg-red-600/12 text-red-800 dark:text-red-300', info: 'bg-volt/12 text-volt dark:text-volt-soft' };
export const Badge = ({ children }) => {
  const t = String(children);
  const tone = /^(Delivered|paid|approved|Active|Connected|sent|refunded|Refunded)$/.test(t) ? 'good' : /^(Pending|pending|created|refund_pending|Refund Initiated|skipped|Low)$/.test(t) ? 'warn' : /^(Cancelled|failed|rejected|Inactive|Out|Not configured)$/.test(t) ? 'bad' : 'info';
  return <span className={`inline-block rounded-sm px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{t.replace('_', ' ')}</span>;
};
export function Table({ columns, rows, empty = 'Nothing here yet.' }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead><tr className="border-b border-black/10 text-stone dark:border-white/10 dark:text-white/55">{columns.map((c) => <th key={c.label} className="px-3 py-2 font-medium">{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.015, 0.2) }} key={r._id || i} className="border-b border-black/5 hover:bg-black/[.025] dark:border-white/5 dark:hover:bg-white/5">{columns.map((c) => <td key={c.label} className="px-3 py-2.5 align-middle">{c.render ? c.render(r) : r[c.key]}</td>)}</motion.tr>)}</tbody>
      </table>
      {!rows.length && <p className="py-10 text-center text-sm text-stone dark:text-white/55">{empty}</p>}
    </div>
  );
}
export const Select = ({ value, onChange, options, all, label }) => <select aria-label={label || all} className="field !w-auto" value={value} onChange={(e) => onChange(e.target.value)}>{all && <option value="">{all}</option>}{options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>;
export const SearchInput = ({ value, onChange, placeholder = 'Search' }) => <input className="field !w-60" type="search" placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
export const LinkButton = ({ onClick, children, danger }) => <button type="button" onClick={onClick} className={`mr-3 text-sm font-semibold underline-offset-2 hover:underline ${danger ? 'text-red-700 dark:text-red-400' : 'text-volt dark:text-volt-soft'}`}>{children}</button>;
export const OpenLink = ({ to, children }) => <Link to={to} className="font-semibold text-volt dark:text-volt-soft">{children}</Link>;

// Runs an admin write, reports the real outcome, and refreshes
export function useAction(reload) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return [async (fn, success) => {
    setBusy(true);
    try { await fn(); if (success) toast(success); reload?.(); return true; }
    catch (e) { toast(e.message, 'error'); return false; }
    finally { setBusy(false); }
  }, busy];
}
export const send = (path, method, body) => api(`/admin${path}`, { method, body });
