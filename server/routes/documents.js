import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { query, queryOne } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { verificationCode } from '../lib/security.js';
import { config } from '../lib/config.js';
import { publishedResults, gpaOf, financeSummary } from '../services/academic.js';
import { audit } from '../services/audit.js';

const router = Router();
router.use(requireAuth);

const verifyUrl = (code) => `${config.clientUrl}/verify/${code}`;
const qr = (code) => QRCode.toDataURL(verifyUrl(code), { margin: 1, width: 220, color: { dark: '#071A35', light: '#ffffff' } });

async function brand() {
  const rows = await query("SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN ('college_name','tagline','logo_path','contact_email','contact_phone','contact_address')");
  const s = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return { name: s.college_name || 'NEW LIFE COLLEGE', tagline: s.tagline || 'Empowering Minds. Transforming Futures.', logo: s.logo_path ? `/uploads/public/${s.logo_path}` : null, email: s.contact_email || '', phone: s.contact_phone || '', address: s.contact_address || '' };
}

/**
 * Re-use an existing, non-revoked record for the same subject so reprinting never creates a new code.
 * The stored payload holds only what is needed to render the document — public verification never reads it.
 */
async function issue({ studentId, type, title, payload, issuedBy }) {
  const key = JSON.stringify({ type, studentId, k: payload.key ?? null });
  const existing = await queryOne("SELECT verification_code, issued_at FROM certificates WHERE student_id <=> ? AND doc_type = ? AND revoked_at IS NULL AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.key')) <=> ? ORDER BY id DESC LIMIT 1", [studentId, type, payload.key ?? null]);
  if (existing) return { code: existing.verification_code, issuedAt: existing.issued_at };
  const code = verificationCode();
  await query('INSERT INTO certificates (student_id, doc_type, title, verification_code, payload, issued_by) VALUES (?,?,?,?,?,?)', [studentId, type, title, code, JSON.stringify(payload), issuedBy]);
  return { code, issuedAt: new Date() };
}

async function studentFor(req, studentId) {
  // Students can only generate for themselves; staff with documents.issue can generate for anyone.
  const own = req.user.roles.includes('student');
  const row = await queryOne(
    `SELECT s.*, u.full_name, u.email, u.avatar_path, p.title AS programme, ses.name AS session FROM students s JOIN users u ON u.id = s.user_id
       LEFT JOIN programmes p ON p.id = s.programme_id LEFT JOIN academic_sessions ses ON ses.id = s.session_id WHERE ${own ? 's.user_id = ?' : 's.id = ?'} AND s.deleted_at IS NULL`,
    [own ? req.user.id : studentId],
  );
  if (!row) throw new AppError(404, 'Student not found.');
  if (!own && !req.user.permissions.includes('documents.issue') && !req.user.permissions.includes('students.view')) throw new AppError(403, 'You cannot generate documents for students.');
  return row;
}

// ───────── Student ID card ─────────
router.get('/id-card{/:studentId}', wrap(async (req, res) => {
  const s = await studentFor(req, req.params.studentId);
  const { code } = await issue({ studentId: s.id, type: 'id_card', title: `Student ID card — ${s.student_no}`, payload: { key: s.student_no }, issuedBy: req.user.id });
  ok(res, { brand: await brand(), student: { name: s.full_name, studentNo: s.student_no, programme: s.programme, level: s.level, session: s.session, photo: s.avatar_path ? `/uploads/public/${s.avatar_path}` : null }, code, qr: await qr(code) });
}));

// ───────── Official transcript (published results only) ─────────
router.get('/transcript{/:studentId}', wrap(async (req, res) => {
  const s = await studentFor(req, req.params.studentId);
  const rows = await publishedResults(s.id);
  const terms = {};
  for (const r of rows) (terms[`${r.session} · ${r.semester}`] ||= []).push(r);
  const { code } = await issue({ studentId: s.id, type: 'transcript', title: `Transcript — ${s.student_no}`, payload: { key: `${s.student_no}:${rows.length}` }, issuedBy: req.user.id });
  ok(res, {
    brand: await brand(), student: { name: s.full_name, studentNo: s.student_no, programme: s.programme, level: s.level },
    terms: Object.entries(terms).map(([term, list]) => ({ term, results: list, gpa: gpaOf(list).gpa })), cgpa: gpaOf(rows).gpa, credits: gpaOf(rows).credits,
    code, qr: await qr(code), issuedAt: new Date(),
  });
}));

// ───────── Account statement ─────────
router.get('/statement{/:studentId}', wrap(async (req, res) => {
  const s = await studentFor(req, req.params.studentId);
  if (!req.user.roles.includes('student') && !req.user.permissions.includes('finance.view')) throw new AppError(403, 'You cannot view financial statements.');
  const fin = await financeSummary(s.id);
  const { code } = await issue({ studentId: s.id, type: 'statement', title: `Account statement — ${s.student_no}`, payload: { key: `${s.student_no}:${new Date().toISOString().slice(0, 10)}` }, issuedBy: req.user.id });
  ok(res, { brand: await brand(), student: { name: s.full_name, studentNo: s.student_no, programme: s.programme }, ...fin, code, qr: await qr(code), issuedAt: new Date() });
}));

// ───────── Payment receipt ─────────
router.get('/receipt/:paymentId', wrap(async (req, res) => {
  const r = await queryOne(
    `SELECT p.id, p.amount, p.method, p.reference, p.paid_at, i.invoice_no, i.description, i.student_id, s.student_no, u.full_name, rc.receipt_no, rc.verification_code
       FROM payments p JOIN invoices i ON i.id = p.invoice_id LEFT JOIN students s ON s.id = i.student_id LEFT JOIN users u ON u.id = s.user_id JOIN receipts rc ON rc.payment_id = p.id WHERE p.id = ? AND p.status = 'success'`,
    [req.params.paymentId],
  );
  if (!r) throw new AppError(404, 'Receipt not found.');
  const own = r.student_id && (await queryOne('SELECT 1 AS ok FROM students WHERE id = ? AND user_id = ?', [r.student_id, req.user.id]));
  if (!own && !req.user.permissions.includes('finance.view')) throw new AppError(403, 'You cannot view this receipt.');
  ok(res, { brand: await brand(), receipt: r, qr: await qr(r.verification_code), code: r.verification_code });
}));

// ───────── Admission letter ─────────
router.get('/admission-letter/:applicationId', wrap(async (req, res) => {
  const a = await queryOne('SELECT a.*, p.title AS programme, u.full_name FROM applications a JOIN programmes p ON p.id = a.programme_id JOIN users u ON u.id = a.user_id WHERE a.id = ?', [req.params.applicationId]);
  if (!a) throw new AppError(404, 'Application not found.');
  if (a.user_id !== req.user.id && !req.user.permissions.includes('applications.view')) throw new AppError(403, 'You cannot view this letter.');
  if (!['approved', 'awaiting_payment', 'completed'].includes(a.status)) throw new AppError(409, 'An admission letter is only available once an application is approved.');
  const { code, issuedAt } = await issue({ studentId: null, type: 'admission_letter', title: `Admission letter — ${a.reference_no}`, payload: { key: a.reference_no }, issuedBy: req.user.id });
  const personal = typeof a.personal === 'string' ? JSON.parse(a.personal) : a.personal;
  ok(res, { brand: await brand(), letter: { name: personal.fullName, reference: a.reference_no, programme: a.programme, studyMode: a.study_mode, intake: a.intake, session: a.academic_session, date: issuedAt }, code, qr: await qr(code) });
}));

// ───────── Certificates & letters issued by staff ─────────
router.post('/certificates', requirePermission('documents.issue'), wrap(async (req, res) => {
  const d = parse(z.object({ studentId: z.number().int().positive(), docType: z.enum(['certificate', 'letter']), title: z.string().trim().min(3).max(190), body: z.string().trim().max(3000).optional().default('') }), req.body);
  const s = await queryOne('SELECT id FROM students WHERE id = ? AND deleted_at IS NULL', [d.studentId]);
  if (!s) throw new AppError(404, 'Student not found.');
  const code = verificationCode();
  const r = await query('INSERT INTO certificates (student_id, doc_type, title, verification_code, payload, issued_by) VALUES (?,?,?,?,?,?)', [s.id, d.docType, d.title, code, JSON.stringify({ body: d.body }), req.user.id]);
  await audit(req, 'document.issue', 'certificate', r.insertId, { type: d.docType });
  ok(res, { id: r.insertId, code }, 201);
}));

router.get('/certificates', wrap(async (req, res) => {
  const own = req.user.roles.includes('student');
  const rows = own
    ? await query("SELECT c.id, c.doc_type, c.title, c.verification_code, c.issued_at FROM certificates c JOIN students s ON s.id = c.student_id WHERE s.user_id = ? AND c.revoked_at IS NULL ORDER BY c.issued_at DESC", [req.user.id])
    : req.user.permissions.includes('documents.issue') ? await query('SELECT c.id, c.doc_type, c.title, c.verification_code, c.issued_at, c.revoked_at, s.student_no FROM certificates c LEFT JOIN students s ON s.id = c.student_id ORDER BY c.issued_at DESC LIMIT 200') : [];
  ok(res, rows);
}));

router.get('/certificates/:id/render', wrap(async (req, res) => {
  const c = await queryOne('SELECT c.*, s.user_id, s.student_no, u.full_name, p.title AS programme FROM certificates c LEFT JOIN students s ON s.id = c.student_id LEFT JOIN users u ON u.id = s.user_id LEFT JOIN programmes p ON p.id = s.programme_id WHERE c.id = ? AND c.revoked_at IS NULL', [req.params.id]);
  if (!c || !['certificate', 'letter'].includes(c.doc_type)) throw new AppError(404, 'Document not found.');
  if (c.user_id !== req.user.id && !req.user.permissions.includes('documents.issue')) throw new AppError(403, 'You cannot view this document.');
  ok(res, { brand: await brand(), doc: { type: c.doc_type, title: c.title, body: c.payload?.body || '', name: c.full_name, studentNo: c.student_no, programme: c.programme, issuedAt: c.issued_at }, code: c.verification_code, qr: await qr(c.verification_code) });
}));

router.post('/certificates/:id/revoke', requirePermission('documents.issue'), wrap(async (req, res) => {
  const r = await query('UPDATE certificates SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL', [req.params.id]);
  if (!r.affectedRows) throw new AppError(404, 'Document not found.');
  await audit(req, 'document.revoke', 'certificate', req.params.id);
  ok(res, { message: 'Document revoked. It will no longer verify as valid.' });
}));

export default router;
