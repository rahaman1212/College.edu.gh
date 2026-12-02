import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AnimatePresence, motion } from 'framer-motion';
import { User, GraduationCap, BookOpen, Upload, ClipboardCheck, Check, ArrowLeft, ArrowRight, FileText, X, PartyPopper } from 'lucide-react';
import PageShell from '../../components/PageShell';
import { Button, Card, Field, Input, Select, useFetch, Async } from '../../components/ui';
import { useAuth, useSite, useToast } from '../../features/AppProviders';
import { api } from '../../lib/api';

const thisYear = new Date().getFullYear();
const schema = z.object({
  fullName: z.string().trim().min(3, 'Enter your full name'),
  dateOfBirth: z.string().min(1, 'Enter your date of birth').refine((d) => new Date(d) < new Date(), 'Date of birth must be in the past'),
  gender: z.enum(['female', 'male', 'other'], { errorMap: () => ({ message: 'Select a gender' }) }),
  nationality: z.string().trim().min(2, 'Enter your nationality'),
  phone: z.string().trim().min(7, 'Enter a valid phone number'),
  email: z.string().trim().email('Enter a valid email address'),
  address: z.string().trim().min(5, 'Enter your residential address'),
  institution: z.string().trim().min(2, 'Enter your previous institution'),
  qualification: z.string().trim().min(2, 'Enter your qualification'),
  examination: z.string().trim().min(2, 'Enter examination details'),
  graduationYear: z.coerce.number({ invalid_type_error: 'Enter a year' }).int().min(1970, 'Enter a valid year').max(thisYear + 1, 'Enter a valid year'),
  results: z.string().trim().min(1, 'Enter your results'),
  programmeId: z.coerce.number({ invalid_type_error: 'Select a programme' }).int().positive('Select a programme'),
  studyMode: z.enum(['regular', 'weekend', 'evening', 'online'], { errorMap: () => ({ message: 'Select a study mode' }) }),
  academicSession: z.string().trim().optional(),
  intake: z.string().trim().optional(),
  declaration: z.literal(true, { errorMap: () => ({ message: 'You must confirm the declaration' }) }),
});

const STEPS = [
  { title: 'Personal', icon: User, fields: ['fullName', 'dateOfBirth', 'gender', 'nationality', 'phone', 'email', 'address'] },
  { title: 'Education', icon: GraduationCap, fields: ['institution', 'qualification', 'examination', 'graduationYear', 'results'] },
  { title: 'Programme', icon: BookOpen, fields: ['programmeId', 'studyMode'] },
  { title: 'Documents', icon: Upload, fields: [] },
  { title: 'Review', icon: ClipboardCheck, fields: ['declaration'] },
];
const DOCS = [
  { key: 'passport', label: 'Passport photograph', required: true, multiple: false, accept: 'image/jpeg,image/png' },
  { key: 'certificates', label: 'Academic certificates', required: false, multiple: true, accept: '.pdf,.jpg,.jpeg,.png,.docx' },
  { key: 'transcripts', label: 'Transcripts', required: false, multiple: true, accept: '.pdf,.jpg,.jpeg,.png,.docx' },
  { key: 'identification', label: 'Identification document', required: true, multiple: false, accept: '.pdf,.jpg,.jpeg,.png' },
  { key: 'other', label: 'Other required documents', required: false, multiple: true, accept: '.pdf,.jpg,.jpeg,.png,.docx' },
];
const MAX = 15 * 1024 * 1024;
const OK_EXT = ['.pdf', '.jpg', '.jpeg', '.png', '.docx'];

function FilePicker({ doc, files, onChange, error }) {
  const pick = (list) => {
    const arr = [...list];
    const bad = arr.find((f) => f.size > MAX || !OK_EXT.some((e) => f.name.toLowerCase().endsWith(e)));
    if (bad) return onChange(doc.key, files, bad.size > MAX ? `${bad.name} is larger than 15 MB.` : `${bad.name} is not an allowed file type.`);
    onChange(doc.key, doc.multiple ? [...files, ...arr].slice(0, 3) : arr.slice(0, 1));
  };
  return (
    <Field label={`${doc.label}${doc.required ? ' *' : ''}`} error={error}>
      <label className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed p-3 text-sm transition hover:border-blue-500 ${error ? 'border-red-500' : ''}`} style={{ borderColor: error ? undefined : 'var(--border)' }}>
        <Upload className="h-5 w-5 text-blue-400" /><span className="muted">{doc.multiple ? 'Choose files (up to 3)' : 'Choose a file'} · PDF, JPG, PNG{doc.key !== 'passport' && doc.key !== 'identification' ? ', DOCX' : ''} · max 15 MB</span>
        <input type="file" className="sr-only" accept={doc.accept} multiple={doc.multiple} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
      </label>
      {files.length > 0 && <ul className="mt-2 space-y-1.5">{files.map((f, i) => <li key={i} className="flex items-center gap-2 rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs"><FileText className="h-3.5 w-3.5 shrink-0 text-blue-400" /><span className="min-w-0 flex-1 truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(doc.key, files.filter((_, k) => k !== i))}><X className="h-3.5 w-3.5" /></button></li>)}</ul>}
    </Field>
  );
}

export default function Apply() {
  const { user, loading } = useAuth();
  const { settings } = useSite();
  const toast = useToast();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState({ passport: [], certificates: [], transcripts: [], identification: [], other: [] });
  const [fileErrors, setFileErrors] = useState({});
  const [done, setDone] = useState(null);
  const progs = useFetch(() => api.get('/public/programmes'), []);
  const { register, handleSubmit, trigger, getValues, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), mode: 'onTouched',
    defaultValues: { programmeId: sp.get('programme') || '', studyMode: 'regular', academicSession: '', intake: settings.current_intake || '' },
  });
  useEffect(() => { if (user) { setValue('fullName', user.fullName); setValue('email', user.email); if (user.phone) setValue('phone', user.phone); } }, [user, setValue]);

  if (loading) return null;
  const closed = settings.admissions_open === 'false';
  if (!user) return (
    <PageShell eyebrow="Admissions" title="Apply online" subtitle="Create an account or sign in to start your application." narrow>
      <Card className="text-center"><p className="muted">You need an account so you can save your application and track its progress.</p><div className="mt-5 flex justify-center gap-3"><Link to="/register" className="btn btn-primary">Create account</Link><Link to="/login" state={{ from: '/apply' }} className="btn btn-ghost">Sign in</Link></div></Card>
    </PageShell>
  );
  if (!user.roles.some((r) => ['prospective_student', 'student'].includes(r))) return <PageShell title="Apply online" narrow><Card><p className="muted">Staff accounts cannot submit applications. Use a separate applicant account.</p></Card></PageShell>;
  if (!user.emailVerified) return (
    <PageShell eyebrow="Admissions" title="Verify your email first" narrow>
      <Card><p className="muted">Please verify your email address using the link we sent you before applying.</p><Button className="mt-4" variant="ghost" onClick={async () => { try { await api.post('/auth/resend-verification'); toast.success('Verification email sent.'); } catch (e) { toast.error(e.message); } }}>Resend verification email</Button></Card>
    </PageShell>
  );
  if (closed) return <PageShell eyebrow="Admissions" title="Applications are closed" narrow><Card><p className="muted">Online applications are not being accepted right now. Please check back soon or contact the admissions office.</p><Link to="/contact" className="btn btn-primary mt-4">Contact admissions</Link></Card></PageShell>;

  const setFile = (key, list, err) => { setFiles((f) => ({ ...f, [key]: list })); setFileErrors((e) => ({ ...e, [key]: err || '' })); };
  const next = async () => {
    if (step === 3) {
      const e = {};
      if (!files.passport.length) e.passport = 'A passport photograph is required';
      if (!files.identification.length) e.identification = 'An identification document is required';
      if (!files.certificates.length && !files.transcripts.length) e.certificates = 'Upload at least one certificate or transcript';
      setFileErrors(e);
      if (Object.keys(e).length) return;
    } else if (!(await trigger(STEPS[step].fields))) return;
    setStep((s) => s + 1);
  };

  const submit = async (v) => {
    const fd = new FormData();
    fd.append('data', JSON.stringify({
      personal: { fullName: v.fullName, dateOfBirth: v.dateOfBirth, gender: v.gender, nationality: v.nationality, phone: v.phone, email: v.email, address: v.address },
      education: { institution: v.institution, qualification: v.qualification, examination: v.examination, graduationYear: v.graduationYear, results: v.results },
      programmeId: v.programmeId, studyMode: v.studyMode, academicSession: v.academicSession || '', intake: v.intake || '', declaration: true,
    }));
    Object.entries(files).forEach(([k, list]) => list.forEach((f) => fd.append(k, f)));
    try { setDone(await api.upload('/applications', fd)); } catch (e) { toast.error(e.message); }
  };

  if (done) return (
    <PageShell eyebrow="Admissions" title="Application submitted" narrow>
      <Card className="text-center">
        <PartyPopper className="mx-auto h-12 w-12 text-blue-400" />
        <h2 className="mt-3 font-display text-2xl font-bold">Thank you!</h2>
        <p className="muted mt-2">Your application reference number is</p>
        <p className="my-3 inline-block rounded-2xl bg-blue-500/15 px-6 py-3 font-mono text-2xl font-bold tracking-wider text-blue-400">{done.referenceNo}</p>
        <p className="muted text-sm">Keep this number safe. We emailed you a confirmation.</p>
        <Button className="mt-5" onClick={() => nav('/track-application')}>Track my application</Button>
      </Card>
    </PageShell>
  );

  const v = getValues();
  const prog = (progs.data || []).find((p) => p.id === Number(v.programmeId));
  return (
    <PageShell eyebrow="Admissions" title="Online application" subtitle="Complete the five steps below. You can go back and correct anything before submitting.">
      <div className="mx-auto max-w-3xl">
        <ol className="mb-8 flex items-center justify-between" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-1 items-center" aria-current={i === step ? 'step' : undefined}>
              <div className="flex flex-col items-center gap-1.5">
                <span className={`flex h-11 w-11 items-center justify-center rounded-full border-2 transition ${i < step ? 'border-emerald-500 bg-emerald-500 text-white' : i === step ? 'border-blue-500 bg-blue-500 text-white shadow-glow' : ''}`} style={i > step ? { borderColor: 'var(--border)' } : undefined}>{i < step ? <Check className="h-5 w-5" /> : <s.icon className="h-5 w-5" />}</span>
                <span className={`hidden text-xs font-semibold sm:block ${i === step ? '' : 'muted'}`}>{s.title}</span>
              </div>
              {i < STEPS.length - 1 && <span className={`mx-1 h-0.5 flex-1 rounded ${i < step ? 'bg-emerald-500' : 'bg-blue-500/20'}`} />}
            </li>
          ))}
        </ol>
        <Card>
          <form onSubmit={handleSubmit(submit)} noValidate>
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
                {step === 0 && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Full name" error={errors.fullName?.message} className="sm:col-span-2"><Input autoComplete="name" {...register('fullName')} /></Field>
                    <Field label="Date of birth" error={errors.dateOfBirth?.message}><Input type="date" max={new Date().toISOString().slice(0, 10)} {...register('dateOfBirth')} /></Field>
                    <Field label="Gender" error={errors.gender?.message}><Select defaultValue="" {...register('gender')}><option value="" disabled>Select…</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></Select></Field>
                    <Field label="Nationality" error={errors.nationality?.message}><Input {...register('nationality')} /></Field>
                    <Field label="Phone number" error={errors.phone?.message}><Input type="tel" autoComplete="tel" {...register('phone')} /></Field>
                    <Field label="Email address" error={errors.email?.message} className="sm:col-span-2"><Input type="email" autoComplete="email" {...register('email')} /></Field>
                    <Field label="Residential address" error={errors.address?.message} className="sm:col-span-2"><Input autoComplete="street-address" {...register('address')} /></Field>
                  </div>
                )}
                {step === 1 && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Previous institution" error={errors.institution?.message} className="sm:col-span-2"><Input {...register('institution')} /></Field>
                    <Field label="Qualification" error={errors.qualification?.message}><Input {...register('qualification')} /></Field>
                    <Field label="Examination details" error={errors.examination?.message}><Input {...register('examination')} /></Field>
                    <Field label="Graduation year" error={errors.graduationYear?.message}><Input type="number" inputMode="numeric" {...register('graduationYear')} /></Field>
                    <Field label="Results" error={errors.results?.message}><Input {...register('results')} /></Field>
                  </div>
                )}
                {step === 2 && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Preferred programme" error={errors.programmeId?.message} className="sm:col-span-2"><Select defaultValue="" {...register('programmeId')}><option value="" disabled>Select a programme…</option>{(progs.data || []).filter((p) => p.applications_open).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field>
                    <Field label="Study mode" error={errors.studyMode?.message}><Select {...register('studyMode')}><option value="regular">Regular</option><option value="weekend">Weekend</option><option value="evening">Evening</option><option value="online">Online</option></Select></Field>
                    <Field label="Academic session (optional)"><Input placeholder="e.g. 2026/2027" {...register('academicSession')} /></Field>
                    <Field label="Intake (optional)" className="sm:col-span-2"><Input {...register('intake')} /></Field>
                  </div>
                )}
                {step === 3 && <div className="grid gap-5">{DOCS.map((d) => <FilePicker key={d.key} doc={d} files={files[d.key]} onChange={setFile} error={fileErrors[d.key]} />)}</div>}
                {step === 4 && (
                  <div>
                    <h2 className="font-display text-xl font-bold">Review your application</h2>
                    <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {[['Name', v.fullName], ['Date of birth', v.dateOfBirth], ['Gender', v.gender], ['Nationality', v.nationality], ['Phone', v.phone], ['Email', v.email], ['Address', v.address], ['Institution', v.institution], ['Qualification', v.qualification], ['Examination', v.examination], ['Graduation year', v.graduationYear], ['Results', v.results], ['Programme', prog?.title], ['Study mode', v.studyMode]].map(([k, val]) => <div key={k} className="flex justify-between gap-3 border-b py-1.5" style={{ borderColor: 'var(--border)' }}><dt className="muted">{k}</dt><dd className="text-right font-semibold capitalize">{val || '—'}</dd></div>)}
                    </dl>
                    <p className="mt-4 text-sm font-semibold">Documents</p>
                    <ul className="muted mt-1 text-sm">{Object.entries(files).flatMap(([k, l]) => l.map((f) => <li key={k + f.name}>• {k}: {f.name}</li>))}</ul>
                    <label className="mt-5 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-blue-500" {...register('declaration')} />I declare that the information and documents I have provided are true and complete, and I understand that false information may lead to rejection or withdrawal of admission.</label>
                    {errors.declaration && <p className="mt-1 text-xs font-medium text-red-500">{errors.declaration.message}</p>}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
            <div className="mt-7 flex justify-between gap-3">
              <Button type="button" variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}><ArrowLeft className="h-4 w-4" />Back</Button>
              {step < STEPS.length - 1 ? <Button type="button" onClick={next}>Continue<ArrowRight className="h-4 w-4" /></Button> : <Button type="submit" loading={isSubmitting}>Submit application</Button>}
            </div>
          </form>
        </Card>
      </div>
    </PageShell>
  );
}
