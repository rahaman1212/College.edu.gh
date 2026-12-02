import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X, Inbox, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { STATUS_STYLE, titleCase } from '../lib/format';

export const Spinner = ({ className = 'h-5 w-5' }) => <Loader2 className={`animate-spin ${className}`} aria-label="Loading" />;

export function Button({ variant = 'primary', size, loading, children, className = '', as: As = 'button', ...rest }) {
  const v = { primary: 'btn-primary', ghost: 'btn-ghost', light: 'btn-light', danger: 'btn-danger' }[variant];
  return (
    <As className={`btn ${v} ${size === 'sm' ? 'btn-sm' : ''} ${className}`} disabled={loading || rest.disabled} {...rest}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </As>
  );
}

export const Badge = ({ status, children, className = '' }) => (
  <span className={`badge ${STATUS_STYLE[status] || 'bg-blue-500/15 text-blue-400'} ${className}`}>{children ?? titleCase(status)}</span>
);

export function Card({ children, className = '', hover, ...rest }) {
  return <div className={`glass p-5 sm:p-6 ${hover ? 'card-hover' : ''} ${className}`} {...rest}>{children}</div>;
}

export const Skeleton = ({ className = 'h-24' }) => <div className={`skeleton ${className}`} aria-hidden="true" />;

export function SkeletonList({ rows = 4 }) {
  return <div className="space-y-3" role="status" aria-label="Loading content">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>;
}

export function EmptyState({ title = 'Nothing here yet', message, action }) {
  return (
    <div className="glass flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Inbox className="h-10 w-10 muted" />
      <h3 className="text-lg font-bold">{title}</h3>
      {message && <p className="muted max-w-md text-sm">{message}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }) {
  return (
    <div className="glass flex flex-col items-center gap-3 px-6 py-10 text-center" role="alert">
      <AlertTriangle className="h-9 w-9 text-amber-500" />
      <p className="text-sm">{error?.message || 'Something went wrong.'}</p>
      {retry && <Button variant="ghost" size="sm" onClick={retry}>Try again</Button>}
    </div>
  );
}

/** Label + control + inline error, wired for accessibility. */
export function Field({ label, error, hint, children, className = '' }) {
  const id = useId();
  const child = children && typeof children === 'object' && 'props' in children
    ? { ...children, props: { ...children.props, id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? `${id}-e` : undefined } }
    : children;
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="label">{label}</label>}
      {child}
      {hint && !error && <p className="muted mt-1 text-xs">{hint}</p>}
      {error && <p id={`${id}-e`} className="mt-1 text-xs font-medium text-red-500">{error}</p>}
    </div>
  );
}

export const Input = forwardRef(function Input({ className = '', ...p }, ref) { return <input ref={ref} className={`input ${className}`} {...p} />; });
export const Textarea = forwardRef(function Textarea({ className = '', ...p }, ref) { return <textarea ref={ref} className={`input ${className}`} {...p} />; });
export const Select = forwardRef(function Select({ className = '', children, ...p }, ref) { return <select ref={ref} className={`input ${className}`} {...p}>{children}</select>; });

export function Modal({ open, onClose, title, children, wide, footer }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#071a35]/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }}
            className={`glass-strong relative flex max-h-[92vh] w-full flex-col rounded-t-3xl sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`} style={{ background: 'var(--surface-solid)' }}
          >
            <div className="flex items-center justify-between gap-4 border-b p-5" style={{ borderColor: 'var(--border)' }}>
              <h2 className="text-lg font-bold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="btn btn-ghost !min-h-[36px] !w-9 !p-0"><X className="h-4 w-4" /></button>
            </div>
            <div className="overflow-y-auto p-5">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t p-4" style={{ borderColor: 'var(--border)' }}>{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({ open, title = 'Are you sure?', message, confirmLabel = 'Confirm', danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={title} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>{confirmLabel}</Button>
    </>}>
      <p className="muted text-sm">{message}</p>
    </Modal>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null;
  return (
    <nav className="mt-5 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
      <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft className="h-4 w-4" /> Prev</Button>
      <span className="muted">Page {page} of {pages}</span>
      <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
    </nav>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-full border p-1" style={{ borderColor: 'var(--border)', background: 'var(--glass-blue)' }} role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={`relative whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${value === t.key ? 'text-white' : 'muted hover:opacity-80'}`}>
          {value === t.key && <motion.span layoutId={`tab-${tabs[0].key}`} className="absolute inset-0 rounded-full" style={{ background: 'linear-gradient(135deg,#1d5cb8,var(--royal))' }} />}
          <span className="relative">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, tone = 'text-blue-400' }) {
  return (
    <Card className="!p-4 sm:!p-5">
      <div className="flex items-center justify-between">
        <p className="muted text-xs font-semibold uppercase tracking-wide">{label}</p>
        {Icon && <Icon className={`h-5 w-5 ${tone}`} />}
      </div>
      <p className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">{value}</p>
      {sub && <p className="muted mt-1 text-xs">{sub}</p>}
    </Card>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {subtitle && <p className="muted mt-1 text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Simple data loader hook: { data, loading, error, reload } */
export function useFetch(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve().then(fn).then((data) => alive && setState({ data, loading: false, error: null })).catch((error) => alive && setState({ data: null, loading: false, error }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export function Async({ state, children, rows = 4, empty }) {
  if (state.loading) return <SkeletonList rows={rows} />;
  if (state.error) return <ErrorState error={state.error} retry={state.reload} />;
  if (empty && (!state.data || (Array.isArray(state.data) && !state.data.length))) return empty;
  return children(state.data);
}
