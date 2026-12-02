import { Link, useParams } from 'react-router-dom';
import { ArrowRight, User } from 'lucide-react';
import PageShell from '../../components/PageShell';
import { Card, useFetch, Async, EmptyState } from '../../components/ui';
import { api } from '../../lib/api';
import { money } from '../../lib/format';

/** Renders an editable CMS page; flags content that is still placeholder text. */
export function CmsBlock({ pageKey, heading = true }) {
  const s = useFetch(() => api.get(`/public/pages/${pageKey}`).catch(() => null), [pageKey]);
  return (
    <Async state={s} rows={2}>
      {(p) => !p ? null : (
        <Card className="mb-6">
          {heading && <h2 className="font-display text-2xl font-bold">{p.title}</h2>}
          {p.is_placeholder && <p className="badge my-3 bg-amber-500/15 text-amber-500">Placeholder — official information not yet supplied</p>}
          <div className="prose-nlc mt-3">{String(p.content?.body || '').split('\n').map((t, i) => <p key={i}>{t}</p>)}</div>
        </Card>
      )}
    </Async>
  );
}

const ABOUT = {
  history: ['College History', ['history']],
  'mission-vision': ['Mission and Vision', ['mission', 'vision']],
  values: ['Core Values', ['values']],
  leadership: ['Leadership and Council', ['council']],
  affiliations: ['Affiliations and Partners', ['affiliations']],
  philosophy: ['Academic Philosophy', ['philosophy']],
  goals: ['Institutional Goals', ['goals']],
};

function Leadership() {
  const s = useFetch(() => api.get('/public/leadership'), []);
  return (
    <Async state={s} rows={2} empty={<EmptyState title="Leadership profiles" message="Leadership profiles will appear here once the college adds them. No names have been invented." />}>
      {(list) => (
        <div className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((l) => (
            <Card key={l.id} hover className="text-center">
              {l.photo ? <img src={l.photo} alt={l.full_name} className="mx-auto h-28 w-28 rounded-full object-cover" /> : <span className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-blue-500/15"><User className="h-10 w-10 text-blue-400" /></span>}
              <h3 className="mt-4 font-display text-lg font-bold">{l.full_name}</h3>
              <p className="text-sm font-semibold text-blue-400">{l.job_title}</p>
              {l.qualifications && <p className="muted mt-1 text-xs">{l.qualifications}</p>}
              {l.leadership_bio && <p className="muted mt-3 text-sm">{l.leadership_bio}</p>}
            </Card>
          ))}
        </div>
      )}
    </Async>
  );
}

export function About() {
  const { key } = useParams();
  if (!key) {
    return (
      <PageShell eyebrow="About us" title="About NEW LIFE COLLEGE" subtitle="Our story, purpose and people.">
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(ABOUT).map(([k, [t]]) => (
            <Link key={k} to={`/about/${k}`} className="glass card-hover flex items-center justify-between p-5 font-display font-bold">{t}<ArrowRight className="h-4 w-4 text-blue-400" /></Link>
          ))}
        </div>
        {['history', 'mission', 'vision', 'values'].map((k) => <CmsBlock key={k} pageKey={k} />)}
      </PageShell>
    );
  }
  const entry = ABOUT[key];
  if (!entry) return <NotFound />;
  const [title, pages] = entry;
  return (
    <PageShell eyebrow="About us" title={title} crumbs={[['About', '/about'], [title]]} narrow={key !== 'leadership'}>
      {key === 'leadership' && <Leadership />}
      {pages.map((p) => <CmsBlock key={p} pageKey={p} heading={pages.length > 1 || key === 'leadership'} />)}
      {key === 'affiliations' && <CmsBlock pageKey="philosophy" />}
      {key === 'affiliations' && <CmsBlock pageKey="goals" />}
    </PageShell>
  );
}

const ADM = {
  'entry-requirements': ['Entry Requirements', 'entry_requirements'],
  'application-process': ['Application Process', 'application_process'],
  'tuition-and-fees': ['Tuition and Fees', 'fees'],
  'important-dates': ['Important Dates', 'important_dates'],
  faqs: ['Frequently Asked Questions', 'faqs'],
};

function ProgrammeFees() {
  const s = useFetch(async () => {
    const list = await api.get('/public/programmes');
    return Promise.all(list.map((p) => api.get(`/public/programmes/${p.slug}`)));
  }, []);
  return (
    <Async state={s} rows={2}>
      {(progs) => progs.some((p) => p.fees.length) ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {progs.filter((p) => p.fees.length).map((p) => (
            <Card key={p.id}>
              <h3 className="font-display text-lg font-bold">{p.title}</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {p.fees.map((f, i) => (
                  <li key={i} className="flex justify-between gap-3 border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                    <span>{f.name}{f.is_demo ? <span className="badge ml-2 bg-amber-500/15 text-amber-500">Demo amount</span> : null}</span>
                    <b>{money(f.amount, f.currency)}</b>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : null}
    </Async>
  );
}

export function Admissions() {
  const { key } = useParams();
  if (!key) {
    return (
      <PageShell eyebrow="Admissions" title="Admissions" subtitle="Everything you need to apply to NEW LIFE COLLEGE.">
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Object.entries(ADM).map(([k, [t]]) => [t, `/admissions/${k}`]), ['Apply Online', '/apply'], ['Track Application', '/track-application']].map(([t, to]) => (
            <Link key={to} to={to} className="glass card-hover flex items-center justify-between p-5 font-display font-bold">{t}<ArrowRight className="h-4 w-4 text-blue-400" /></Link>
          ))}
        </div>
        <CmsBlock pageKey="entry_requirements" />
        <CmsBlock pageKey="application_process" />
        <Card><h2 className="font-display text-xl font-bold">Required documents</h2>
          <ul className="prose-nlc mt-3 list-disc pl-5"><li>Passport photograph</li><li>Academic certificates and/or transcripts</li><li>A valid identification document</li><li>Any other documents requested for your programme</li></ul></Card>
      </PageShell>
    );
  }
  const entry = ADM[key];
  if (!entry) return <NotFound />;
  return (
    <PageShell eyebrow="Admissions" title={entry[0]} crumbs={[['Admissions', '/admissions'], [entry[0]]]} narrow>
      <CmsBlock pageKey={entry[1]} heading={false} />
      {key === 'tuition-and-fees' && <ProgrammeFees />}
      <div className="mt-8 flex flex-wrap gap-3"><Link to="/apply" className="btn btn-primary">Apply online <ArrowRight className="h-4 w-4" /></Link><Link to="/contact" className="btn btn-ghost">Contact the admissions office</Link></div>
    </PageShell>
  );
}

export function Legal({ pageKey }) {
  return (
    <PageShell title={pageKey === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'} narrow><CmsBlock pageKey={pageKey} heading={false} /></PageShell>
  );
}

export function GetInvolved() {
  return (
    <PageShell eyebrow="Media & Resources" title="Get Involved" subtitle="Partner with, volunteer for or support NEW LIFE COLLEGE." narrow>
      <CmsBlock pageKey="get_involved" heading={false} />
      <Card><h2 className="font-display text-xl font-bold">Ways to get involved</h2>
        <ul className="prose-nlc mt-3 list-disc pl-5"><li>Offer internships or work placements to our students</li><li>Volunteer as a guest speaker or mentor</li><li>Partner with the college on events and programmes</li></ul>
        <Link to="/contact" className="btn btn-primary mt-4">Get in touch</Link></Card>
    </PageShell>
  );
}

export function NotFound() {
  return (
    <PageShell title="Page not found" subtitle="The page you are looking for does not exist or has moved.">
      <div className="flex gap-3"><Link to="/" className="btn btn-primary">Back to home</Link><Link to="/contact" className="btn btn-ghost">Contact us</Link></div>
    </PageShell>
  );
}
