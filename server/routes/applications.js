import { Router } from 'express';
import fs from 'node:fs';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requireVerified, requirePermission, hasRole } from '../middleware/auth.js';
import { uploader, privatePath, removeFile } from '../services/upload.js';
import { notify, notifyMany } from '../services/notify.js';
import { sendMail } from '../services/mail.js';
import { audit } from '../services/audit.js';
import { config } from '../lib/config.js';
import { nextStudentNo } from '../services/ids.js';

const router = Router();

const DOC_FIELDS = [
  { name: 'passport', maxCount: 1 },
  { name: 'certificates', maxCount: 3 },
  { name: 'transcripts', maxCount: 3 },
  { name: 'identification', maxCount: 1 },
  { name: 'other', maxCount: 3 },
];
const upload = uploader('document', 'private').fields(DOC_FIELDS);

const personal = z.object({
  fullName: z.string().trim().min(3).max(160),
  dateOfBirth: z.string().refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d) < new Date(), 'Enter a valid date of birth'),
  gender: z.enum(['female', 'male', 'other']),
  nationality: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(7).max(40),
  email: z.string().trim().email().max(190),
  address: z.string().trim().min(5).max(255),
});
const education = z.object({
  institution: z.string().trim().min(2).max(190),
  qualification: z.string().trim().min(2).max(160),
  examination: z.string().trim().min(2).max(160),
  graduationYear: z.coerce.number().int().min(1970).max(new Date().getFullYear() + 1),
  results: z.string().trim().min(1).max(500),
});
const applicationSchema = z.object({
  personal,
  education,
  programmeId: z.coerce.number().int().positive(),
  studyMode: z.enum(['regular', 'weekend', 'evening', 'online']),
  academicSession: z.string().trim().max(40).optional().default(''),
  intake: z.string().trim().max(60).optional().default(''),
  declaration: z.literal(true, { errorMap: () => ({ message: 'You must confirm the declaration' }) }),
});

const history = (status, note) => ({ status, note: note || null, at: new Date().toISOString() });

async function staffToNotify(perm) {
  const rows = await query(
    `SELECT DISTINCT ur.user_id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.slug IN ('super_admin','administrator','admissions_officer')`,
  );
  return rows.map((r) => r.user_id);
}

// ───────── Applicant ─────────
router.post('/', requireAuth, requireVerified, (req, res, next) => {
  if (!hasRole(req.user, 'prospective_student', 'student')) return next(new AppError(403, 'Only applicants can submit applications.'));
  upload(req, res, (err) => (err ? next(err) : next()));
}, wrap(async (req, res) => {
  const files = req.files || {};
  const cleanup = () => Object.values(files).flat().forEach((f) => removeFile('private', f.filename));
  try {
    let raw;
    try { raw = JSON.parse(req.body.data || '{}'); } catch { throw new AppError(400, 'Malformed application data.'); }
    const data = parse(applicationSchema, raw);

    const programme = await queryOne("SELECT id, title FROM programmes WHERE id = ? AND status = 'published' AND applications_open = 1 AND deleted_at IS NULL", [data.programmeId]);
    if (!programme) throw new AppError(400, 'That programme is not currently accepting applications.');
    if (!files.passport?.length) throw new AppError(422, 'A passport photograph is required.', { passport: 'Required' });
    if (!files.certificates?.length && !files.transcripts?.length) throw new AppError(422, 'Upload at least one certificate or transcript.', { certificates: 'Required' });
    if (!files.identification?.length) throw new AppError(422, 'An identification document is required.', { identification: 'Required' });

    const referenceNo = `NLC-${new Date().getFullYear()}-${nanoid(6).toUpperCase().replace(/[-_]/g, 'K')}`;
    const appId = await transaction(async (q) => {
      const r = await q(
        `INSERT INTO applications (reference_no, user_id, programme_id, personal, education, study_mode, academic_session, intake, status, status_history, declaration_accepted_at)
         VALUES (?,?,?,?,?,?,?,?, 'submitted', ?, NOW())`,
        [referenceNo, req.user.id, data.programmeId, JSON.stringify(data.personal), JSON.stringify(data.education), data.studyMode, data.academicSession, data.intake, JSON.stringify([history('submitted', 'Application received')])],
      );
      for (const [field, list] of Object.entries(files)) {
        for (const f of list) {
          await q('INSERT INTO application_documents (application_id, doc_type, original_name, stored_path, mime_type, size_bytes) VALUES (?,?,?,?,?,?)', [r.insertId, field, f.originalname.slice(0, 250), f.filename, f.mimetype, f.size]);
        }
      }
      return r.insertId;
    });

    await notify(req.user.id, { type: 'application', title: 'Application submitted', body: `Reference ${referenceNo} for ${programme.title}.`, link: '/track-application' });
    await notifyMany(await staffToNotify(), { type: 'application', title: 'New application', body: `${data.personal.fullName} applied for ${programme.title} (${referenceNo}).`, link: '/admin/applications' });
    await sendMail({ to: req.user.email, subject: `Application received — ${referenceNo}`, heading: 'We have your application', paragraphs: [`Thank you for applying to ${programme.title} at NEW LIFE COLLEGE. Your reference number is ${referenceNo}. You can track progress any time after signing in.`], button: { label: 'Track application', url: `${config.clientUrl}/track-application` } });
    await audit(req, 'application.submit', 'application', appId, { referenceNo });
    ok(res, { id: appId, referenceNo }, 201);
  } catch (e) {
    cleanup();
    throw e;
  }
}));

router.get('/mine', requireAuth, wrap(async (req, res) => {
  const apps = await query(
    `SELECT a.id, a.reference_no, a.status, a.status_history, a.study_mode, a.created_at, a.updated_at, p.title AS programme
       FROM applications a JOIN programmes p ON p.id = a.programme_id WHERE a.user_id = ? ORDER BY a.created_at DESC`,
    [req.user.id],
  );
  for (const a of apps) {
    a.documents = await query('SELECT id, doc_type, original_name, created_at FROM application_documents WHERE application_id = ?', [a.id]);
    // Applicants only see decisions marked as visible (non-internal) comments.
    a.messages = await query("SELECT decision, comment, created_at FROM admission_decisions WHERE application_id = ? AND is_internal = 0 ORDER BY created_at DESC", [a.id]);
    a.admissionLetter = (a.status === 'approved' || a.status === 'awaiting_payment' || a.status === 'completed');
  }
  ok(res, apps);
}));

// Applicant uploads extra documents when staff have requested them.
router.post('/:id/documents', requireAuth, (req, res, next) => uploader('document', 'private').array('files', 5)(req, res, (e) => (e ? next(e) : next())), wrap(async (req, res) => {
  const app = await queryOne('SELECT id, status, reference_no FROM applications WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!app) { (req.files || []).forEach((f) => removeFile('private', f.filename)); throw new AppError(404, 'Application not found.'); }
  if (!req.files?.length) throw new AppError(422, 'Choose at least one file.');
  await transaction(async (q) => {
    for (const f of req.files) await q('INSERT INTO application_documents (application_id, doc_type, original_name, stored_path, mime_type, size_bytes) VALUES (?,?,?,?,?,?)', [app.id, 'additional', f.originalname.slice(0, 250), f.filename, f.mimetype, f.size]);
    if (app.status === 'documents_required') {
      await q("UPDATE applications SET status = 'under_review', status_history = JSON_ARRAY_APPEND(COALESCE(status_history, JSON_ARRAY()), '$', CAST(? AS JSON)) WHERE id = ?", [JSON.stringify(history('under_review', 'Additional documents uploaded')), app.id]);
    }
  });
  await notifyMany(await staffToNotify(), { type: 'application', title: 'Additional documents received', body: app.reference_no, link: '/admin/applications' });
  ok(res, { message: 'Documents uploaded. Our admissions team will review them.' }, 201);
}));

// Download a document — only the applicant or authorised staff.
router.get('/documents/:docId/file', requireAuth, wrap(async (req, res) => {
  const doc = await queryOne(
    `SELECT d.stored_path, d.original_name, d.mime_type, a.user_id FROM application_documents d JOIN applications a ON a.id = d.application_id WHERE d.id = ?`,
    [req.params.docId],
  );
  if (!doc) throw new AppError(404, 'Document not found.');
  if (doc.user_id !== req.user.id && !req.user.permissions.includes('applications.view')) throw new AppError(403, 'You cannot access this document.');
  const file = privatePath(doc.stored_path);
  if (!fs.existsSync(file)) throw new AppError(404, 'File is no longer available.');
  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.original_name)}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(file).pipe(res);
}));

// ───────── Admissions staff ─────────
const staff = [requireAuth, requirePermission('applications.view')];

router.get('/admin', ...staff, wrap(async (req, res) => {
  const { status = '', programme = '', search = '', page = '1' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (status) { where.push('a.status = ?'); params.push(String(status)); }
  if (programme) { where.push('a.programme_id = ?'); params.push(Number(programme)); }
  if (search) {
    where.push("(a.reference_no LIKE ? OR JSON_UNQUOTE(JSON_EXTRACT(a.personal,'$.fullName')) LIKE ? OR JSON_UNQUOTE(JSON_EXTRACT(a.personal,'$.email')) LIKE ?)");
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const size = 15;
  const pageNo = Math.max(1, Number(page) || 1);
  const rows = await query(
    `SELECT a.id, a.reference_no, a.status, a.study_mode, a.created_at, a.personal, p.title AS programme
       FROM applications a JOIN programmes p ON p.id = a.programme_id WHERE ${where.join(' AND ')}
      ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
    [...params, size, (pageNo - 1) * size],
  );
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM applications a WHERE ${where.join(' AND ')}`, params)).n;
  ok(res, { items: rows, total, pages: Math.ceil(total / size) });
}));

router.get('/admin/export', ...staff, requirePermission('reports.view'), wrap(async (_req, res) => {
  const rows = await query(
    `SELECT a.reference_no, a.status, a.created_at, p.title AS programme,
            JSON_UNQUOTE(JSON_EXTRACT(a.personal,'$.fullName')) AS name,
            JSON_UNQUOTE(JSON_EXTRACT(a.personal,'$.email')) AS email,
            JSON_UNQUOTE(JSON_EXTRACT(a.personal,'$.phone')) AS phone
       FROM applications a JOIN programmes p ON p.id = a.programme_id ORDER BY a.created_at DESC`,
  );
  // Prefix risky leading characters so spreadsheet software does not execute them as formulas.
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = ['Reference', 'Name', 'Email', 'Phone', 'Programme', 'Status', 'Submitted'];
  const csv = [header.join(','), ...rows.map((r) => [r.reference_no, r.name, r.email, r.phone, r.programme, r.status, new Date(r.created_at).toISOString()].map(cell).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="applications.csv"');
  res.send(csv);
}));

router.get('/admin/:id', ...staff, wrap(async (req, res) => {
  const a = await queryOne(
    `SELECT a.*, p.title AS programme, u.email AS account_email FROM applications a JOIN programmes p ON p.id = a.programme_id JOIN users u ON u.id = a.user_id WHERE a.id = ?`,
    [req.params.id],
  );
  if (!a) throw new AppError(404, 'Application not found.');
  a.documents = await query('SELECT id, doc_type, original_name, mime_type, size_bytes, created_at FROM application_documents WHERE application_id = ?', [a.id]);
  a.decisions = await query(
    `SELECT d.id, d.decision, d.comment, d.is_internal, d.created_at, u.full_name AS by_name FROM admission_decisions d LEFT JOIN users u ON u.id = d.decided_by WHERE d.application_id = ? ORDER BY d.created_at DESC`,
    [a.id],
  );
  ok(res, a);
}));

const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'documents_required', 'comment', 'under_review', 'awaiting_payment']),
  comment: z.string().trim().max(2000).optional().default(''),
  internal: z.boolean().optional().default(false),
});

router.post('/admin/:id/decision', requireAuth, requirePermission('applications.review'), wrap(async (req, res) => {
  const d = parse(decisionSchema, req.body);
  const app = await queryOne('SELECT a.id, a.user_id, a.reference_no, a.status, p.title AS programme FROM applications a JOIN programmes p ON p.id = a.programme_id WHERE a.id = ?', [req.params.id]);
  if (!app) throw new AppError(404, 'Application not found.');
  if ((d.decision === 'rejected' || d.decision === 'documents_required') && !d.comment) throw new AppError(422, 'Please add a message explaining this decision.', { comment: 'Required' });

  const isStatus = d.decision !== 'comment';
  await transaction(async (q) => {
    await q('INSERT INTO admission_decisions (application_id, decided_by, decision, comment, is_internal) VALUES (?,?,?,?,?)', [app.id, req.user.id, d.decision === 'under_review' || d.decision === 'awaiting_payment' ? 'comment' : d.decision, d.comment || null, d.internal ? 1 : 0]);
    if (isStatus) {
      await q("UPDATE applications SET status = ?, status_history = JSON_ARRAY_APPEND(COALESCE(status_history, JSON_ARRAY()), '$', CAST(? AS JSON)) WHERE id = ?", [d.decision, JSON.stringify(history(d.decision, d.comment)), app.id]);
    }
  });

  if (isStatus) {
    const labels = { approved: 'approved', rejected: 'not successful', documents_required: 'waiting for additional documents', under_review: 'under review', awaiting_payment: 'awaiting payment' };
    await notify(app.user_id, { type: 'application', title: `Application ${labels[d.decision]}`, body: `${app.reference_no} — ${app.programme}`, link: '/track-application' });
    const target = await queryOne('SELECT email FROM users WHERE id = ?', [app.user_id]);
    await sendMail({ to: target.email, subject: `Update on application ${app.reference_no}`, heading: `Your application is ${labels[d.decision]}`, paragraphs: [d.comment || `The status of your application for ${app.programme} has been updated.`], button: { label: 'View application', url: `${config.clientUrl}/track-application` } });
  }
  await audit(req, `application.${d.decision}`, 'application', app.id, { internal: d.internal });
  ok(res, { message: 'Saved.' });
}));

// Convert an approved applicant into an enrolled student with a student ID.
router.post('/admin/:id/enrol', requireAuth, requirePermission('students.manage'), wrap(async (req, res) => {
  const app = await queryOne('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) throw new AppError(404, 'Application not found.');
  if (!['approved', 'awaiting_payment', 'completed'].includes(app.status)) throw new AppError(409, 'Only approved applications can be enrolled.');
  const existing = await queryOne('SELECT id, student_no FROM students WHERE user_id = ?', [app.user_id]);
  if (existing) throw new AppError(409, `This applicant is already enrolled as ${existing.student_no}.`);

  const session = await queryOne('SELECT id FROM academic_sessions WHERE is_current = 1');
  const studentNo = await transaction(async (q) => {
    const no = await nextStudentNo(q);
    const p = typeof app.personal === 'string' ? JSON.parse(app.personal) : app.personal;
    await q(
      `INSERT INTO students (user_id, student_no, programme_id, level, session_id, study_mode, date_of_birth, gender, nationality, address)
       VALUES (?,?,?,100,?,?,?,?,?,?)`,
      [app.user_id, no, app.programme_id, session?.id ?? null, app.study_mode, p.dateOfBirth, p.gender, p.nationality, p.address],
    );
    const [role] = await q("SELECT id FROM roles WHERE slug = 'student'");
    await q('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?,?)', [app.user_id, role.id]);
    await q("UPDATE applications SET status = 'completed', status_history = JSON_ARRAY_APPEND(COALESCE(status_history, JSON_ARRAY()), '$', CAST(? AS JSON)) WHERE id = ?", [JSON.stringify(history('completed', `Enrolled as ${no}`)), app.id]);
    return no;
  });
  await notify(app.user_id, { type: 'application', title: 'Welcome to NEW LIFE COLLEGE', body: `Your student ID is ${studentNo}. Sign in with it or your email.`, link: '/student' });
  await audit(req, 'application.enrol', 'application', app.id, { studentNo });
  ok(res, { studentNo }, 201);
}));

export default router;
