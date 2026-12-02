import { useState } from 'react';
import { Mail, Send } from 'lucide-react';
import { api } from '../lib/api';
import { Button } from './ui';
import { useToast } from '../features/AppProviders';

export default function Newsletter({ compact = false }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      const r = await api.post('/public/newsletter/subscribe', { email });
      setDone(r.message);
      toast.success(r.message);
      setEmail('');
    } catch (err) {
      setError(err.fields?.email || err.message);
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Newsletter subscription" className={compact ? '' : 'mx-auto max-w-xl'}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Mail className="muted pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input className="input !pl-10" type="email" inputMode="email" autoComplete="email" placeholder="Your email address" aria-label="Email address"
            value={email} onChange={(e) => { setEmail(e.target.value); setError(''); setDone(''); }} aria-invalid={error ? 'true' : undefined} />
        </div>
        <Button type="submit" loading={busy}><Send className="h-4 w-4" /> Subscribe</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-500">{error}</p>}
      {done && <p role="status" className="mt-2 text-sm font-medium text-emerald-500">{done}</p>}
    </form>
  );
}
