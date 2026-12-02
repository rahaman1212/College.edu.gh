import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowUpRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../lib/api';
import { Spinner } from './ui';
import { useAuth } from '../features/AppProviders';

const SUGGESTIONS = ['Admissions', 'Business', 'Computing', 'Tuition', 'Events', 'Contact'];
const TYPES = ['All', 'Programme', 'News', 'Event', 'Gallery', 'Page'];

export default function SearchModal({ open, onClose }) {
  const nav = useNavigate();
  const { user } = useAuth();
  const input = useRef(null);
  const [q, setQ] = useState('');
  const [state, setState] = useState({ loading: false, results: null, error: null });
  const [type, setType] = useState('All');

  useEffect(() => {
    if (open) { setTimeout(() => input.current?.focus(), 60); document.body.style.overflow = 'hidden'; }
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && open) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (q.trim().length < 2) { setState({ loading: false, results: null, error: null }); return undefined; }
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      api.get(`/public/search?q=${encodeURIComponent(q.trim())}`)
        .then((d) => setState({ loading: false, results: d.results, error: null }))
        .catch((error) => setState({ loading: false, results: null, error }));
    }, 250); // debounce
    return () => clearTimeout(t);
  }, [q, user?.id]);

  const types = state.results ? ['All', ...new Set(state.results.map((r) => r.type))] : TYPES;
  const shown = state.results?.filter((r) => type === 'All' || r.type === type);
  const go = (href) => { onClose(); nav(href); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[95] flex items-start justify-center p-3 pt-[10vh] sm:p-6 sm:pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#071a35]/75 backdrop-blur-sm" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label="Search" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }}
            className="glass-strong relative w-full max-w-2xl overflow-hidden rounded-3xl" style={{ background: 'var(--surface-solid)' }}>
            <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
              <Search className="h-5 w-5 muted" />
              <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setType('All'); }} placeholder="Search programmes, news, events, admissions…" aria-label="Search the site"
                className="min-h-[44px] flex-1 bg-transparent text-base outline-none placeholder:opacity-60" />
              {state.loading && <Spinner className="h-4 w-4" />}
              <button onClick={onClose} aria-label="Close search" className="btn btn-ghost !min-h-[36px] !w-9 !p-0"><X className="h-4 w-4" /></button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              {!state.results && !state.loading && (
                <div>
                  <p className="muted mb-2 text-xs font-semibold uppercase tracking-wider">Suggestions</p>
                  <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => setQ(s)} className="btn btn-ghost btn-sm">{s}</button>)}</div>
                  {user && <p className="muted mt-4 text-xs">Signed in — results also include your courses, materials and announcements.</p>}
                </div>
              )}
              {state.error && <p className="text-sm text-red-500" role="alert">{state.error.message}</p>}
              {state.results && (
                <>
                  <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter results">
                    {types.map((t) => <button key={t} onClick={() => setType(t)} aria-pressed={type === t} className={`badge cursor-pointer ${type === t ? 'bg-blue-500 text-white' : 'bg-blue-500/15 text-blue-400'}`}>{t}</button>)}
                  </div>
                  {shown.length === 0 ? (
                    <p className="muted py-8 text-center text-sm">No results for “{q}”. Try a different word.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {shown.map((r, i) => (
                        <li key={`${r.href}-${i}`}>
                          <button onClick={() => go(r.href)} className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-blue-500/12">
                            <span className="badge shrink-0 bg-blue-500/15 text-blue-400">{r.type}</span>
                            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.title}</span>{r.snippet && <span className="muted block truncate text-xs">{r.snippet}</span>}</span>
                            <ArrowUpRight className="h-4 w-4 muted" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
