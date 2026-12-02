import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Bell, CheckCheck, Send, Inbox, Camera, KeyRound, ExternalLink, Briefcase } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Tabs, Textarea, Async, useFetch } from '../../components/ui';
import { useAuth, useToast } from '../../features/AppProviders';
import { api } from '../../lib/api';
import { fmtDateTime, ROLE_LABEL } from '../../lib/format';

export function Notifications() {
  const s = useFetch(() => api.get('/account/notifications'), []);
  const toast = useToast();
  return (
    <>
      <PageHeader title="Notifications" subtitle="Updates about your applications, courses, payments and more." actions={<Button variant="ghost" size="sm" onClick={async () => { await api.post('/account/notifications/read-all'); toast.success('All marked as read.'); s.reload(); }}><CheckCheck className="h-4 w-4" />Mark all read</Button>} />
      <Async state={s} rows={4} empty={<EmptyState title="You're all caught up" message="New notifications will appear here." />}>
        {(list) => (
          <div className="space-y-2.5">
            {list.map((n) => {
              const body = (<><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-blue-500'}`} /><div className="min-w-0 flex-1"><p className="font-semibold">{n.title}</p>{n.body && <p className="muted text-sm">{n.body}</p>}<p className="muted mt-1 text-xs">{fmtDateTime(n.created_at)}</p></div></>);
              const click = () => { if (!n.read_at) api.post(`/account/notifications/${n.id}/read`).then(s.reload).catch(() => {}); };
              return n.link
                ? <Link key={n.id} to={n.link} onClick={click} className="glass card-hover flex gap-3 !p-4">{body}</Link>
                : <button key={n.id} onClick={click} className="glass flex w-full gap-3 !p-4 text-left">{body}</button>;
            })}
          </div>
        )}
      </Async>
    </>
  );
}

export function Messages() {
  const [box, setBox] = useState('inbox');
  const [compose, setCompose] = useState(false);
  const [open, setOpen] = useState(null);
  const s = useFetch(() => api.get(`/account/messages?box=${box}`), [box]);
  const contacts = useFetch(() => api.get('/account/messages/contacts'), []);
  const toast = useToast();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ recipientId: z.coerce.number().int().positive('Choose a recipient'), subject: z.string().max(190).optional(), body: z.string().trim().min(1, 'Write a message') })) });
  const send = async (v) => { try { await api.post('/account/messages', v); toast.success('Message sent.'); setCompose(false); reset(); if (box === 'sent') s.reload(); } catch (e) { toast.error(e.message); } };
  return (
    <>
      <PageHeader title="Messages" subtitle="Secure messages with your lecturers and the college offices." actions={<Button onClick={() => setCompose(true)}><Send className="h-4 w-4" />New message</Button>} />
      <div className="mb-4"><Tabs value={box} onChange={setBox} tabs={[{ key: 'inbox', label: 'Inbox' }, { key: 'sent', label: 'Sent' }]} /></div>
      <Async state={s} rows={3} empty={<EmptyState title={box === 'inbox' ? 'No messages' : 'Nothing sent yet'} />}>
        {(list) => <div className="space-y-2.5">{list.map((m) => <button key={m.id} onClick={() => { setOpen(m); if (box === 'inbox' && !m.read_at) api.post(`/account/messages/${m.id}/read`).then(s.reload).catch(() => {}); }} className="glass card-hover flex w-full items-center gap-3 !p-4 text-left"><Inbox className="h-5 w-5 text-blue-400" /><div className="min-w-0 flex-1"><p className={`truncate ${m.read_at || box === 'sent' ? '' : 'font-bold'}`}>{m.subject || '(no subject)'}</p><p className="muted truncate text-sm">{box === 'inbox' ? 'From' : 'To'} {m.other} · {m.body}</p></div><span className="muted shrink-0 text-xs">{fmtDateTime(m.created_at)}</span></button>)}</div>}
      </Async>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.subject || 'Message'}>{open && <><p className="muted text-xs">{box === 'inbox' ? 'From' : 'To'} {open.other} · {fmtDateTime(open.created_at)}</p><p className="mt-4 whitespace-pre-wrap text-sm">{open.body}</p></>}</Modal>
      <Modal open={compose} onClose={() => setCompose(false)} title="New message" footer={<><Button variant="ghost" onClick={() => setCompose(false)}>Cancel</Button><Button loading={isSubmitting} onClick={handleSubmit(send)}>Send</Button></>}>
        <div className="space-y-4">
          <Field label="To" error={errors.recipientId?.message}><Select defaultValue="" {...register('recipientId')}><option value="" disabled>Choose…</option>{(contacts.data || []).map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.label})</option>)}</Select></Field>
          <Field label="Subject"><Input {...register('subject')} /></Field>
          <Field label="Message" error={errors.body?.message}><Textarea {...register('body')} /></Field>
        </div>
      </Modal>
    </>
  );
}

const pwSchema = z.object({ current: z.string().min(1, 'Enter your current password'), password: z.string().min(10, 'At least 10 characters').regex(/[a-z]/, 'Add a lowercase letter').regex(/[A-Z]/, 'Add an uppercase letter').regex(/[0-9]/, 'Add a number'), confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function AccountSettings() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(pwSchema) });
  const upload = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append('photo', f);
    try { await api.upload('/account/avatar', fd); await refresh(); toast.success('Photo updated.'); } catch (err) { toast.error(err.message); }
  };
  return (
    <>
      <PageHeader title="Account settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-4">
            {user.avatar ? <img src={user.avatar} alt="" className="h-20 w-20 rounded-full object-cover" /> : <span className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-500 text-3xl font-bold text-white">{user.fullName[0]}</span>}
            <div><p className="font-display text-lg font-bold">{user.fullName}</p><p className="muted text-sm">{user.email}</p><div className="mt-1 flex flex-wrap gap-1">{user.roles.map((r) => <Badge key={r} status="open">{ROLE_LABEL[r]}</Badge>)}</div></div>
          </div>
          <label className="btn btn-ghost mt-5 cursor-pointer"><Camera className="h-4 w-4" />Change photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} /></label>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><KeyRound className="h-5 w-5 text-blue-400" />Change password</h2>
          <form noValidate className="mt-4 space-y-4" onSubmit={handleSubmit(async (v) => { try { await api.post('/auth/change-password', { current: v.current, password: v.password }); toast.success('Password changed.'); reset(); } catch (e) { setError('current', { message: e.fields?.current || e.message }); } })}>
            <Field label="Current password" error={errors.current?.message}><Input type="password" autoComplete="current-password" {...register('current')} /></Field>
            <Field label="New password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...register('password')} /></Field>
            <Field label="Confirm new password" error={errors.confirm?.message}><Input type="password" autoComplete="new-password" {...register('confirm')} /></Field>
            <Button type="submit" loading={isSubmitting}>Update password</Button>
          </form>
        </Card>
      </div>
    </>
  );
}

export function PortalAnnouncements() {
  const s = useFetch(() => api.get('/account/announcements'), []);
  return (
    <>
      <PageHeader title="Announcements" />
      <Async state={s} rows={3} empty={<EmptyState title="No announcements" />}>
        {(l) => <div className="space-y-4">{l.map((a) => <Card key={a.id}><div className="flex items-center gap-2"><h2 className="font-display text-lg font-bold">{a.title}</h2><Badge status="open">{a.audience}</Badge></div><p className="muted text-xs">{fmtDateTime(a.published_at)}</p><p className="prose-nlc mt-3">{a.body}</p></Card>)}</div>}
      </Async>
    </>
  );
}

export function Tickets() {
  const s = useFetch(() => api.get('/account/tickets'), []);
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ category: z.string(), subject: z.string().trim().min(3, 'Add a subject'), body: z.string().trim().min(10, 'Please add more detail') })), defaultValues: { category: 'general' } });
  return (
    <>
      <PageHeader title="Support & help desk" subtitle="Tickets, complaints, advising and document requests." actions={<Button onClick={() => setOpen(true)}>New ticket</Button>} />
      <Async state={s} rows={3} empty={<EmptyState title="No tickets yet" message="Open a ticket and our team will respond." />}>
        {(l) => <div className="space-y-3">{l.map((t) => <Card key={t.id}><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs muted">{t.ticket_no}</span><Badge status={t.status} /><Badge status="open">{t.category}</Badge></div><h3 className="mt-2 font-display font-bold">{t.subject}</h3><p className="muted text-sm">{t.body}</p>{t.response && <div className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm"><b>Response:</b> {t.response}</div>}</Card>)}</div>}
      </Async>
      <Modal open={open} onClose={() => setOpen(false)} title="New support ticket" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={isSubmitting} onClick={handleSubmit(async (v) => { try { const r = await api.post('/account/tickets', v); toast.success(`Ticket ${r.ticketNo} created.`); setOpen(false); reset(); s.reload(); } catch (e) { toast.error(e.message); } })}>Submit</Button></>}>
        <div className="space-y-4">
          <Field label="Type"><Select {...register('category')}>{[['general', 'General help'], ['academic', 'Academic'], ['advising', 'Academic advising'], ['finance', 'Finance'], ['technical', 'Technical'], ['complaint', 'Complaint'], ['document', 'Document request']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label="Subject" error={errors.subject?.message}><Input {...register('subject')} /></Field>
          <Field label="Details" error={errors.body?.message}><Textarea {...register('body')} /></Field>
        </div>
      </Modal>
    </>
  );
}

export function CareersAndLibrary() {
  const [tab, setTab] = useState('careers');
  const [q, setQ] = useState('');
  const careers = useFetch(() => api.get('/account/careers'), []);
  const lib = useFetch(() => api.get(`/account/library?q=${encodeURIComponent(q)}`), [q]);
  return (
    <>
      <PageHeader title="Library & careers" />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ key: 'careers', label: 'Careers & internships' }, { key: 'library', label: 'Digital library' }]} /></div>
      {tab === 'careers' ? (
        <Async state={careers} rows={3} empty={<EmptyState title="No opportunities listed" />}>{(l) => <div className="grid gap-4 md:grid-cols-2">{l.map((c) => <Card key={c.id}><Badge status="open">{c.kind}</Badge><h3 className="mt-2 flex items-center gap-2 font-display font-bold"><Briefcase className="h-4 w-4 text-blue-400" />{c.title}</h3><p className="text-sm font-semibold">{c.organisation}{c.location ? ` · ${c.location}` : ''}</p><p className="muted mt-1 text-sm">{c.description}</p>{c.apply_url && <a className="btn btn-primary btn-sm mt-3" href={c.apply_url} target="_blank" rel="noopener noreferrer">Apply <ExternalLink className="h-3 w-3" /></a>}</Card>)}</div>}</Async>
      ) : (
        <>
          <Input className="mb-4 max-w-md" placeholder="Search the library…" aria-label="Search library" value={q} onChange={(e) => setQ(e.target.value)} />
          <Async state={lib} rows={3} empty={<EmptyState title="Nothing found" />}>{(l) => <div className="grid gap-4 md:grid-cols-2">{l.map((i) => <Card key={i.id}><Badge status="open">{i.kind}</Badge><h3 className="mt-2 font-display font-bold">{i.title}</h3><p className="muted text-sm">{[i.author, i.year].filter(Boolean).join(' · ')}</p>{i.abstract && <p className="muted mt-1 text-sm">{i.abstract}</p>}{i.external_url && <a className="btn btn-ghost btn-sm mt-3" href={i.external_url} target="_blank" rel="noopener noreferrer">Open <ExternalLink className="h-3 w-3" /></a>}</Card>)}</div>}</Async>
        </>
      )}
    </>
  );
}

export function Surveys() {
  const s = useFetch(() => api.get('/account/surveys'), []);
  const toast = useToast();
  const [answers, setAnswers] = useState({});
  const [active, setActive] = useState(null);
  const submit = async () => { try { await api.post(`/account/surveys/${active.id}/respond`, { answers: answers[active.id] || {} }); toast.success('Thank you for your feedback.'); setActive(null); s.reload(); } catch (e) { toast.error(e.message); } };
  const set = (sid, qid, v) => setAnswers((a) => ({ ...a, [sid]: { ...(a[sid] || {}), [qid]: v } }));
  return (
    <>
      <PageHeader title="Feedback surveys" subtitle="Help us improve teaching and services." />
      <Async state={s} rows={2} empty={<EmptyState title="No open surveys" />}>
        {(l) => <div className="grid gap-4 md:grid-cols-2">{l.map((x) => <Card key={x.id}><h3 className="font-display font-bold">{x.title}</h3><p className="muted text-sm">{x.description}</p>{x.done ? <Badge status="completed">Completed</Badge> : <Button className="mt-3" size="sm" onClick={() => setActive(x)}>Take survey</Button>}</Card>)}</div>}
      </Async>
      <Modal open={!!active} onClose={() => setActive(null)} title={active?.title} footer={<><Button variant="ghost" onClick={() => setActive(null)}>Cancel</Button><Button onClick={submit}>Submit</Button></>}>
        {active && <div className="space-y-5">{active.questions.map((q) => <Field key={q.id} label={q.prompt}>{q.type === 'rating' ? <Select value={answers[active.id]?.[q.id] ?? ''} onChange={(e) => set(active.id, q.id, Number(e.target.value))}><option value="" disabled>Rate 1–5</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Select> : <Textarea value={answers[active.id]?.[q.id] ?? ''} onChange={(e) => set(active.id, q.id, e.target.value)} />}</Field>)}</div>}
      </Modal>
    </>
  );
}
