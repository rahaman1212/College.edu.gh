import { Link, useParams } from 'react-router-dom';
import { Target, ListChecks, Briefcase, Download, Clock, ClipboardCheck, Layers, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import PageShell from '../../components/PageShell';
import { Card, Async, useFetch } from '../../components/ui';
import { ProgrammeCard } from '../../features/home/sections';
import { NotFound } from './InfoPages';
import { api } from '../../lib/api';
import { money } from '../../lib/format';

export function ProgrammesList() {
  const s = useFetch(() => api.get('/public/programmes'), []);
  return (
    <PageShell eyebrow="Academics" title="All Programmes" subtitle="Find the programme that fits your goals.">
      <Async state={s} rows={3}>{(list) => <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">{list.map((p, i) => <ProgrammeCard key={p.id} p={p} i={i} />)}</div>}</Async>
    </PageShell>
  );
}

const List = ({ icon: Icon, title, items }) => !items?.length ? null : (
  <Card>
    <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Icon className="h-5 w-5 text-blue-400" />{title}</h2>
    <ul className="muted mt-4 space-y-2.5 text-sm">{items.map((x, i) => <li key={i} className="flex gap-2.5"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />{x}</li>)}</ul>
  </Card>
);

function Faq({ items }) {
  const [open, setOpen] = useState(0);
  if (!items?.length) return null;
  return (
    <Card>
      <h2 className="font-display text-xl font-bold">Frequently asked questions</h2>
      <div className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>
        {items.map((f, i) => (
          <div key={i} className="py-3">
            <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left font-semibold">{f.q}<ChevronDown className={`h-4 w-4 shrink-0 transition ${open === i ? 'rotate-180' : ''}`} /></button>
            {open === i && <p className="muted pb-2 text-sm">{f.a}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}

export function ProgrammeDetail() {
  const { slug } = useParams();
  const s = useFetch(() => api.get(`/public/programmes/${slug}`), [slug]);
  if (s.error?.status === 404) return <NotFound />;
  return (
    <Async state={s} rows={4}>
      {(p) => (
        <PageShell eyebrow="Programme" title={p.title} subtitle={p.summary} crumbs={[['Academics', '/academics'], [p.title]]} meta={{ image: p.image }}>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              {p.image && <img src={p.image} alt={`${p.title} programme`} className="aspect-[16/8] w-full rounded-3xl object-cover" />}
              <Card><h2 className="font-display text-xl font-bold">Overview</h2><p className="prose-nlc mt-3">{p.overview || p.summary}</p></Card>
              <List icon={Target} title="Programme objectives" items={p.objectives} />
              <List icon={ClipboardCheck} title="Assessment methods" items={p.assessment_methods} />
              <List icon={Briefcase} title="Career opportunities" items={p.career_opportunities} />
              {p.courses.length > 0 && (
                <Card>
                  <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Layers className="h-5 w-5 text-blue-400" />Course structure</h2>
                  <div className="table-wrap mt-4"><table className="table"><thead><tr><th>Code</th><th>Course</th><th>Level</th><th>Semester</th><th>Credits</th></tr></thead>
                    <tbody>{p.courses.map((c) => <tr key={c.code}><td className="font-semibold">{c.code}</td><td>{c.title}</td><td>{c.level}</td><td>{c.semester_no}</td><td>{c.credit_hours}</td></tr>)}</tbody></table></div>
                </Card>
              )}
              <Faq items={p.faqs} />
            </div>
            <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
              <Card>
                <p className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-blue-400" />Duration</p>
                <p className="muted mt-1 text-sm">{p.duration || 'To be confirmed by the college'}</p>
                {p.study_options?.length > 0 && <><p className="mt-4 text-sm font-semibold">Study options</p><div className="mt-2 flex flex-wrap gap-1.5">{p.study_options.map((o) => <span key={o} className="badge bg-blue-500/15 text-blue-400">{o}</span>)}</div></>}
                <div className="mt-5 grid gap-2">
                  {p.applications_open ? <Link to={`/apply?programme=${p.id}`} className="btn btn-primary">Apply Now</Link> : <p className="badge bg-amber-500/15 text-amber-500">Applications currently closed</p>}
                  {p.brochure ? <a href={p.brochure} className="btn btn-ghost" download><Download className="h-4 w-4" />Download brochure</a> : <p className="muted text-center text-xs">Brochure not yet available</p>}
                </div>
              </Card>
              <List icon={ListChecks} title="Entry requirements" items={p.entry_requirements} />
              {p.fees.length > 0 && <Card><h3 className="font-display font-bold">Fees</h3><ul className="mt-3 space-y-2 text-sm">{p.fees.map((f, i) => <li key={i} className="flex justify-between gap-2"><span>{f.name}</span><b>{money(f.amount, f.currency)}</b></li>)}</ul>{p.fees.some((f) => f.is_demo) && <p className="mt-2 text-xs text-amber-500">Demonstration amounts — not official fees.</p>}</Card>}
            </aside>
          </div>
        </PageShell>
      )}
    </Async>
  );
}
