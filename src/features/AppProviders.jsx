import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { api } from '../lib/api';

// ───────── Toasts ─────────
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback((kind, message) => {
    const id = Math.random().toString(36).slice(2);
    setItems((l) => [...l.slice(-3), { id, kind, message }]);
    setTimeout(() => dismiss(id), 5200);
  }, [dismiss]);
  const api_ = useMemo(() => ({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
    info: (m) => push('info', m),
  }), [push]);
  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };
  const tone = { success: 'text-emerald-500', error: 'text-red-500', info: 'text-blue-400' };
  return (
    <ToastCtx.Provider value={api_}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2 no-print" role="status" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => {
            const I = Icon[t.kind];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} className="glass-strong flex items-start gap-3 rounded-2xl p-3.5 text-sm">
                <I className={`mt-0.5 h-5 w-5 shrink-0 ${tone[t.kind]}`} />
                <p className="flex-1">{t.message}</p>
                <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="muted hover:opacity-70"><X className="h-4 w-4" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

// ───────── Theme ─────────
const ThemeCtx = createContext(null);
export const useTheme = () => useContext(ThemeCtx);

function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try { const s = localStorage.getItem('nlc-theme'); if (s) return s; } catch { /* storage unavailable */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('nlc-theme', theme); } catch { /* ignore */ }
  }, [theme]);
  return <ThemeCtx.Provider value={{ theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }}>{children}</ThemeCtx.Provider>;
}

// ───────── Site settings (branding, contact, social) ─────────
const SiteCtx = createContext({ settings: {}, reload: () => {} });
export const useSite = () => useContext(SiteCtx);

function SiteProvider({ children }) {
  const [settings, setSettings] = useState({});
  const reload = useCallback(() => api.get('/public/settings').then(setSettings).catch(() => {}), []);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    const r = document.documentElement.style;
    if (settings.brand_royal) r.setProperty('--royal', settings.brand_royal);
    if (settings.brand_navy) r.setProperty('--navy', settings.brand_navy);
    if (settings.favicon_path) {
      let link = document.querySelector("link[rel~='icon']");
      if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
      link.href = `/uploads/public/${settings.favicon_path}`;
    }
  }, [settings]);
  return <SiteCtx.Provider value={{ settings, reload }}>{children}</SiteCtx.Provider>;
}

// ───────── Auth ─────────
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still loading
  const refresh = useCallback(async () => {
    try { setUser(await api.get('/auth/me')); } catch { setUser(null); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const login = async (body) => { await api.post('/auth/login', body); await refresh(); };
  const logout = async () => { try { await api.post('/auth/logout'); } finally { setUser(null); } };
  const can = useCallback((p) => !!user?.permissions?.includes(p), [user]);
  const hasRole = useCallback((...r) => !!user?.roles?.some((x) => r.includes(x)), [user]);
  return <AuthCtx.Provider value={{ user, loading: user === undefined, refresh, login, logout, can, hasRole }}>{children}</AuthCtx.Provider>;
}

export default function AppProviders({ children }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <SiteProvider>
          <AuthProvider>{children}</AuthProvider>
        </SiteProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
