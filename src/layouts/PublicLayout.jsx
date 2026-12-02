import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import SearchModal from '../components/SearchModal';
import SupportFab from '../components/SupportFab';
import { BackToTop, ScrollProgress } from '../components/motion';
import { api } from '../lib/api';
import { useSite } from '../features/AppProviders';

export default function PublicLayout() {
  const { pathname } = useLocation();
  const { settings } = useSite();
  const [search, setSearch] = useState(false);
  const [programmes, setProgrammes] = useState([]);

  useEffect(() => { api.get('/public/programmes').then(setProgrammes).catch(() => {}); }, []);
  useEffect(() => { window.scrollTo({ top: 0 }); api.post('/track', { path: pathname }).catch(() => {}); }, [pathname]);
  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-screen">
      <div className="ambient" aria-hidden="true" />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-black">Skip to content</a>
      <ScrollProgress />
      <Navbar onSearch={() => setSearch(true)} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.main id="main" key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          <Outlet />
        </motion.main>
      </AnimatePresence>
      <Footer programmes={programmes} />
      <SearchModal open={search} onClose={() => setSearch(false)} />
      <SupportFab />
      <BackToTop />
      <noscript>{settings.college_name} works best with JavaScript enabled.</noscript>
    </div>
  );
}
