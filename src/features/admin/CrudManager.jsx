import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Upload } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Pagination, Select, Skeleton, Textarea } from '../../components/ui';
import { useAuth, useToast } from '../AppProviders';
import { api } from '../../lib/api';
import { assetUrl, fmtDate, fmtDateTime } from '../../lib/format';

const toLocalInput = (v) => { if (!v) return ''; const d = new Date(v); if (Number.isNaN(d)) return ''; const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const toDateInput = (v) => (v ? String(v).slice(0, 10) : '');

/** Lookup options loaded once per field. */
function useLookup(spec) {
  const [opts, setOpts] = useState([]);
  useEffect(() => {
    if (!spec) return;
    api.get(spec.url).then((r) => { const list = Array.isArray(r) ? r : r.items || []; setOpts(list.map((x) => ({ value: x[spec.value || 'id'], label: typeof spec.label === 'function' ? spec.label(x) : x[spec.label] }))); }).catch(() => setOpts([]));
  }, [spec?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  return opts;
}

function FileField({ value, onChange, kind = 'image' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append('file', f); setBusy(true);
    try { const r = await api.upload(`/admin/upload?kind=${kind}`, fd); onChange(r.path); toast.success('Uploaded.'); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-center gap-3">
      {value && /\.(jpe?g|png|webp|gif|svg)$/i.test(value) ? <img src={assetUrl(value)} alt="" className="h-14 w-14 rounded-xl object-cover" /> : value ? <span className="muted text-xs">{value}</span> : null}
      <label className="btn btn-ghost btn-sm cursor-pointer"><Upload className="h-4 w-4" />{busy ? 'Uploading…' : value ? 'Replace' : 'Upload'}<input type="file" className="sr-only" onChange={pick} accept={kind === 'brochure' ? 'application/pdf' : kind === 'media' ? 'image/*,video/mp4' : 'image/jpeg,image/png,image/webp'} /></label>
      {value && <button type="button" className="text-xs text-red-400" onClick={() => onChange('')}>Remove</button>}
    </div>
  );
}

function FieldInput({ f, value, onChange }) {
  const opts = useLookup(f.lookup);
  const v = value ?? '';
  switch (f.type) {
    case 'text': return <Textarea value={v} onChange={(e) => onChange(e.target.value)} rows={f.rows || 5} />;
    case 'json': return <Textarea value={typeof v === 'string' ? v : JSON.stringify(v ?? [], null, 2)} onChange={(e) => onChange(e.target.value)} rows={5} className="font-mono text-xs" />;
    case 'bool': return <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-blue-500" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{f.hint || 'Yes'}</label>;
    case 'enum': return <Select value={v} onChange={(e) => onChange(e.target.value)}><option value="">Select…</option>{f.values.map((x) => <option key={x} value={x}>{x.replace(/_/g, ' ')}</option>)}</Select>;
    case 'file': return <FileField value={v} onChange={onChange} kind={f.kind} />;
    case 'date': return <Input type="date" value={toDateInput(v)} onChange={(e) => onChange(e.target.value)} />;
    case 'datetime': return <Input type="datetime-local" value={toLocalInput(v)} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : '')} />;
    case 'int': case 'number':
      return f.lookup ? <Select value={v} onChange={(e) => onChange(e.target.value)}><option value="">Select…</option>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select> : <Input type="number" step={f.type === 'number' ? '0.01' : '1'} value={v} onChange={(e) => onChange(e.target.value)} />;
    case 'url': return <Input type="url" value={v} onChange={(e) => onChange(e.target.value)} placeholder="https://" />;
    default: return <Input value={v} onChange={(e) => onChange(e.target.value)} />;
  }
}

function Cell({ col, row }) {
  const v = row[col.key];
  if (col.render) return col.render(row);
  if (col.type === 'badge') return v ? <Badge status={v}>{String(v).replace(/_/g, ' ')}</Badge> : '—';
  if (col.type === 'bool') return v ? '✓' : '—';
  if (col.type === 'date') return fmtDate(v);
  if (col.type === 'datetime') return fmtDateTime(v);
  if (col.type === 'image') return v ? <img src={assetUrl(v)} alt="" className="h-10 w-10 rounded-lg object-cover" /> : '—';
  return v == null || v === '' ? '—' : String(v);
}

/**
 * Generic admin list + create/edit/delete screen driven by a resource spec.
 * Authorisation is enforced by the server on every call; `perm` here only hides buttons.
 */
export default function CrudManager({ title, subtitle, endpoint, columns, fields, perm, searchable = true, singular = 'record', filters = [], noCreate, noDelete, extraActions }) {
  const { can } = useAuth();
  const toast = useToast();
  const [state, setState] = useState({ loading: true });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState({});
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const writable = !perm || can(perm);

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    const qs = new URLSearchParams({ page, pageSize: 20, ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) });
    api.get(`${endpoint}?${qs}`).then((d) => setState({ loading: false, data: d })).catch((error) => setState({ loading: false, error }));
  }, [endpoint, page, q, filter]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);

  const open = (row) => {
    const base = Object.fromEntries(fields.map((f) => [f.name, f.default ?? (f.type === 'bool' ? false : '')]));
    const init = row ? Object.fromEntries(fields.map((f) => [f.name, f.type === 'json' ? JSON.stringify(row[f.name] ?? [], null, 2) : f.type === 'bool' ? !!row[f.name] : row[f.name] ?? ''])) : base;
    setForm(init); setErrors({}); setEdit(row || {});
  };
  const save = async () => {
    setSaving(true); setErrors({});
    const body = {};
    for (const f of fields) {
      let v = form[f.name];
      if (v === '' || v === undefined) { if (edit?.id) body[f.name] = null; continue; }
      if (f.type === 'int' || f.type === 'number') v = Number(v);
      if (f.type === 'json') { try { v = JSON.parse(v); } catch { setErrors({ [f.name]: 'Invalid JSON' }); setSaving(false); return; } }
      body[f.name] = v;
    }
    try {
      if (edit?.id) await api.patch(`${endpoint}/${edit.id}`, body); else await api.post(endpoint, body);
      toast.success('Saved.'); setEdit(null); load();
    } catch (e) { setErrors(e.fields || {}); toast.error(e.message); } finally { setSaving(false); }
  };

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={<>{extraActions}{writable && !noCreate && <Button onClick={() => open(null)}><Plus className="h-4 w-4" />Add {singular}</Button>}</>} />
      <div className="mb-4 flex flex-wrap gap-3">
        {searchable && <div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 muted" /><Input className="!pl-10" placeholder="Search…" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>}
        {filters.map((f) => <Select key={f.name} aria-label={f.label} className="!w-auto" value={filter[f.name] || ''} onChange={(e) => { setFilter({ ...filter, [f.name]: e.target.value }); setPage(1); }}><option value="">{f.label}</option>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}</Select>)}
      </div>
      {state.error ? <ErrorState error={state.error} retry={load} /> : state.loading && !state.data ? <Skeleton className="h-64" /> : state.data.items.length === 0 ? <EmptyState title={`No ${singular}s found`} /> : (
        <>
          <div className="table-wrap"><table className="table"><thead><tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}{writable && <th><span className="sr-only">Actions</span></th>}</tr></thead>
            <tbody>{state.data.items.map((row) => <tr key={row.id}>{columns.map((c) => <td key={c.key}><Cell col={c} row={row} /></td>)}{writable && <td className="whitespace-nowrap text-right"><button className="btn btn-ghost btn-sm" aria-label="Edit" onClick={() => open(row)}><Pencil className="h-4 w-4" /></button>{!noDelete && <button className="btn btn-ghost btn-sm text-red-400" aria-label="Delete" onClick={() => setDel(row)}><Trash2 className="h-4 w-4" /></button>}</td>}</tr>)}</tbody></table></div>
          <Pagination page={page} pages={state.data.pages} onChange={setPage} />
        </>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} wide title={edit?.id ? `Edit ${singular}` : `New ${singular}`} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">{fields.map((f) => <div key={f.name} className={['text', 'json', 'file'].includes(f.type) ? 'sm:col-span-2' : ''}><Field label={f.label || f.name.replace(/_/g, ' ')} error={errors[f.name]} hint={f.help}><FieldInput f={f} value={form[f.name]} onChange={(v) => setForm((s) => ({ ...s, [f.name]: v }))} /></Field></div>)}</div>
      </Modal>
      <ConfirmDialog open={!!del} danger title={`Delete this ${singular}?`} message="This action is recorded in the audit log." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { try { await api.del(`${endpoint}/${del.id}`); toast.success('Deleted.'); setDel(null); load(); } catch (e) { toast.error(e.message); } }} />
    </>
  );
}
