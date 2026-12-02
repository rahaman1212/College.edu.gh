import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search, CalendarDays, MapPin, ChevronLeft, ChevronRight, LayoutGrid, Rows3, Play, Download, ExternalLink } from 'lucide-react';
import PageShell from '../../components/PageShell';
import Lightbox from '../../components/Lightbox';
import { Card, Async, useFetch, EmptyState, Pagination, Tabs, Input, Badge } from '../../components/ui';
import { Reveal } from '../../components/motion';
import { NotFound } from './InfoPages';
import { api } from '../../lib/api';
import { fmtDate, fmtDateTime } from '../../lib/format';

/* ───────── News ───────── */
export function NewsList() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [page, setPage] = useState(1);
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  const s = useFetch(() => api.get(`/public/news?search=${encodeURIComponent(debounced)}&category=${encodeURIComponent(cat)}&page=${page}`), [debounced, cat, page]);
  return (
    <PageShell eyebrow="Media & Resources" title="News Updates" subtitle="Announcements, academic updates, events and student activities.">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search className="muted absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" /><Input className="!pl-10" placeholder="Search news…" aria-label="Search news" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <select className="input sm:w-56" aria-label="Category" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }}>
          <option value="">All categories</option>{(s.data?.categories || []).map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <Async state={s} rows={3} empty={<EmptyState title="No articles found" message="Try a different search or category." />}>
        {(d) => d.items.length === 0 ? <EmptyState title="No articles found" message="Try a different search or category." /> : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {d.items.map((n, i) => (
                <Reveal key={n.id} delay={(i % 3) * 0.07}>
                  <Link to={`/news/${n.slug}`} className="glass card-hover group flex h-full flex-col overflow-hidden !p-0">
                    <div className="aspect-[16/10] overflow-hidden">{n.image && <img src={n.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />}</div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2"><Badge status="open">{n.category}</Badge>{n.is_featured ? <Badge status="approved">Featured</Badge> : null}</div>
                      <h2 className="mt-3 font-display text-lg font-bold">{n.title}</h2>
                      <p className="muted mt-2 line-clamp-3 flex-1 text-sm">{n.excerpt}</p>
                      <p className="muted mt-4 flex items-center gap-1.5 text-xs"><CalendarDays className="h-3.5 w-3.5" />{fmtDate(n.published)} · <span className="text-blue-400">Read more →</span></p>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
            <Pagination page={page} pages={d.pages} onChange={setPage} />
          </>
        )}
      </Async>
    </PageShell>
  );
}

export function NewsArticle() {
  const { slug } = useParams();
  const s = useFetch(() => api.get(`/public/news/${slug}`), [slug]);
  if (s.error?.status === 404) return <NotFound />;
  return (
    <Async state={s} rows={4}>
      {(a) => (
        <PageShell eyebrow={a.category} title={a.title} subtitle={a.excerpt} crumbs={[['News', '/news'], [a.title]]} narrow meta={{ image: a.image }}>
          {a.image && <img src={a.image} alt="" className="mb-8 aspect-[16/8] w-full rounded-3xl object-cover" />}
          <p className="muted mb-5 text-sm">{fmtDate(a.publish_at || a.created_at)}</p>
          <div className="prose-nlc">{a.body.split('\n').map((p, i) => <p key={i}>{p}</p>)}</div>
          <Link to="/news" className="btn btn-ghost mt-6">← Back to news</Link>
        </PageShell>
      )}
    </Async>
  );
}

export function Announcements({ audience = 'public' }) {
  const s = useFetch(() => api.get('/public/announcements'), []);
  return (
    <PageShell eyebrow={audience === 'students' ? 'Students' : 'Media & Resources'} title={audience === 'students' ? 'Student Announcements' : 'Announcements'} narrow>
      <Async state={s} rows={3} empty={<EmptyState title="No announcements" message="Official announcements will appear here." />}>
        {(list) => <div className="space-y-4">{list.map((a) => <Card key={a.id}><h2 className="font-display text-lg font-bold">{a.title}</h2><p className="muted mt-1 text-xs">{fmtDateTime(a.published_at)}</p><p className="prose-nlc mt-3">{a.body}</p></Card>)}</div>}
      </Async>
      {audience === 'students' && <p className="muted mt-6 text-sm">Enrolled students can see more announcements after <Link to="/login" className="text-blue-400 underline">signing in</Link>.</p>}
    </PageShell>
  );
}

/* ───────── Events + calendar ───────── */
const startOfWeek = (d) => { const x = new Date(d); x.setDate(x.getDate() - x.getDay()); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function EventCalendar({ events }) {
  const [view, setView] = useState('month');
  const [cursor, setCursor] = useState(new Date());
  const [selected, setSelected] = useState(null);
  const days = useMemo(() => {
    if (view === 'week') { const s = startOfWeek(cursor); return Array.from({ length: 7 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)); }
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const s = startOfWeek(first);
    return Array.from({ length: 42 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i));
  }, [view, cursor]);
  const on = (d) => events.filter((e) => sameDay(new Date(e.starts_at), d));
  const move = (n) => setCursor((c) => (view === 'week' ? new Date(c.getFullYear(), c.getMonth(), c.getDate() + 7 * n) : new Date(c.getFullYear(), c.getMonth() + n, 1)));
  const title = view === 'week' ? `Week of ${fmtDate(days[0])}` : cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const sel = selected ? on(selected) : [];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => move(-1)} aria-label="Previous" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><ChevronLeft className="h-4 w-4" /></button>
          <h2 className="min-w-[10rem] text-center font-display text-lg font-bold">{title}</h2>
          <button onClick={() => move(1)} aria-label="Next" className="btn btn-ghost !min-h-[40px] !w-10 !p-0"><ChevronRight className="h-4 w-4" /></button>
          <button onClick={() => setCursor(new Date())} className="btn btn-ghost btn-sm">Today</button>
        </div>
        <Tabs value={view} onChange={setView} tabs={[{ key: 'month', label: 'Month' }, { key: 'week', label: 'Week' }]} />
      </div>
      <div className="glass overflow-hidden !p-0">
        <div className="grid grid-cols-7 border-b text-center text-xs font-semibold muted" style={{ borderColor: 'var(--border)' }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-2">{d}</div>)}</div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = on(d); const other = view === 'month' && d.getMonth() !== cursor.getMonth(); const today = sameDay(d, new Date());
            return (
              <button key={d.toISOString()} onClick={() => setSelected(d)} aria-label={`${fmtDate(d)}, ${list.length} events`}
                className={`min-h-[4.2rem] border-b border-r p-1.5 text-left align-top transition hover:bg-blue-500/10 sm:min-h-[6rem] ${view === 'week' ? 'sm:min-h-[10rem]' : ''} ${other ? 'opacity-40' : ''} ${selected && sameDay(d, selected) ? 'bg-blue-500/15' : ''}`} style={{ borderColor: 'var(--border)' }}>
                <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${today ? 'bg-blue-500 text-white' : ''}`}>{d.getDate()}</span>
                <span className="mt-1 hidden flex-col gap-0.5 sm:flex">{list.slice(0, view === 'week' ? 6 : 2).map((e) => <span key={e.id} className="truncate rounded bg-blue-500/20 px-1 text-[10px] font-medium text-blue-300">{e.title}</span>)}{list.length > 2 && view === 'month' && <span className="text-[10px] muted">+{list.length - 2} more</span>}</span>
                {list.length > 0 && <span className="mt-1 block h-1.5 w-1.5 rounded-full bg-blue-500 sm:hidden" />}
              </button>
            );
          })}
        </div>
      </div>
      {selected && (
        <Card className="mt-4"><h3 className="font-display font-bold">{fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          {sel.length === 0 ? <p className="muted mt-2 text-sm">No events on this day.</p> : <ul className="mt-3 space-y-3">{sel.map((e) => <li key={e.id}><p className="font-semibold">{e.title}</p><p className="muted text-xs">{fmtDateTime(e.starts_at)}{e.location ? ` · ${e.location}` : ''}</p></li>)}</ul>}</Card>
      )}
    </div>
  );
}

function EventCard({ e }) {
  return (
    <Card hover className="flex gap-4">
      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-800 text-white"><span className="text-xl font-extrabold leading-none">{new Date(e.starts_at).getDate()}</span><span className="text-[10px] uppercase">{new Date(e.starts_at).toLocaleDateString('en-GB', { month: 'short' })}</span></div>
      <div className="min-w-0">
        <h3 className="font-display font-bold">{e.title}</h3>
        <p className="muted mt-1 flex flex-wrap items-center gap-x-3 text-xs"><span>{fmtDateTime(e.starts_at)}</span>{e.location && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{e.location}</span>}</p>
        {e.description && <p className="muted mt-2 line-clamp-2 text-sm">{e.description}</p>}
        {e.registration_url && <a href={e.registration_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-3">Register <ExternalLink className="h-3 w-3" /></a>}
      </div>
    </Card>
  );
}

export function Events({ category, title = 'Events', eyebrow = 'Media & Resources', subtitle }) {
  const s = useFetch(() => api.get('/public/events'), []);
  const [mode, setMode] = useState('list');
  return (
    <PageShell eyebrow={eyebrow} title={title} subtitle={subtitle || 'Academic events, orientation, workshops, seminars and student activities.'}>
      <Async state={s} rows={3}>
        {(all) => {
          const list = category ? all.filter((e) => e.category === category) : all;
          const upcoming = list.filter((e) => new Date(e.starts_at) >= new Date(Date.now() - 864e5));
          return (
            <>
              <div className="mb-5 flex justify-end"><Tabs value={mode} onChange={setMode} tabs={[{ key: 'list', label: 'Upcoming' }, { key: 'calendar', label: 'Calendar' }]} /></div>
              {mode === 'calendar' ? <EventCalendar events={list} /> : upcoming.length === 0 ? <EmptyState title="No upcoming events" message="Check back soon — new events are added regularly." /> : <div className="grid gap-4 lg:grid-cols-2">{upcoming.map((e) => <EventCard key={e.id} e={e} />)}</div>}
            </>
          );
        }}
      </Async>
    </PageShell>
  );
}

/* ───────── Gallery ───────── */
export function Gallery({ videos = false }) {
  const [sp, setSp] = useSearchParams();
  const cat = sp.get('category') || '';
  const [q, setQ] = useState('');
  const [layout, setLayout] = useState('masonry');
  const [idx, setIdx] = useState(null);
  const s = useFetch(() => api.get(`/public/gallery?category=${encodeURIComponent(cat)}&search=${encodeURIComponent(q)}`), [cat, q]);
  const items = useMemo(() => (s.data?.items || []).filter((g) => (videos ? g.kind === 'video' : true)), [s.data, videos]);
  return (
    <PageShell eyebrow="Media & Resources" title={videos ? 'Video Gallery' : 'Campus Gallery'} subtitle="Life at NEW LIFE COLLEGE.">
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1"><Search className="muted absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" /><Input className="!pl-10" placeholder="Search captions…" aria-label="Search gallery" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="flex gap-2">
          <button onClick={() => setLayout('masonry')} aria-pressed={layout === 'masonry'} aria-label="Masonry layout" className={`btn btn-ghost !w-11 !p-0 ${layout === 'masonry' ? '!bg-blue-500/25' : ''}`}><Rows3 className="h-4 w-4" /></button>
          <button onClick={() => setLayout('grid')} aria-pressed={layout === 'grid'} aria-label="Grid layout" className={`btn btn-ghost !w-11 !p-0 ${layout === 'grid' ? '!bg-blue-500/25' : ''}`}><LayoutGrid className="h-4 w-4" /></button>
          <button onClick={() => items.length && setIdx(0)} className="btn btn-primary"><Play className="h-4 w-4" />Slideshow</button>
        </div>
      </div>
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categories">
        <button onClick={() => setSp({})} aria-pressed={!cat} className={`badge shrink-0 cursor-pointer !px-4 !py-2 ${!cat ? 'bg-blue-500 text-white' : 'bg-blue-500/15 text-blue-400'}`}>All</button>
        {(s.data?.categories || []).map((c) => <button key={c.slug} onClick={() => setSp({ category: c.slug })} aria-pressed={cat === c.slug} className={`badge shrink-0 cursor-pointer !px-4 !py-2 ${cat === c.slug ? 'bg-blue-500 text-white' : 'bg-blue-500/15 text-blue-400'}`}>{c.name}</button>)}
      </div>
      <Async state={s} rows={3}>
        {() => items.length === 0 ? <EmptyState title={videos ? 'No videos yet' : 'No photos found'} message="Real college photographs and videos will be added by the administrator." /> : (
          <div className={layout === 'masonry' ? 'columns-2 gap-3 md:columns-3 xl:columns-4 [&>*]:mb-3' : 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4'}>
            {items.map((g, i) => (
              <button key={g.id} onClick={() => setIdx(i)} className={`group relative block w-full overflow-hidden rounded-2xl ${layout === 'grid' ? 'aspect-square' : ''}`} aria-label={`Open ${g.caption || 'item'}`}>
                {g.kind === 'video' ? <video src={g.url} muted preload="metadata" className="h-full w-full object-cover" /> : <img src={g.thumb} alt={g.caption || 'Gallery photo'} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />}
                {g.kind === 'video' && <span className="absolute inset-0 flex items-center justify-center bg-black/30"><Play className="h-10 w-10 text-white" /></span>}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071a35]/85 to-transparent p-3 text-left text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">{g.caption}</span>
                {g.is_placeholder ? <span className="absolute left-2 top-2 rounded bg-amber-500/90 px-1.5 py-0.5 text-[9px] font-bold text-black">PLACEHOLDER</span> : null}
              </button>
            ))}
          </div>
        )}
      </Async>
      <Lightbox items={items} index={idx} onClose={() => setIdx(null)} onIndex={setIdx} />
    </PageShell>
  );
}

/* ───────── Downloads ───────── */
export function Downloads() {
  const s = useFetch(() => api.get('/public/programmes'), []);
  const list = (s.data || []).filter((p) => p.brochure);
  return (
    <PageShell eyebrow="Media & Resources" title="Downloads" subtitle="Programme brochures and official documents." narrow>
      <Async state={s} rows={2}>
        {() => list.length === 0 ? <EmptyState title="No downloads yet" message="Programme brochures will appear here once uploaded by the administrator." /> : (
          <div className="space-y-3">{list.map((p) => <Card key={p.id} className="flex items-center justify-between gap-3"><span className="font-display font-bold">{p.title} brochure</span><a href={p.brochure} download className="btn btn-primary btn-sm"><Download className="h-4 w-4" />Download</a></Card>)}</div>
        )}
      </Async>
    </PageShell>
  );
}
