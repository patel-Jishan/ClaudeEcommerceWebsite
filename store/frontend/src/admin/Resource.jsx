import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useApi } from '../hooks';
import { qs } from '../services/api';
import { Overlay, Pager, Spinner, ErrorBox } from '../components/ui';
import { Panel, Title, Table, SearchInput, Select, LinkButton, useAction, send } from './kit';
import { Field, toLocal } from './fields';

const empty = (f) => f.default ?? (['multi', 'images', 'variants', 'specs'].includes(f.type) ? [] : f.type === 'checkbox' ? false : '');
const fromDoc = (fields, doc) => Object.fromEntries(fields.map((f) => {
  let v = doc[f.name];
  if (v == null) return [f.name, f.name === 'password' ? '' : empty(f)];
  if (f.type === 'datetime-local') v = toLocal(v);
  else if (f.type === 'select' && typeof v === 'object') v = v._id;
  else if (f.type === 'multi') v = v.map((x) => x._id || x);
  return [f.name, v];
}));
const toBody = (fields, values) => Object.fromEntries(fields.map((f) => {
  let v = values[f.name];
  if (f.type === 'datetime-local') v = v ? new Date(v).toISOString() : null;
  else if (f.type === 'number') v = v === '' ? (f.nullable ? null : 0) : Number(v);
  else if (f.type === 'select' && v === '') v = f.nullable ? null : '';
  return [f.name, v];
}));

// A list filter whose choices are either fixed or loaded from an admin endpoint
function Filter({ filter: f, value, onChange }) {
  const data = useApi(f.source ? `/admin/${f.source}?limit=100` : null).data;
  return <Select all={f.all} options={f.source ? (data?.items || []).map((x) => [x._id, x.name]) : f.options} value={value} onChange={onChange} />;
}

function Editor({ config, doc, onClose, onSaved }) {
  const editing = !!doc._id;
  const [values, setValues] = useState(() => fromDoc(config.fields, doc));
  const [run, busy] = useAction(onSaved);
  const [error, setError] = useState('');
  const set = (k, v) => setValues((s) => ({ ...s, [k]: v, ...(k === 'category' && s.subcategory !== undefined && { subcategory: '' }) }));
  const submit = async (e) => {
    e.preventDefault(); setError('');
    await run(async () => {
      try { await send(`/${config.path}${editing ? `/${doc._id}` : ''}`, editing ? 'PUT' : 'POST', toBody(config.fields, values)); onClose(); }
      catch (err) { setError(err.details?.map((d) => `${d.field}: ${d.message}`).join('. ') || err.message); throw err; }
    }, `${config.noun} saved`);
  };
  return (
    <Overlay open onClose={onClose} title={`${editing ? 'Edit' : 'New'} ${config.noun.toLowerCase()}`} className="dark:!bg-[#1c1d22] dark:!text-white">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {config.fields.map((f) => <Field key={f.name} field={f} values={values} set={set} editing={editing} />)}
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 dark:text-red-400">{error}</p>}
        <div className="flex gap-3 sm:col-span-2"><button className="btn-volt" disabled={busy}>{busy ? 'Saving…' : `Save ${config.noun.toLowerCase()}`}</button><button type="button" className="btn-line" onClick={onClose}>Cancel</button></div>
      </form>
    </Overlay>
  );
}

export default function Resource({ config }) {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || ''), [page, setPage] = useState(1), [filters, setFilters] = useState({}), [editing, setEditing] = useState(null);
  const { data, error, reload } = useApi(`/admin/${config.path}${qs({ search, page, limit: 15, ...filters })}`, { live: ['catalog:changed'] });
  const [run] = useAction(reload);
  const remove = (r) => window.confirm(`Delete ${config.noun.toLowerCase()} “${r.name || r.title || r.code}”? This cannot be undone.`) && run(() => send(`/${config.path}/${r._id}`, 'DELETE'), `${config.noun} deleted`);
  return (
    <>
      <Title action={<button className="btn-volt !py-2" onClick={() => setEditing({})}><Plus size={16} />Add {config.noun.toLowerCase()}</button>}>{config.title}</Title>
      {config.help && <p className="mb-4 max-w-3xl text-sm text-stone dark:text-white/60">{config.help}</p>}
      <Panel>
        <div className="mb-3 flex flex-wrap gap-2">{config.search !== false && <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} />}{config.filters?.map((f) => <Filter key={f.name} filter={f} value={filters[f.name] || ''} onChange={(v) => { setFilters({ ...filters, [f.name]: v }); setPage(1); }} />)}</div>
        {error ? <ErrorBox error={error} retry={reload} /> : !data ? <Spinner /> : <><Table rows={data.items} columns={[...config.columns, { label: 'Actions', render: (r) => <span className="whitespace-nowrap"><LinkButton onClick={() => setEditing(r)}>Edit</LinkButton><LinkButton danger onClick={() => remove(r)}>Delete</LinkButton></span> }]} /><Pager {...data} onChange={setPage} /></>}
      </Panel>
      {editing && <Editor config={config} doc={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}
