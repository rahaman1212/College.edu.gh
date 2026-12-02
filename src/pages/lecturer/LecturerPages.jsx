import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BookOpen, Download, FileText, Plus, Trash2, Users, ClipboardCheck, Upload } from 'lucide-react';
import { Async, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, useFetch } from '../../components/ui';
import { useToast } from '../../features/AppProviders';
import { api, openProtected } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';

export function LecturerDashboard() {
  const s = useFetch(() => api.get('/lecturer/dashboard'), []);
  return (
    <Async state={s} rows={3}>
      {(d) => (
        <>
          <PageHeader title={`Welcome, ${d.profile.fullName}`} subtitle={`${d.profile.department || 'Department not set'} · ${d.semester ? `${d.semester.session_name} ${d.semester.name}` : 'No active semester'}`} />
          <div className="mb-6 grid grid-cols-3 gap-4"><StatCard icon={BookOpen} label="My courses" value={d.courses.length} /><StatCard icon={Users} label="Students" value={d.totals.students} /><StatCard icon={ClipboardCheck} label="To grade" value={d.totals.ungraded} /></div>
          {d.courses.length === 0 ? <EmptyState title="No courses assigned" message="The registrar assigns courses to lecturers." /> : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{d.courses.map((c) => <Link key={c.id} to={`/lecturer/courses/${c.id}`}><Card hover className="h-full"><p className="text-xs font-bold text-blue-400">{c.code}</p><h3 className="mt-1 font-display text-lg font-bold">{c.title}</h3><p className="muted text-sm">{c.programme} · Level {c.level}</p><div className="mt-4 flex gap-4 text-sm"><span><b>{c.students}</b> students</span><span><b>{c.assignments}</b> assignments</span>{Number(c.ungraded) > 0 && <Badge status="pending">{c.ungraded} to grade</Badge>}</div></Card></Link>)}</div>
          )}
        </>
      )}
    </Async>
  );
}

export function LecturerCourses() { return <LecturerDashboard />; }

function Materials({ id, d, reload }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', kind: 'notes', moduleName: '', externalUrl: '' });
  const [file, setFile] = useState(null);
  const save = async () => {
    const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v)); if (file) fd.append('file', file);
    try { await api.upload(`/lecturer/courses/${id}/materials`, fd); toast.success('Material uploaded.'); setOpen(false); setFile(null); setF({ title: '', kind: 'notes', moduleName: '', externalUrl: '' }); reload(); } catch (e) { toast.error(e.message); }
  };
  return (
    <>
      <Button className="mb-4" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add material</Button>
      {d.materials.length === 0 ? <EmptyState title="No materials yet" /> : <div className="space-y-3">{d.materials.map((m) => <Card key={m.id} className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><FileText className="h-5 w-5 text-blue-400" /><div><p className="font-semibold">{m.title}</p><p className="muted text-xs">{m.module_name || 'General'} · {m.kind}</p></div></div><div className="flex gap-2">{m.has_file ? <Button size="sm" variant="ghost" onClick={() => openProtected(`/lecturer/materials/${m.id}/file`).catch((e) => toast.error(e.message))}><Download className="h-4 w-4" /></Button> : null}<Button size="sm" variant="ghost" aria-label="Remove" onClick={async () => { try { await api.del(`/lecturer/materials/${m.id}`); reload(); } catch (e) { toast.error(e.message); } }}><Trash2 className="h-4 w-4 text-red-400" /></Button></div></Card>)}</div>}
      <Modal open={open} onClose={() => setOpen(false)} title="Add learning material" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save} disabled={f.title.trim().length < 2}>Upload</Button></>}>
        <div className="space-y-4"><Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{['notes', 'pdf', 'video', 'slides', 'link', 'other'].map((k) => <option key={k}>{k}</option>)}</Select></Field><Field label="Module / week (optional)"><Input value={f.moduleName} onChange={(e) => setF({ ...f, moduleName: e.target.value })} /></Field><Field label="File"><input type="file" className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field><Field label="…or external link"><Input type="url" value={f.externalUrl} onChange={(e) => setF({ ...f, externalUrl: e.target.value })} placeholder="https://" /></Field></div>
      </Modal>
    </>
  );
}

function Submissions({ assignment, onClose }) {
  const s = useFetch(() => api.get(`/lecturer/assignments/${assignment.id}/submissions`), [assignment.id]);
  const toast = useToast();
  const [g, setG] = useState({});
  return (
    <Modal open onClose={onClose} title={`Submissions: ${assignment.title}`} wide>
      <Async state={s} rows={2} empty={<EmptyState title="No submissions yet" />}>
        {(d) => d.submissions.length === 0 ? <EmptyState title="No submissions yet" /> : <div className="space-y-4">{d.submissions.map((x) => { const v = g[x.id] || { score: x.score ?? '', feedback: x.feedback ?? '' }; return (
          <Card key={x.id}><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{x.full_name} <span className="muted font-normal">· {x.student_no}</span></p><span className="muted text-xs">{fmtDateTime(x.submitted_at)}</span></div>
            {x.answer_text && <p className="mt-2 whitespace-pre-wrap text-sm">{x.answer_text}</p>}
            {x.has_file ? <Button size="sm" variant="ghost" className="mt-2" onClick={() => openProtected(`/lecturer/submissions/${x.id}/file`).catch((e) => toast.error(e.message))}><Download className="h-4 w-4" />Open file</Button> : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr_auto]"><Input type="number" min="0" max={d.assignment.max_score} placeholder={`/ ${d.assignment.max_score}`} aria-label="Score" value={v.score} onChange={(e) => setG({ ...g, [x.id]: { ...v, score: e.target.value } })} /><Input placeholder="Feedback" aria-label="Feedback" value={v.feedback} onChange={(e) => setG({ ...g, [x.id]: { ...v, feedback: e.target.value } })} /><Button size="sm" onClick={async () => { try { await api.post(`/lecturer/submissions/${x.id}/grade`, { score: Number(v.score), feedback: v.feedback }); toast.success('Graded.'); s.reload(); } catch (e) { toast.error(e.message); } }}>Save</Button></div></Card>); })}</div>}
      </Async>
    </Modal>
  );
}

function Assignments({ id, d, reload }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(null);
  const [f, setF] = useState({ title: '', instructions: '', maxScore: 100, dueAt: '' });
  return (
    <>
      <Button className="mb-4" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New assignment</Button>
      {d.assignments.length === 0 ? <EmptyState title="No assignments" /> : <div className="space-y-3">{d.assignments.map((a) => <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{a.title}</p><p className="muted text-xs">Due {fmtDateTime(a.due_at)} · {a.graded}/{a.submissions} graded</p></div><Button size="sm" variant="ghost" onClick={() => setView(a)}>Submissions ({a.submissions})</Button></Card>)}</div>}
      {view && <Submissions assignment={view} onClose={() => { setView(null); reload(); }} />}
      <Modal open={open} onClose={() => setOpen(false)} title="New assignment" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={f.title.trim().length < 2 || !f.dueAt} onClick={async () => { try { await api.post(`/lecturer/courses/${id}/assignments`, { ...f, maxScore: Number(f.maxScore), dueAt: new Date(f.dueAt).toISOString() }); toast.success('Assignment created.'); setOpen(false); reload(); } catch (e) { toast.error(e.message); } }}>Create</Button></>}>
        <div className="space-y-4"><Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Instructions"><Textarea value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} /></Field><div className="grid grid-cols-2 gap-3"><Field label="Max score"><Input type="number" min="1" value={f.maxScore} onChange={(e) => setF({ ...f, maxScore: e.target.value })} /></Field><Field label="Due"><Input type="datetime-local" value={f.dueAt} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></Field></div></div>
      </Modal>
    </>
  );
}

function Quizzes({ id, d, reload }) {
  const toast = useToast();
  const blank = () => ({ prompt: '', options: ['', '', '', ''], correctIndex: 0, points: 1 });
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [limit, setLimit] = useState('');
  const [qs, setQs] = useState([blank()]);
  const upd = (i, patch) => setQs((l) => l.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const save = async () => {
    try { await api.post(`/lecturer/courses/${id}/quizzes`, { title, timeLimit: limit ? Number(limit) : undefined, questions: qs.map((q) => ({ ...q, options: q.options.filter((o) => o.trim()) })) }); toast.success('Quiz saved as draft.'); setOpen(false); setTitle(''); setQs([blank()]); reload(); } catch (e) { toast.error(e.message); }
  };
  return (
    <>
      <Button className="mb-4" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New quiz</Button>
      {d.quizzes.length === 0 ? <EmptyState title="No quizzes" /> : <div className="space-y-3">{d.quizzes.map((z) => <Card key={z.id} className="flex items-center justify-between gap-3"><div><p className="font-semibold">{z.title}</p><p className="muted text-xs">{z.questions} questions · {z.attempts ?? 0} attempts</p></div>{z.is_published ? <Badge status="approved">Published</Badge> : <Button size="sm" onClick={async () => { try { await api.post(`/lecturer/quizzes/${z.id}/publish`); toast.success('Published.'); reload(); } catch (e) { toast.error(e.message); } }}>Publish</Button>}</Card>)}</div>}
      <Modal open={open} onClose={() => setOpen(false)} title="New quiz" wide footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save} disabled={title.trim().length < 2}>Save draft</Button></>}>
        <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-[1fr_160px]"><Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field><Field label="Minutes (optional)"><Input type="number" min="1" value={limit} onChange={(e) => setLimit(e.target.value)} /></Field></div>
          {qs.map((q, i) => <fieldset key={i} className="rounded-2xl border p-4" style={{ borderColor: 'var(--border)' }}><legend className="px-1 text-sm font-semibold">Question {i + 1}</legend><Field label="Prompt"><Input value={q.prompt} onChange={(e) => upd(i, { prompt: e.target.value })} /></Field>
            <div className="mt-3 space-y-2">{q.options.map((o, k) => <div key={k} className="flex items-center gap-2"><input type="radio" name={`c${i}`} className="accent-blue-500" aria-label={`Option ${k + 1} is correct`} checked={q.correctIndex === k} onChange={() => upd(i, { correctIndex: k })} /><Input placeholder={`Option ${k + 1}`} value={o} onChange={(e) => upd(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} /></div>)}</div>
            {qs.length > 1 && <Button size="sm" variant="ghost" className="mt-2" onClick={() => setQs((l) => l.filter((_, k) => k !== i))}>Remove question</Button>}</fieldset>)}
          <Button variant="ghost" onClick={() => setQs((l) => [...l, blank()])}><Plus className="h-4 w-4" />Add question</Button><p className="muted text-xs">Select the radio button beside the correct option.</p></div>
      </Modal>
    </>
  );
}

function Attendance({ id }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const s = useFetch(() => api.get(`/lecturer/courses/${id}/attendance?date=${date}`), [id, date]);
  const [st, setSt] = useState({});
  const toast = useToast();
  useEffect(() => { if (s.data) setSt(Object.fromEntries(s.data.rows.map((r) => [r.student_id, r.status || 'present']))); }, [s.data]);
  return (
    <>
      <div className="mb-4 max-w-xs"><Field label="Session date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
      <Async state={s} rows={3} empty={<EmptyState title="No registered students" />}>
        {(d) => d.rows.length === 0 ? <EmptyState title="No registered students" /> : <><div className="table-wrap"><table className="table"><thead><tr><th>Student</th><th>Status</th></tr></thead><tbody>{d.rows.map((r) => <tr key={r.student_id}><td>{r.full_name}<span className="muted block text-xs">{r.student_no}</span></td><td><Select aria-label={`Status for ${r.full_name}`} value={st[r.student_id] || 'present'} onChange={(e) => setSt({ ...st, [r.student_id]: e.target.value })}>{['present', 'absent', 'late', 'excused'].map((x) => <option key={x}>{x}</option>)}</Select></td></tr>)}</tbody></table></div>
          <Button className="mt-4" onClick={async () => { try { await api.post(`/lecturer/courses/${id}/attendance`, { date, records: d.rows.map((r) => ({ studentId: r.student_id, status: st[r.student_id] || 'present' })) }); toast.success('Attendance saved.'); } catch (e) { toast.error(e.message); } }}>Save attendance</Button></>}
      </Async>
    </>
  );
}

function Marks({ id }) {
  const s = useFetch(() => api.get(`/lecturer/courses/${id}/results`), [id]);
  const [m, setM] = useState({});
  const toast = useToast();
  useEffect(() => { if (s.data) setM(Object.fromEntries(s.data.rows.map((r) => [r.student_id, { c: r.continuous_score ?? '', e: r.exam_score ?? '' }]))); }, [s.data]);
  const send = async (submit) => {
    const marks = s.data.rows.filter((r) => r.status !== 'published').map((r) => ({ studentId: r.student_id, continuous: m[r.student_id]?.c === '' ? null : Number(m[r.student_id].c), exam: m[r.student_id]?.e === '' ? null : Number(m[r.student_id].e) }));
    if (!marks.length) return toast.error('Nothing to save.');
    try { const r = await api.post(`/lecturer/courses/${id}/results`, { submit, marks }); toast.success(r.message); s.reload(); } catch (e) { toast.error(e.message); }
  };
  return (
    <Async state={s} rows={3} empty={<EmptyState title="No registered students" />}>
      {(d) => d.rows.length === 0 ? <EmptyState title="No registered students" /> : <>
        <p className="muted mb-3 text-sm">Continuous assessment out of 40, exam out of 60. Marks are visible to students only after the registrar approves them.</p>
        <div className="table-wrap"><table className="table"><thead><tr><th>Student</th><th>CA /40</th><th>Exam /60</th><th>Total</th><th>Grade</th><th>Status</th></tr></thead><tbody>{d.rows.map((r) => { const locked = r.status === 'published'; const v = m[r.student_id] || { c: '', e: '' }; return <tr key={r.student_id}><td>{r.full_name}<span className="muted block text-xs">{r.student_no}</span></td><td><Input className="!w-20" type="number" min="0" max="40" disabled={locked} aria-label={`CA for ${r.full_name}`} value={v.c} onChange={(e) => setM({ ...m, [r.student_id]: { ...v, c: e.target.value } })} /></td><td><Input className="!w-20" type="number" min="0" max="60" disabled={locked} aria-label={`Exam for ${r.full_name}`} value={v.e} onChange={(e) => setM({ ...m, [r.student_id]: { ...v, e: e.target.value } })} /></td><td>{r.total_score ?? '—'}</td><td className="font-bold">{r.grade_letter ?? '—'}</td><td>{r.status ? <Badge status={r.status} /> : '—'}</td></tr>; })}</tbody></table></div>
        <div className="mt-4 flex flex-wrap gap-3"><Button variant="ghost" onClick={() => send(false)}>Save draft</Button><Button onClick={() => send(true)}>Submit for approval</Button></div></>}
    </Async>
  );
}

function Announce({ id }) {
  const toast = useToast();
  const [f, setF] = useState({ title: '', body: '' });
  return <Card className="max-w-xl"><div className="space-y-4"><Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Message"><Textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field><Button disabled={f.title.trim().length < 2 || f.body.trim().length < 2} onClick={async () => { try { await api.post(`/lecturer/courses/${id}/announcements`, f); toast.success('Sent to registered students.'); setF({ title: '', body: '' }); } catch (e) { toast.error(e.message); } }}>Post announcement</Button></div></Card>;
}

function Report({ id }) {
  const s = useFetch(() => api.get(`/lecturer/courses/${id}/report`), [id]);
  return (
    <Async state={s} rows={2}>
      {(d) => (<>
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4"><StatCard label="Enrolled" value={d.enrolled} /><StatCard label="Average score" value={d.scores?.avg != null ? Number(d.scores.avg).toFixed(1) : '—'} /><StatCard label="Highest" value={d.scores?.max ?? '—'} /><StatCard label="Attendance" value={`${d.attendancePercent}%`} /></div>
        <Card><h3 className="font-display font-bold">Grade distribution</h3>{d.distribution.length === 0 ? <p className="muted mt-2 text-sm">No marks recorded yet.</p> : <div className="mt-3 h-56"><ResponsiveContainer><BarChart data={d.distribution}><CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.25)" /><XAxis dataKey="letter" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#3b82f6" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>}</Card>
      </>)}
    </Async>
  );
}

export function LecturerCourse() {
  const { id } = useParams();
  const s = useFetch(() => api.get(`/lecturer/courses/${id}`), [id]);
  const [tab, setTab] = useState('students');
  return (
    <Async state={s} rows={3}>
      {(d) => (<>
        <PageHeader title={`${d.course.code} — ${d.course.title}`} subtitle={`${d.students.length} registered students`} />
        <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[['students', 'Students'], ['materials', 'Materials'], ['assignments', 'Assignments'], ['quizzes', 'Quizzes'], ['attendance', 'Attendance'], ['marks', 'Marks'], ['announce', 'Announce'], ['report', 'Report']].map(([key, label]) => ({ key, label }))} /></div>
        {tab === 'students' && (d.students.length === 0 ? <EmptyState title="No students registered yet" /> : <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Student ID</th><th>Email</th></tr></thead><tbody>{d.students.map((x) => <tr key={x.id}><td>{x.full_name}</td><td>{x.student_no}</td><td>{x.email}</td></tr>)}</tbody></table></div>)}
        {tab === 'materials' && <Materials id={id} d={d} reload={s.reload} />}
        {tab === 'assignments' && <Assignments id={id} d={d} reload={s.reload} />}
        {tab === 'quizzes' && <Quizzes id={id} d={d} reload={s.reload} />}
        {tab === 'attendance' && <Attendance id={id} />}
        {tab === 'marks' && <Marks id={id} />}
        {tab === 'announce' && <Announce id={id} />}
        {tab === 'report' && <Report id={id} />}
      </>)}
    </Async>
  );
}
