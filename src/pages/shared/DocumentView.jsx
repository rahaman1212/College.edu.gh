import { useParams, Link } from 'react-router-dom';
import { Printer, ArrowLeft } from 'lucide-react';
import { Button, Async, useFetch } from '../../components/ui';
import { CapMark } from '../../components/Logo';
import { api } from '../../lib/api';
import { fmtDate, money } from '../../lib/format';

const ENDPOINT = (type, id) => ({
  'id-card': `/documents/id-card${id ? `/${id}` : ''}`,
  transcript: `/documents/transcript${id ? `/${id}` : ''}`,
  statement: `/documents/statement${id ? `/${id}` : ''}`,
  receipt: `/documents/receipt/${id}`,
  'admission-letter': `/documents/admission-letter/${id}`,
  certificate: `/documents/certificates/${id}/render`,
})[type];

function Letterhead({ brand, title }) {
  return (
    <header className="flex items-center justify-between gap-4 border-b-4 pb-4" style={{ borderColor: '#123B75' }}>
      <div className="flex items-center gap-3">
        {brand.logo ? <img src={brand.logo} alt="" className="h-14 w-14 object-contain" /> : <CapMark className="h-14 w-14" />}
        <div><p className="font-display text-xl font-extrabold tracking-wider" style={{ color: '#123B75' }}>{brand.name}</p><p className="text-xs text-slate-500">{brand.tagline}</p></div>
      </div>
      <div className="text-right text-[11px] leading-snug text-slate-500">{brand.address && <p>{brand.address}</p>}{brand.phone && <p>{brand.phone}</p>}{brand.email && <p>{brand.email}</p>}</div>
      <h1 className="sr-only">{title}</h1>
    </header>
  );
}
const Verify = ({ qr, code }) => (
  <footer className="mt-8 flex items-end justify-between gap-4 border-t pt-4 text-[11px] text-slate-500">
    <div><p>Verify this document at <b>/verify</b></p><p className="mt-1">Code: <span className="font-mono text-sm font-bold tracking-widest text-slate-800">{code}</span></p></div>
    <img src={qr} alt="Verification QR code" className="h-24 w-24" />
  </footer>
);

function Body({ type, d }) {
  const b = d.brand;
  if (type === 'id-card') {
    return (
      <div className="mx-auto w-[340px] overflow-hidden rounded-2xl shadow-xl" style={{ background: 'linear-gradient(160deg,#071A35,#123B75)', color: '#fff' }}>
        <div className="flex items-center gap-2 p-4">{b.logo ? <img src={b.logo} alt="" className="h-9 w-9" /> : <CapMark className="h-9 w-9" />}<div><p className="text-sm font-extrabold tracking-widest">{b.name}</p><p className="text-[9px] text-blue-200">STUDENT IDENTIFICATION CARD</p></div></div>
        <div className="flex gap-4 bg-white/10 p-4">
          {d.student.photo ? <img src={d.student.photo} alt="" className="h-28 w-24 rounded-lg object-cover" /> : <div className="flex h-28 w-24 items-center justify-center rounded-lg bg-white/15 text-3xl font-bold">{d.student.name[0]}</div>}
          <div className="min-w-0 text-sm"><p className="text-base font-bold leading-tight">{d.student.name}</p><p className="mt-1 text-blue-200">{d.student.programme}</p><p className="text-blue-200">Level {d.student.level}</p><p className="mt-2 font-mono text-lg font-bold">{d.student.studentNo}</p></div>
        </div>
        <div className="flex items-center justify-between bg-white p-3 text-[#071A35]"><div className="text-[10px]"><p>Session {d.student.session || '—'}</p><p className="font-mono font-bold tracking-widest">{d.code}</p></div><img src={d.qr} alt="Verification QR code" className="h-16 w-16" /></div>
      </div>
    );
  }
  if (type === 'transcript') {
    return (<>
      <Letterhead brand={b} title="Official transcript" />
      <h2 className="mt-5 text-center font-display text-2xl font-bold" style={{ color: '#123B75' }}>OFFICIAL ACADEMIC TRANSCRIPT</h2>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm"><p>Name: <b>{d.student.name}</b></p><p>Student ID: <b>{d.student.studentNo}</b></p><p>Programme: <b>{d.student.programme}</b></p><p>Issued: <b>{fmtDate(d.issuedAt)}</b></p></div>
      {d.terms.length === 0 && <p className="my-8 text-center text-sm text-slate-500">No published results yet.</p>}
      {d.terms.map((t) => (
        <section key={t.term} className="mt-5"><h3 className="mb-1 text-sm font-bold">{t.term}</h3>
          <table className="w-full text-xs"><thead><tr className="bg-slate-100 text-left"><th className="p-1.5">Code</th><th className="p-1.5">Course</th><th className="p-1.5">Credits</th><th className="p-1.5">Score</th><th className="p-1.5">Grade</th></tr></thead>
            <tbody>{t.results.map((r) => <tr key={r.id} className="border-b"><td className="p-1.5">{r.code}</td><td className="p-1.5">{r.title}</td><td className="p-1.5">{r.credit_hours}</td><td className="p-1.5">{r.total_score}</td><td className="p-1.5 font-bold">{r.grade_letter}</td></tr>)}</tbody></table>
          <p className="mt-1 text-right text-xs">Semester GPA: <b>{t.gpa.toFixed(2)}</b></p></section>
      ))}
      <p className="mt-5 text-right text-sm">Cumulative GPA: <b>{d.cgpa.toFixed(2)}</b> · Credits: <b>{d.credits}</b></p>
      <Verify qr={d.qr} code={d.code} />
    </>);
  }
  if (type === 'statement') {
    return (<>
      <Letterhead brand={b} title="Account statement" />
      <h2 className="mt-5 text-center font-display text-2xl font-bold" style={{ color: '#123B75' }}>ACCOUNT STATEMENT</h2>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm"><p>Name: <b>{d.student.name}</b></p><p>Student ID: <b>{d.student.studentNo}</b></p><p>Programme: <b>{d.student.programme}</b></p><p>Date: <b>{fmtDate(d.issuedAt)}</b></p></div>
      <table className="mt-5 w-full text-xs"><thead><tr className="bg-slate-100 text-left"><th className="p-1.5">Invoice</th><th className="p-1.5">Description</th><th className="p-1.5 text-right">Billed</th><th className="p-1.5 text-right">Paid</th></tr></thead>
        <tbody>{d.invoices.map((i) => <tr key={i.id} className="border-b"><td className="p-1.5">{i.invoice_no}</td><td className="p-1.5">{i.description}</td><td className="p-1.5 text-right">{money(Number(i.amount) - Number(i.discount))}</td><td className="p-1.5 text-right">{money(i.paid)}</td></tr>)}</tbody></table>
      <div className="mt-4 space-y-1 text-right text-sm"><p>Total billed: <b>{money(d.billed)}</b></p><p>Total paid: <b>{money(d.paid)}</b></p><p className="text-base">Outstanding balance: <b>{money(d.balance)}</b></p></div>
      <Verify qr={d.qr} code={d.code} />
    </>);
  }
  if (type === 'receipt') {
    const r = d.receipt;
    return (<>
      <Letterhead brand={b} title="Payment receipt" />
      <h2 className="mt-5 text-center font-display text-2xl font-bold" style={{ color: '#123B75' }}>PAYMENT RECEIPT</h2>
      <dl className="mx-auto mt-6 max-w-md space-y-2 text-sm">{[['Receipt no.', r.receipt_no], ['Received from', r.full_name], ['Student ID', r.student_no], ['Invoice', r.invoice_no], ['For', r.description], ['Method', String(r.method).replace('_', ' ')], ['Reference', r.reference], ['Date', fmtDate(r.paid_at)]].map(([k, v]) => <div key={k} className="flex justify-between border-b py-1.5"><dt className="text-slate-500">{k}</dt><dd className="font-semibold capitalize">{v || '—'}</dd></div>)}<div className="flex justify-between pt-2 text-lg"><dt>Amount paid</dt><dd className="font-extrabold">{money(r.amount)}</dd></div></dl>
      <Verify qr={d.qr} code={d.code} />
    </>);
  }
  if (type === 'admission-letter') {
    const l = d.letter;
    return (<>
      <Letterhead brand={b} title="Admission letter" />
      <p className="mt-6 text-sm">{fmtDate(l.date)}</p>
      <p className="mt-4 text-sm">Reference: <b>{l.reference}</b></p>
      <p className="mt-4 text-sm">Dear <b>{l.name}</b>,</p>
      <h2 className="mt-4 font-display text-lg font-bold" style={{ color: '#123B75' }}>OFFER OF ADMISSION — {l.programme.toUpperCase()}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed"><p>On behalf of {b.name}, we are pleased to offer you admission to the <b>{l.programme}</b> programme{l.intake ? ` for the ${l.intake} intake` : ''}{l.session ? `, ${l.session} academic session` : ''}, under the <b>{l.studyMode}</b> study mode.</p><p>Please follow the instructions from the admissions office to complete your enrolment, including payment of fees. Your student ID will be issued once you are enrolled.</p><p>We congratulate you and look forward to welcoming you to our community.</p></div>
      <p className="mt-8 text-sm">Yours sincerely,</p><p className="mt-8 border-t pt-1 text-sm font-semibold" style={{ width: 220 }}>The Registrar</p><p className="text-xs text-slate-500">{b.name}</p>
      <Verify qr={d.qr} code={d.code} />
    </>);
  }
  const c = d.doc;
  return (<>
    <Letterhead brand={b} title={c.title} />
    <div className="px-4 py-10 text-center"><p className="text-xs uppercase tracking-[0.3em] text-slate-500">{c.type === 'certificate' ? 'Certificate' : 'Official letter'}</p><h2 className="mt-3 font-display text-3xl font-extrabold" style={{ color: '#123B75' }}>{c.title}</h2>
      <p className="mt-6 text-sm">Awarded to</p><p className="mt-1 font-display text-2xl font-bold">{c.name}</p>{c.studentNo && <p className="text-sm text-slate-500">{c.studentNo}{c.programme ? ` · ${c.programme}` : ''}</p>}
      {c.body && <p className="mx-auto mt-6 max-w-lg whitespace-pre-line text-sm leading-relaxed">{c.body}</p>}<p className="mt-6 text-xs text-slate-500">Issued {fmtDate(c.issuedAt)}</p></div>
    <Verify qr={d.qr} code={d.code} />
  </>);
}

export default function DocumentView() {
  const { type, id } = useParams();
  const url = ENDPOINT(type, id);
  const s = useFetch(() => (url ? api.get(url) : Promise.reject(new Error('Unknown document type.'))), [type, id]);
  return (
    <div className="min-h-screen bg-slate-200 px-3 py-6 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-4 flex max-w-3xl items-center justify-between"><Link to={-1} onClick={(e) => { e.preventDefault(); window.history.back(); }} className="btn btn-light btn-sm"><ArrowLeft className="h-4 w-4" />Back</Link><Button size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / Save as PDF</Button></div>
      <Async state={s} rows={4}>
        {(d) => <article className={`doc-sheet mx-auto ${type === 'id-card' ? 'max-w-md bg-transparent p-4' : 'max-w-3xl rounded-lg p-8 shadow-xl sm:p-12'}`} style={type === 'id-card' ? { background: 'transparent' } : undefined}><Body type={type} d={d} /></article>}
      </Async>
    </div>
  );
}
