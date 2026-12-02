import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, GraduationCap, FileText, BookOpen, Download, Upload, Check, X, Trash2, Search } from 'lucide-react';
import { Async, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Pagination, Select, StatCard, Tabs, Textarea, useFetch } from '../../components/ui';
import { useAuth, useToast, useSite } from '../../features/AppProviders';
import { api, downloadProtected, openProtected } from '../../lib/api';
import { assetUrl, fmtDate, fmtDateTime, money, ROLE_LABEL, titleCase } from '../../lib/format';

const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#06b6d4', '#ec4899'];
const grid = <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.25)" />;

/* ───── Dashboard ───── */
export function AdminDashboard() {
  const [range, setRange] = useState({ from: '', to: '' });
  const s = useFetch(() => api.get(`/admin/dashboard?${new URLSearchParams(Object.fromEntries(Object.entries(range).filter(([, v]) => v)))}`), [range.from, range.to]);
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Overview of admissions, students and activity." actions={<div className="flex items-end gap-2"><Field label="From"><Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field><Field label="To"><Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field></div>} />
      <Async state={s} rows={4}>
        {(d) => (<>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={GraduationCap} label="Students" value={d.counts.students} sub={`${d.counts.activeStudents} active`} /><StatCard icon={FileText} label="Pending applications" value={d.counts.pendingApplications} sub={`${d.counts.newApplications} new in range`} /><StatCard icon={Users} label="Lecturers" value={d.counts.lecturers} /><StatCard icon={BookOpen} label="Programmes / courses" value={`${d.counts.programmes} / ${d.counts.courses}`} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><h2 className="font-display font-bold">Applications by month</h2>{d.charts.applicationsByMonth.length === 0 ? <p className="muted mt-3 text-sm">No data yet.</p> : <div className="mt-3 h-60"><ResponsiveContainer><LineChart data={d.charts.applicationsByMonth}>{grid}<XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis allowDecimals={false} /><Tooltip /><Line dataKey="value" stroke="#3b82f6" strokeWidth={3} dot /></LineChart></ResponsiveContainer></div>}</Card>
            <Card><h2 className="font-display font-bold">Applications by status</h2>{d.charts.applicationsByStatus.length === 0 ? <p className="muted mt-3 text-sm">No data yet.</p> : <div className="mt-3 h-60"><ResponsiveContainer><PieChart><Pie data={d.charts.applicationsByStatus} dataKey="value" nameKey="label" outerRadius={90} label>{d.charts.applicationsByStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>}</Card>
            <Card><h2 className="font-display font-bold">Students by programme</h2>{d.charts.studentsByProgramme.length === 0 ? <p className="muted mt-3 text-sm">No students yet.</p> : <div className="mt-3 h-60"><ResponsiveContainer><BarChart data={d.charts.studentsByProgramme} layout="vertical">{grid}<XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" fill="#3b82f6" radius={[0, 8, 8, 0]} /></BarChart></ResponsiveContainer></div>}</Card>
            {d.charts.paymentsByMonth ? <Card><h2 className="font-display font-bold">Payments by month (GHS)</h2>{d.charts.paymentsByMonth.length === 0 ? <p className="muted mt-3 text-sm">No payments yet.</p> : <div className="mt-3 h-60"><ResponsiveContainer><BarChart data={d.charts.paymentsByMonth}>{grid}<XAxis dataKey="label" tick={{ fontSize: 12 }} /><YAxis /><Tooltip /><Bar dataKey="value" fill="#22c55e" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>}</Card> : null}
          </div>
          {d.finance && <div className="mt-6 grid grid-cols-3 gap-4"><StatCard label="Billed" value={money(d.finance.billed)} /><StatCard label="Collected" value={money(d.finance.paid)} tone="text-emerald-400" /><StatCard label="Outstanding" value={money(d.finance.outstanding)} tone="text-red-400" /></div>}
          {d.recent.length > 0 && <Card className="mt-6"><h2 className="font-display font-bold">Recent activity</h2><ul className="mt-3 divide-y text-sm" style={{ borderColor: 'var(--border)' }}>{d.recent.map((r, i) => <li key={i} className="flex justify-between gap-3 py-2"><span><b>{r.full_name || 'System'}</b> · {r.action}</span><span className="muted">{fmtDateTime(r.created_at)}</span></li>)}</ul></Card>}
        </>)}
      </Async>
    </>
  );
}

/* ───── Generic paged list helper ───── */
function usePaged(base, extra = {}) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const key = JSON.stringify(extra);
  const s = useFetch(() => api.get(`${base}?${new URLSearchParams({ page, ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) })}`), [base, page, q, key]);
  return { s, page, setPage, q, setQ };
}
const SearchBox = ({ value, onChange }) => <div className="relative mb-4 max-w-sm"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 muted" /><Input className="!pl-10" placeholder="Search…" aria-label="Search" value={value} onChange={(e) => onChange(e.target.value)} /></div>;

/* ───── Applications ───── */
export function AdminApplications() {
  const [status, setStatus] = useState('');
  const { s, page, setPage, q, setQ } = usePaged('/applications/admin', { status });
  const { can } = useAuth();
  return (
    <>
      <PageHeader title="Applications" actions={can('reports.view') && <Button variant="ghost" onClick={() => downloadProtected('/applications/admin/export', 'applications.csv').catch(() => {})}><Download className="h-4 w-4" />Export CSV</Button>} />
      <div className="flex flex-wrap gap-3"><SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} /><Select aria-label="Status" className="!mb-4 !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{['submitted', 'under_review', 'documents_required', 'approved', 'awaiting_payment', 'rejected', 'completed'].map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</Select></div>
      <Async state={s} rows={4} empty={<EmptyState title="No applications" />}>
        {(d) => d.items.length === 0 ? <EmptyState title="No applications" /> : <><div className="table-wrap"><table className="table"><thead><tr><th>Reference</th><th>Applicant</th><th>Programme</th><th>Submitted</th><th>Status</th></tr></thead><tbody>{d.items.map((a) => <tr key={a.id}><td><Link className="font-mono font-semibold text-blue-400" to={`/admin/applications/${a.id}`}>{a.reference_no}</Link></td><td>{a.personal?.fullName}<span className="muted block text-xs">{a.personal?.email}</span></td><td>{a.programme}</td><td>{fmtDate(a.created_at)}</td><td><Badge status={a.status} /></td></tr>)}</tbody></table></div><Pagination page={page} pages={d.pages} onChange={setPage} /></>}
      </Async>
    </>
  );
}

export function AdminApplication() {
  const { id } = useParams();
  const s = useFetch(() => api.get(`/applications/admin/${id}`), [id]);
  const { can } = useAuth();
  const toast = useToast();
  const [dec, setDec] = useState('approved');
  const [comment, setComment] = useState('');
  const [internal, setInternal] = useState(false);
  const decide = async () => { try { await api.post(`/applications/admin/${id}/decision`, { decision: dec, comment, internal }); toast.success('Saved.'); setComment(''); s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <Async state={s} rows={4}>
      {(a) => (<>
        <PageHeader title={`Application ${a.reference_no}`} subtitle={a.programme} actions={<Badge status={a.status} className="!px-4 !py-1.5" />} />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {[['Personal', a.personal], ['Guardian / emergency', a.guardian], ['Education', a.education]].map(([t, obj]) => obj && <Card key={t}><h2 className="font-display font-bold">{t}</h2><dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{Object.entries(Array.isArray(obj) ? Object.assign({}, ...obj.map((x, i) => Object.fromEntries(Object.entries(x).map(([k, v]) => [`${k} ${i + 1}`, v])))) : obj).map(([k, v]) => <div key={k}><dt className="muted text-xs capitalize">{k.replace(/([A-Z])/g, ' $1')}</dt><dd className="font-medium">{String(v || '—')}</dd></div>)}</dl></Card>)}
            <Card><h2 className="font-display font-bold">Documents</h2>{a.documents.length === 0 ? <p className="muted mt-2 text-sm">None uploaded.</p> : <ul className="mt-3 space-y-2 text-sm">{a.documents.map((d) => <li key={d.id}><button className="flex items-center gap-2 hover:text-blue-400" onClick={() => openProtected(`/applications/documents/${d.id}/file`).catch((e) => toast.error(e.message))}><FileText className="h-4 w-4" />{titleCase(d.doc_type)}: {d.original_name}</button></li>)}</ul>}</Card>
          </div>
          <div className="space-y-6">
            {can('applications.review') && <Card><h2 className="font-display font-bold">Decision</h2><div className="mt-3 space-y-3"><Select aria-label="Decision" value={dec} onChange={(e) => setDec(e.target.value)}>{[['under_review', 'Mark under review'], ['approved', 'Approve'], ['rejected', 'Reject'], ['documents_required', 'Request documents'], ['awaiting_payment', 'Awaiting payment'], ['comment', 'Add comment only']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select><Textarea placeholder="Message to applicant (required for reject / documents)" value={comment} onChange={(e) => setComment(e.target.value)} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-blue-500" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Internal note (hidden from applicant)</label><Button className="w-full" onClick={decide}>Save decision</Button></div></Card>}
            {can('students.manage') && ['approved', 'awaiting_payment', 'completed'].includes(a.status) && <Card><h2 className="font-display font-bold">Enrolment</h2><p className="muted mt-1 text-sm">Create the student record and student ID.</p><Button className="mt-3 w-full" onClick={async () => { try { const r = await api.post(`/applications/admin/${id}/enrol`); toast.success(r.message || 'Enrolled.'); s.reload(); } catch (e) { toast.error(e.message); } }}>Enrol as student</Button></Card>}
            <Card><h2 className="font-display font-bold">History</h2>{a.decisions.length === 0 ? <p className="muted mt-2 text-sm">No decisions yet.</p> : <ul className="mt-3 space-y-3 text-sm">{a.decisions.map((d) => <li key={d.id}><Badge status={d.decision} />{d.is_internal ? <span className="muted ml-2 text-xs">internal</span> : null}<p className="muted mt-1 text-xs">{d.by_name} · {fmtDateTime(d.created_at)}</p>{d.comment && <p className="mt-1">{d.comment}</p>}</li>)}</ul>}</Card>
          </div>
        </div>
      </>)}
    </Async>
  );
}

/* ───── Students ───── */
function csvToRows(text) {
  const lines = text.trim().split(/\r?\n/); const head = lines.shift().split(',').map((h) => h.trim());
  return lines.filter(Boolean).map((l) => { const c = l.split(',').map((x) => x.trim().replace(/^"|"$/g, '')); return Object.fromEntries(head.map((h, i) => [h, c[i] ?? ''])); });
}
export function AdminStudents() {
  const { can } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const { s, page, setPage, q, setQ } = usePaged('/admin/students', { status });
  const progs = useFetch(() => api.get('/admin/programmes?pageSize=100'), []);
  const [edit, setEdit] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [imp, setImp] = useState(null);
  const [nf, setNf] = useState({ fullName: '', email: '', phone: '', programmeId: '', level: 100, studyMode: 'regular' });
  const patch = async (body) => { try { await api.patch(`/admin/students/${edit.id}`, body); toast.success('Saved.'); setEdit(null); s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Students" actions={<>{can('reports.view') && <Button variant="ghost" onClick={() => downloadProtected('/admin/students/export', 'students.csv').catch((e) => toast.error(e.message))}><Download className="h-4 w-4" />Export</Button>}{can('students.manage') && <><label className="btn btn-ghost cursor-pointer"><Upload className="h-4 w-4" />Import CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { setImp(await api.post('/admin/students/import', { rows: csvToRows(await f.text()) })); s.reload(); } catch (err) { toast.error(err.message); } }} /></label><Button onClick={() => setAddOpen(true)}>Add student</Button></>}</>} />
      <div className="flex flex-wrap gap-3"><SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} /><Select aria-label="Status" className="!mb-4 !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{['active', 'deferred', 'graduated', 'withdrawn'].map((x) => <option key={x}>{x}</option>)}</Select></div>
      <Async state={s} rows={4} empty={<EmptyState title="No students found" />}>
        {(d) => d.items.length === 0 ? <EmptyState title="No students found" /> : <><div className="table-wrap"><table className="table"><thead><tr><th>Student</th><th>ID</th><th>Programme</th><th>Level</th><th>Status</th><th /></tr></thead><tbody>{d.items.map((x) => <tr key={x.id}><td>{x.full_name}<span className="muted block text-xs">{x.email}</span></td><td className="font-mono">{x.student_no}</td><td>{x.programme}</td><td>{x.level}</td><td><Badge status={x.academic_status} /></td><td>{can('students.manage') && <Button size="sm" variant="ghost" onClick={() => setEdit(x)}>Edit</Button>}</td></tr>)}</tbody></table></div><Pagination page={page} pages={d.pages} onChange={setPage} /></>}
      </Async>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `Edit ${edit.full_name}` : ''}>{edit && <StudentEdit s={edit} progs={progs.data?.items || []} onSave={patch} />}</Modal>
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add student" footer={<><Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button><Button onClick={async () => { try { const r = await api.post('/admin/students', { ...nf, programmeId: Number(nf.programmeId), level: Number(nf.level) }); toast.success(`Created ${r.studentNo}. A setup email was sent.`); setAddOpen(false); s.reload(); } catch (e) { toast.error(e.message); } }}>Create</Button></>}>
        <div className="space-y-4"><Field label="Full name"><Input value={nf.fullName} onChange={(e) => setNf({ ...nf, fullName: e.target.value })} /></Field><Field label="Email"><Input type="email" value={nf.email} onChange={(e) => setNf({ ...nf, email: e.target.value })} /></Field><Field label="Phone"><Input value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} /></Field><Field label="Programme"><Select value={nf.programmeId} onChange={(e) => setNf({ ...nf, programmeId: e.target.value })}><option value="">Select…</option>{(progs.data?.items || []).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field><div className="grid grid-cols-2 gap-3"><Field label="Level"><Input type="number" step="100" value={nf.level} onChange={(e) => setNf({ ...nf, level: e.target.value })} /></Field><Field label="Study mode"><Select value={nf.studyMode} onChange={(e) => setNf({ ...nf, studyMode: e.target.value })}>{['regular', 'weekend', 'evening', 'online'].map((x) => <option key={x}>{x}</option>)}</Select></Field></div></div>
      </Modal>
      <Modal open={!!imp} onClose={() => setImp(null)} title="Import result">{imp && <div className="text-sm"><p><b>{imp.created}</b> students created.</p>{imp.errors.length > 0 && <><p className="mt-3 font-semibold text-red-400">{imp.errors.length} rows skipped:</p><ul className="mt-1 max-h-48 list-disc space-y-1 overflow-auto pl-5">{imp.errors.map((e, i) => <li key={i}>{typeof e === 'string' ? e : `Row ${e.row}: ${e.message}`}</li>)}</ul></>}<p className="muted mt-3 text-xs">CSV columns: fullName, email, phone, programme (slug or title), level, studyMode.</p></div>}</Modal>
    </>
  );
}
function StudentEdit({ s, progs, onSave }) {
  const [f, setF] = useState({ programmeId: s.programme_id ?? '', level: s.level, academicStatus: s.academic_status, accountStatus: s.account_status || 'active' });
  return <div className="space-y-4"><Field label="Programme"><Select value={f.programmeId} onChange={(e) => setF({ ...f, programmeId: e.target.value })}>{progs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field><Field label="Level"><Input type="number" step="100" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} /></Field><Field label="Academic status"><Select value={f.academicStatus} onChange={(e) => setF({ ...f, academicStatus: e.target.value })}>{['active', 'deferred', 'graduated', 'withdrawn'].map((x) => <option key={x}>{x}</option>)}</Select></Field><Field label="Account"><Select value={f.accountStatus} onChange={(e) => setF({ ...f, accountStatus: e.target.value })}><option>active</option><option>suspended</option></Select></Field><Button onClick={() => onSave({ ...(f.programmeId ? { programmeId: Number(f.programmeId) } : {}), level: Number(f.level), academicStatus: f.academicStatus, accountStatus: f.accountStatus })}>Save</Button></div>;
}

/* ───── Users & roles ───── */
export function AdminUsers() {
  const { user, hasRole } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState('');
  const { s, page, setPage, q, setQ } = usePaged('/admin/users', { role });
  const roles = useFetch(() => api.get('/admin/roles'), []);
  const [edit, setEdit] = useState(null);
  const [f, setF] = useState({});
  const open = (u) => { setF(u ? { fullName: u.full_name, phone: u.phone || '', status: u.status, roles: u.roles } : { fullName: '', email: '', phone: '', jobTitle: '', roles: ['lecturer'] }); setEdit(u || {}); };
  const assignable = (roles.data?.roles || []).filter((r) => !['student', 'prospective_student'].includes(r.slug) && (hasRole('super_admin') || !['super_admin', 'administrator'].includes(r.slug)));
  const save = async () => { try { if (edit.id) await api.patch(`/admin/users/${edit.id}`, f); else await api.post('/admin/users', f); toast.success('Saved.'); setEdit(null); s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Users & staff" actions={<Button onClick={() => open(null)}>Add staff user</Button>} />
      <div className="flex flex-wrap gap-3"><SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} /><Select aria-label="Role" className="!mb-4 !w-auto" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">All roles</option>{(roles.data?.roles || []).map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}</Select></div>
      <Async state={s} rows={4}>
        {(d) => <><div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Roles</th><th>Status</th><th>Last login</th><th /></tr></thead><tbody>{d.items.map((u) => <tr key={u.id}><td>{u.full_name}<span className="muted block text-xs">{u.email}</span></td><td className="text-xs">{u.roles.map((r) => ROLE_LABEL[r] || r).join(', ')}</td><td><Badge status={u.status} /></td><td className="muted text-xs">{u.last_login_at ? fmtDateTime(u.last_login_at) : '—'}</td><td className="whitespace-nowrap">{u.id !== user.id && <Button size="sm" variant="ghost" onClick={() => open(u)}>Edit</Button>}<Button size="sm" variant="ghost" onClick={async () => { try { await api.post(`/admin/users/${u.id}/send-reset`); toast.success('Reset link sent.'); } catch (e) { toast.error(e.message); } }}>Send reset</Button></td></tr>)}</tbody></table></div><Pagination page={page} pages={d.pages} onChange={setPage} /></>}
      </Async>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit user' : 'Add staff user'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save}>Save</Button></>}>
        <div className="space-y-4"><Field label="Full name"><Input value={f.fullName || ''} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>{!edit?.id && <Field label="Email"><Input type="email" value={f.email || ''} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>}<Field label="Phone"><Input value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>{edit?.id && <Field label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option>active</option><option>suspended</option><option>archived</option></Select></Field>}
          <fieldset><legend className="mb-1 text-sm font-semibold">Roles</legend><div className="grid gap-1 sm:grid-cols-2">{assignable.map((r) => <label key={r.slug} className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="accent-blue-500" checked={(f.roles || []).includes(r.slug)} onChange={(e) => setF({ ...f, roles: e.target.checked ? [...(f.roles || []), r.slug] : (f.roles || []).filter((x) => x !== r.slug) })} />{r.name}</label>)}</div></fieldset>
          <p className="muted text-xs">Super Admin and Administrator roles can only be assigned by a Super Admin. The server enforces this.</p></div>
      </Modal>
    </>
  );
}

export function AdminRoles() {
  const s = useFetch(() => api.get('/admin/roles'), []);
  const toast = useToast();
  const [sel, setSel] = useState('registrar');
  const [perms, setPerms] = useState([]);
  useEffect(() => { const r = s.data?.roles.find((x) => x.slug === sel); if (r) setPerms(r.permissions); }, [s.data, sel]);
  return (
    <>
      <PageHeader title="Roles & permissions" subtitle="Permissions are enforced on the server for every request." />
      <Async state={s} rows={3}>
        {(d) => (<div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <Card className="!p-2"><ul>{d.roles.map((r) => <li key={r.slug}><button onClick={() => setSel(r.slug)} className={`w-full rounded-xl px-3 py-2.5 text-left text-sm ${sel === r.slug ? 'bg-blue-500/20 font-semibold text-blue-400' : 'hover:bg-blue-500/10'}`}>{r.name}</button></li>)}</ul></Card>
          <Card>{sel === 'super_admin' ? <p className="muted text-sm">The Super Admin always holds every permission.</p> : <><div className="grid gap-1 sm:grid-cols-2">{d.permissions.map((p) => <label key={p.slug} className="flex min-h-[40px] items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-blue-500" checked={perms.includes(p.slug)} onChange={(e) => setPerms((l) => (e.target.checked ? [...l, p.slug] : l.filter((x) => x !== p.slug)))} /><span><b>{p.slug}</b><span className="muted block text-xs">{p.description}</span></span></label>)}</div><Button className="mt-4" onClick={async () => { try { await api.put(`/admin/roles/${sel}/permissions`, { permissions: perms }); toast.success('Permissions saved.'); s.reload(); } catch (e) { toast.error(e.message); } }}>Save permissions</Button></>}</Card>
        </div>)}
      </Async>
    </>
  );
}

/* ───── Results approval ───── */
export function AdminResults() {
  const [status, setStatus] = useState('pending_approval');
  const s = useFetch(() => api.get(`/admin/results?status=${status}`), [status]);
  const toast = useToast();
  const [view, setView] = useState(null);
  const rows = useFetch(() => (view ? api.get(`/admin/results/course/${view.course_id}`) : Promise.resolve([])), [view?.course_id]);
  const decide = async (action) => { try { const r = await api.post(`/admin/results/course/${view.course_id}/decision`, { action }); toast.success(r.message); setView(null); s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Results approval" subtitle="Students see marks only after you publish them." />
      <div className="mb-4"><Tabs value={status} onChange={setStatus} tabs={[{ key: 'pending_approval', label: 'Pending' }, { key: 'draft', label: 'Drafts' }, { key: 'published', label: 'Published' }]} /></div>
      <Async state={s} rows={3} empty={<EmptyState title="Nothing here" />}>
        {(l) => l.length === 0 ? <EmptyState title="Nothing here" /> : <div className="table-wrap"><table className="table"><thead><tr><th>Course</th><th>Session</th><th>Lecturer</th><th>Entries</th><th>Avg</th><th /></tr></thead><tbody>{l.map((c) => <tr key={`${c.course_id}${c.semester}`}><td><b>{c.code}</b> {c.title}</td><td>{c.session} · {c.semester}</td><td>{c.lecturer || '—'}</td><td>{c.entries}</td><td>{c.average}</td><td>{status === 'pending_approval' && <Button size="sm" onClick={() => setView(c)}>Review</Button>}</td></tr>)}</tbody></table></div>}
      </Async>
      <Modal open={!!view} onClose={() => setView(null)} wide title={view ? `${view.code} — ${view.title}` : ''} footer={<><Button variant="ghost" onClick={() => decide('return')}><X className="h-4 w-4" />Return to lecturer</Button><Button onClick={() => decide('publish')}><Check className="h-4 w-4" />Publish results</Button></>}>
        <Async state={rows} rows={3}>{(l) => <div className="table-wrap"><table className="table"><thead><tr><th>Student</th><th>CA</th><th>Exam</th><th>Total</th><th>Grade</th></tr></thead><tbody>{l.map((r) => <tr key={r.id}><td>{r.full_name}<span className="muted block text-xs">{r.student_no}</span></td><td>{r.continuous_score}</td><td>{r.exam_score}</td><td>{r.total_score}</td><td><b>{r.grade_letter}</b></td></tr>)}</tbody></table></div>}</Async>
      </Modal>
    </>
  );
}

/* ───── Finance ───── */
export function AdminFinance() {
  const { can } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('invoices');
  const sum = useFetch(() => api.get('/admin/finance/summary'), []);
  const inv = useFetch(() => api.get('/admin/finance/invoices'), []);
  const pay = useFetch(() => api.get('/admin/finance/payments'), []);
  const fees = useFetch(() => api.get('/admin/fee-structures?pageSize=100'), []);
  const [gen, setGen] = useState(false);
  const [fid, setFid] = useState('');
  const [rec, setRec] = useState(null);
  const act = async (fn, msg) => { try { await fn(); toast.success(msg); pay.reload(); inv.reload(); sum.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Finance" actions={can('finance.manage') && <><Button variant="ghost" onClick={() => setGen(true)}>Generate invoices</Button><Button onClick={() => setRec({ invoiceId: '', amount: '', method: 'bank_transfer' })}>Record payment</Button></>} />
      <Async state={sum} rows={1}>{(d) => <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4"><StatCard label="Billed" value={money(d.billed)} /><StatCard label="Collected" value={money(d.paid)} tone="text-emerald-400" /><StatCard label="Outstanding" value={money(d.outstanding)} tone="text-red-400" /><StatCard label="Pending transfers" value={d.pendingBankTransfers} /></div>}</Async>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ key: 'invoices', label: 'Invoices' }, { key: 'payments', label: 'Payments' }]} /></div>
      {tab === 'invoices' && <Async state={inv} rows={3} empty={<EmptyState title="No invoices" />}>{(l) => <div className="table-wrap"><table className="table"><thead><tr><th>Invoice</th><th>Student</th><th>Description</th><th>Amount</th><th>Paid</th><th>Status</th><th /></tr></thead><tbody>{l.map((i) => <tr key={i.id}><td className="font-mono text-xs">{i.invoice_no}</td><td>{i.full_name}<span className="muted block text-xs">{i.student_no}</span></td><td>{i.description}</td><td>{money(Number(i.amount) - Number(i.discount))}</td><td>{money(i.paid)}</td><td><Badge status={i.status} /></td><td>{can('finance.manage') && i.status !== 'void' && i.status !== 'paid' && <Button size="sm" variant="ghost" onClick={() => act(() => api.post(`/admin/finance/invoices/${i.id}/void`), 'Invoice voided.')}>Void</Button>}</td></tr>)}</tbody></table></div>}</Async>}
      {tab === 'payments' && <Async state={pay} rows={3} empty={<EmptyState title="No payments" />}>{(l) => <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>Student</th><th>Invoice</th><th>Method</th><th>Amount</th><th>Status</th><th /></tr></thead><tbody>{l.map((p) => <tr key={p.id}><td>{fmtDate(p.paid_at || p.created_at)}</td><td>{p.full_name}</td><td className="font-mono text-xs">{p.invoice_no}</td><td className="capitalize">{String(p.method).replace('_', ' ')}</td><td>{money(p.amount)}</td><td><Badge status={p.status} /></td><td className="whitespace-nowrap">{can('finance.manage') && p.status === 'pending' && ['bank_transfer', 'cash'].includes(p.method) && <><Button size="sm" onClick={() => act(() => api.post(`/admin/finance/payments/${p.id}/verify`), 'Verified.')}>Verify</Button><Button size="sm" variant="ghost" onClick={() => act(() => api.post(`/admin/finance/payments/${p.id}/reject`), 'Rejected.')}>Reject</Button></>}{can('finance.manage') && p.status === 'success' && <Button size="sm" variant="ghost" onClick={() => act(() => api.post(`/admin/finance/payments/${p.id}/refund`), 'Refund recorded.')}>Refund</Button>}</td></tr>)}</tbody></table></div>}</Async>}
      <Modal open={gen} onClose={() => setGen(false)} title="Generate invoices" footer={<><Button variant="ghost" onClick={() => setGen(false)}>Cancel</Button><Button disabled={!fid} onClick={() => act(async () => { await api.post('/admin/finance/invoices/generate', { feeStructureId: Number(fid) }); setGen(false); }, 'Invoices generated.')}>Generate</Button></>}>
        <Field label="Fee structure" hint="Creates an invoice for every matching active student."><Select value={fid} onChange={(e) => setFid(e.target.value)}><option value="">Select…</option>{(fees.data?.items || []).map((f) => <option key={f.id} value={f.id}>{f.name} — {money(f.amount)}</option>)}</Select></Field>
      </Modal>
      <Modal open={!!rec} onClose={() => setRec(null)} title="Record offline payment" footer={<><Button variant="ghost" onClick={() => setRec(null)}>Cancel</Button><Button onClick={() => act(async () => { await api.post('/admin/finance/payments/record', { invoiceId: Number(rec.invoiceId), amount: Number(rec.amount), method: rec.method }); setRec(null); }, 'Payment recorded as pending — verify it to issue a receipt.')}>Record</Button></>}>
        {rec && <div className="space-y-4"><Field label="Invoice"><Select value={rec.invoiceId} onChange={(e) => setRec({ ...rec, invoiceId: e.target.value })}><option value="">Select…</option>{(inv.data || []).filter((i) => ['unpaid', 'partial'].includes(i.status)).map((i) => <option key={i.id} value={i.id}>{i.invoice_no} · {i.full_name}</option>)}</Select></Field><Field label="Amount"><Input type="number" min="0" step="0.01" value={rec.amount} onChange={(e) => setRec({ ...rec, amount: e.target.value })} /></Field><Field label="Method"><Select value={rec.method} onChange={(e) => setRec({ ...rec, method: e.target.value })}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="mobile_money">Mobile money</option></Select></Field></div>}
      </Modal>
    </>
  );
}

/* ───── Settings (branding, contact, hero…) ───── */
function ImageSetting({ item, value, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pick = async (e) => { const f = e.target.files?.[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); setBusy(true); try { const r = await api.upload(`/admin/upload?kind=${item.type === 'media' ? 'media' : item.key === 'logo_path' ? 'logo' : 'image'}`, fd); onChange(r.path); toast.success('Uploaded — click Save to apply.'); } catch (err) { toast.error(err.message); } finally { setBusy(false); } };
  const isVideo = /\.(mp4|webm)$/i.test(value || '');
  return <div className="flex flex-wrap items-center gap-3">{value ? (isVideo ? <video src={assetUrl(value)} className="h-16 w-28 rounded-xl object-cover" muted /> : <img src={assetUrl(value)} alt="" className="h-16 w-28 rounded-xl bg-white/10 object-contain" />) : <span className="muted text-xs">Not set</span>}<label className="btn btn-ghost btn-sm cursor-pointer"><Upload className="h-4 w-4" />{busy ? 'Uploading…' : 'Upload'}<input type="file" className="sr-only" accept={item.type === 'media' ? 'image/*,video/mp4' : item.key === 'favicon_path' ? 'image/png,image/x-icon,image/svg+xml,image/webp' : 'image/jpeg,image/png,image/webp,image/svg+xml'} onChange={pick} /></label>{value && <button type="button" className="text-xs text-red-400" onClick={() => onChange('')}>Remove</button>}</div>;
}
export function AdminSettings() {
  const s = useFetch(() => api.get('/admin/settings'), []);
  const { reload } = useSite();
  const toast = useToast();
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (s.data) setVals(Object.fromEntries(s.data.map((i) => [i.key, i.value]))); }, [s.data]);
  const groups = s.data ? [...new Set(s.data.map((i) => i.group))] : [];
  const [tab, setTab] = useState('');
  const cur = tab || groups[0];
  const save = async () => { setBusy(true); try { await api.put('/admin/settings', { values: vals }); toast.success('Settings saved.'); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader title="Website settings" subtitle="Branding, homepage, contact details and social links." actions={<Button loading={busy} onClick={save}>Save changes</Button>} />
      <Async state={s} rows={3}>
        {(items) => (<>
          <div className="mb-5"><Tabs value={cur} onChange={setTab} tabs={groups.map((g) => ({ key: g, label: g }))} /></div>
          <Card><div className="grid gap-5 sm:grid-cols-2">{items.filter((i) => i.group === cur).map((i) => <div key={i.key} className={['image', 'media'].includes(i.type) ? 'sm:col-span-2' : ''}><Field label={i.label} hint={i.placeholder ? 'Placeholder until confirmed by the college.' : undefined}>
            {['image', 'media'].includes(i.type) ? <ImageSetting item={i} value={vals[i.key]} onChange={(v) => setVals({ ...vals, [i.key]: v })} /> : i.type === 'color' ? <div className="flex gap-2"><input type="color" aria-label={i.label} value={vals[i.key] || '#123B75'} onChange={(e) => setVals({ ...vals, [i.key]: e.target.value })} className="h-11 w-14 rounded-xl" /><Input value={vals[i.key] || ''} onChange={(e) => setVals({ ...vals, [i.key]: e.target.value })} /></div> : <Input value={vals[i.key] ?? ''} onChange={(e) => setVals({ ...vals, [i.key]: e.target.value })} />}</Field></div>)}</div></Card>
        </>)}
      </Async>
    </>
  );
}

/* ───── Page content editor ───── */
export function AdminPages() {
  const list = useFetch(() => api.get('/admin/pages'), []);
  const [key, setKey] = useState('');
  const [newKey, setNewKey] = useState('');
  const page = useFetch(() => (key ? api.get(`/admin/pages/${key}`) : Promise.resolve(null)), [key]);
  const [title, setTitle] = useState('');
  const [json, setJson] = useState('{}');
  const [ph, setPh] = useState(true);
  const toast = useToast();
  useEffect(() => { if (page.data) { setTitle(page.data.title || ''); setJson(JSON.stringify(page.data.content || {}, null, 2)); setPh(!!page.data.is_placeholder); } }, [page.data]);
  return (
    <>
      <PageHeader title="Page content" subtitle="Edit About, Admissions, leadership text and other public pages." />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="!p-2"><Async state={list} rows={2}>{(l) => <ul>{l.map((p) => <li key={p.page_key}><button onClick={() => setKey(p.page_key)} className={`w-full rounded-xl px-3 py-2 text-left text-sm ${key === p.page_key ? 'bg-blue-500/20 text-blue-400' : 'hover:bg-blue-500/10'}`}>{p.page_key}{p.is_placeholder ? <span className="muted ml-1 text-xs">(placeholder)</span> : null}</button></li>)}</ul>}</Async>
          <div className="mt-2 flex gap-2 border-t p-2" style={{ borderColor: 'var(--border)' }}><Input aria-label="New page key" placeholder="new_key" value={newKey} onChange={(e) => setNewKey(e.target.value.toLowerCase().replace(/[^a-z_]/g, ''))} /><Button size="sm" disabled={newKey.length < 2} onClick={() => { setKey(newKey); setNewKey(''); }}>Add</Button></div></Card>
        <Card>{!key ? <EmptyState title="Select a page" /> : <Async state={page} rows={2}>{() => <div className="space-y-4"><Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field><Field label="Content (JSON)" hint={'Keep the existing shape, e.g. {"heading": "…", "body": "…"}'}><Textarea rows={16} className="font-mono text-xs" value={json} onChange={(e) => setJson(e.target.value)} /></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-blue-500" checked={ph} onChange={(e) => setPh(e.target.checked)} />Mark as placeholder (shows a notice on the public page)</label><Button onClick={async () => { let content; try { content = JSON.parse(json); } catch { return toast.error('Content is not valid JSON.'); } try { await api.put(`/admin/pages/${key}`, { title, content, isPlaceholder: ph }); toast.success('Page saved.'); list.reload(); } catch (e) { toast.error(e.message); } }}>Save page</Button></div>}</Async>}</Card>
      </div>
    </>
  );
}

/* ───── Gallery manager ───── */
export function AdminGallery() {
  const s = useFetch(() => api.get('/admin/gallery'), []);
  const cats = useFetch(() => api.get('/admin/gallery-categories?pageSize=100'), []);
  const toast = useToast();
  const [cat, setCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const upload = async (e) => { const files = [...e.target.files]; e.target.value = ''; if (!files.length) return; const fd = new FormData(); files.forEach((f) => fd.append('files', f)); if (cat) fd.append('categoryId', cat); setBusy(true); try { await api.upload('/admin/gallery', fd); toast.success('Uploaded.'); s.reload(); } catch (err) { toast.error(err.message); } finally { setBusy(false); } };
  const move = async (i, dir) => { const ids = s.data.map((g) => g.id); const j = i + dir; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; try { await api.patch('/admin/gallery/reorder', { ids }); s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Gallery" subtitle="Real photos you upload replace the placeholders. Remove or replace placeholders when you have real images." actions={<div className="flex items-center gap-2"><Select aria-label="Category" className="!w-auto" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">No category</option>{(cats.data?.items || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select><label className="btn btn-primary cursor-pointer"><Upload className="h-4 w-4" />{busy ? 'Uploading…' : 'Upload'}<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4" className="sr-only" onChange={upload} /></label></div>} />
      <Async state={s} rows={3} empty={<EmptyState title="No media yet" />}>
        {(l) => <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{l.map((g, i) => <Card key={g.id} className="!p-2"><div className="relative">{g.kind === 'video' ? <video src={g.url} className="aspect-[4/3] w-full rounded-xl object-cover" muted /> : <img src={g.thumb} alt={g.caption || ''} className="aspect-[4/3] w-full rounded-xl object-cover" loading="lazy" />}{g.is_placeholder ? <span className="badge absolute left-2 top-2 bg-amber-500 text-white">Placeholder</span> : null}</div><p className="mt-2 truncate px-1 text-sm font-medium">{g.caption || 'No caption'}</p><div className="mt-1 flex flex-wrap gap-1"><Button size="sm" variant="ghost" aria-label="Move earlier" onClick={() => move(i, -1)}>←</Button><Button size="sm" variant="ghost" aria-label="Move later" onClick={() => move(i, 1)}>→</Button><Button size="sm" variant="ghost" onClick={() => setEdit({ ...g })}>Edit</Button><Button size="sm" variant="ghost" aria-label="Delete" onClick={() => setDel(g)}><Trash2 className="h-4 w-4 text-red-400" /></Button></div></Card>)}</div>}
      </Async>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit media" footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={async () => { try { await api.patch(`/admin/gallery/${edit.id}`, { caption: edit.caption || '', description: edit.description || '', categoryId: edit.category_id ? Number(edit.category_id) : null, isFeatured: !!edit.is_featured }); toast.success('Saved.'); setEdit(null); s.reload(); } catch (e) { toast.error(e.message); } }}>Save</Button></>}>
        {edit && <div className="space-y-4"><Field label="Caption"><Input value={edit.caption || ''} onChange={(e) => setEdit({ ...edit, caption: e.target.value })} /></Field><Field label="Description"><Textarea value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field><Field label="Category"><Select value={edit.category_id || ''} onChange={(e) => setEdit({ ...edit, category_id: e.target.value })}><option value="">None</option>{(cats.data?.items || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-blue-500" checked={!!edit.is_featured} onChange={(e) => setEdit({ ...edit, is_featured: e.target.checked })} />Featured on homepage</label>
          <label className="btn btn-ghost cursor-pointer"><Upload className="h-4 w-4" />Replace image<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); try { await api.upload(`/admin/gallery/${edit.id}/replace`, fd); toast.success('Image replaced.'); setEdit(null); s.reload(); } catch (err) { toast.error(err.message); } }} /></label></div>}
      </Modal>
      <ConfirmDialog open={!!del} danger title="Delete this media?" message="It will disappear from the public gallery." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { try { await api.del(`/admin/gallery/${del.id}`); toast.success('Deleted.'); setDel(null); s.reload(); } catch (e) { toast.error(e.message); } }} />
    </>
  );
}

/* ───── Tickets, document requests, subscribers ───── */
export function AdminTickets() {
  const [status, setStatus] = useState('');
  const s = useFetch(() => api.get(`/admin/tickets${status ? `?status=${status}` : ''}`), [status]);
  const toast = useToast();
  const [t, setT] = useState(null);
  const [resp, setResp] = useState('');
  const [st, setSt] = useState('in_progress');
  return (
    <>
      <PageHeader title="Support & complaints" />
      <Select aria-label="Status" className="mb-4 !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{['open', 'in_progress', 'resolved', 'closed'].map((x) => <option key={x}>{x}</option>)}</Select>
      <Async state={s} rows={3} empty={<EmptyState title="No tickets" />}>{(l) => l.length === 0 ? <EmptyState title="No tickets" /> : <div className="space-y-3">{l.map((x) => <Card key={x.id} className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{x.subject} <span className="muted font-mono text-xs">{x.ticket_no}</span></p><p className="muted text-xs">{x.name} · {x.email} · {x.category} · {fmtDateTime(x.created_at)}</p></div><div className="flex items-center gap-2"><Badge status={x.status} /><Button size="sm" variant="ghost" onClick={() => { setT(x); setResp(x.response || ''); setSt(x.status === 'open' ? 'in_progress' : x.status); }}>Open</Button></div></Card>)}</div>}</Async>
      <Modal open={!!t} onClose={() => setT(null)} title={t?.subject || ''} footer={<><Button variant="ghost" onClick={() => setT(null)}>Close</Button><Button onClick={async () => { try { await api.patch(`/admin/tickets/${t.id}`, { status: st, response: resp }); toast.success('Ticket updated.'); setT(null); s.reload(); } catch (e) { toast.error(e.message); } }}>Save</Button></>}>
        {t && <div className="space-y-4"><p className="whitespace-pre-wrap text-sm">{t.body}</p><Field label="Status"><Select value={st} onChange={(e) => setSt(e.target.value)}>{['open', 'in_progress', 'resolved', 'closed'].map((x) => <option key={x}>{x}</option>)}</Select></Field><Field label="Response"><Textarea value={resp} onChange={(e) => setResp(e.target.value)} /></Field></div>}
      </Modal>
    </>
  );
}

export function AdminDocRequests() {
  const s = useFetch(() => api.get('/admin/document-requests'), []);
  const toast = useToast();
  const act = async (id, status) => { try { await api.patch(`/admin/document-requests/${id}`, { status }); toast.success('Updated.'); s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Document requests" subtitle="Approve and issue transcripts, certificates and letters." />
      <Async state={s} rows={3} empty={<EmptyState title="No requests" />}>{(l) => l.length === 0 ? <EmptyState title="No requests" /> : <div className="table-wrap"><table className="table"><thead><tr><th>Student</th><th>Document</th><th>Requested</th><th>Status</th><th /></tr></thead><tbody>{l.map((r) => <tr key={r.id}><td>{r.full_name}<span className="muted block text-xs">{r.student_no}</span></td><td className="capitalize">{r.doc_type.replace('_', ' ')}{r.note && <span className="muted block text-xs">{r.note}</span>}</td><td>{fmtDate(r.created_at)}</td><td><Badge status={r.status} /></td><td className="whitespace-nowrap">{r.status === 'pending' && <><Button size="sm" onClick={() => act(r.id, 'approved')}>Approve</Button><Button size="sm" variant="ghost" onClick={() => act(r.id, 'rejected')}>Reject</Button></>}{r.status === 'approved' && <Button size="sm" onClick={() => act(r.id, 'issued')}>Mark issued</Button>}{['transcript', 'statement', 'id_card'].includes(r.doc_type) && <Link className="btn btn-ghost btn-sm" to={`/documents/${r.doc_type === 'id_card' ? 'id-card' : r.doc_type}/${r.student_id}`}>Preview</Link>}</td></tr>)}</tbody></table></div>}</Async>
    </>
  );
}

export function AdminSubscribers() {
  const s = useFetch(() => api.get('/admin/subscribers'), []);
  return (
    <>
      <PageHeader title="Newsletter subscribers" />
      <Async state={s} rows={3} empty={<EmptyState title="No subscribers yet" />}>{(l) => { const rows = Array.isArray(l) ? l : l.items || []; return rows.length === 0 ? <EmptyState title="No subscribers yet" /> : <div className="table-wrap"><table className="table"><thead><tr><th>Email</th><th>Subscribed</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id || r.email}><td>{r.email}</td><td>{fmtDate(r.created_at)}</td></tr>)}</tbody></table></div>; }}</Async>
    </>
  );
}

/* ───── Audit, analytics, backups ───── */
export function AdminAudit() {
  const { s, page, setPage, q, setQ } = usePaged('/admin/audit');
  return (
    <>
      <PageHeader title="Audit logs" subtitle="Who did what, and when." />
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} />
      <Async state={s} rows={4} empty={<EmptyState title="No entries" />}>{(d) => <><div className="table-wrap"><table className="table"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead><tbody>{d.items.map((a) => <tr key={a.id}><td className="whitespace-nowrap text-xs">{fmtDateTime(a.created_at)}</td><td>{a.full_name || 'System'}</td><td className="font-mono text-xs">{a.action}</td><td className="text-xs">{a.entity}{a.entity_id ? ` #${a.entity_id}` : ''}</td><td className="muted text-xs">{a.ip_address}</td></tr>)}</tbody></table></div><Pagination page={page} pages={d.pages} onChange={setPage} /></>}</Async>
    </>
  );
}

export function AdminAnalytics() {
  const perf = useFetch(() => api.get('/admin/analytics/performance'), []);
  const vis = useFetch(() => api.get('/admin/analytics/visitors'), []);
  return (
    <>
      <PageHeader title="Analytics" subtitle="Visitor counts are anonymous — no cookies or personal data are stored." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="font-display font-bold">Visitors (14 days)</h2><Async state={vis} rows={1}>{(d) => d.daily.length === 0 ? <p className="muted mt-3 text-sm">No traffic recorded yet.</p> : <div className="mt-3 h-60"><ResponsiveContainer><LineChart data={d.daily.map((x) => ({ ...x, label: String(x.label).slice(5, 10) }))}>{grid}<XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Line dataKey="views" stroke="#3b82f6" strokeWidth={3} /><Line dataKey="visitors" stroke="#22c55e" strokeWidth={3} /></LineChart></ResponsiveContainer></div>}</Async></Card>
        <Card><h2 className="font-display font-bold">Top pages (30 days)</h2><Async state={vis} rows={1}>{(d) => d.top.length === 0 ? <p className="muted mt-3 text-sm">No data yet.</p> : <ul className="mt-3 divide-y text-sm" style={{ borderColor: 'var(--border)' }}>{d.top.map((p) => <li key={p.path} className="flex justify-between py-2"><span className="truncate">{p.path}</span><b>{p.views}</b></li>)}</ul>}</Async></Card>
        <Card><h2 className="font-display font-bold">Grade distribution</h2><Async state={perf} rows={1}>{(d) => d.grades.length === 0 ? <p className="muted mt-3 text-sm">Published results will appear here.</p> : <div className="mt-3 h-60"><ResponsiveContainer><BarChart data={d.grades}>{grid}<XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" fill="#3b82f6" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>}</Async></Card>
        <Card><h2 className="font-display font-bold">Average score by course</h2><Async state={perf} rows={1}>{(d) => d.byCourse.length === 0 ? <p className="muted mt-3 text-sm">No published results yet.</p> : <div className="mt-3 h-60"><ResponsiveContainer><BarChart data={d.byCourse}>{grid}<XAxis dataKey="code" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="average" fill="#22c55e" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>}</Async></Card>
      </div>
    </>
  );
}

export function AdminBackups() {
  const s = useFetch(() => api.get('/admin/backups'), []);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader title="Backups" subtitle="SQLite snapshots are stored in the server's backups folder." actions={<Button loading={busy} onClick={async () => { setBusy(true); try { const r = await api.post('/admin/backups'); toast.success(r.message); s.reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } }}>Create backup now</Button>} />
      <Async state={s} rows={2} empty={<EmptyState title="No backups yet" />}>{(l) => l.length === 0 ? <EmptyState title="No backups yet" /> : <div className="table-wrap"><table className="table"><thead><tr><th>File</th><th>Size</th><th /></tr></thead><tbody>{l.map((b) => <tr key={b.name}><td className="font-mono text-xs">{b.name}</td><td>{(b.size / 1024).toFixed(0)} KB</td><td className="text-right"><Button size="sm" variant="ghost" onClick={() => downloadProtected(`/admin/backups/${encodeURIComponent(b.name)}`, b.name).catch((e) => toast.error(e.message))}><Download className="h-4 w-4" />Download</Button></td></tr>)}</tbody></table></div>}</Async>
      <p className="muted mt-4 text-sm">Backups use SQLite <code>VACUUM INTO</code> snapshots — no external tools are needed. Copy backups off the server regularly — see the backup guide.</p>
    </>
  );
}
