import { useEffect, useState } from 'react';
import { Link, useSearchParams, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Phone, MapPin, Clock, MessageCircle, Send, ShieldCheck, ShieldX, Search, LifeBuoy } from 'lucide-react';
import PageShell from '../../components/PageShell';
import { Button, Card, Field, Input, Select, Textarea, Spinner } from '../../components/ui';
import { useSite, useToast, useAuth } from '../../features/AppProviders';
import { Events } from './Media';
import { useFetch, Async } from '../../components/ui';
import { api } from '../../lib/api';
import { fmtDate } from '../../lib/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().email('Enter a valid email address'),
  category: z.enum(['general', 'academic', 'finance', 'technical', 'complaint', 'advising', 'document']),
  subject: z.string().trim().min(3, 'Add a subject'),
  message: z.string().trim().min(10, 'Please write a little more detail'),
});

export function ContactForm({ defaultCategory = 'general' }) {
  const toast = useToast();
  const { user } = useAuth();
  const [sent, setSent] = useState(null);
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { name: user?.fullName || '', email: user?.email || '', category: defaultCategory } });
  const onSubmit = async (v) => {
    try { const r = await api.post('/public/contact', v); setSent(r); toast.success('Message sent.'); reset({ category: defaultCategory }); }
    catch (e) { if (e.fields) Object.entries(e.fields).forEach(([k, m]) => setError(k === 'message' ? 'message' : k, { message: String(m) })); toast.error(e.message); }
  };
  if (sent) return <Card className="text-center"><ShieldCheck className="mx-auto h-10 w-10 text-emerald-500" /><h3 className="mt-3 font-display text-xl font-bold">Message received</h3><p className="muted mt-2 text-sm">{sent.message}</p><Button variant="ghost" className="mt-4" onClick={() => setSent(null)}>Send another</Button></Card>;
  return (
    <Card>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" error={errors.name?.message}><Input autoComplete="name" {...register('name')} /></Field>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register('email')} /></Field>
        <Field label="Topic" error={errors.category?.message}><Select {...register('category')}>{['general', 'academic', 'finance', 'technical', 'complaint', 'advising', 'document'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></Field>
        <Field label="Subject" error={errors.subject?.message}><Input {...register('subject')} /></Field>
        <Field label="Message" error={errors.message?.message} className="sm:col-span-2"><Textarea {...register('message')} /></Field>
        <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}><Send className="h-4 w-4" />Send message</Button></div>
      </form>
    </Card>
  );
}

export function Contact() {
  const { settings: s } = useSite();
  const [sp] = useSearchParams();
  const wa = (s.whatsapp_number || '').replace(/\D/g, '');
  const rows = [
    [MapPin, 'Address', s.contact_address], [Phone, 'Telephone', s.contact_phone && <a key="p" href={`tel:${s.contact_phone}`}>{s.contact_phone}</a>],
    [Mail, 'Email', s.contact_email && <a key="e" href={`mailto:${s.contact_email}`}>{s.contact_email}</a>], [Mail, 'Admissions', s.admissions_email && <a key="a" href={`mailto:${s.admissions_email}`}>{s.admissions_email}</a>],
    [Clock, 'Office hours', s.office_hours], [MessageCircle, 'WhatsApp', wa && <a key="w" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">Chat with us</a>],
  ].filter((r) => r[2]);
  return (
    <PageShell eyebrow="Contact" title="Contact us" subtitle="We would love to hear from you.">
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3"><ContactForm defaultCategory={sp.get('topic') === 'support' ? 'technical' : 'general'} /></div>
        <Card className="lg:col-span-2">
          <h2 className="font-display text-xl font-bold">Get in touch</h2>
          {rows.length === 0 ? <p className="muted mt-3 text-sm">The college has not published its contact details yet. Please use the form and we will respond.</p> : (
            <ul className="mt-4 space-y-4 text-sm">{rows.map(([Icon, l, v]) => <li key={l} className="flex gap-3"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" /><div><p className="font-semibold">{l}</p><div className="muted break-words [&_a]:underline">{v}</div></div></li>)}</ul>
          )}
        </Card>
      </div>
    </PageShell>
  );
}

export function StudentSupport() {
  return (
    <PageShell eyebrow="Students" title="Student Support" subtitle="Help desk, academic advising and complaint submission.">
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          {[['Help desk', 'Technical and portal help.'], ['Academic advising', 'Guidance on courses and progress.'], ['Complaints', 'Raise a concern confidentially.']].map(([t, d]) => <Card key={t}><h3 className="flex items-center gap-2 font-display font-bold"><LifeBuoy className="h-4 w-4 text-blue-400" />{t}</h3><p className="muted mt-1 text-sm">{d}</p></Card>)}
          <Link to="/student/support" className="btn btn-primary w-full">Open a ticket in the student portal</Link>
        </div>
        <div className="lg:col-span-3"><ContactForm defaultCategory="technical" /></div>
      </div>
    </PageShell>
  );
}

export const AcademicCalendar = () => <Events category="academic_calendar" title="Academic Calendar" eyebrow="Students" subtitle="Key dates in the academic year." />;
export const Examinations = () => <Events category="exam" title="Examination Information" eyebrow="Students" subtitle="Examination timetables and notices." />;

export function LearningResources() {
  const { user } = useAuth();
  const s = useFetch(() => (user ? api.get('/account/library') : Promise.resolve(null)), [user?.id]);
  return (
    <PageShell eyebrow="Students" title="Learning Resources" subtitle="Library, e-books and the research repository." narrow>
      {!user ? (
        <Card className="text-center"><p className="muted">Sign in to browse the digital library and your course materials.</p><Link to="/login" className="btn btn-primary mt-4">Sign in</Link></Card>
      ) : (
        <Async state={s} rows={3}>{(list) => !list?.length ? <Card className="text-center"><p className="muted">The library has no published items yet.</p></Card> : <div className="space-y-3">{list.map((i) => <Card key={i.id}><span className="badge bg-blue-500/15 text-blue-400">{i.kind}</span><h3 className="mt-2 font-display font-bold">{i.title}</h3><p className="muted text-sm">{[i.author, i.year].filter(Boolean).join(' · ')}</p>{i.abstract && <p className="muted mt-1 text-sm">{i.abstract}</p>}{i.external_url && <a href={i.external_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm mt-3">Open</a>}</Card>)}</div>}</Async>
      )}
    </PageShell>
  );
}

/** Public verification — returns only non-private facts about the document. */
export function Verify() {
  const { code: initial } = useParams();
  const [code, setCode] = useState(initial || '');
  const [state, setState] = useState({ loading: false, result: null, error: null });
  const run = async (c) => {
    const clean = c.toUpperCase().replace(/[^A-Z0-9]/g, '');
    setState({ loading: true, result: null, error: null });
    try { setState({ loading: false, result: await api.get(`/public/verify/${clean}`), error: null }); }
    catch (e) { setState({ loading: false, result: null, error: e }); }
  };
  useEffect(() => { if (initial) run(initial); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <PageShell eyebrow="Documents" title="Verify a document" subtitle="Enter the verification code printed on a NEW LIFE COLLEGE document, or scan its QR code." narrow>
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); run(code); }} className="flex flex-col gap-3 sm:flex-row">
          <Input placeholder="16-character code" aria-label="Verification code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} className="font-mono uppercase tracking-widest" />
          <Button type="submit" loading={state.loading}><Search className="h-4 w-4" />Verify</Button>
        </form>
        {state.error && <p role="alert" className="mt-4 flex items-center gap-2 text-sm font-medium text-red-500"><ShieldX className="h-5 w-5" />{state.error.message}</p>}
        {state.result && (
          <div className={`mt-5 rounded-2xl p-5 ${state.result.valid ? 'bg-emerald-500/10' : 'bg-red-500/10'}`} role="status">
            <p className={`flex items-center gap-2 font-display text-lg font-bold ${state.result.valid ? 'text-emerald-500' : 'text-red-500'}`}>{state.result.valid ? <ShieldCheck className="h-6 w-6" /> : <ShieldX className="h-6 w-6" />}{state.result.valid ? 'Authentic document' : 'This document has been revoked'}</p>
            <dl className="mt-3 space-y-1 text-sm"><div><dt className="inline muted">Document: </dt><dd className="inline font-semibold">{state.result.title}</dd></div><div><dt className="inline muted">Issued: </dt><dd className="inline font-semibold">{fmtDate(state.result.issued_at)}</dd></div></dl>
            <p className="muted mt-3 text-xs">For privacy, personal details are never shown here.</p>
          </div>
        )}
      </Card>
    </PageShell>
  );
}
