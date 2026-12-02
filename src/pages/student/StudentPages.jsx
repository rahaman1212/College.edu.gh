import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Award, BookOpen, CalendarClock, CheckCircle2, Download, FileText, GraduationCap, IdCard, Receipt, Wallet, XCircle, ClipboardList, Upload, Send, PlayCircle, Vote, Landmark, Smartphone, CreditCard } from 'lucide-react';
import { Async, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, useFetch, Spinner } from '../../components/ui';
import { useAuth, useToast } from '../../features/AppProviders';
import { api, openProtected } from '../../lib/api';
import { fmtDate, fmtDateTime, money } from '../../lib/format';
import { EventCalendar } from '../public/Media';

/* ───────── Dashboard ───────── */
export function StudentDashboard() {
  const { user } = useAuth();
  const s = useFetch(() => api.get('/student/dashboard'), []);
  const r = useFetch(() => api.get('/student/results'), []);
  return (
    <Async state={s} rows={4}>
      {(d) => (
        <>
          <Card className="mb-6 flex flex-wrap items-center gap-5 !p-6" style={{ background: 'linear-gradient(135deg,#123b75,#071a35)', color: '#fff' }}>
            {d.student.avatar ? <img src={d.student.avatar} alt="" className="h-20 w-20 rounded-full object-cover ring-4 ring-white/20" /> : <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-3xl font-bold">{user.fullName[0]}</span>}
            <div className="min-w-0 flex-1"><p className="text-sm text-blue-200">Welcome back,</p><h1 className="font-display text-2xl font-extrabold sm:text-3xl">{user.fullName}</h1><p className="mt-1 text-sm text-blue-100">{d.student.programme} · Level {d.student.level} · {d.student.session || 'Session —'} · {d.student.semester || 'Semester —'}</p></div>
            <div className="text-right"><p className="text-xs text-blue-200">Student ID</p><p className="font-mono text-xl font-bold">{d.student.studentNo}</p><Badge status={d.student.registrationStatus === 'registered' ? 'approved' : 'pending'} className="mt-1">{d.student.registrationStatus === 'registered' ? 'Registered' : 'Not registered'}</Badge></div>
          </Card>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={Award} label="CGPA" value={d.cgpa.toFixed(2)} />
            <StatCard icon={BookOpen} label="Registered courses" value={d.registeredCourses} />
            <StatCard icon={Wallet} label="Outstanding fees" value={money(d.balance)} tone={d.balance > 0 ? 'text-red-400' : 'text-emerald-400'} />
            <StatCard icon={CalendarClock} label="Due soon" value={d.deadlines.length} sub="assignments" />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2"><h2 className="font-display text-lg font-bold">Semester GPA</h2>
              <Async state={r} rows={1} empty={<p className="muted mt-3 text-sm">Results appear here once published.</p>}>{(x) => x.terms.length === 0 ? <p className="muted mt-3 text-sm">Results appear here once they are published.</p> : (
                <div className="mt-4 h-56"><ResponsiveContainer><BarChart data={x.terms.map((t) => ({ term: t.term.split(' · ')[1] || t.term, gpa: t.gpa }))}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.25)" /><XAxis dataKey="term" tick={{ fontSize: 12 }} /><YAxis domain={[0, 4]} tick={{ fontSize: 12 }} /><Tooltip /><Bar dataKey="gpa" fill="#3b82f6" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>)}</Async></Card>
            <Card><h2 className="font-display text-lg font-bold">Upcoming deadlines</h2>
              {d.deadlines.length === 0 ? <p className="muted mt-3 text-sm">Nothing due — nice work!</p> : <ul className="mt-3 space-y-3">{d.deadlines.map((x) => <li key={x.id}><Link to={`/student/learning/${x.course_id}`} className="block rounded-xl p-2 hover:bg-blue-500/10"><p className="text-sm font-semibold">{x.title}</p><p className="muted text-xs">{x.code} · due {fmtDateTime(x.due_at)}</p></Link></li>)}</ul>}</Card>
          </div>
          <Card className="mt-6"><div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Notifications</h2><Link to="/student/notifications" className="text-sm text-blue-400">View all</Link></div>
            {d.notifications.length === 0 ? <p className="muted mt-3 text-sm">No notifications yet.</p> : <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>{d.notifications.map((n) => <li key={n.id} className="py-2.5"><p className={`text-sm ${n.read_at ? '' : 'font-bold'}`}>{n.title}</p><p className="muted text-xs">{n.body}</p></li>)}</ul>}</Card>
        </>
      )}
    </Async>
  );
}

/* ───────── Profile ───────── */
export function StudentProfile() {
  const s = useFetch(() => api.get('/student/profile'), []);
  const toast = useToast();
  const { refresh } = useAuth();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ phone: z.string().trim().min(7, 'Enter a valid phone number'), address: z.string().optional(), emergencyContactName: z.string().optional(), emergencyContactPhone: z.string().optional() })) });
  useEffect(() => { if (s.data) reset({ phone: s.data.phone || '', address: s.data.address || '', emergencyContactName: s.data.emergencyContactName || '', emergencyContactPhone: s.data.emergencyContactPhone || '' }); }, [s.data, reset]);
  const photo = async (e) => { const f = e.target.files?.[0]; if (!f) return; const fd = new FormData(); fd.append('photo', f); try { await api.upload('/student/profile/photo', fd); await refresh(); s.reload(); toast.success('Photo updated.'); } catch (err) { toast.error(err.message); } };
  return (
    <>
      <PageHeader title="My profile" />
      <Async state={s} rows={4}>
        {(p) => (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><h2 className="font-display text-lg font-bold">Academic details</h2><p className="muted mb-3 text-xs">These can only be changed by the registrar.</p>
              <dl className="space-y-2 text-sm">{[['Name', p.fullName], ['Student ID', p.studentNo], ['Programme', p.programme], ['Level', p.level], ['Session', p.session], ['Study mode', p.studyMode], ['Email', p.email]].map(([k, v]) => <div key={k} className="flex justify-between border-b py-1.5" style={{ borderColor: 'var(--border)' }}><dt className="muted">{k}</dt><dd className="font-semibold capitalize">{v || '—'}</dd></div>)}</dl>
              <label className="btn btn-ghost mt-4 cursor-pointer">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={photo} /></label></Card>
            <Card><h2 className="font-display text-lg font-bold">Contact information</h2>
              <form noValidate className="mt-4 space-y-4" onSubmit={handleSubmit(async (v) => { try { await api.patch('/student/profile', v); toast.success('Profile updated.'); s.reload(); } catch (e) { toast.error(e.message); } })}>
                <Field label="Phone" error={errors.phone?.message}><Input {...register('phone')} /></Field>
                <Field label="Address"><Input {...register('address')} /></Field>
                <Field label="Emergency contact name"><Input {...register('emergencyContactName')} /></Field>
                <Field label="Emergency contact phone"><Input {...register('emergencyContactPhone')} /></Field>
                <Button type="submit" loading={isSubmitting}>Save changes</Button>
              </form></Card>
          </div>
        )}
      </Async>
    </>
  );
}

/* ───────── Course registration ───────── */
export function StudentCourses() {
  const s = useFetch(() => api.get('/student/courses'), []);
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const register = async () => { setBusy(true); try { await api.post('/student/courses/register', { courseIds: sel }); toast.success('Courses registered.'); setSel([]); s.reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader title="Course registration" subtitle={s.data?.semester ? `${s.data.semester.session_name} · ${s.data.semester.name}` : ''} />
      <Async state={s} rows={3}>
        {(d) => (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><h2 className="font-display text-lg font-bold">Registered ({d.totalCredits} credits)</h2>
              {d.registered.length === 0 ? <p className="muted mt-3 text-sm">You have not registered for any courses this semester.</p> : <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>{d.registered.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold">{c.code} — {c.title}</p><p className="muted text-xs">{c.credit_hours} credits{c.lecturer ? ` · ${c.lecturer}` : ''}</p></div><Button variant="ghost" size="sm" onClick={async () => { try { await api.del(`/student/courses/${c.id}`); toast.success('Course dropped.'); s.reload(); } catch (e) { toast.error(e.message); } }}>Drop</Button></li>)}</ul>}</Card>
            <Card><h2 className="font-display text-lg font-bold">Available courses</h2>
              {d.available.length === 0 ? <p className="muted mt-3 text-sm">No more courses available for your level.</p> : <><ul className="mt-3 space-y-2">{d.available.map((c) => <li key={c.id}><label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-blue-500/10"><input type="checkbox" className="h-4 w-4 accent-blue-500" checked={sel.includes(c.id)} onChange={(e) => setSel((l) => (e.target.checked ? [...l, c.id] : l.filter((x) => x !== c.id)))} /><span className="text-sm"><b>{c.code}</b> — {c.title} <span className="muted">({c.credit_hours} cr)</span></span></label></li>)}</ul><Button className="mt-4" disabled={!sel.length} loading={busy} onClick={register}>Register selected ({sel.length})</Button></>}</Card>
          </div>
        )}
      </Async>
    </>
  );
}

/* ───────── Results, attendance, graduation ───────── */
export function StudentResults() {
  const s = useFetch(() => api.get('/student/results'), []);
  return (
    <>
      <PageHeader title="Results & GPA" actions={<Link to="/documents/transcript" className="btn btn-primary"><Download className="h-4 w-4" />Official transcript</Link>} />
      <Async state={s} rows={3} empty={<EmptyState title="No published results yet" message="Results appear here after they are approved by the registrar." />}>
        {(d) => d.terms.length === 0 ? <EmptyState title="No published results yet" message="Results appear here after they are approved by the registrar." /> : (
          <>
            <div className="mb-6 grid grid-cols-2 gap-4"><StatCard icon={Award} label="Cumulative GPA" value={d.cgpa.toFixed(2)} /><StatCard icon={GraduationCap} label="Credits attempted" value={d.credits} /></div>
            {d.terms.map((t) => (
              <Card key={t.term} className="mb-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-bold">{t.term}</h2><Badge status="approved">GPA {t.gpa.toFixed(2)}</Badge></div>
                <div className="table-wrap"><table className="table"><thead><tr><th>Code</th><th>Course</th><th>Credits</th><th>CA</th><th>Exam</th><th>Total</th><th>Grade</th></tr></thead><tbody>{t.results.map((r) => <tr key={r.id}><td className="font-semibold">{r.code}</td><td>{r.title}</td><td>{r.credit_hours}</td><td>{r.continuous_score}</td><td>{r.exam_score}</td><td>{r.total_score}</td><td><b>{r.grade_letter}</b></td></tr>)}</tbody></table></div></Card>
            ))}
          </>
        )}
      </Async>
    </>
  );
}

export function StudentAttendance() {
  const s = useFetch(() => api.get('/student/attendance'), []);
  return (
    <>
      <PageHeader title="Attendance" />
      <Async state={s} rows={3} empty={<EmptyState title="No attendance recorded yet" />}>
        {(l) => <div className="grid gap-4 md:grid-cols-2">{l.map((a) => <Card key={a.course_id}><p className="font-semibold">{a.code} — {a.title}</p><div className="mt-3 h-2.5 overflow-hidden rounded-full bg-blue-500/15" role="progressbar" aria-valuenow={a.percent} aria-valuemin={0} aria-valuemax={100}><div className={`h-full rounded-full ${a.percent >= 75 ? 'bg-emerald-500' : 'bg-orange-500'}`} style={{ width: `${a.percent}%` }} /></div><p className="muted mt-2 text-sm">{a.attended} of {a.total} sessions · <b>{a.percent}%</b></p></Card>)}</div>}
      </Async>
    </>
  );
}

export function StudentGraduation() {
  const s = useFetch(() => api.get('/student/graduation'), []);
  return (
    <>
      <PageHeader title="Graduation eligibility" />
      <Async state={s} rows={3}>
        {(d) => (
          <Card><div className={`mb-5 rounded-2xl p-4 text-center ${d.eligible ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}><GraduationCap className="mx-auto h-9 w-9" /><p className="mt-1 font-display text-xl font-bold">{d.eligible ? 'You meet all graduation requirements' : 'Not yet eligible'}</p></div>
            <ul className="space-y-3">{d.checks.map((c) => <li key={c.label} className="flex items-start gap-3">{c.met ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-500" /> : <XCircle className="mt-0.5 h-5 w-5 text-red-500" />}<div><p className="font-semibold">{c.label}</p><p className="muted text-sm">{c.detail}</p></div></li>)}</ul>
            <p className="muted mt-5 text-xs">This is an automatic check using published results. Final eligibility is confirmed by the registrar.</p></Card>
        )}
      </Async>
    </>
  );
}

export function StudentCalendar() {
  const s = useFetch(() => api.get('/student/calendar'), []);
  const ex = useFetch(() => api.get('/student/exams'), []);
  return (
    <>
      <PageHeader title="Academic calendar & examinations" />
      <Async state={s} rows={3}>
        {(d) => (
          <div className="space-y-6">
            <Card><h2 className="font-display text-lg font-bold">Semesters</h2><ul className="mt-3 space-y-2 text-sm">{d.semesters.map((x) => <li key={x.name + x.starts_on} className="flex justify-between gap-3 border-b pb-2" style={{ borderColor: 'var(--border)' }}><span>{x.session} · {x.name}{x.is_current ? <Badge status="approved" className="ml-2">Current</Badge> : null}</span><span className="muted">{fmtDate(x.starts_on)} – {fmtDate(x.ends_on)}</span></li>)}</ul></Card>
            <EventCalendar events={d.events} />
          </div>
        )}
      </Async>
      <h2 className="mb-3 mt-8 font-display text-lg font-bold">Examination schedule</h2>
      <Async state={ex} rows={2} empty={<EmptyState title="No examinations scheduled" />}>{(l) => <div className="space-y-3">{l.map((e) => <Card key={e.id}><p className="font-semibold">{e.title}</p><p className="muted text-sm">{fmtDateTime(e.starts_at)}{e.location ? ` · ${e.location}` : ''}</p></Card>)}</div>}</Async>
    </>
  );
}

/* ───────── Finance ───────── */
export function StudentFinance() {
  const s = useFetch(() => api.get('/student/finance'), []);
  const cfg = useFetch(() => api.get('/payments/config'), []);
  const [pay, setPay] = useState(null);
  const [method, setMethod] = useState('mobile_money');
  const [amount, setAmount] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const start = async () => {
    setBusy(true);
    try {
      const r = await api.post('/payments/initiate', { invoiceId: pay.id, method, ...(amount ? { amount: Number(amount) } : {}) });
      if (r.mode === 'paystack') { window.location.href = r.authorizationUrl; return; }
      setResult(r);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Fees & payments" actions={<Link to="/documents/statement" className="btn btn-ghost"><FileText className="h-4 w-4" />Account statement</Link>} />
      <Async state={s} rows={3}>
        {(d) => (
          <>
            <div className="mb-6 grid grid-cols-3 gap-3"><StatCard label="Billed" value={money(d.billed)} /><StatCard label="Paid" value={money(d.paid)} tone="text-emerald-400" /><StatCard label="Balance" value={money(d.balance)} tone="text-red-400" /></div>
            <h2 className="mb-3 font-display text-lg font-bold">Invoices</h2>
            {d.invoices.length === 0 ? <EmptyState title="No invoices" /> : <div className="space-y-3">{d.invoices.map((i) => <Card key={i.id} className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{i.description}</p><p className="muted text-xs">{i.invoice_no}{i.due_date ? ` · due ${fmtDate(i.due_date)}` : ''}</p></div><div className="flex items-center gap-3"><div className="text-right"><p className="font-bold">{money(Number(i.amount) - Number(i.discount))}</p><p className="muted text-xs">paid {money(i.paid)}</p></div><Badge status={i.status} />{['unpaid', 'partial'].includes(i.status) && <Button size="sm" onClick={() => { setPay(i); setResult(null); setAmount(''); }}>Pay</Button>}</div></Card>)}</div>}
            <h2 className="mb-3 mt-8 font-display text-lg font-bold">Payment history</h2>
            {d.payments.length === 0 ? <EmptyState title="No payments yet" /> : <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>Invoice</th><th>Method</th><th>Amount</th><th>Status</th><th /></tr></thead><tbody>{d.payments.map((p) => <tr key={p.id}><td>{fmtDate(p.paid_at || p.created_at)}</td><td>{p.invoice_no}</td><td className="capitalize">{String(p.method).replace('_', ' ')}</td><td>{money(p.amount)}</td><td><Badge status={p.status} /></td><td>{p.status === 'success' && <Link to={`/documents/receipt/${p.id}`} className="inline-flex items-center gap-1 text-blue-400"><Receipt className="h-4 w-4" />Receipt</Link>}</td></tr>)}</tbody></table></div>}
            <h2 className="mb-3 mt-8 font-display text-lg font-bold">Scholarships</h2>
            {d.scholarships.length === 0 ? <EmptyState title="No scholarship information" /> : <div className="grid gap-4 md:grid-cols-2">{d.scholarships.map((x) => <Card key={x.id}><Badge status={x.status === 'awarded' ? 'approved' : 'open'}>{x.status}</Badge><h3 className="mt-2 font-display font-bold">{x.name}</h3><p className="muted text-sm">{x.description}</p></Card>)}</div>}
          </>
        )}
      </Async>
      <Modal open={!!pay} onClose={() => setPay(null)} title="Make a payment">
        {pay && !result && (
          <div className="space-y-4">
            <p className="text-sm">{pay.description} — balance <b>{money(Number(pay.amount) - Number(pay.discount) - Number(pay.paid))}</b></p>
            <Field label="Payment method"><div className="grid gap-2">{[['mobile_money', 'Mobile Money', Smartphone], ['card', 'Bank card', CreditCard], ['bank_transfer', 'Bank transfer', Landmark]].map(([v, l, Icon]) => <label key={v} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${method === v ? 'border-blue-500 bg-blue-500/10' : ''}`} style={method === v ? undefined : { borderColor: 'var(--border)' }}><input type="radio" name="m" className="accent-blue-500" checked={method === v} onChange={() => setMethod(v)} /><Icon className="h-4 w-4 text-blue-400" />{l}</label>)}</div></Field>
            <Field label="Amount (leave empty to pay the full balance)"><Input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
            <p className="muted text-xs">Card and mobile-money payments are processed securely by the payment provider. Card details never touch the college's systems.</p>
            <Button className="w-full" loading={busy} onClick={start}>Continue</Button>
          </div>
        )}
        {result && (
          <div className="space-y-3 text-sm"><p>{result.message}</p><p>Reference: <b className="font-mono">{result.reference}</b></p>
            {result.mode === 'bank_transfer' && <p className="muted">Your payment stays <b>pending</b> until the finance office verifies it.</p>}
            {result.mode === 'unconfigured' && result.simulatorAvailable && <Button variant="ghost" onClick={async () => { try { const r = await api.post(`/payments/dev-simulate/${result.reference}`); toast.success(r.message); setPay(null); s.reload(); } catch (e) { toast.error(e.message); } }}>Simulate payment (development only)</Button>}
            <Button variant="ghost" onClick={() => { setPay(null); s.reload(); }}>Close</Button></div>
        )}
      </Modal>
    </>
  );
}

/** Return page for hosted checkout — asks the server to verify with the provider; the redirect proves nothing. */
export function PaymentCallback() {
  const [sp] = useSearchParams();
  const ref = sp.get('reference') || sp.get('trxref');
  const [st, setSt] = useState({ loading: true });
  useEffect(() => { if (!ref) { setSt({ loading: false, status: 'unknown' }); return; } api.get(`/payments/verify/${encodeURIComponent(ref)}`).then((r) => setSt({ loading: false, ...r })).catch((e) => setSt({ loading: false, status: 'error', message: e.message })); }, [ref]);
  return (
    <Card className="mx-auto max-w-md text-center">
      {st.loading ? <Spinner className="mx-auto h-8 w-8" /> : st.status === 'success' ? <><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" /><h1 className="mt-3 font-display text-xl font-bold">Payment confirmed</h1><p className="muted mt-1 text-sm">Your receipt is available under payment history.</p></> : <><XCircle className="mx-auto h-12 w-12 text-amber-500" /><h1 className="mt-3 font-display text-xl font-bold">Payment not confirmed yet</h1><p className="muted mt-1 text-sm">{st.message || 'We have not received confirmation from the provider. If you were charged, it will update shortly.'}</p></>}
      <Link to="/student/finance" className="btn btn-primary mt-5">Back to fees</Link>
    </Card>
  );
}

/* ───────── Learning ───────── */
export function StudentLearning() {
  const s = useFetch(() => api.get('/student/learning'), []);
  return (
    <>
      <PageHeader title="My learning" subtitle="Your courses this semester." />
      <Async state={s} rows={3} empty={<EmptyState title="No registered courses" message="Register for courses to access materials." action={<Link to="/student/courses" className="btn btn-primary mt-3">Register courses</Link>} />}>
        {(l) => <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{l.map((c) => <Link key={c.id} to={`/student/learning/${c.id}`}><Card hover className="h-full"><p className="text-xs font-bold text-blue-400">{c.code}</p><h3 className="mt-1 font-display text-lg font-bold">{c.title}</h3><p className="muted text-sm">{c.lecturer || 'Lecturer to be assigned'}</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-blue-500/15"><div className="h-full rounded-full bg-blue-500" style={{ width: `${c.progress}%` }} /></div><p className="muted mt-1.5 text-xs">{c.progress}% complete</p></Card></Link>)}</div>}
      </Async>
    </>
  );
}

function QuizModal({ id, onClose, onDone }) {
  const s = useFetch(() => api.get(`/student/quizzes/${id}`), [id]);
  const [ans, setAns] = useState({});
  const [res, setRes] = useState(null);
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title={s.data?.quiz.title || 'Quiz'} wide footer={!res && s.data && !s.data.prior ? <Button onClick={async () => { try { setRes(await api.post(`/student/quizzes/${id}/attempt`, { answers: ans })); onDone(); } catch (e) { toast.error(e.message); } }}>Submit answers</Button> : null}>
      <Async state={s} rows={3}>
        {(d) => res || d.prior ? <div className="py-6 text-center"><Award className="mx-auto h-10 w-10 text-blue-400" /><p className="mt-2 font-display text-2xl font-bold">{(res || d.prior).score} / {(res || d.prior).max ?? (res || d.prior).max_score}</p></div> : (
          <div className="space-y-6">{d.quiz.time_limit_minutes && <p className="muted text-xs">Suggested time: {d.quiz.time_limit_minutes} minutes. You can only attempt this quiz once.</p>}{d.questions.map((q, i) => <fieldset key={q.id}><legend className="font-semibold">{i + 1}. {q.prompt}</legend><div className="mt-2 space-y-1.5">{q.options.map((o, k) => <label key={k} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-blue-500/10"><input type="radio" name={`q${q.id}`} className="accent-blue-500" checked={ans[q.id] === k} onChange={() => setAns((a) => ({ ...a, [q.id]: k }))} />{o}</label>)}</div></fieldset>)}</div>
        )}
      </Async>
    </Modal>
  );
}

export function StudentCourse() {
  const { id } = useParams();
  const s = useFetch(() => api.get(`/student/learning/${id}`), [id]);
  const disc = useFetch(() => api.get(`/student/discussions/${id}`), [id]);
  const [tab, setTab] = useState('materials');
  const [sub, setSub] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [post, setPost] = useState('');
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const submit = async () => {
    const fd = new FormData(); if (file) fd.append('file', file); fd.append('answer', text);
    try { await api.upload(`/student/assignments/${sub.id}/submit`, fd); toast.success('Submitted.'); setSub(null); setFile(null); setText(''); s.reload(); } catch (e) { toast.error(e.message); }
  };
  return (
    <Async state={s} rows={4}>
      {(d) => (
        <>
          <PageHeader title={`${d.course.code} — ${d.course.title}`} subtitle={d.course.lecturer ? `Lecturer: ${d.course.lecturer}` : ''} />
          {d.announcements.length > 0 && <Card className="mb-5 !border-blue-500/40"><p className="text-sm font-bold text-blue-400">Latest announcement</p><p className="mt-1 font-semibold">{d.announcements[0].title}</p><p className="muted text-sm">{d.announcements[0].body}</p></Card>}
          <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ key: 'materials', label: 'Materials' }, { key: 'assignments', label: 'Assignments' }, { key: 'quizzes', label: 'Quizzes' }, { key: 'discussion', label: 'Discussion' }]} /></div>
          {tab === 'materials' && (d.materials.length === 0 ? <EmptyState title="No materials yet" /> : <div className="space-y-3">{d.materials.map((m) => <Card key={m.id} className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">{m.kind === 'video' ? <PlayCircle className="h-5 w-5" /> : <FileText className="h-5 w-5" />}</span><div><p className="font-semibold">{m.title}</p><p className="muted text-xs">{m.module_name || 'General'} · {m.kind}</p></div></div>{m.has_file ? <Button size="sm" variant="ghost" onClick={() => openProtected(`/student/materials/${m.id}/file`).catch((e) => toast.error(e.message))}><Download className="h-4 w-4" />Open</Button> : m.external_url ? <a href={m.external_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">Open link</a> : null}</Card>)}</div>)}
          {tab === 'assignments' && (d.assignments.length === 0 ? <EmptyState title="No assignments" /> : <div className="space-y-3">{d.assignments.map((a) => { const late = new Date(a.due_at) < new Date(); return <Card key={a.id}><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{a.title}</p><p className="muted text-xs">Due {fmtDateTime(a.due_at)} · {a.max_score} marks</p></div>{a.submission_id ? <Badge status={a.score != null ? 'approved' : 'submitted'}>{a.score != null ? `Graded ${a.score}/${a.max_score}` : 'Submitted'}</Badge> : late ? <Badge status="rejected">Closed</Badge> : <Badge status="pending">Not submitted</Badge>}</div>{a.instructions && <p className="muted mt-2 text-sm">{a.instructions}</p>}{a.feedback && <p className="mt-2 rounded-xl bg-emerald-500/10 p-3 text-sm"><b>Feedback:</b> {a.feedback}</p>}{!late && <Button className="mt-3" size="sm" onClick={() => setSub(a)}><Upload className="h-4 w-4" />{a.submission_id ? 'Resubmit' : 'Submit'}</Button>}</Card>; })}</div>)}
          {tab === 'quizzes' && (d.quizzes.length === 0 ? <EmptyState title="No quizzes" /> : <div className="space-y-3">{d.quizzes.map((q) => <Card key={q.id} className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><ClipboardList className="h-5 w-5 text-blue-400" /><div><p className="font-semibold">{q.title}</p><p className="muted text-xs">{q.score != null ? `Score ${q.score}/${q.max_score}` : 'Not attempted'}</p></div></div><Button size="sm" variant={q.score != null ? 'ghost' : 'primary'} onClick={() => setQuiz(q.id)}>{q.score != null ? 'View' : 'Start'}</Button></Card>)}</div>)}
          {tab === 'discussion' && (
            <div className="space-y-4">
              <Card><Textarea placeholder="Ask a question or share a thought…" value={post} onChange={(e) => setPost(e.target.value)} /><Button className="mt-3" size="sm" disabled={post.trim().length < 2} onClick={async () => { try { await api.post(`/student/discussions/${id}`, { body: post }); setPost(''); disc.reload(); } catch (e) { toast.error(e.message); } }}><Send className="h-4 w-4" />Post</Button></Card>
              <Async state={disc} rows={2} empty={<EmptyState title="No discussion yet" message="Start the conversation." />}>{(l) => <div className="space-y-3">{l.map((p) => <Card key={p.id}><p className="text-sm font-semibold">{p.full_name} <span className="muted font-normal">· {fmtDateTime(p.created_at)}</span></p><p className="mt-1 whitespace-pre-wrap text-sm">{p.body}</p></Card>)}</div>}</Async>
            </div>
          )}
          <Modal open={!!sub} onClose={() => setSub(null)} title={sub ? `Submit: ${sub.title}` : ''} footer={<><Button variant="ghost" onClick={() => setSub(null)}>Cancel</Button><Button onClick={submit}>Submit</Button></>}>
            <div className="space-y-4"><Field label="File (PDF, DOCX, image · max 15 MB)"><input type="file" className="block w-full text-sm" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field><Field label="Or write your answer"><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field></div>
          </Modal>
          {quiz && <QuizModal id={quiz} onClose={() => setQuiz(null)} onDone={s.reload} />}
        </>
      )}
    </Async>
  );
}

/* ───────── Documents & requests ───────── */
export function StudentDocuments() {
  const reqs = useFetch(() => api.get('/student/document-requests'), []);
  const certs = useFetch(() => api.get('/documents/certificates'), []);
  const [type, setType] = useState('transcript');
  const [note, setNote] = useState('');
  const toast = useToast();
  return (
    <>
      <PageHeader title="Documents" subtitle="Generate your official documents or request others." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[['/documents/id-card', IdCard, 'Student ID card', 'With QR verification'], ['/documents/transcript', GraduationCap, 'Official transcript', 'Published results only'], ['/documents/statement', Wallet, 'Account statement', 'Invoices and payments']].map(([to, Icon, t, d]) => <Link key={to} to={to}><Card hover className="h-full"><Icon className="h-7 w-7 text-blue-400" /><h3 className="mt-3 font-display font-bold">{t}</h3><p className="muted text-sm">{d}</p></Card></Link>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="font-display text-lg font-bold">Request a document</h2>
          <div className="mt-4 space-y-4"><Field label="Document"><Select value={type} onChange={(e) => setType(e.target.value)}><option value="transcript">Certified transcript</option><option value="certificate">Certificate</option><option value="letter">Student letter</option><option value="statement">Academic statement</option><option value="id_card">Replacement ID card</option></Select></Field><Field label="Note (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <Button onClick={async () => { try { await api.post('/student/document-requests', { docType: type, note }); toast.success('Request submitted.'); setNote(''); reqs.reload(); } catch (e) { toast.error(e.message); } }}>Submit request</Button></div></Card>
        <Card><h2 className="font-display text-lg font-bold">My requests</h2>
          <Async state={reqs} rows={2} empty={<p className="muted mt-3 text-sm">No requests yet.</p>}>{(l) => <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>{l.map((r) => <li key={r.id} className="flex items-center justify-between py-2.5 text-sm"><span className="capitalize">{r.doc_type.replace('_', ' ')} <span className="muted">· {fmtDate(r.created_at)}</span></span><Badge status={r.status} /></li>)}</ul>}</Async></Card>
      </div>
      <h2 className="mb-3 mt-8 font-display text-lg font-bold">Certificates & letters issued to you</h2>
      <Async state={certs} rows={2} empty={<EmptyState title="Nothing issued yet" />}>{(l) => <div className="grid gap-3 sm:grid-cols-2">{l.map((c) => <Link key={c.id} to={`/documents/certificate/${c.id}`}><Card hover><Badge status="open">{c.doc_type}</Badge><p className="mt-2 font-semibold">{c.title}</p><p className="muted text-xs">{fmtDate(c.issued_at)}</p></Card></Link>)}</div>}</Async>
    </>
  );
}

/* ───────── Internships & elections ───────── */
export function StudentInternships() {
  const s = useFetch(() => api.get('/student/internships'), []);
  const toast = useToast();
  const [org, setOrg] = useState(''); const [sup, setSup] = useState('');
  return (
    <>
      <PageHeader title="Internship placements" actions={<Link to="/student/careers" className="btn btn-ghost">Browse opportunities</Link>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="font-display text-lg font-bold">Record a placement</h2><div className="mt-4 space-y-4"><Field label="Organisation"><Input value={org} onChange={(e) => setOrg(e.target.value)} /></Field><Field label="Supervisor (optional)"><Input value={sup} onChange={(e) => setSup(e.target.value)} /></Field><Button disabled={org.trim().length < 2} onClick={async () => { try { await api.post('/student/internships', { organisation: org, supervisor: sup }); toast.success('Recorded.'); setOrg(''); setSup(''); s.reload(); } catch (e) { toast.error(e.message); } }}>Save</Button></div></Card>
        <Async state={s} rows={2} empty={<EmptyState title="No placements yet" />}>{(l) => <div className="space-y-3">{l.map((p) => <Card key={p.id} className="flex items-center justify-between"><div><p className="font-semibold">{p.organisation}</p><p className="muted text-xs">{p.supervisor}</p></div><Badge status="open">{p.status}</Badge></Card>)}</div>}</Async>
      </div>
    </>
  );
}

export function StudentElections() {
  const s = useFetch(() => api.get('/student/elections'), []);
  const toast = useToast();
  return (
    <>
      <PageHeader title="Student elections" subtitle="Your ballot is anonymous — one vote per position." />
      <Async state={s} rows={2} empty={<EmptyState title="No elections right now" />}>
        {(l) => <div className="space-y-6">{l.map((e) => { const positions = [...new Set(e.candidates.map((c) => c.position))]; return (
          <Card key={e.id}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-bold"><Vote className="mr-2 inline h-5 w-5 text-blue-400" />{e.title}</h2><Badge status={e.open ? 'open' : 'closed'}>{e.open ? 'Voting open' : 'Closed'}</Badge></div><p className="muted text-sm">{fmtDateTime(e.opens_at)} – {fmtDateTime(e.closes_at)}</p>
            {positions.map((pos) => <div key={pos} className="mt-5"><h3 className="font-semibold">{pos}</h3>{e.voted.includes(pos) && <p className="mt-1 text-xs font-semibold text-emerald-500">✓ You have voted for this position</p>}<div className="mt-2 grid gap-2 sm:grid-cols-2">{e.candidates.filter((c) => c.position === pos).map((c) => <div key={c.id} className="rounded-2xl border p-3" style={{ borderColor: 'var(--border)' }}><p className="font-semibold">{c.name}</p>{c.manifesto && <p className="muted text-xs">{c.manifesto}</p>}{e.open && !e.voted.includes(pos) && <Button size="sm" className="mt-2" onClick={async () => { try { await api.post(`/student/elections/${e.id}/vote`, { candidateId: c.id }); toast.success('Vote recorded.'); s.reload(); } catch (err) { toast.error(err.message); } }}>Vote</Button>}</div>)}</div></div>)}</Card>); })}</div>}
      </Async>
    </>
  );
}
