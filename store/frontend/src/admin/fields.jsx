import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { api, asset } from '../services/api';
import { useApi } from '../hooks';
import { useToast } from '../context/Toast';

const pad = (n) => String(n).padStart(2, '0');
export const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

function Images({ value, onChange, multiple }) {
  const list = multiple ? value || [] : value ? [value] : [];
  const [url, setUrl] = useState(''), [busy, setBusy] = useState(false);
  const toast = useToast();
  const add = (u) => onChange(multiple ? [...list, u] : u);
  const upload = async (files) => {
    setBusy(true);
    let current = list;
    try {
      for (const file of [...files].slice(0, multiple ? 10 - list.length : 1)) {
        const form = new FormData(); form.append('image', file);
        const { url: u } = await api('/admin/upload', { method: 'POST', form });
        current = multiple ? [...current, u] : [u];
        onChange(multiple ? current : u);
      }
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">{list.map((u, i) => <figure key={u + i} className="relative"><img src={asset(u)} alt={`Preview ${i + 1}`} className="h-24 w-24 border border-black/10 bg-mist object-cover" /><button type="button" aria-label="Remove image" onClick={() => onChange(multiple ? list.filter((_, k) => k !== i) : '')} className="absolute -top-2 -right-2 rounded-full bg-ink p-1 text-white"><X size={12} /></button>{multiple && i > 0 && <button type="button" onClick={() => onChange([u, ...list.filter((_, k) => k !== i)])} className="absolute inset-x-0 bottom-0 bg-black/70 text-[11px] text-white">Make main</button>}</figure>)}</div>
      <div className="flex flex-wrap gap-2"><label className="btn-line cursor-pointer !py-2"><Upload size={15} />{busy ? 'Uploading…' : 'Upload'}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" multiple={multiple} disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} /></label>
        <input className="field !w-56" placeholder="or paste an image URL" aria-label="Image URL" value={url} onChange={(e) => setUrl(e.target.value)} /><button type="button" className="btn-line !py-2" onClick={() => { if (/^(https?:\/\/|\/)/.test(url)) { add(url); setUrl(''); } else toast('Enter a full image URL', 'error'); }}>Add</button></div>
    </div>
  );
}

function Rows({ value = [], onChange, columns, addLabel, blank }) {
  const set = (i, k, v) => onChange(value.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  return <div className="space-y-2">{value.map((row, i) => <div key={row._id || i} className="flex gap-2">{columns.map((c) => <input key={c.key} className="field min-w-0" type={c.type || 'text'} min="0" placeholder={c.label} aria-label={`${c.label} ${i + 1}`} disabled={c.lockSaved && !!row._id} value={row[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)} />)}<button type="button" aria-label="Remove row" onClick={() => onChange(value.filter((_, n) => n !== i))}><X size={16} /></button></div>)}<button type="button" className="text-sm font-semibold text-volt dark:text-volt-soft" onClick={() => onChange([...value, { ...blank }])}>{addLabel}</button></div>;
}

// Options loaded from an admin endpoint
function useOptions(field, values) {
  const path = field.source ? `/admin/${field.source}?limit=100` : null;
  const data = useApi(path).data;
  if (!field.source) return (field.options || []).map((o) => (Array.isArray(o) ? o : [o, o]));
  let items = data?.items || [];
  if (field.dependsOn) items = items.filter((x) => (x.category?._id || x.category) === values[field.dependsOn]);
  return items.map((x) => [x._id, x.name]);
}

export function Field({ field: f, values, set, editing }) {
  const options = useOptions(f, values);
  const v = values[f.name];
  const wide = f.full || ['textarea', 'image', 'images', 'multi', 'variants', 'specs'].includes(f.type);
  if (f.type === 'checkbox') return <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-volt" checked={!!v} onChange={(e) => set(f.name, e.target.checked)} />{f.label}</label>;
  let input;
  if (f.type === 'textarea') input = <textarea className="field" rows="3" required={f.required} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
  else if (f.type === 'select') input = <select className="field" required={f.required} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)}><option value="">{f.required ? 'Choose…' : 'None'}</option>{options.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select>;
  else if (f.type === 'multi') input = <div className="flex max-h-36 flex-wrap gap-x-5 gap-y-1 overflow-y-auto rounded-[3px] border border-black/10 p-3 text-sm dark:border-white/15">{options.map(([val, l]) => <label key={val} className="flex items-center gap-2"><input type="checkbox" className="accent-volt" checked={(v || []).includes(val)} onChange={() => set(f.name, (v || []).includes(val) ? v.filter((x) => x !== val) : [...(v || []), val])} />{l}</label>)}</div>;
  else if (f.type === 'image' || f.type === 'images') input = <Images value={v} multiple={f.type === 'images'} onChange={(x) => set(f.name, x)} />;
  else if (f.type === 'variants') input = <><Rows value={v} onChange={(x) => set(f.name, x)} addLabel="Add variant" blank={{ size: '', color: '', sku: '', stock: 0 }} columns={[{ key: 'size', label: 'Size' }, { key: 'color', label: 'Colour' }, { key: 'sku', label: 'Variant SKU' }, { key: 'stock', label: 'Stock', type: 'number', lockSaved: true }]} />{editing && <p className="mt-1 text-xs opacity-60">Stock for saved variants is changed in Inventory.</p>}</>;
  else if (f.type === 'specs') input = <Rows value={v} onChange={(x) => set(f.name, x)} addLabel="Add specification" blank={{ key: '', value: '' }} columns={[{ key: 'key', label: 'Name' }, { key: 'value', label: 'Value' }]} />;
  else input = <input className="field disabled:opacity-50" type={f.type || 'text'} min={f.type === 'number' ? 0 : undefined} required={f.required} disabled={f.createOnly && editing} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
  const Wrap = ['image', 'images', 'multi', 'variants', 'specs'].includes(f.type) ? 'div' : 'label';
  return <Wrap className={wide ? 'sm:col-span-2' : ''}><span className="label">{f.label}{f.required && ' *'}</span>{input}{f.hint && <span className="mt-1 block text-xs opacity-60">{f.hint}</span>}</Wrap>;
}
