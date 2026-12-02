import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { makeCrud } from '../lib/crud.js';
import { audit } from '../services/audit.js';
import { notify } from '../services/notify.js';

const router = Router();

router.use('/departments', makeCrud({ table: 'departments', perm: 'programmes.manage', search: ['name', 'code'], orderBy: 't.name', fields: [
  { name: 'name', type: 'string', required: true, max: 160 }, { name: 'code', type: 'string', required: true, max: 20 }, { name: 'description', type: 'text' } ] }));

router.use('/programmes', makeCrud({ table: 'programmes', perm: 'programmes.manage', slugFrom: 'title', search: ['title', 'summary'], orderBy: 't.sort_order, t.title', fields: [
  { name: 'title', type: 'string', required: true, max: 160 }, { name: 'icon', type: 'string', max: 40 }, { name: 'summary', type: 'string', max: 400 },
  { name: 'overview', type: 'text' }, { name: 'department_id', type: 'int', min: 1 }, { name: 'duration', type: 'string', max: 80 },
  { name: 'objectives', type: 'json' }, { name: 'entry_requirements', type: 'json' }, { name: 'study_options', type: 'json' },
  { name: 'assessment_methods', type: 'json' }, { name: 'career_opportunities', type: 'json' }, { name: 'faqs', type: 'json' },
  { name: 'image_path', type: 'file' }, { name: 'brochure_path', type: 'file' }, { name: 'applications_open', type: 'bool' },
  { name: 'status', type: 'enum', values: ['draft', 'published', 'archived'], required: true }, { name: 'sort_order', type: 'int' } ] }));

router.use('/courses', makeCrud({ table: 'courses', perm: 'programmes.manage', search: ['t.code', 't.title'].map((c) => c.replace('t.', '')), orderBy: 't.code',
  select: "t.*, p.title AS programme, u.full_name AS lecturer", joins: 'LEFT JOIN programmes p ON p.id = t.programme_id LEFT JOIN lecturers l ON l.id = t.lecturer_id LEFT JOIN users u ON u.id = l.user_id', listFilters: ['programme_id', 'lecturer_id'],
  fields: [
    { name: 'programme_id', type: 'int', required: true, min: 1 }, { name: 'lecturer_id', type: 'int', min: 1 }, { name: 'code', type: 'string', required: true, max: 20 },
    { name: 'title', type: 'string', required: true, max: 190 }, { name: 'description', type: 'text' }, { name: 'credit_hours', type: 'int', required: true, min: 1, max: 12 },
    { name: 'level', type: 'int', required: true, min: 100, max: 800 }, { name: 'semester_no', type: 'int', required: true, min: 1, max: 3 } ] }));

router.use('/grades', makeCrud({ table: 'grades', perm: 'programmes.manage', soft: false, orderBy: 't.min_score DESC', fields: [
  { name: 'letter', type: 'string', required: true, max: 3 }, { name: 'min_score', type: 'number', required: true, min: 0 }, { name: 'max_score', type: 'number', required: true, min: 0 }, { name: 'grade_point', type: 'number', required: true, min: 0 } ] }));

router.use('/fee-structures', makeCrud({ table: 'fee_structures', perm: ['finance.manage', 'programmes.manage'], orderBy: 't.created_at DESC',
  select: 't.*, p.title AS programme', joins: 'LEFT JOIN programmes p ON p.id = t.programme_id', fields: [
    { name: 'programme_id', type: 'int', min: 1 }, { name: 'session_id', type: 'int', min: 1 }, { name: 'name', type: 'string', required: true, max: 160 },
    { name: 'amount', type: 'number', required: true, min: 0 }, { name: 'level', type: 'int', min: 100, max: 800 }, { name: 'semester_no', type: 'int', min: 1, max: 3 }, { name: 'is_demo', type: 'bool' } ] }));

router.use('/scholarships', makeCrud({ table: 'scholarships', perm: ['finance.manage'], soft: false, orderBy: 't.created_at DESC', fields: [
  { name: 'name', type: 'string', required: true, max: 160 }, { name: 'description', type: 'text' }, { name: 'discount_percent', type: 'number', min: 0 },
  { name: 'discount_amount', type: 'number', min: 0 }, { name: 'student_id', type: 'int', min: 1 }, { name: 'status', type: 'enum', values: ['open', 'awarded', 'closed'], required: true } ] }));

// ───────── Academic sessions and semesters ─────────
const sessionFields = [
  { name: 'name', type: 'string', required: true, max: 40 }, { name: 'starts_on', type: 'date', required: true }, { name: 'ends_on', type: 'date', required: true }, { name: 'is_current', type: 'bool' } ];
router.use('/sessions', makeCrud({ table: 'academic_sessions', perm: 'programmes.manage', soft: false, orderBy: 't.starts_on DESC', fields: sessionFields,
  afterWrite: async ({ id, data }) => { if (data.is_current) await query('UPDATE academic_sessions SET is_current = 0 WHERE id <> ?', [id]); } }));
router.use('/semesters', makeCrud({ table: 'semesters', perm: 'programmes.manage', soft: false, orderBy: 't.starts_on DESC', select: 't.*, a.name AS session', joins: 'JOIN academic_sessions a ON a.id = t.session_id', listFilters: ['session_id'], fields: [
  { name: 'session_id', type: 'int', required: true, min: 1 }, { name: 'name', type: 'string', required: true, max: 60 }, { name: 'starts_on', type: 'date', required: true }, { name: 'ends_on', type: 'date', required: true }, { name: 'is_current', type: 'bool' } ],
  afterWrite: async ({ id, data }) => { if (data.is_current) await query('UPDATE semesters SET is_current = 0 WHERE id <> ?', [id]); } }));

// ───────── Results approval (registrar / admin) ─────────
const results = Router();
results.use(requireAuth, requirePermission('results.approve'));

results.get('/', wrap(async (req, res) => {
  const status = ['draft', 'pending_approval', 'published'].includes(req.query.status) ? req.query.status : 'pending_approval';
  const rows = await query(
    `SELECT c.id AS course_id, c.code, c.title, sem.name AS semester, ses.name AS session, u.full_name AS lecturer,
            COUNT(*) AS entries, ROUND(AVG(r.total_score),1) AS average
       FROM results r JOIN courses c ON c.id = r.course_id JOIN semesters sem ON sem.id = r.semester_id JOIN academic_sessions ses ON ses.id = sem.session_id
       LEFT JOIN lecturers l ON l.id = c.lecturer_id LEFT JOIN users u ON u.id = l.user_id
      WHERE r.status = ? GROUP BY c.id, c.code, c.title, sem.id, sem.name, ses.name, u.full_name, r.semester_id ORDER BY c.code`,
    [status],
  );
  ok(res, rows);
}));

results.get('/course/:courseId', wrap(async (req, res) => {
  const rows = await query(
    `SELECT r.id, s.student_no, u.full_name, r.continuous_score, r.exam_score, r.total_score, r.grade_letter, r.status
       FROM results r JOIN students s ON s.id = r.student_id JOIN users u ON u.id = s.user_id WHERE r.course_id = ? AND r.status <> 'published' ORDER BY u.full_name`,
    [req.params.courseId],
  );
  ok(res, rows);
}));

results.post('/course/:courseId/decision', wrap(async (req, res) => {
  const d = parse(z.object({ action: z.enum(['publish', 'return']), semesterId: z.number().int().positive().optional() }), req.body);
  const course = await queryOne('SELECT id, code, title FROM courses WHERE id = ?', [req.params.courseId]);
  if (!course) throw new AppError(404, 'Course not found.');
  const affected = await query("SELECT r.id, s.user_id FROM results r JOIN students s ON s.id = r.student_id WHERE r.course_id = ? AND r.status = 'pending_approval'", [course.id]);
  if (!affected.length) throw new AppError(409, 'There are no results awaiting approval for this course.');
  if (d.action === 'publish') {
    await transaction(async (q) => { await q("UPDATE results SET status = 'published', approved_by = ?, approved_at = NOW() WHERE course_id = ? AND status = 'pending_approval'", [req.user.id, course.id]); });
    for (const a of affected) await notify(a.user_id, { type: 'results', title: 'Results published', body: `${course.code} — ${course.title}`, link: '/student/results' });
  } else {
    await query("UPDATE results SET status = 'draft' WHERE course_id = ? AND status = 'pending_approval'", [course.id]);
  }
  await audit(req, `results.${d.action}`, 'course', course.id, { count: affected.length });
  ok(res, { message: d.action === 'publish' ? `${affected.length} results published.` : 'Results returned to the lecturer.' });
}));
router.use('/results', results);

export default router;
