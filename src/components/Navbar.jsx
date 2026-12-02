import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Menu, X, Search, Sun, Moon, UserPlus, LogIn, LayoutDashboard, LogOut } from 'lucide-react';
import Logo from './Logo';
import { useAuth, useTheme } from '../features/AppProviders';
import { homeFor } from '../lib/format';
import { api } from '../lib/api';

const STATIC_NAV = (programmes) => [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about', children: [['History', '/about/history'], ['Mission and Vision', '/about/mission-vision'], ['Core Values', '/about/values'], ['Leadership and Council', '/about/leadership'], ['Affiliations and Partners', '/about/affiliations']] },
  { label: 'Admissions', to: '/admissions', children: [['Entry Requirements', '/admissions/entry-requirements'], ['Application Process', '/admissions/application-process'], ['Tuition and Fees', '/admissions/tuition-and-fees'], ['Important Dates', '/admissions/important-dates'], ['Apply Online', '/apply'], ['Track Application', '/track-application']] },
  { label: 'Academics', to: '/academics', children: [...programmes.map((p) => [p.title, `/academics/${p.slug}`]), ['All Programmes', '/academics']] },
  { label: 'Media & Resources', to: '/media', children: [['Get Involved', '/get-involved'], ['News Updates', '/news'], ['Announcements', '/announcements'], ['Events', '/events'], ['Gallery', '/gallery'], ['Video Gallery', '/gallery/videos'], ['Downloads', '/downloads']] },
  { label: 'Students', to: '/students', children: [['Student Portal', '/student'], ['Learning Resources', '/learning-resources'], ['Academic Calendar', '/calendar'], ['Examination Information', '/examinations'], ['Student Support', '/student-support'], ['Student Announcements', '/student-announcements']] },
  { label: 'Contact', to: '/contact' },
];

function DropItem({ to, children, onNavigate }) {
  return (
    <NavLink to={to} onClick={onNavigate} role="menuitem"
      className={({ isActive }) => `block rounded-xl px-3.5 py-2.5 text-sm font-medium transition hover:bg-blue-500/15 ${isActive ? 'text-blue-400' : ''}`}>
      {children}
    </NavLink>
  );
}

function DesktopItem({ item, active, open, setOpen }) {
  const timer = useRef(null);
  const wrap = useRef(null);
  const hasMenu = !!item.children;
  const enter = () => { clearTimeout(timer.current); if (hasMenu) setOpen(item.label); };
  const leave = () => { timer.current = setTimeout(() => setOpen((o) => (o === item.label ? null : o)), 140); };
  const onKey = (e) => {
    if (!hasMenu) return;
    if (e.key === 'Escape') { setOpen(null); wrap.current?.querySelector('[data-trigger]')?.focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(item.label); setTimeout(() => wrap.current?.querySelector('[role=menuitem]')?.focus(), 30); }
  };
  return (
    <li ref={wrap} className="relative" onMouseEnter={enter} onMouseLeave={leave} onKeyDown={onKey}
      onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget)) setOpen((o) => (o === item.label ? null : o)); }}>
      {hasMenu ? (
        <button data-trigger aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(open ? null : item.label)}
          className={`relative flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold transition ${active ? '' : 'muted hover:opacity-100'}`}>
          {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-blue-500/20 shadow-[0_0_18px_rgba(59,130,246,.5)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative">{item.label}</span>
          <ChevronDown className={`relative h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <NavLink to={item.to} end className={`relative flex items-center whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold transition ${active ? '' : 'muted hover:opacity-100'}`}>
          {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-blue-500/20 shadow-[0_0_18px_rgba(59,130,246,.5)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative">{item.label}</span>
        </NavLink>
      )}
      <AnimatePresence>
        {hasMenu && open && (
          <motion.div role="menu" aria-label={item.label} initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }} transition={{ duration: 0.16 }}
            className="glass-strong absolute left-1/2 top-full mt-3 w-64 -translate-x-1/2 rounded-2xl p-2" style={{ background: 'var(--surface-solid)' }}>
            {item.children.map(([label, to]) => <DropItem key={to + label} to={to} onNavigate={() => setOpen(null)}>{label}</DropItem>)}
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

export default function Navbar({ onSearch }) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const [programmes, setProgrammes] = useState([]);

  useEffect(() => { api.get('/public/programmes').then(setProgrammes).catch(() => {}); }, []);
  useEffect(() => { setDrawer(false); setOpen(null); }, [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { document.body.style.overflow = drawer ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [drawer]);

  const items = useMemo(() => STATIC_NAV(programmes.length ? programmes : [{ title: 'Business', slug: 'business' }, { title: 'Accounting', slug: 'accounting' }, { title: 'Computing', slug: 'computing' }, { title: 'Healthcare', slug: 'healthcare' }]), [programmes]);
  const isActive = (item) => (item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`) || item.children?.some(([, to]) => to !== '/' && pathname.startsWith(to)));

  return (
    <>
      <header className="fixed inset-x-0 top-3 z-50 flex justify-center px-3 no-print sm:top-4">
        <motion.nav aria-label="Main" initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: 'easeOut' }}
          className={`glass-strong flex w-full max-w-[1320px] items-center justify-between gap-2 rounded-full py-2 pl-3 pr-2 transition-all duration-300 ${scrolled ? 'shadow-[0_12px_50px_rgba(7,26,53,.45)]' : ''}`}>
          <Link to="/" aria-label="NEW LIFE COLLEGE home" className="shrink-0"><Logo /></Link>

          <ul className="hidden items-center gap-0 xl:flex">
            {items.map((it) => <DesktopItem key={it.label} item={it} active={isActive(it)} open={open === it.label} setOpen={setOpen} />)}
          </ul>

          <div className="flex items-center gap-1.5">
            <button onClick={onSearch} aria-label="Search" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><Search className="h-4 w-4" /></button>
            <button onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} className="btn btn-ghost !min-h-[40px] !w-10 !p-0">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={theme} initial={{ rotate: -60, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 60, opacity: 0 }} transition={{ duration: 0.18 }}>
                  {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </motion.span>
              </AnimatePresence>
            </button>
            {user ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link to={homeFor(user)} className="btn btn-primary !min-h-[40px]"><LayoutDashboard className="h-4 w-4" /> Dashboard</Link>
                <button onClick={async () => { await logout(); nav('/'); }} aria-label="Sign out" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><LogOut className="h-4 w-4" /></button>
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link to="/register" className="btn btn-primary !min-h-[40px]"><UserPlus className="h-4 w-4" /> Register</Link>
                <Link to="/login" className="btn btn-ghost !min-h-[40px]"><LogIn className="h-4 w-4" /> Login</Link>
              </div>
            )}
            <button onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} className="btn btn-ghost !min-h-[40px] !w-10 !p-0 xl:hidden"><Menu className="h-5 w-5" /></button>
          </div>
        </motion.nav>
      </header>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-[80] xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[#071a35]/70 backdrop-blur-sm" onClick={() => setDrawer(false)} />
            <motion.aside role="dialog" aria-modal="true" aria-label="Menu" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}
              className="absolute right-0 top-0 flex h-full w-[min(90vw,380px)] flex-col p-5" style={{ background: 'var(--surface-solid)', borderLeft: '1px solid var(--border)' }}>
              <div className="mb-4 flex items-center justify-between">
                <Logo />
                <button onClick={() => setDrawer(false)} aria-label="Close menu" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><X className="h-5 w-5" /></button>
              </div>
              <nav className="-mx-1 flex-1 overflow-y-auto px-1" aria-label="Mobile">
                {items.map((it) => (
                  <div key={it.label} className="border-b" style={{ borderColor: 'var(--border)' }}>
                    {it.children ? (
                      <>
                        <button onClick={() => setExpanded(expanded === it.label ? null : it.label)} aria-expanded={expanded === it.label} className="flex min-h-[48px] w-full items-center justify-between text-left font-semibold">
                          {it.label}<ChevronDown className={`h-4 w-4 transition ${expanded === it.label ? 'rotate-180' : ''}`} />
                        </button>
                        <AnimatePresence initial={false}>
                          {expanded === it.label && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                              <div className="pb-2 pl-3">{it.children.map(([l, to]) => <Link key={to + l} to={to} className="muted block min-h-[44px] py-2.5 text-sm hover:text-blue-400">{l}</Link>)}</div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </>
                    ) : <Link to={it.to} className="flex min-h-[48px] items-center font-semibold">{it.label}</Link>}
                  </div>
                ))}
              </nav>
              <div className="mt-4 grid gap-2">
                {user ? (
                  <>
                    <Link to={homeFor(user)} className="btn btn-primary">Go to dashboard</Link>
                    <button className="btn btn-ghost" onClick={async () => { await logout(); setDrawer(false); nav('/'); }}>Sign out</button>
                  </>
                ) : (
                  <>
                    <Link to="/register" className="btn btn-primary">Register now</Link>
                    <Link to="/login" className="btn btn-ghost">Login</Link>
                  </>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
