import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, X, Mail, Phone, HelpCircle, LifeBuoy, FileText } from 'lucide-react';
import { useSite, useAuth } from '../features/AppProviders';

/** Floating support launcher. Only shows contact channels the administrator has configured — nothing is invented. */
export default function SupportFab() {
  const { settings: s } = useSite();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const wa = (s.whatsapp_number || '').replace(/\D/g, '');
  const rows = [
    wa && { icon: MessageCircle, label: 'Chat on WhatsApp', href: `https://wa.me/${wa}`, external: true },
    s.contact_phone && { icon: Phone, label: 'Call us', href: `tel:${s.contact_phone}` },
    s.contact_email && { icon: Mail, label: 'Email us', href: `mailto:${s.contact_email}` },
    { icon: FileText, label: 'Send a message', to: '/contact' },
    { icon: HelpCircle, label: 'FAQs', to: '/admissions/faqs' },
    { icon: LifeBuoy, label: user ? 'Open a support ticket' : 'Submit a support ticket', to: user?.roles?.includes('student') ? '/student/support' : '/contact?topic=support' },
  ].filter(Boolean);

  return (
    <div className="fixed bottom-4 left-4 z-40 no-print sm:bottom-6 sm:left-6">
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.97 }}
            className="glass-strong mb-3 w-64 rounded-2xl p-2" style={{ background: 'var(--surface-solid)' }} role="menu" aria-label="Support options">
            <p className="px-3 py-2 text-sm font-bold">How can we help?</p>
            {rows.map((r) => {
              const cls = 'flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-blue-500/15';
              const body = <><r.icon className="h-4 w-4 text-blue-400" />{r.label}</>;
              return r.to
                ? <Link key={r.label} to={r.to} role="menuitem" className={cls} onClick={() => setOpen(false)}>{body}</Link>
                : <a key={r.label} role="menuitem" className={cls} href={r.href} {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{body}</a>;
            })}
          </motion.div>
        )}
      </AnimatePresence>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Close support menu' : 'Open support menu'}
        className="btn btn-primary !h-14 !w-14 !rounded-full !p-0 shadow-glow">
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}
