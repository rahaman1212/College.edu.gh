import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Upload, MessageSquare, Award } from 'lucide-react';
import PageShell from '../../components/PageShell';
import { Badge, Button, Card, EmptyState, useFetch, Async } from '../../components/ui';
import { useAuth, useToast } from '../../features/AppProviders';
import { api, openProtected } from '../../lib/api';
import { fmtDateTime, titleCase } from '../../lib/format';

const FLOW = ['submitted', 'under_review', 'approved', 'awaiting_payment', 'completed'];

function Timeline({ history }) {
  return (
    <ol className="relative ml-3 space-y-4 border-l-2 pl-6" style={{ borderColor: 'var(--border)' }}>
      {[...history].reverse().map((h, i) => (
        <li key={i} className="relative">
          <span className={`absolute -left-[33px] top-1 h-4 w-4 rounded-full border-2 ${i === 0 ? 'border-blue-500 bg-blue-500' : 'bg-transparent'}`} style={i ? { borderColor: 'var(--border)' } : undefined} />
          <Badge status={h.status} />
          <p className="muted mt-1 text-xs">{fmtDateTime(h.at)}</p>
          {h.note && <p className="mt-1 text-sm">{h.note}</p>}
        </li>
      ))}
    </ol>
  );
}

function Extra({ app, onDone }) {
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!files.length) return toast.error('Choose at least one file.');
    const fd = new FormData(); files.forEach((f) => fd.append('files', f));
    setBusy(true);
    try { await api.upload(`/applications/${app.id}/documents`, fd); toast.success('Documents uploaded.'); setFiles([]); onDone(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="mt-4 rounded-2xl bg-orange-500/10 p-4">
      <p className="text-sm font-semibold text-orange-500">Additional documents are required</p>
      <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => setFiles([...e.target.files].slice(0, 5))} className="mt-3 block w-full text-sm" aria-label="Choose additional documents" />
      <Button className="mt-3" size="sm" loading={busy} onClick={send}><Upload className="h-4 w-4" />Upload</Button>
    </div>
  );
}

export default function Track() {
  const { user, loading } = useAuth();
  const toast = useToast();
  const s = useFetch(() => (user ? api.get('/applications/mine') : Promise.resolve([])), [user?.id]);
  if (loading) return null;
  if (!user) return <PageShell eyebrow="Admissions" title="Track application" narrow><Card className="text-center"><p className="muted">Sign in to see your application status.</p><Link to="/login" state={{ from: '/track-application' }} className="btn btn-primary mt-4">Sign in</Link></Card></PageShell>;
  return (
    <PageShell eyebrow="Admissions" title="Track your application" subtitle="Status, history and messages from the admissions office." narrow>
      <Async state={s} rows={2} empty={<EmptyState title="No applications yet" message="When you apply, your progress will show here." action={<Link to="/apply" className="btn btn-primary mt-3">Start an application</Link>} />}>
        {(apps) => (
          <div className="space-y-6">
            {apps.map((a) => (
              <Card key={a.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="muted text-xs">Reference</p><p className="font-mono text-lg font-bold">{a.reference_no}</p><p className="muted text-sm">{a.programme}</p></div>
                  <Badge status={a.status} className="!px-4 !py-1.5 !text-sm" />
                </div>
                {a.status !== 'rejected' && a.status !== 'documents_required' && (
                  <div className="mt-5 flex items-center" aria-hidden="true">{FLOW.map((f, i) => { const at = FLOW.indexOf(a.status); return <div key={f} className="flex flex-1 items-center"><span className={`h-3 w-3 rounded-full ${i <= at ? 'bg-blue-500' : 'bg-blue-500/20'}`} />{i < FLOW.length - 1 && <span className={`h-0.5 flex-1 ${i < at ? 'bg-blue-500' : 'bg-blue-500/20'}`} />}</div>; })}</div>
                )}
                {a.status === 'documents_required' && <Extra app={a} onDone={s.reload} />}
                {a.messages.length > 0 && (
                  <div className="mt-5 space-y-2">{a.messages.map((m, i) => <div key={i} className="rounded-2xl bg-blue-500/10 p-3 text-sm"><p className="flex items-center gap-1.5 text-xs font-semibold text-blue-400"><MessageSquare className="h-3.5 w-3.5" />Admissions office · {fmtDateTime(m.created_at)}</p><p className="mt-1">{m.comment}</p></div>)}</div>
                )}
                <div className="mt-5 grid gap-6 md:grid-cols-2">
                  <div><h3 className="mb-3 font-display font-bold">Status history</h3><Timeline history={a.status_history || []} /></div>
                  <div>
                    <h3 className="mb-3 font-display font-bold">Documents</h3>
                    <ul className="space-y-1.5 text-sm">{a.documents.map((d) => <li key={d.id}><button className="flex items-center gap-2 text-left hover:text-blue-400" onClick={() => openProtected(`/applications/documents/${d.id}/file`).catch((e) => toast.error(e.message))}><FileText className="h-4 w-4 shrink-0" /><span className="truncate">{titleCase(d.doc_type)}: {d.original_name}</span></button></li>)}</ul>
                    {a.admissionLetter && <Link to={`/documents/admission-letter/${a.id}`} className="btn btn-primary mt-4"><Award className="h-4 w-4" />View admission letter</Link>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Async>
    </PageShell>
  );
}
