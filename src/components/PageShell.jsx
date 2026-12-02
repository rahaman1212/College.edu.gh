import { Link } from 'react-router-dom';
import { Reveal } from './motion';
import { useDocumentMeta } from '../hooks/useDocumentMeta';

/** Consistent banner + content wrapper for inner public pages. */
export default function PageShell({ eyebrow, title, subtitle, children, narrow, crumbs = [], meta }) {
  useDocumentMeta({ title, description: subtitle, ...meta });
  return (
    <>
      <section className="relative overflow-hidden pb-14 pt-36 text-white sm:pt-44" style={{ background: 'linear-gradient(135deg,#071a35,#123b75)' }}>
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-blue-400/25 blur-3xl" aria-hidden="true" />
        <div className="absolute inset-0 opacity-[.06]" style={{ backgroundImage: 'radial-gradient(#fff 1px,transparent 1px)', backgroundSize: '24px 24px' }} aria-hidden="true" />
        <div className="section relative">
          <nav aria-label="Breadcrumb" className="mb-4 text-xs text-blue-200/80">
            <Link to="/" className="hover:text-white">Home</Link>
            {crumbs.map(([l, to]) => <span key={l}> / {to ? <Link to={to} className="hover:text-white">{l}</Link> : l}</span>)}
          </nav>
          {eyebrow && <p className="eyebrow !text-blue-300">{eyebrow}</p>}
          <h1 className="mt-2 font-display text-4xl font-extrabold sm:text-6xl">{title}</h1>
          {subtitle && <p className="mt-4 max-w-2xl text-lg text-blue-100/85">{subtitle}</p>}
        </div>
      </section>
      <div className={`section py-14 sm:py-20 ${narrow ? '!max-w-4xl' : ''}`}>
        <Reveal>{children}</Reveal>
      </div>
    </>
  );
}
