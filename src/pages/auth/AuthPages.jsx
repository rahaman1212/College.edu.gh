import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Eye, EyeOff, CheckCircle2, XCircle, MailCheck } from 'lucide-react';
import Logo from '../../components/Logo';
import { Button, Field, Input, Select, Spinner } from '../../components/ui';
import { useAuth, useToast } from '../../features/AppProviders';
import { api } from '../../lib/api';
import { homeFor } from '../../lib/format';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

function AuthShell({ title, subtitle, children, footer }) {
  useDocumentMeta({ title });
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10" style={{ background: 'linear-gradient(135deg,#071a35,#0b2a55 55%,#123b75)' }}>
      <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-blue-500/25 blur-[100px]" aria-hidden="true" />
      <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-blue-400/20 blur-[100px]" aria-hidden="true" />
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="relative w-full max-w-md">
        <Link to="/" className="mb-6 flex justify-center text-white" aria-label="Back to home"><Logo light /></Link>
        <div className="rounded-3xl border border-white/20 bg-white/10 p-6 text-white shadow-[0_20px_70px_rgba(0,0,0,.45)] backdrop-blur-2xl sm:p-8 [&_.input]:border-white/25 [&_.input]:bg-white/10 [&_.input]:text-white [&_.label]:text-blue-100 [&_.muted]:text-blue-200/80">
          <h1 className="font-display text-2xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-blue-200/85">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <p className="mt-5 text-center text-sm text-blue-100/85">{footer}</p>}
      </motion.div>
    </div>
  );
}

function PasswordInput({ error, label = 'Password', reg, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error}>
      <div className="relative">
        <Input type={show ? 'text' : 'password'} autoComplete={autoComplete} className="!pr-12" {...reg} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-blue-200 hover:bg-white/10">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
      </div>
    </Field>
  );
}

const rules = [['At least 10 characters', (p) => p.length >= 10], ['A lowercase letter', (p) => /[a-z]/.test(p)], ['An uppercase letter', (p) => /[A-Z]/.test(p)], ['A number', (p) => /[0-9]/.test(p)]];
function Strength({ value }) {
  const passed = rules.filter(([, f]) => f(value || '')).length + ((value || '').length >= 14 && /[^A-Za-z0-9]/.test(value) ? 1 : 0);
  const label = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong', 'Excellent'][passed];
  const color = ['bg-red-500', 'bg-red-500', 'bg-orange-400', 'bg-yellow-400', 'bg-emerald-400', 'bg-emerald-400'][passed];
  return (
    <div aria-live="polite">
      <div className="mt-1 flex gap-1" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < passed ? color : 'bg-white/15'}`} />)}</div>
      <p className="mt-1 text-xs text-blue-200">Strength: <b>{label}</b></p>
      <ul className="mt-1 grid grid-cols-2 gap-x-3 text-[11px] text-blue-200/85">{rules.map(([t, f]) => <li key={t} className="flex items-center gap-1">{f(value || '') ? <CheckCircle2 className="h-3 w-3 text-emerald-400" /> : <XCircle className="h-3 w-3 opacity-50" />}{t}</li>)}</ul>
    </div>
  );
}

/* ───────── Login ───────── */
const loginSchema = z.object({ identifier: z.string().trim().min(1, 'Enter your email or student ID'), password: z.string().min(1, 'Enter your password'), remember: z.boolean().optional() });
export function Login() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { remember: false } });
  useEffect(() => { if (user) nav(loc.state?.from || homeFor(user), { replace: true }); }, [user, nav, loc.state]);
  const onSubmit = async (v) => {
    setFormError('');
    try { await login(v); } catch (e) { setFormError(e.message); }
  };
  return (
    <AuthShell title="Welcome back" subtitle="Sign in with your email or student ID." footer={<>New here? <Link to="/register" className="font-semibold text-white underline">Create an account</Link></>}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {formError && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/15 p-3 text-sm text-red-100">{formError}</p>}
        <Field label="Email or student ID" error={errors.identifier?.message}><Input autoComplete="username" {...register('identifier')} /></Field>
        <PasswordInput error={errors.password?.message} reg={register('password')} autoComplete="current-password" />
        <div className="flex items-center justify-between text-sm">
          <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-blue-500" {...register('remember')} />Remember me</label>
          <Link to="/forgot-password" className="underline">Forgot password?</Link>
        </div>
        <Button type="submit" className="w-full" loading={isSubmitting}>Sign in</Button>
      </form>
    </AuthShell>
  );
}

/* ───────── Register ───────── */
const passwordRule = z.string().min(10, 'At least 10 characters').regex(/[a-z]/, 'Add a lowercase letter').regex(/[A-Z]/, 'Add an uppercase letter').regex(/[0-9]/, 'Add a number');
const regSchema = z.object({
  fullName: z.string().trim().min(3, 'Enter your full name'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z.string().trim().min(7, 'Enter a valid phone number'),
  userType: z.enum(['prospective_student', 'student']),
  password: passwordRule,
  confirmPassword: z.string(),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms to continue' }) }),
}).refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export function Register() {
  const [done, setDone] = useState(null);
  const { register, handleSubmit, watch, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(regSchema), defaultValues: { userType: 'prospective_student' } });
  const pw = watch('password');
  const onSubmit = async (v) => {
    try { const r = await api.post('/auth/register', v); setDone({ email: v.email, link: r?.devVerifyUrl }); }
    catch (e) { if (e.fields) Object.entries(e.fields).forEach(([k, m]) => setError(k, { message: String(m) })); else setError('root', { message: e.message }); }
  };
  if (done) return (
    <AuthShell title="Check your email">
      <div className="text-center"><MailCheck className="mx-auto h-12 w-12 text-emerald-400" /><p className="mt-3 text-sm text-blue-100">We sent a verification link to <b>{done.email}</b>. Click it to activate your account, then sign in.</p>
        {done.link && <p className="mt-4 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-xs text-amber-100">Development mode: email delivery is not configured. <a className="font-semibold underline" href={done.link}>Verify this account now</a>.</p>}
        <Link to="/login" className="btn btn-primary mt-5">Go to sign in</Link></div>
    </AuthShell>
  );
  return (
    <AuthShell title="Create your account" subtitle="Start your application to NEW LIFE COLLEGE." footer={<>Already registered? <Link to="/login" className="font-semibold text-white underline">Sign in</Link></>}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {errors.root && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/15 p-3 text-sm text-red-100">{errors.root.message}</p>}
        <Field label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...register('fullName')} /></Field>
        <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register('email')} /></Field>
        <Field label="Phone number" error={errors.phone?.message}><Input type="tel" autoComplete="tel" {...register('phone')} /></Field>
        <Field label="I am a" error={errors.userType?.message} hint="Enrolled students receive their accounts from the registrar's office.">
          <Select {...register('userType')}><option value="prospective_student" className="text-black">Prospective student</option><option value="student" className="text-black">Current student (new to the portal)</option></Select>
        </Field>
        <PasswordInput label="Password" error={errors.password?.message} reg={register('password')} autoComplete="new-password" />
        <Strength value={pw} />
        <PasswordInput label="Confirm password" error={errors.confirmPassword?.message} reg={register('confirmPassword')} autoComplete="new-password" />
        <div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-blue-500" {...register('acceptTerms')} /><span>I accept the <Link to="/terms" target="_blank" className="underline">Terms</Link> and <Link to="/privacy" target="_blank" className="underline">Privacy Policy</Link>.</span></label>
          {errors.acceptTerms && <p className="mt-1 text-xs font-medium text-red-300">{errors.acceptTerms.message}</p>}
        </div>
        <Button type="submit" className="w-full" loading={isSubmitting}>Create account</Button>
      </form>
    </AuthShell>
  );
}

/* ───────── Forgot / reset / verify ───────── */
export function ForgotPassword() {
  const toast = useToast();
  const [sent, setSent] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email: z.string().trim().email('Enter a valid email address') })) });
  return (
    <AuthShell title="Forgot password" subtitle="We will email you a reset link." footer={<Link to="/login" className="underline">Back to sign in</Link>}>
      {sent ? <div role="status" className="text-sm text-blue-100"><p>If an account exists for that email, a reset link is on its way. It expires in one hour.</p>
        {sent.devResetUrl && <p className="mt-4 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-xs text-amber-100">Development mode: email delivery is not configured. <a className="font-semibold underline" href={sent.devResetUrl}>Open the reset link</a>.</p>}</div> : (
        <form onSubmit={handleSubmit(async (v) => { try { const r = await api.post('/auth/forgot-password', v); setSent({ devResetUrl: r?.devResetUrl }); } catch (e) { toast.error(e.message); } })} noValidate className="space-y-4">
          <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...register('email')} /></Field>
          <Button type="submit" className="w-full" loading={isSubmitting}>Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const token = sp.get('token') || '';
  const nav = useNavigate();
  const toast = useToast();
  const schema = useMemo(() => z.object({ password: passwordRule, confirmPassword: z.string() }).refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' }), []);
  const { register, handleSubmit, watch, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  return (
    <AuthShell title="Choose a new password" footer={<Link to="/login" className="underline">Back to sign in</Link>}>
      {!token ? <p className="text-sm text-red-200">This reset link is missing its token. Request a new one.</p> : (
        <form onSubmit={handleSubmit(async (v) => { try { await api.post('/auth/reset-password', { token, password: v.password }); toast.success('Password updated. Please sign in.'); nav('/login'); } catch (e) { setError('root', { message: e.message }); } })} noValidate className="space-y-4">
          {errors.root && <p role="alert" className="rounded-xl bg-red-500/15 p-3 text-sm text-red-100">{errors.root.message}</p>}
          <PasswordInput label="New password" error={errors.password?.message} reg={register('password')} autoComplete="new-password" />
          <Strength value={watch('password')} />
          <PasswordInput label="Confirm password" error={errors.confirmPassword?.message} reg={register('confirmPassword')} autoComplete="new-password" />
          <Button type="submit" className="w-full" loading={isSubmitting}>Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmail() {
  const [sp] = useSearchParams();
  const [state, setState] = useState({ loading: true, message: '', ok: false });
  useEffect(() => {
    const token = sp.get('token');
    if (!token) { setState({ loading: false, ok: false, message: 'This verification link is missing its token.' }); return; }
    api.post('/auth/verify-email', { token }).then((r) => setState({ loading: false, ok: true, message: r.message })).catch((e) => setState({ loading: false, ok: false, message: e.message }));
  }, [sp]);
  return (
    <AuthShell title="Email verification">
      {state.loading ? <div className="flex justify-center"><Spinner className="h-8 w-8" /></div> : (
        <div className="text-center"><p className={`text-sm ${state.ok ? 'text-emerald-300' : 'text-red-200'}`} role="status">{state.message}</p><Link to="/login" className="btn btn-primary mt-5">Go to sign in</Link></div>
      )}
    </AuthShell>
  );
}
