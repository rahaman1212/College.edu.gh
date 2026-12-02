import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, Bell, Sun, Moon, LogOut, Home, ChevronDown } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth, useTheme } from '../features/AppProviders';
import { api } from '../lib/api';
import { ROLE_LABEL } from '../lib/format';

function SideNav({ items, onNavigate }) {
  const [open, setOpen] = useState({});
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Dashboard">
      {items.map((it, i) => it.group ? (
        <div key={it.group} className={i ? 'pt-3' : ''}>
          <button onClick={() => setOpen((o) => ({ ...o, [it.group]: !o[it.group] }))} aria-expanded={!open[it.group]} className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest muted">{it.group}<ChevronDown className={`h-3 w-3 transition ${open[it.group] ? '-rotate-90' : ''}`} /></button>
          {!open[it.group] && it.items.map((c) => <Item key={c.to} {...c} onNavigate={onNavigate} />)}
        </div>
      ) : <Item key={it.to} {...it} onNavigate={onNavigate} />)}
    </nav>
  );
}
function Item({ to, label, icon: Icon, end, onNavigate, badge }) {
  return (
    <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => `relative flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${isActive ? 'bg-blue-500/20 text-blue-400 shadow-[inset_3px_0_0_#3b82f6]' : 'muted hover:bg-blue-500/10'}`}>
      <Icon className="h-4 w-4 shrink-0" /><span className="flex-1">{label}</span>{badge ? <span className="badge bg-blue-500 text-white">{badge}</span> : null}
    </NavLink>
  );
}

export default function DashboardLayout({ items, title, notificationsPath }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [unread, setUnread] = useState(0);
  const [menu, setMenu] = useState(false);

  useEffect(() => { setDrawer(false); setMenu(false); window.scrollTo({ top: 0 }); }, [pathname]);
  useEffect(() => {
    let alive = true;
    const load = () => api.get('/account/notifications?unread=1').then((l) => alive && setUnread(l.length)).catch(() => {});
    load(); const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [pathname]);

  const sidebar = (onNavigate) => (
    <>
      <div className="p-5"><Link to="/" aria-label="Public website"><Logo /></Link></div>
      <p className="px-6 pb-2 text-[11px] font-bold uppercase tracking-widest text-blue-400">{title}</p>
      <SideNav items={items} onNavigate={onNavigate} />
    </>
  );

  return (
    <div className="min-h-screen lg:flex">
      <div className="ambient" aria-hidden="true" />
      <aside className="glass-strong sticky top-0 hidden h-screen w-64 shrink-0 flex-col rounded-none border-y-0 border-l-0 lg:flex no-print">{sidebar()}</aside>

      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-[80] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[#071a35]/70 backdrop-blur-sm" onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', stiffness: 320, damping: 36 }} className="absolute left-0 top-0 flex h-full w-72 flex-col" style={{ background: 'var(--surface-solid)' }} role="dialog" aria-modal="true" aria-label="Menu">
              <button onClick={() => setDrawer(false)} aria-label="Close menu" className="btn btn-ghost absolute right-3 top-4 !min-h-[36px] !w-9 !p-0"><X className="h-4 w-4" /></button>
              {sidebar(() => setDrawer(false))}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="min-w-0 flex-1">
        <header className="glass-strong sticky top-0 z-30 flex items-center justify-between gap-3 rounded-none border-x-0 border-t-0 px-4 py-2.5 sm:px-6 no-print">
          <button onClick={() => setDrawer(true)} aria-label="Open menu" className="btn btn-ghost !min-h-[40px] !w-10 !p-0 lg:hidden"><Menu className="h-5 w-5" /></button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-1.5">
            <Link to="/" className="btn btn-ghost !min-h-[40px] !w-10 !p-0" aria-label="Public website"><Home className="h-4 w-4" /></Link>
            <button onClick={toggle} className="btn btn-ghost !min-h-[40px] !w-10 !p-0" aria-label="Toggle theme">{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
            <Link to={notificationsPath} className="btn btn-ghost relative !min-h-[40px] !w-10 !p-0" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Bell className="h-4 w-4" />{unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}</Link>
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} className="flex min-h-[40px] items-center gap-2 rounded-full border py-1 pl-1 pr-3" style={{ borderColor: 'var(--border)' }}>
                {user.avatar ? <img src={user.avatar} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-sm font-bold text-white">{user.fullName[0]}</span>}
                <span className="hidden text-left text-xs leading-tight sm:block"><b className="block max-w-[9rem] truncate">{user.fullName}</b><span className="muted">{ROLE_LABEL[user.roles[0]]}</span></span>
              </button>
              {menu && (
                <div className="glass-strong absolute right-0 top-full mt-2 w-48 rounded-2xl p-1.5" style={{ background: 'var(--surface-solid)' }}>
                  <Link to={notificationsPath.replace('notifications', 'account')} className="block rounded-xl px-3 py-2.5 text-sm hover:bg-blue-500/10">Account settings</Link>
                  <button onClick={async () => { await logout(); nav('/'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-red-500 hover:bg-red-500/10"><LogOut className="h-4 w-4" />Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        {!user.emailVerified && <p className="bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-500">Please verify your email address — check your inbox for the link.</p>}
        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
