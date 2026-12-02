import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { STAFF_ROLES } from '../lib/rbac.js';
import { makeCrud } from '../lib/crud.js';
import { config } from '../lib/config.js';
import { audit } from '../services/audit.js';
import { notify } from '../services/notify.js';
import { invoiceNo, paymentRef } from '../services/ids.js';
import { finalizePayment } from '../services/payments.js';

const router = Router();

const isStaff = (req, _res, next) =>
  req.user && req.user.roles.some((r) => STAFF_ROLES.includes(r)) ? next() : next(new AppError(403, 'You do not have access to this area.'));

// ═════════ Dashboard ═════════
router.get('/dashboard', requireAuth, isStaff, wrap(async (req, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 30 * 864e5);
  const to = req.query.to ? new Date(`${String(req.query.to)}T23:59:59`) : new Date();
  const can = (p) => req.user.permissions.includes(p);
  const one = async (sql, params = []) => Number((await queryOne(sql, params)).n);

  const data = {
    range: { from, to },
    counts: {
      students: await one('SELECT COUNT(*) AS n FROM students WHERE deleted_at IS NULL'),
      activeStudents: await one("SELECT COUNT(*) AS n FROM students s JOIN users u ON u.id = s.user_id WHERE s.deleted_at IS NULL AND s.academic_status = 'active' AND u.status = 'active'"),
      newApplications: await one('SELECT COUNT(*) AS n FROM applications WHERE created_at BETWEEN ? AND ?', [from, to]),
      pendingApplications: await one("SELECT COUNT(*) AS n FROM applications WHERE status IN ('submitted','under_review','documents_required')"),
      lecturers: await one('SELECT COUNT(*) AS n FROM lecturers WHERE deleted_at IS NULL'),
      administrators: await one("SELECT COUNT(DISTINCT ur.user_id) AS n FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.slug IN ('super_admin','administrator')"),
      programmes: await one("SELECT COUNT(*) AS n FROM programmes WHERE deleted_at IS NULL AND status = 'published'"),
      courses: await one('SELECT COUNT(*) AS n FROM courses WHERE deleted_at IS NULL'),
    },
    charts: {
      applicationsByStatus: await query('SELECT status AS label, COUNT(*) AS value FROM applications GROUP BY status'),
      applicationsByMonth: await query("SELECT DATE_FORMAT(created_at,'%Y-%m') AS label, COUNT(*) AS value FROM applications WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) GROUP BY label ORDER BY label"),
      studentsByProgramme: await query('SELECT p.title AS label, COUNT(*) AS value FROM students s JOIN programmes p ON p.id = s.programme_id WHERE s.deleted_at IS NULL GROUP BY p.id, p.title ORDER BY value DESC'),
    },
    recent: can('audit.view') ? await query('SELECT a.action, a.entity, a.created_at, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 10') : [],
  };
  if (can('finance.view')) {
    const paid = await queryOne("SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE status = 'success' AND paid_at BETWEEN ? AND ?", [from, to]);
    const billed = await queryOne("SELECT COALESCE(SUM(amount - discount),0) AS n FROM invoices WHERE status <> 'void'");
    const settled = await queryOne("SELECT COALESCE(SUM(p.amount),0) AS n FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.status = 'success' AND i.status <> 'void'");
    data.counts.totalPayments = Number(paid.n);
    data.counts.outstandingFees = Math.max(0, Number(billed.n) - Number(settled.n));
    data.charts.paymentsByMonth = await query("SELECT DATE_FORMAT(paid_at,'%Y-%m') AS label, SUM(amount) AS value FROM payments WHERE status = 'success' AND paid_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) GROUP BY label ORDER BY label");
  }
  ok(res, data);
}));

// ═════════ Audit logs ═════════
router.get('/audit', requireAuth, requirePermission('audit.view'), wrap(async (req, res) => {
  const { q = '', page = '1' } = req.query;
  const where = ['1=1']; const params = [];
  if (q) { where.push('(a.action LIKE ? OR a.entity LIKE ? OR u.full_name LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const size = 30;
  const rows = await query(`SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.ip_address, a.created_at, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ${where.join(' AND ')} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...params, size, (Math.max(1, Number(page)) - 1) * size]);
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ${where.join(' AND ')}`, params)).n;
  ok(res, { items: rows, total, pages: Math.ceil(total / size) });
}));

// ═════════ Analytics ═════════
router.get('/analytics/performance', requireAuth, requirePermission('reports.view'), wrap(async (_req, res) => {
  const byCourse = await query("SELECT c.code, c.title, ROUND(AVG(r.total_score),1) AS average, COUNT(*) AS entries, ROUND(100*SUM(r.grade_point >= 1)/COUNT(*)) AS pass_rate FROM results r JOIN courses c ON c.id = r.course_id WHERE r.status = 'published' AND r.total_score IS NOT NULL GROUP BY c.id, c.code, c.title ORDER BY c.code");
  const byProgramme = await query("SELECT p.title, ROUND(AVG(r.total_score),1) AS average, ROUND(100*SUM(r.grade_point >= 1)/COUNT(*)) AS pass_rate FROM results r JOIN courses c ON c.id = r.course_id JOIN programmes p ON p.id = c.programme_id WHERE r.status = 'published' AND r.total_score IS NOT NULL GROUP BY p.id, p.title");
  const grades = await query("SELECT grade_letter AS label, COUNT(*) AS value FROM results WHERE status = 'published' AND grade_letter IS NOT NULL GROUP BY grade_letter ORDER BY grade_letter");
  ok(res, { byCourse, byProgramme, grades });
}));

router.get('/analytics/visitors', requireAuth, requirePermission('reports.view'), wrap(async (_req, res) => {
  const daily = await query("SELECT DATE(created_at) AS label, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS visitors FROM page_views WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 14 DAY) GROUP BY DATE(created_at) ORDER BY label");
  const top = await query('SELECT path, COUNT(*) AS views FROM page_views WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) GROUP BY path ORDER BY views DESC LIMIT 10');
  ok(res, { daily, top });
}));

// ═════════ Support tickets, complaints and advising (support.manage) ═════════
router.get('/tickets', requireAuth, requirePermission('support.manage'), wrap(async (req, res) => {
  const where = ['1=1']; const params = [];
  if (req.query.status) { where.push('status = ?'); params.push(req.query.status); }
  if (req.query.category) { where.push('category = ?'); params.push(req.query.category); }
  ok(res, await query(`SELECT id, ticket_no, name, email, category, subject, body, status, response, created_at FROM support_tickets WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 200`, params));
}));
router.patch('/tickets/:id', requireAuth, requirePermission('support.manage'), wrap(async (req, res) => {
  const d = parse(z.object({ status: z.enum(['open', 'in_progress', 'resolved', 'closed']), response: z.string().trim().max(4000).optional() }), req.body);
  const t = await queryOne('SELECT id, user_id, ticket_no FROM support_tickets WHERE id = ?', [req.params.id]);
  if (!t) throw new AppError(404, 'Ticket not found.');
  await query('UPDATE support_tickets SET status = ?, response = COALESCE(?, response) WHERE id = ?', [d.status, d.response ?? null, t.id]);
  if (t.user_id) await notify(t.user_id, { type: 'support', title: `Ticket ${t.ticket_no} updated`, body: d.response?.slice(0, 200) || `Status: ${d.status.replace('_', ' ')}`, link: '/student/support' });
  await audit(req, 'ticket.update', 'ticket', t.id, { status: d.status });
  ok(res, { message: 'Ticket updated.' });
}));

// ═════════ Document requests (documents.issue) ═════════
router.get('/document-requests', requireAuth, requirePermission('documents.issue'), wrap(async (_req, res) => ok(res, await query(
  `SELECT dr.id, dr.doc_type, dr.note, dr.status, dr.created_at, s.id AS student_id, s.student_no, u.full_name FROM document_requests dr JOIN students s ON s.id = dr.student_id JOIN users u ON u.id = s.user_id ORDER BY dr.created_at DESC LIMIT 200`))));
router.patch('/document-requests/:id', requireAuth, requirePermission('documents.issue'), wrap(async (req, res) => {
  const d = parse(z.object({ status: z.enum(['approved', 'rejected', 'issued']) }), req.body);
  const r = await queryOne('SELECT dr.id, dr.doc_type, s.user_id FROM document_requests dr JOIN students s ON s.id = dr.student_id WHERE dr.id = ?', [req.params.id]);
  if (!r) throw new AppError(404, 'Request not found.');
  await query('UPDATE document_requests SET status = ?, handled_by = ? WHERE id = ?', [d.status, req.user.id, r.id]);
  await notify(r.user_id, { type: 'documents', title: `Your ${r.doc_type.replace('_', ' ')} request was ${d.status}`, link: '/student/documents' });
  ok(res, { message: 'Request updated.' });
}));

// ═════════ Finance (finance.view / finance.manage) ═════════
const fin = Router();
fin.use(requireAuth, requirePermission('finance.view'));

fin.get('/summary', wrap(async (_req, res) => {
  const billed = Number((await queryOne("SELECT COALESCE(SUM(amount - discount),0) AS n FROM invoices WHERE status <> 'void'")).n);
  const paid = Number((await queryOne("SELECT COALESCE(SUM(p.amount),0) AS n FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.status = 'success' AND i.status <> 'void'")).n);
  const pending = Number((await queryOne("SELECT COUNT(*) AS n FROM payments WHERE status = 'pending' AND method = 'bank_transfer'")).n);
  ok(res, { billed, paid, outstanding: Math.max(0, billed - paid), pendingBankTransfers: pending });
}));

fin.get('/invoices', wrap(async (req, res) => {
  const cond = []; const p = [];
  if (req.query.status) { cond.push('i.status = ?'); p.push(req.query.status); } else { cond.push("i.status <> 'void'"); }
  if (req.query.q) { cond.push('(i.invoice_no LIKE ? OR u.full_name LIKE ? OR s.student_no LIKE ?)'); p.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`); }
  const rows = await query(
    `SELECT i.id, i.invoice_no, i.description, i.amount, i.discount, i.status, i.due_date, i.created_at, s.student_no, u.full_name,
            COALESCE((SELECT SUM(pp.amount) FROM payments pp WHERE pp.invoice_id = i.id AND pp.status = 'success'),0) AS paid
       FROM invoices i LEFT JOIN students s ON s.id = i.student_id LEFT JOIN users u ON u.id = s.user_id ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY i.created_at DESC LIMIT 200`,
    p,
  );
  ok(res, rows);
}));

const invoiceSchema = z.object({ studentId: z.number().int().positive(), feeStructureId: z.number().int().positive().optional(), description: z.string().trim().max(255).optional(), amount: z.number().positive().optional(), discount: z.number().min(0).optional().default(0), dueDate: z.string().optional() });
fin.post('/invoices', requirePermission('finance.manage'), wrap(async (req, res) => {
  const d = parse(invoiceSchema, req.body);
  let { description, amount } = d;
  if (d.feeStructureId) {
    const fs1 = await queryOne('SELECT name, amount FROM fee_structures WHERE id = ? AND deleted_at IS NULL', [d.feeStructureId]);
    if (!fs1) throw new AppError(404, 'Fee structure not found.');
    description ||= fs1.name; amount ||= Number(fs1.amount);
  }
  if (!description || !amount) throw new AppError(422, 'Choose a fee structure or enter a description and amount.');
  if (d.discount > amount) throw new AppError(422, 'Discount cannot exceed the amount.', { discount: 'Too high' });
  const student = await queryOne('SELECT id, user_id FROM students WHERE id = ? AND deleted_at IS NULL', [d.studentId]);
  if (!student) throw new AppError(404, 'Student not found.');
  const no = invoiceNo();
  await query('INSERT INTO invoices (invoice_no, student_id, fee_structure_id, description, amount, discount, due_date) VALUES (?,?,?,?,?,?,?)', [no, student.id, d.feeStructureId ?? null, description, amount, d.discount, d.dueDate || null]);
  await notify(student.user_id, { type: 'payment', title: 'New invoice', body: `${description} — GHS ${(amount - d.discount).toFixed(2)}`, link: '/student/finance' });
  await audit(req, 'invoice.create', 'invoice', no);
  ok(res, { invoiceNo: no }, 201);
}));

// Bulk-bill every active student a fee structure applies to (skips anyone already billed for it).
fin.post('/invoices/generate', requirePermission('finance.manage'), wrap(async (req, res) => {
  const { feeStructureId, dueDate } = parse(z.object({ feeStructureId: z.number().int().positive(), dueDate: z.string().optional() }), req.body);
  const f = await queryOne('SELECT * FROM fee_structures WHERE id = ? AND deleted_at IS NULL', [feeStructureId]);
  if (!f) throw new AppError(404, 'Fee structure not found.');
  const where = ["s.deleted_at IS NULL", "s.academic_status = 'active'"]; const params = [];
  if (f.programme_id) { where.push('s.programme_id = ?'); params.push(f.programme_id); }
  if (f.level) { where.push('s.level = ?'); params.push(f.level); }
  const targets = await query(`SELECT s.id, s.user_id FROM students s WHERE ${where.join(' AND ')} AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.student_id = s.id AND i.fee_structure_id = ? AND i.status <> 'void')`, [...params, f.id]);
  let created = 0;
  await transaction(async (q) => {
    for (const t of targets) { await q('INSERT INTO invoices (invoice_no, student_id, fee_structure_id, description, amount, due_date) VALUES (?,?,?,?,?,?)', [invoiceNo(), t.id, f.id, f.name, f.amount, dueDate || null]); created++; }
  });
  for (const t of targets) await notify(t.user_id, { type: 'payment', title: 'New invoice', body: `${f.name} — GHS ${Number(f.amount).toFixed(2)}`, link: '/student/finance' });
  await audit(req, 'invoice.generate', 'fee_structure', f.id, { created });
  ok(res, { created, message: `${created} invoice(s) created.` }, 201);
}));

fin.post('/invoices/:id/void', requirePermission('finance.manage'), wrap(async (req, res) => {
  const paid = await queryOne("SELECT COUNT(*) AS n FROM payments WHERE invoice_id = ? AND status = 'success'", [req.params.id]);
  if (Number(paid.n)) throw new AppError(409, 'An invoice with successful payments cannot be voided.');
  const r = await query("UPDATE invoices SET status = 'void' WHERE id = ?", [req.params.id]);
  if (!r.affectedRows) throw new AppError(404, 'Invoice not found.');
  await audit(req, 'invoice.void', 'invoice', req.params.id);
  ok(res, { message: 'Invoice voided.' });
}));

fin.get('/payments', wrap(async (req, res) => {
  const cond = []; const p = [];
  if (req.query.status) { cond.push('p.status = ?'); p.push(req.query.status); }
  ok(res, await query(`SELECT p.id, p.amount, p.method, p.status, p.reference, p.paid_at, p.created_at, i.invoice_no, u.full_name, s.student_no, r.receipt_no FROM payments p JOIN invoices i ON i.id = p.invoice_id LEFT JOIN students s ON s.id = i.student_id LEFT JOIN users u ON u.id = s.user_id LEFT JOIN receipts r ON r.payment_id = p.id ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY p.created_at DESC LIMIT 200`, p));
}));

// Staff-recorded payment (bank transfer / cash) — confirmed by a finance officer, never by the payer.
fin.post('/payments/record', requirePermission('finance.manage'), wrap(async (req, res) => {
  const d = parse(z.object({ invoiceId: z.number().int().positive(), amount: z.number().positive(), method: z.enum(['bank_transfer', 'cash', 'mobile_money', 'card']), note: z.string().max(300).optional() }), req.body);
  const inv = await queryOne("SELECT i.*, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id AND p.status = 'success'),0) AS paid FROM invoices i WHERE i.id = ? AND i.status IN ('unpaid','partial')", [d.invoiceId]);
  if (!inv) throw new AppError(404, 'Invoice not found or already settled.');
  if (d.amount > Number(inv.amount) - Number(inv.discount) - Number(inv.paid) + 0.009) throw new AppError(422, 'Amount exceeds the outstanding balance.', { amount: 'Too high' });
  const reference = paymentRef();
  await query("INSERT INTO payments (invoice_id, amount, method, status, reference) VALUES (?,?,?, 'pending', ?)", [inv.id, d.amount, d.method, reference]);
  await finalizePayment(reference, { provider: 'manual', eventId: `manual-${reference}`, eventType: 'staff_recorded', payload: { note: d.note ?? null }, verifiedBy: req.user.id });
  await audit(req, 'payment.record', 'payment', reference, { amount: d.amount, method: d.method });
  ok(res, { reference }, 201);
}));

fin.post('/payments/:id/verify', requirePermission('finance.manage'), wrap(async (req, res) => {
  const p = await queryOne("SELECT reference, method FROM payments WHERE id = ? AND status = 'pending'", [req.params.id]);
  if (!p) throw new AppError(404, 'Pending payment not found.');
  // Only offline methods can be confirmed by staff; online payments must be confirmed by the provider.
  if (!['bank_transfer', 'cash'].includes(p.method)) throw new AppError(409, 'Online payments are confirmed automatically by the payment provider.');
  await finalizePayment(p.reference, { provider: 'manual', eventId: `verify-${p.reference}`, eventType: 'staff_verified', verifiedBy: req.user.id });
  await audit(req, 'payment.verify', 'payment', p.reference);
  ok(res, { message: 'Payment verified and receipt issued.' });
}));

fin.post('/payments/:id/reject', requirePermission('finance.manage'), wrap(async (req, res) => {
  const r = await query("UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'pending'", [req.params.id]);
  if (!r.affectedRows) throw new AppError(404, 'Pending payment not found.');
  await audit(req, 'payment.reject', 'payment', req.params.id);
  ok(res, { message: 'Payment rejected.' });
}));

// Records a refund and re-opens the invoice balance. Money movement itself happens in the provider dashboard / bank.
fin.post('/payments/:id/refund', requirePermission('finance.manage'), wrap(async (req, res) => {
  const p = await queryOne("SELECT id, invoice_id FROM payments WHERE id = ? AND status = 'success'", [req.params.id]);
  if (!p) throw new AppError(404, 'Successful payment not found.');
  await transaction(async (q) => {
    await q("UPDATE payments SET status = 'refunded' WHERE id = ?", [p.id]);
    const [{ paid }] = await q("SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE invoice_id = ? AND status = 'success'", [p.invoice_id]);
    await q("UPDATE invoices SET status = IF(? <= 0, 'unpaid', 'partial') WHERE id = ?", [Number(paid), p.invoice_id]);
  });
  await audit(req, 'payment.refund', 'payment', p.id);
  ok(res, { message: 'Refund recorded. Remember to return the money through the provider or bank.' });
}));
router.use('/finance', fin);

// ═════════ Extended modules ═════════
router.use('/library', makeCrud({ table: 'library_items', perm: 'cms.manage', search: ['title', 'author'], fields: [
  { name: 'kind', type: 'enum', values: ['book', 'journal', 'ebook', 'research'], required: true }, { name: 'title', type: 'string', required: true, max: 220 }, { name: 'author', type: 'string', max: 190 },
  { name: 'year', type: 'int', min: 1800, max: 2100 }, { name: 'abstract', type: 'text' }, { name: 'file_path', type: 'file' }, { name: 'external_url', type: 'url' }, { name: 'is_published', type: 'bool' } ] }));
router.use('/careers', makeCrud({ table: 'career_opportunities', perm: 'cms.manage', search: ['title', 'organisation'], fields: [
  { name: 'kind', type: 'enum', values: ['job', 'internship', 'attachment'], required: true }, { name: 'title', type: 'string', required: true, max: 190 }, { name: 'organisation', type: 'string', required: true, max: 190 },
  { name: 'location', type: 'string', max: 160 }, { name: 'description', type: 'text' }, { name: 'apply_url', type: 'url' }, { name: 'closes_on', type: 'date' }, { name: 'is_published', type: 'bool' } ] }));
router.use('/alumni', makeCrud({ table: 'alumni', perm: 'students.manage', soft: false, search: ['name', 'programme', 'employer'], fields: [
  { name: 'name', type: 'string', required: true, max: 160 }, { name: 'programme', type: 'string', max: 160 }, { name: 'graduation_year', type: 'int', min: 1980, max: 2100 }, { name: 'employer', type: 'string', max: 190 }, { name: 'email', type: 'string', max: 190 } ] }));
router.use('/surveys', makeCrud({ table: 'surveys', perm: 'cms.manage', search: ['title'], fields: [
  { name: 'title', type: 'string', required: true, max: 190 }, { name: 'description', type: 'text' }, { name: 'questions', type: 'json', required: true }, { name: 'is_open', type: 'bool' } ] }));
router.use('/elections', makeCrud({ table: 'elections', perm: 'cms.manage', soft: false, search: ['title'], fields: [
  { name: 'title', type: 'string', required: true, max: 190 }, { name: 'description', type: 'text' }, { name: 'opens_at', type: 'datetime', required: true }, { name: 'closes_at', type: 'datetime', required: true }, { name: 'status', type: 'enum', values: ['draft', 'published', 'closed'], required: true } ] }));
router.use('/election-candidates', makeCrud({ table: 'election_candidates', perm: 'cms.manage', soft: false, listFilters: ['election_id'], orderBy: 't.position, t.name', fields: [
  { name: 'election_id', type: 'int', required: true, min: 1 }, { name: 'position', type: 'string', required: true, max: 120 }, { name: 'name', type: 'string', required: true, max: 160 }, { name: 'manifesto', type: 'text' } ] }));

router.get('/elections/:id/results', requireAuth, requirePermission('cms.manage'), wrap(async (req, res) => {
  ok(res, await query('SELECT c.position, c.name, COUNT(v.id) AS votes FROM election_candidates c LEFT JOIN election_votes v ON v.candidate_id = c.id WHERE c.election_id = ? GROUP BY c.id, c.position, c.name ORDER BY c.position, votes DESC', [req.params.id]));
}));
router.get('/surveys/:id/results', requireAuth, requirePermission('cms.manage'), wrap(async (req, res) => {
  const s = await queryOne('SELECT id, title, questions FROM surveys WHERE id = ?', [req.params.id]);
  if (!s) throw new AppError(404, 'Survey not found.');
  const responses = await query('SELECT answers FROM survey_responses WHERE survey_id = ?', [s.id]);
  ok(res, { survey: s, total: responses.length, answers: responses.map((r) => r.answers) });
}));

router.use('/staff-attendance', makeCrud({ table: 'staff_attendance', perm: 'users.manage', soft: false, orderBy: 't.work_date DESC', select: 't.*, u.full_name', joins: 'JOIN users u ON u.id = t.user_id', fields: [
  { name: 'user_id', type: 'int', required: true, min: 1 }, { name: 'work_date', type: 'date', required: true }, { name: 'check_in', type: 'string', max: 8 }, { name: 'check_out', type: 'string', max: 8 }, { name: 'status', type: 'enum', values: ['present', 'absent', 'late', 'leave'], required: true } ] }));

// ═════════ Database backups (settings.manage) ═════════
const BACKUP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backups');
router.get('/backups', requireAuth, requirePermission('settings.manage'), wrap(async (_req, res) => {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  ok(res, fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.sqlite') || f.endsWith('.sql')).sort().reverse().map((f) => ({ name: f, size: fs.statSync(path.join(BACKUP_DIR, f)).size })));
}));
router.post('/backups', requireAuth, requirePermission('settings.manage'), wrap(async (req, res) => {
  const { createBackup } = await import('../services/backup.js');
  const file = await createBackup();
  await audit(req, 'backup.create', 'backup', file);
  ok(res, { file, message: 'Backup created in the server’s backups folder.' }, 201);
}));
router.get('/backups/:name', requireAuth, requirePermission('settings.manage'), wrap(async (req, res) => {
  const name = path.basename(String(req.params.name));
  if (!/^[\w.-]+\.(sqlite|sql)$/.test(name)) throw new AppError(400, 'Invalid backup name.');
  const file = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(file)) throw new AppError(404, 'Backup not found.');
  res.download(file, name);
}));

export default router;
