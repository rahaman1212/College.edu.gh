import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';
import { uploader, processImage, removeFile } from '../services/upload.js';
import { notify } from '../services/notify.js';
import { nanoid } from 'nanoid';

const router = Router();
router.use(requireAuth);

// ───────── Notifications ─────────
router.get('/notifications', wrap(async (req, res) => {
  const unreadOnly = req.query.unread === '1';
  const rows = await query(`SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ${unreadOnly ? 'AND read_at IS NULL' : ''} ORDER BY created_at DESC LIMIT 100`, [req.user.id]);
  ok(res, rows);
}));
router.post('/notifications/read-all', wrap(async (req, res) => {
  await query('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL', [req.user.id]);
  ok(res, { message: 'All notifications marked as read.' });
}));
router.post('/notifications/:id/read', wrap(async (req, res) => {
  await query('UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  ok(res, null);
}));

// ───────── Messaging: students ↔ lecturers ↔ staff ─────────
// Students may message lecturers of their registered courses and staff; lecturers may message their own students and staff.
async function canMessage(sender, recipientId) {
  if (sender.id === recipientId) return false;
  const rRoles = (await query('SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?', [recipientId])).map((r) => r.slug);
  const rStaff = rRoles.some((r) => ['super_admin', 'administrator', 'admissions_officer', 'registrar', 'finance_officer'].includes(r));
  const sStaff = sender.roles.some((r) => ['super_admin', 'administrator', 'admissions_officer', 'registrar', 'finance_officer'].includes(r));
  if (rStaff || sStaff) return true;
  if (sender.roles.includes('student') && rRoles.includes('lecturer')) {
    return !!(await queryOne(`SELECT 1 AS ok FROM course_registrations cr JOIN students s ON s.id = cr.student_id JOIN courses c ON c.id = cr.course_id JOIN lecturers l ON l.id = c.lecturer_id
      WHERE s.user_id = ? AND l.user_id = ? AND cr.status = 'registered' LIMIT 1`, [sender.id, recipientId]));
  }
  if (sender.roles.includes('lecturer') && rRoles.includes('student')) {
    return !!(await queryOne(`SELECT 1 AS ok FROM course_registrations cr JOIN students s ON s.id = cr.student_id JOIN courses c ON c.id = cr.course_id JOIN lecturers l ON l.id = c.lecturer_id
      WHERE s.user_id = ? AND l.user_id = ? AND cr.status = 'registered' LIMIT 1`, [recipientId, sender.id]));
  }
  return false;
}

router.get('/messages/contacts', wrap(async (req, res) => {
  const u = req.user;
  const staff = await query("SELECT DISTINCT u.id, u.full_name, 'Staff' AS label FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.slug IN ('administrator','admissions_officer','registrar','finance_officer') AND u.status = 'active' AND u.id <> ?", [u.id]);
  let people = [];
  if (u.roles.includes('student')) {
    people = await query(`SELECT DISTINCT lu.id, lu.full_name, 'Lecturer' AS label FROM course_registrations cr JOIN students s ON s.id = cr.student_id JOIN courses c ON c.id = cr.course_id JOIN lecturers l ON l.id = c.lecturer_id JOIN users lu ON lu.id = l.user_id WHERE s.user_id = ? AND cr.status = 'registered'`, [u.id]);
  } else if (u.roles.includes('lecturer')) {
    people = await query(`SELECT DISTINCT su.id, su.full_name, 'Student' AS label FROM lecturers l JOIN courses c ON c.lecturer_id = l.id JOIN course_registrations cr ON cr.course_id = c.id AND cr.status = 'registered' JOIN students s ON s.id = cr.student_id JOIN users su ON su.id = s.user_id WHERE l.user_id = ?`, [u.id]);
  }
  ok(res, [...people, ...staff]);
}));

router.get('/messages', wrap(async (req, res) => {
  const box = req.query.box === 'sent' ? 'sent' : 'inbox';
  const rows = box === 'sent'
    ? await query('SELECT m.id, m.subject, m.body, m.created_at, u.full_name AS other FROM messages m JOIN users u ON u.id = m.recipient_id WHERE m.sender_id = ? ORDER BY m.created_at DESC LIMIT 100', [req.user.id])
    : await query('SELECT m.id, m.subject, m.body, m.read_at, m.created_at, u.full_name AS other FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.recipient_id = ? ORDER BY m.created_at DESC LIMIT 100', [req.user.id]);
  ok(res, rows);
}));
router.post('/messages', wrap(async (req, res) => {
  const d = parse(z.object({ recipientId: z.number().int().positive(), subject: z.string().trim().max(190).optional().default(''), body: z.string().trim().min(1, 'Write a message').max(5000) }), req.body);
  if (!(await canMessage(req.user, d.recipientId))) throw new AppError(403, 'You cannot message this person.');
  await query('INSERT INTO messages (sender_id, recipient_id, subject, body) VALUES (?,?,?,?)', [req.user.id, d.recipientId, d.subject || null, d.body]);
  await notify(d.recipientId, { type: 'message', title: `New message from ${req.user.full_name}`, body: d.subject || d.body.slice(0, 120), link: '/messages' });
  ok(res, { message: 'Message sent.' }, 201);
}));
router.post('/messages/:id/read', wrap(async (req, res) => {
  await query('UPDATE messages SET read_at = NOW() WHERE id = ? AND recipient_id = ?', [req.params.id, req.user.id]);
  ok(res, null);
}));

// ───────── Support tickets & complaints (any signed-in user) ─────────
router.get('/tickets', wrap(async (req, res) => ok(res, await query('SELECT id, ticket_no, category, subject, body, status, response, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]))));
router.post('/tickets', wrap(async (req, res) => {
  const d = parse(z.object({ category: z.enum(['general', 'academic', 'finance', 'technical', 'complaint', 'advising', 'document']), subject: z.string().trim().min(3).max(190), body: z.string().trim().min(10).max(4000) }), req.body);
  const ticketNo = `NLC-T-${nanoid(8).toUpperCase().replace(/[-_]/g, 'X')}`;
  await query('INSERT INTO support_tickets (ticket_no, user_id, name, email, category, subject, body) VALUES (?,?,?,?,?,?,?)', [ticketNo, req.user.id, req.user.full_name, req.user.email, d.category, d.subject, d.body]);
  ok(res, { ticketNo }, 201);
}));

// ───────── Announcements visible to the signed-in user ─────────
router.get('/announcements', wrap(async (req, res) => {
  const audiences = ['public'];
  if (req.user.roles.includes('student')) audiences.push('students');
  if (req.user.roles.includes('lecturer')) audiences.push('lecturers');
  if (req.user.permissions.length) audiences.push('staff');
  ok(res, await query('SELECT id, title, body, audience, published_at FROM announcements WHERE audience IN (?) AND deleted_at IS NULL AND published_at <= NOW() ORDER BY published_at DESC LIMIT 50', [audiences]));
}));

// ───────── Surveys ─────────
router.get('/surveys', wrap(async (req, res) => ok(res, await query('SELECT s.id, s.title, s.description, s.questions, (SELECT 1 FROM survey_responses r WHERE r.survey_id = s.id AND r.user_id = ?) AS done FROM surveys s WHERE s.is_open = 1 AND s.deleted_at IS NULL', [req.user.id]))));
router.post('/surveys/:id/respond', wrap(async (req, res) => {
  const { answers } = parse(z.object({ answers: z.record(z.string(), z.union([z.string().max(2000), z.number()])) }), req.body);
  if (!(await queryOne('SELECT id FROM surveys WHERE id = ? AND is_open = 1 AND deleted_at IS NULL', [req.params.id]))) throw new AppError(404, 'Survey not found.');
  try { await query('INSERT INTO survey_responses (survey_id, user_id, answers) VALUES (?,?,?)', [req.params.id, req.user.id, JSON.stringify(answers)]); }
  catch (e) { if (e.code === 'ER_DUP_ENTRY') throw new AppError(409, 'You have already completed this survey.'); throw e; }
  ok(res, { message: 'Thank you for your feedback.' }, 201);
}));

// ───────── Library & careers (read) ─────────
router.get('/library', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  ok(res, await query(`SELECT id, kind, title, author, year, abstract, external_url, (file_path IS NOT NULL) AS has_file FROM library_items WHERE is_published = 1 AND deleted_at IS NULL ${q ? 'AND (title LIKE ? OR author LIKE ? OR abstract LIKE ?)' : ''} ORDER BY created_at DESC LIMIT 100`, q ? [`%${q}%`, `%${q}%`, `%${q}%`] : []));
}));
router.get('/careers', wrap(async (_req, res) => ok(res, await query('SELECT id, kind, title, organisation, location, description, apply_url, closes_on FROM career_opportunities WHERE is_published = 1 AND deleted_at IS NULL ORDER BY created_at DESC'))));

// ───────── Own avatar for any role ─────────
router.post('/avatar', uploader('image', 'public').single('photo'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(422, 'Choose a photo.');
  const { file } = await processImage(req.file, { width: 600, thumb: false });
  if (req.user.avatar_path) removeFile('public', req.user.avatar_path);
  await query('UPDATE users SET avatar_path = ? WHERE id = ?', [file, req.user.id]);
  ok(res, { avatar: `/uploads/public/${file}` });
}));

export default router;
