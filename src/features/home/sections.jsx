import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Briefcase, Calculator, Cpu, HeartPulse, GraduationCap, ArrowRight, ChevronDown, Users, BookOpen, Award, Clock, ShieldCheck, Lightbulb, Wrench, Building2, LifeBuoy, TrendingUp, Quote, ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Reveal, Counter } from '../../components/motion';
import Lightbox from '../../components/Lightbox';
import Newsletter from '../../components/Newsletter';
import { fmtDate, assetUrl } from '../../lib/format';

const ICONS = { briefcase: Briefcase, calculator: Calculator, cpu: Cpu, 'heart-pulse': HeartPulse };

/* ───────────────────────── Hero ───────────────────────── */
export function Hero({ settings }) {
  const reduce = useReducedMotion();
  const media = assetUrl(settings.hero_media_path);
  const isVideo = media?.toLowerCase().endsWith('.mp4');
  const name = settings.college_name || 'NEW LIFE COLLEGE';
  return (
    <section className="relative flex min-h-[100svh] items-center overflow-hidden text-white" aria-label="Welcome">
      {media && (isVideo
        ? <video className="absolute inset-0 h-full w-full object-cover" src={media} autoPlay muted loop playsInline aria-hidden="true" />
        : <img className="absolute inset-0 h-full w-full object-cover" src={media} alt="" fetchPriority="high" />)}
      <div className="absolute inset-0 bg-gradient-to-b from-[#071a35]/90 via-[#071a35]/70 to-[#071a35]" aria-hidden="true" />
      <div className="absolute -left-32 top-1/4 h-[28rem] w-[28rem] rounded-full bg-blue-500/30 blur-[110px]" aria-hidden="true" />
      <div className="absolute -right-24 bottom-10 h-[26rem] w-[26rem] rounded-full bg-[#123b75]/60 blur-[110px]" aria-hidden="true" />
      <div className="section relative z-10 pb-24 pt-36 text-center">
        <motion.p initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] backdrop-blur">
          <GraduationCap className="h-4 w-4 text-blue-300" /> Admissions information
        </motion.p>
        <h1 className="font-display text-[clamp(2.6rem,9vw,6.5rem)] font-extrabold leading-[0.98] tracking-tight" aria-label={name}>
          {name.split(' ').map((w, i) => (
            <motion.span key={w + i} className="gradient-text mr-[0.22em] inline-block" initial={reduce ? false : { opacity: 0, y: 40, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.25 + i * 0.12, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}>{w}</motion.span>
          ))}
        </h1>
        <motion.p initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }} className="mt-5 font-display text-xl font-bold text-blue-100 sm:text-3xl">{settings.tagline || 'Empowering Minds. Transforming Futures.'}</motion.p>
        <motion.p initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-blue-100/85 sm:text-lg">
          Discover opportunities, develop your potential and prepare for a brighter future through quality education and innovation.
        </motion.p>
        <motion.div initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05 }} className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link to="/academics" className="btn btn-light !min-h-[52px] w-full !px-7 text-base sm:w-auto">Explore Our Programmes <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/apply" className="btn btn-primary !min-h-[52px] w-full !px-7 text-base shadow-glow sm:w-auto">Apply for Admission</Link>
        </motion.div>
      </div>
      <a href="#welcome" aria-label="Scroll down" className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 text-white/80">
        <motion.span animate={reduce ? {} : { y: [0, 9, 0] }} transition={{ repeat: Infinity, duration: 1.8 }} className="flex flex-col items-center gap-1 text-[10px] uppercase tracking-[0.3em]">Scroll<ChevronDown className="h-5 w-5" /></motion.span>
      </a>
    </section>
  );
}

/* ───────────────────────── Welcome ───────────────────────── */
export function Welcome({ settings, page }) {
  const img = assetUrl(settings.welcome_image_path);
  const body = page?.body || '';
  return (
    <section id="welcome" className="section scroll-mt-24 py-20 sm:py-28">
      <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <p className="eyebrow">About the college</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">{page?.title || 'Welcome to New Life College'}</h2>
          <div className="prose-nlc mt-5">{body.split('\n').map((p, i) => <p key={i}>{p}</p>)}</div>
          {page?.is_placeholder && <p className="badge mb-5 bg-amber-500/15 text-amber-500">Placeholder text — to be replaced by the college</p>}
          <div><Link to="/about" className="btn btn-primary">Learn more <ArrowRight className="h-4 w-4" /></Link></div>
        </Reveal>
        <Reveal delay={0.12}>
          <div className="relative">
            <div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-br from-blue-500/40 to-transparent blur-xl" aria-hidden="true" />
            <div className="glass relative overflow-hidden !rounded-[1.75rem] p-2">
              {img ? <img src={img} alt="NEW LIFE COLLEGE campus (placeholder until a real photograph is uploaded)" loading="lazy" className="aspect-[4/3] w-full rounded-[1.4rem] object-cover" /> : <div className="skeleton aspect-[4/3]" />}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ───────────────────────── Stats ───────────────────────── */
export function Stats({ settings }) {
  const verified = settings.stats_verified === 'true';
  const items = [
    [Users, settings.stats_students, 'Student Population'],
    [BookOpen, settings.stats_programmes, 'Academic Programmes'],
    [Award, settings.stats_lecturers, 'Qualified Lecturers'],
    [Clock, settings.stats_years, 'Years of Excellence'],
  ];
  return (
    <section className="section py-6" aria-label="College statistics">
      <div className="relative overflow-hidden rounded-[2rem] p-6 text-white sm:p-10" style={{ background: 'linear-gradient(135deg,#123b75,#071a35)' }}>
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-blue-400/25 blur-3xl" aria-hidden="true" />
        <dl className="relative grid grid-cols-2 gap-6 lg:grid-cols-4">
          {items.map(([Icon, v, label], i) => (
            <Reveal key={label} delay={i * 0.08} className="text-center">
              <Icon className="mx-auto mb-3 h-7 w-7 text-blue-300" />
              <dd className="order-1 font-display text-4xl font-extrabold sm:text-5xl"><Counter to={v ?? 0} /></dd>
              <dt className="mt-1 text-sm text-blue-100/80">{label}</dt>
            </Reveal>
          ))}
        </dl>
        {!verified && <p className="relative mt-6 text-center text-xs text-blue-200/80">Placeholder figures — verified institutional statistics will be shown here once confirmed.</p>}
      </div>
    </section>
  );
}

/* ───────────────────────── Programmes ───────────────────────── */
export function ProgrammeCard({ p, i = 0 }) {
  const Icon = ICONS[p.icon] || GraduationCap;
  return (
    <Reveal delay={i * 0.08}>
      <article className="glass card-hover group flex h-full flex-col overflow-hidden !p-0">
        <div className="relative aspect-[16/10] overflow-hidden">
          {p.image && <img src={p.image} alt={`${p.title} programme`} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />}
          <div className="absolute inset-0 bg-gradient-to-t from-[#071a35]/85 to-transparent" />
          <span className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white backdrop-blur"><Icon className="h-5 w-5" /></span>
          <h3 className="absolute bottom-3 left-4 font-display text-2xl font-extrabold text-white">{p.title}</h3>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <p className="muted flex-1 text-sm leading-relaxed">{p.summary}</p>
          <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold"><Clock className="h-3.5 w-3.5 text-blue-400" />{p.duration ? `Duration: ${p.duration}` : 'Duration: to be confirmed'}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link to={`/academics/${p.slug}`} className="btn btn-ghost btn-sm">Explore Programme</Link>
            <Link to={`/apply?programme=${p.id}`} className="btn btn-primary btn-sm">Apply Now</Link>
          </div>
        </div>
      </article>
    </Reveal>
  );
}

export function Programmes({ programmes }) {
  return (
    <section className="section py-20 sm:py-24" aria-labelledby="prog-h">
      <Reveal className="mx-auto mb-12 max-w-2xl text-center">
        <p className="eyebrow">Academics</p>
        <h2 id="prog-h" className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">Programmes built for your future</h2>
        <p className="muted mt-4">Choose a pathway that matches your ambition.</p>
      </Reveal>
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">{programmes.map((p, i) => <ProgrammeCard key={p.id} p={p} i={i} />)}</div>
    </section>
  );
}

/* ───────────────────────── Why choose ───────────────────────── */
const WHY = [
  [GraduationCap, 'Quality Education', 'Structured programmes designed around real skills and outcomes.'],
  [Users, 'Qualified Lecturers', 'Teaching staff committed to your academic growth.'],
  [Wrench, 'Practical Learning', 'Hands-on learning that connects theory to practice.'],
  [Building2, 'Modern Learning Environment', 'Digital tools and an online learning platform for every student.'],
  [LifeBuoy, 'Student Support', 'Advising, a help desk and responsive support services.'],
  [TrendingUp, 'Career Development', 'Career guidance, internships and employer connections.'],
  [Lightbulb, 'Innovation', 'A culture that encourages curiosity and new ideas.'],
  [ShieldCheck, 'Academic Excellence', 'High standards in teaching, assessment and integrity.'],
];
export function WhyChoose() {
  return (
    <section className="section py-20">
      <Reveal className="mx-auto mb-12 max-w-2xl text-center">
        <p className="eyebrow">Why choose us</p>
        <h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">Why choose New Life College?</h2>
      </Reveal>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {WHY.map(([Icon, t, d], i) => (
          <Reveal key={t} delay={(i % 4) * 0.07}>
            <div className="glass card-hover h-full p-6">
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/30 to-blue-700/20 text-blue-400"><Icon className="h-6 w-6" /></span>
              <h3 className="font-display text-lg font-bold">{t}</h3>
              <p className="muted mt-2 text-sm leading-relaxed">{d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ───────────────────────── Admissions banner ───────────────────────── */
export function AdmissionsBanner({ settings }) {
  const open = settings.admissions_open !== 'false';
  return (
    <section className="section py-12">
      <Reveal>
        <div className="relative overflow-hidden rounded-[2rem] p-8 text-white sm:p-14" style={{ background: 'linear-gradient(120deg,#071a35,#123b75 60%,#1d5cb8)' }}>
          <div className="absolute -left-10 top-0 h-72 w-72 rounded-full bg-blue-400/25 blur-3xl" aria-hidden="true" />
          <div className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px,transparent 1px)', backgroundSize: '22px 22px' }} aria-hidden="true" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="eyebrow !text-blue-300">Admissions</p>
              <h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">{open ? 'Start your journey with us' : 'Admissions information'}</h2>
              <p className="mt-4 max-w-xl text-blue-100/85">{open ? 'Applications are handled entirely online. Create an account, complete the form, upload your documents and track your progress.' : 'Applications are currently closed. Read about our admission process and check back soon.'}</p>
              {settings.current_intake && <p className="mt-3 text-sm font-semibold text-blue-200">Current intake: {settings.current_intake}</p>}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              {open && <motion.div animate={{ scale: [1, 1.03, 1] }} transition={{ repeat: Infinity, duration: 2.6 }}><Link to="/apply" className="btn btn-light !min-h-[52px] w-full text-base">Apply Now <ArrowRight className="h-4 w-4" /></Link></motion.div>}
              <Link to="/admissions" className="btn btn-ghost !min-h-[52px] w-full !border-white/30 !text-white">Admission information</Link>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ───────────────────────── Latest news ───────────────────────── */
export function LatestNews({ news }) {
  if (!news.length) return null;
  const [feat, ...rest] = news;
  return (
    <section className="section py-20">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <Reveal><p className="eyebrow">Latest news</p><h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">News &amp; announcements</h2></Reveal>
        <Link to="/news" className="btn btn-ghost">All news <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Reveal>
          <Link to={`/news/${feat.slug}`} className="glass card-hover group relative block h-full min-h-[22rem] overflow-hidden !p-0">
            {feat.image && <img src={feat.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />}
            <div className="absolute inset-0 bg-gradient-to-t from-[#071a35] via-[#071a35]/50 to-transparent" />
            <div className="absolute bottom-0 p-6 text-white">
              <span className="badge bg-blue-500 text-white">Featured · {feat.category}</span>
              <h3 className="mt-3 font-display text-2xl font-extrabold">{feat.title}</h3>
              <p className="mt-2 line-clamp-2 text-sm text-blue-100/85">{feat.excerpt}</p>
              <p className="mt-3 text-xs text-blue-200">{fmtDate(feat.publish_at || feat.created_at)} · Read more →</p>
            </div>
          </Link>
        </Reveal>
        <div className="grid gap-4">
          {rest.map((n, i) => (
            <Reveal key={n.id} delay={i * 0.08}>
              <Link to={`/news/${n.slug}`} className="glass card-hover flex gap-4 !p-3">
                {n.image && <img src={n.image} alt="" loading="lazy" className="h-24 w-28 shrink-0 rounded-xl object-cover sm:w-36" />}
                <div className="min-w-0 py-1">
                  <span className="badge bg-blue-500/15 text-blue-400">{n.category}</span>
                  <h3 className="mt-1.5 line-clamp-2 font-display font-bold">{n.title}</h3>
                  <p className="muted mt-1 flex items-center gap-1.5 text-xs"><CalendarDays className="h-3.5 w-3.5" />{fmtDate(n.publish_at || n.created_at)}</p>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Gallery preview ───────────────────────── */
export function GalleryPreview({ gallery }) {
  const [idx, setIdx] = useState(null);
  if (!gallery.length) return null;
  const items = gallery.map((g) => ({ ...g, url: g.url }));
  return (
    <section className="section py-20">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <Reveal><p className="eyebrow">Campus life</p><h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">Campus gallery</h2></Reveal>
        <Link to="/gallery" className="btn btn-ghost">Full gallery <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="grid auto-rows-[9rem] grid-cols-2 gap-3 sm:auto-rows-[11rem] md:grid-cols-4">
        {items.slice(0, 5).map((g, i) => (
          <Reveal key={g.id} delay={i * 0.05} className={i === 0 ? 'col-span-2 row-span-2' : ''}>
            <button onClick={() => setIdx(i)} className="group relative h-full w-full overflow-hidden rounded-2xl" aria-label={`Open ${g.caption || 'image'}`}>
              <img src={g.thumb} alt={g.caption || 'Campus photo'} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
              <div className="absolute inset-0 flex items-end bg-gradient-to-t from-[#071a35]/80 to-transparent p-3 opacity-0 transition group-hover:opacity-100"><span className="text-left text-xs font-semibold text-white">{g.caption}</span></div>
            </button>
          </Reveal>
        ))}
      </div>
      <Lightbox items={items} index={idx} onClose={() => setIdx(null)} onIndex={setIdx} />
    </section>
  );
}

/* ───────────────────────── Testimonials ───────────────────────── */
export function Testimonials({ items }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (paused || reduce || items.length < 2) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 6000);
    return () => clearInterval(t);
  }, [paused, reduce, items.length]);
  if (!items.length) return null;
  const t = items[i % items.length];
  return (
    <section className="section py-20" aria-roledescription="carousel" aria-label="Student testimonials" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <Reveal className="mx-auto mb-10 max-w-2xl text-center"><p className="eyebrow">Voices</p><h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">What our students say</h2></Reveal>
      <div className="glass relative mx-auto max-w-3xl p-8 text-center sm:p-12">
        <Quote className="mx-auto mb-4 h-9 w-9 text-blue-400" />
        <motion.div key={t.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} aria-live="polite">
          <p className="text-lg leading-relaxed sm:text-xl">“{t.quote}”</p>
          <div className="mt-6 flex flex-col items-center gap-2">
            {t.photo ? <img src={t.photo} alt={t.name} className="h-14 w-14 rounded-full object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-500/20 font-bold text-blue-400">{t.name.slice(0, 1)}</span>}
            <p className="font-display font-bold">{t.name}</p>
            <p className="muted text-sm">{[t.programme, t.graduation_year && `Class of ${t.graduation_year}`].filter(Boolean).join(' · ')}</p>
            {t.is_sample ? <span className="badge bg-amber-500/15 text-amber-500">Sample testimonial</span> : null}
          </div>
        </motion.div>
        {items.length > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <button onClick={() => setI((x) => (x - 1 + items.length) % items.length)} aria-label="Previous testimonial" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><ChevronLeft className="h-4 w-4" /></button>
            <div className="flex gap-1.5">{items.map((_, k) => <button key={k} onClick={() => setI(k)} aria-label={`Testimonial ${k + 1}`} aria-current={k === i % items.length} className={`h-2 rounded-full transition-all ${k === i % items.length ? 'w-6 bg-blue-500' : 'w-2 bg-blue-500/30'}`} />)}</div>
            <button onClick={() => setI((x) => (x + 1) % items.length)} aria-label="Next testimonial" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><ChevronRight className="h-4 w-4" /></button>
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────────────────── Newsletter band ───────────────────────── */
export function NewsletterBand() {
  return (
    <section className="section py-16">
      <Reveal>
        <div className="glass mx-auto max-w-3xl p-8 text-center sm:p-12">
          <h2 className="font-display text-2xl font-extrabold sm:text-4xl">Stay connected</h2>
          <p className="muted mx-auto mb-6 mt-3 max-w-lg text-sm">Subscribe for admissions updates, events and college news. You can unsubscribe at any time.</p>
          <Newsletter />
        </div>
      </Reveal>
    </section>
  );
}
