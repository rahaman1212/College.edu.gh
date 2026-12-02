import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, Clock } from 'lucide-react';
import { Facebook, Instagram, Youtube, Linkedin, Twitter } from './BrandIcons';
import Logo from './Logo';
import Newsletter from './Newsletter';
import { useSite } from '../features/AppProviders';

const SOCIAL = [['social_facebook', Facebook, 'Facebook'], ['social_instagram', Instagram, 'Instagram'], ['social_x', Twitter, 'X'], ['social_youtube', Youtube, 'YouTube'], ['social_linkedin', Linkedin, 'LinkedIn']];

export default function Footer({ programmes = [] }) {
  const { settings: s } = useSite();
  const socials = SOCIAL.filter(([k]) => s[k]);
  return (
    <footer className="no-print relative mt-24 overflow-hidden text-white" style={{ background: 'linear-gradient(180deg, #0a2147, #071a35 40%, #050f20)' }}>
      <div className="absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-blue-500/20 blur-[100px]" aria-hidden="true" />
      <div className="section relative grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo light />
          <p className="mt-4 text-sm leading-relaxed text-blue-100/80">{s.tagline || 'Empowering Minds. Transforming Futures.'} Quality education, practical learning and a supportive community.</p>
          {socials.length > 0 && (
            <div className="mt-5 flex gap-2">
              {socials.map(([k, Icon, label]) => (
                <a key={k} href={s[k]} target="_blank" rel="noopener noreferrer" aria-label={label} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 transition hover:bg-blue-500/40"><Icon className="h-4 w-4" /></a>
              ))}
            </div>
          )}
        </div>
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-blue-300">Quick links</h3>
          <ul className="space-y-2.5 text-sm text-blue-100/85">
            {[['About us', '/about'], ['Admissions', '/admissions'], ['Apply online', '/apply'], ['News', '/news'], ['Events', '/events'], ['Gallery', '/gallery'], ['Student portal', '/student'], ['Verify a document', '/verify'], ['Contact', '/contact']].map(([l, to]) => (
              <li key={to}><Link className="hover:text-white hover:underline" to={to}>{l}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-blue-300">Programmes</h3>
          <ul className="space-y-2.5 text-sm text-blue-100/85">
            {(programmes.length ? programmes : [{ slug: 'business', title: 'Business' }, { slug: 'accounting', title: 'Accounting' }, { slug: 'computing', title: 'Computing' }, { slug: 'healthcare', title: 'Healthcare' }]).map((p) => (
              <li key={p.slug}><Link className="hover:text-white hover:underline" to={`/academics/${p.slug}`}>{p.title}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-blue-300">Contact</h3>
          <ul className="space-y-3 text-sm text-blue-100/85">
            {s.contact_address && <li className="flex gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />{s.contact_address}</li>}
            {s.contact_phone && <li className="flex gap-2.5"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" /><a href={`tel:${s.contact_phone}`} className="hover:underline">{s.contact_phone}</a></li>}
            {s.contact_email && <li className="flex gap-2.5"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" /><a href={`mailto:${s.contact_email}`} className="break-all hover:underline">{s.contact_email}</a></li>}
            {s.office_hours && <li className="flex gap-2.5"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />{s.office_hours}</li>}
            {!s.contact_address && !s.contact_phone && !s.contact_email && <li className="text-blue-200/70">Contact details will appear here once the college adds them.</li>}
          </ul>
          <div className="mt-5">
            <p className="mb-2 text-sm font-semibold">Stay in the loop</p>
            <Newsletter compact />
          </div>
        </div>
      </div>
      <div className="relative border-t border-white/10">
        <div className="section flex flex-col items-center justify-between gap-3 py-5 text-xs text-blue-200/75 sm:flex-row">
          <p>© {new Date().getFullYear()} {s.college_name || 'NEW LIFE COLLEGE'}. All rights reserved.</p>
          <div className="flex gap-5">
            <Link to="/privacy" className="hover:text-white">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-white">Terms and Conditions</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
