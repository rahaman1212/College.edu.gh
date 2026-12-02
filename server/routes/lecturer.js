import { Router } from 'express';
import fs from 'node:fs';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploader, privatePath, removeFile } from '../services/upload.js';
import { currentSemester, gradeFor } from '../services/academic.js';
import { notifyMany } from '../services/notify.js';
import { audit } from '../services/audit.js';

const router = Router();
router.use(requireAuth, requireRole('lecturer'));

router.use(wrap(async (req, _res, next) => {
  const l = await queryOne(
    `SELECT l.*, d.name AS department FROM lecturers l LEFT JOIN departments d ON d.id = l.department_id WHERE l.user_id = ? AND l.deleted_at IS NULL`,
    [req.user.id],
  );
  if (!l) throw new AppError(404, 'Your lecturer profile has not been set up yet.');
  req.lecturer = l;
  next();
}));

/** Lecturers may only touch courses assigned to them. */
async function ownCourse(req, courseId) {
  const c = await queryOne('SELECT id, code, title, programme_id FROM courses WHERE id = ? AND lecturer_id = ? AND deleted_at IS NULL', [courseId, req.lecturer.id]);
  if (!c) throw new AppError(403, 'You are not assigned to this course.');
  return c;
}

async function studentUserIds(courseId) {
  const sem = await currentSemester();
  const rows = await query("SELECT s.user_id FROM course_registrations cr JOIN students s ON s.id = cr.student_id WHERE cr.course_id = ? AND cr.semester_id = ? AND cr.status = 'registered'", [courseId, sem?.id ?? 0]);
  return rows.map((r) => r.user_id);
}

router.get('/dashboard', wrap(async (req, res) => {
  const sem = await currentSemester();
  const courses = await query(
    `SELECT c.id, c.code, c.title, c.level, c.credit_hours, p.title AS programme,
            (SELECT COUNT(*) FROM course_registrations cr WHERE cr.course_id = c.id AND cr.semester_id = ? AND cr.status = 'registered') AS students,
            (SELECT COUNT(*) FROM assignments a WHERE a.course_id = c.id AND a.deleted_at IS NULL) AS assignments,
            (SELECT COUNT(*) FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE a.course_id = c.id AND s.graded_at IS NULL) AS ungraded
       FROM courses c JOIN programmes p ON p.id = c.programme_id WHERE c.lecturer_id = ? AND c.deleted_at IS NULL ORDER BY c.code`,
    [sem?.id ?? 0, req.lecturer.id],
  );
  ok(res, {
    profile: { fullName: req.user.full_name, email: req.user.email, staffNo: req.lecturer.staff_no, department: req.lecturer.department, qualifications: req.lecturer.qualifications },
    semester: sem, courses,
    totals: { students: courses.reduce((n, c) => n + Number(c.students), 0), ungraded: courses.reduce((n, c) => n + Number(c.ungraded), 0) },
  });
}));

router.get('/courses/:id', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const sem = await currentSemester();
  const students = await query(
    `SELECT s.id, s.student_no, u.full_name, u.email FROM course_registrations cr JOIN students s ON s.id = cr.student_id JOIN users u ON u.id = s.user_id
      WHERE cr.course_id = ? AND cr.semester_id = ? AND cr.status = 'registered' ORDER BY u.full_name`,
    [course.id, sem?.id ?? 0],
  );
  const materials = await query('SELECT id, title, kind, module_name, external_url, (file_path IS NOT NULL) AS has_file, created_at FROM learning_materials WHERE course_id = ? AND deleted_at IS NULL ORDER BY created_at DESC', [course.id]);
  const assignments = await query(
    `SELECT a.id, a.title, a.due_at, a.max_score, (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submissions,
            (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.graded_at IS NOT NULL) AS graded
       FROM assignments a WHERE a.course_id = ? AND a.deleted_at IS NULL ORDER BY a.due_at DESC`,
    [course.id],
  );
  const quizzes = await query('SELECT z.id, z.title, z.is_published, z.time_limit_minutes, (SELECT COUNT(*) FROM quiz_questions q WHERE q.quiz_id = z.id) AS questions, (SELECT COUNT(*) FROM quiz_attempts t WHERE t.quiz_id = z.id) AS attempts FROM quizzes z WHERE z.course_id = ?', [course.id]);
  const announcements = await query('SELECT id, title, body, published_at FROM announcements WHERE course_id = ? AND deleted_at IS NULL ORDER BY published_at DESC LIMIT 10', [course.id]);
  ok(res, { course, semester: sem, students, materials, assignments, quizzes, announcements });
}));

// ───────── Materials ─────────
const materialSchema = z.object({
  title: z.string().trim().min(2).max(190),
  kind: z.enum(['notes', 'pdf', 'video', 'slides', 'link', 'other']).default('notes'),
  moduleName: z.string().trim().max(120).optional().default(''),
  externalUrl: z.string().trim().url().max(500).optional().or(z.literal('')).default(''),
});
router.post('/courses/:id/materials', uploader('material', 'private').single('file'), wrap(async (req, res) => {
  try {
    const course = await ownCourse(req, req.params.id);
    const d = parse(materialSchema, req.body);
    if (!req.file && !d.externalUrl) throw new AppError(422, 'Upload a file or provide a link.');
    await query('INSERT INTO learning_materials (course_id, uploaded_by, title, kind, file_path, external_url, module_name) VALUES (?,?,?,?,?,?,?)', [course.id, req.user.id, d.title, d.kind, req.file?.filename ?? null, d.externalUrl || null, d.moduleName || null]);
    await notifyMany(await studentUserIds(course.id), { type: 'course', title: `New material in ${course.code}`, body: d.title, link: `/student/learning/${course.id}` });
    ok(res, { message: 'Material uploaded.' }, 201);
  } catch (e) { if (req.file) removeFile('private', req.file.filename); throw e; }
}));

router.delete('/materials/:id', wrap(async (req, res) => {
  const m = await queryOne('SELECT id, course_id, file_path FROM learning_materials WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!m) throw new AppError(404, 'Material not found.');
  await ownCourse(req, m.course_id);
  await query('UPDATE learning_materials SET deleted_at = NOW() WHERE id = ?', [m.id]);
  ok(res, { message: 'Material removed.' });
}));

router.get('/materials/:id/file', wrap(async (req, res) => {
  const m = await queryOne('SELECT course_id, file_path FROM learning_materials WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!m?.file_path) throw new AppError(404, 'File not found.');
  await ownCourse(req, m.course_id);
  const file = privatePath(m.file_path);
  if (!fs.existsSync(file)) throw new AppError(404, 'File is no longer available.');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(file);
}));

// ───────── Assignments ─────────
const assignmentSchema = z.object({
  title: z.string().trim().min(2).max(190),
  instructions: z.string().trim().max(5000).optional().default(''),
  maxScore: z.coerce.number().min(1).max(1000).default(100),
  dueAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Choose a valid deadline'),
});
router.post('/courses/:id/assignments', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const d = parse(assignmentSchema, req.body);
  await query('INSERT INTO assignments (course_id, created_by, title, instructions, max_score, due_at) VALUES (?,?,?,?,?,?)', [course.id, req.user.id, d.title, d.instructions, d.maxScore, new Date(d.dueAt)]);
  await notifyMany(await studentUserIds(course.id), { type: 'assignment', title: `New assignment in ${course.code}`, body: `${d.title} — due ${new Date(d.dueAt).toLocaleString('en-GB')}`, link: `/student/learning/${course.id}` });
  ok(res, { message: 'Assignment created.' }, 201);
}));

router.get('/assignments/:id/submissions', wrap(async (req, res) => {
  const a = await queryOne('SELECT id, course_id, title, max_score FROM assignments WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!a) throw new AppError(404, 'Assignment not found.');
  await ownCourse(req, a.course_id);
  const rows = await query(
    `SELECT sub.id, sub.answer_text, (sub.file_path IS NOT NULL) AS has_file, sub.score, sub.feedback, sub.submitted_at, sub.graded_at, s.student_no, u.full_name
       FROM assignment_submissions sub JOIN students s ON s.id = sub.student_id JOIN users u ON u.id = s.user_id WHERE sub.assignment_id = ? ORDER BY sub.submitted_at`,
    [a.id],
  );
  ok(res, { assignment: a, submissions: rows });
}));

router.get('/submissions/:id/file', wrap(async (req, res) => {
  const s = await queryOne('SELECT sub.file_path, a.course_id FROM assignment_submissions sub JOIN assignments a ON a.id = sub.assignment_id WHERE sub.id = ?', [req.params.id]);
  if (!s?.file_path) throw new AppError(404, 'No file attached.');
  await ownCourse(req, s.course_id);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(privatePath(s.file_path));
}));

router.post('/submissions/:id/grade', wrap(async (req, res) => {
  const d = parse(z.object({ score: z.coerce.number().min(0), feedback: z.string().trim().max(3000).optional().default('') }), req.body);
  const s = await queryOne('SELECT sub.id, a.course_id, a.max_score, a.title, st.user_id FROM assignment_submissions sub JOIN assignments a ON a.id = sub.assignment_id JOIN students st ON st.id = sub.student_id WHERE sub.id = ?', [req.params.id]);
  if (!s) throw new AppError(404, 'Submission not found.');
  await ownCourse(req, s.course_id);
  if (d.score > Number(s.max_score)) throw new AppError(422, `Score cannot exceed ${s.max_score}.`, { score: 'Too high' });
  await query('UPDATE assignment_submissions SET score = ?, feedback = ?, graded_at = NOW() WHERE id = ?', [d.score, d.feedback, s.id]);
  await notifyMany([s.user_id], { type: 'assignment', title: 'Assignment graded', body: `${s.title}: ${d.score}/${s.max_score}`, link: `/student/learning/${s.course_id}` });
  ok(res, { message: 'Grade saved.' });
}));

// ───────── Quizzes ─────────
const quizSchema = z.object({
  title: z.string().trim().min(2).max(190),
  timeLimit: z.coerce.number().int().min(1).max(300).optional(),
  questions: z.array(z.object({
    prompt: z.string().trim().min(3).max(1000),
    options: z.array(z.string().trim().min(1).max(300)).min(2).max(6),
    correctIndex: z.number().int().min(0),
    points: z.number().min(0.5).max(20).default(1),
  }).refine((q) => q.correctIndex < q.options.length, { message: 'Correct answer must be one of the options' })).min(1).max(60),
});
router.post('/courses/:id/quizzes', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const d = parse(quizSchema, req.body);
  await transaction(async (q) => {
    const r = await q('INSERT INTO quizzes (course_id, title, time_limit_minutes, is_published) VALUES (?,?,?,0)', [course.id, d.title, d.timeLimit ?? null]);
    for (const qu of d.questions) await q('INSERT INTO quiz_questions (quiz_id, prompt, options, correct_index, points) VALUES (?,?,?,?,?)', [r.insertId, qu.prompt, JSON.stringify(qu.options), qu.correctIndex, qu.points]);
  });
  ok(res, { message: 'Quiz saved as a draft. Publish it when ready.' }, 201);
}));

router.post('/quizzes/:id/publish', wrap(async (req, res) => {
  const z1 = await queryOne('SELECT id, course_id, is_published FROM quizzes WHERE id = ?', [req.params.id]);
  if (!z1) throw new AppError(404, 'Quiz not found.');
  const course = await ownCourse(req, z1.course_id);
  await query('UPDATE quizzes SET is_published = ? WHERE id = ?', [z1.is_published ? 0 : 1, z1.id]);
  if (!z1.is_published) await notifyMany(await studentUserIds(course.id), { type: 'course', title: `New quiz in ${course.code}`, link: `/student/learning/${course.id}` });
  ok(res, { message: z1.is_published ? 'Quiz unpublished.' : 'Quiz published.' });
}));

// ───────── Announcements ─────────
router.post('/courses/:id/announcements', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const d = parse(z.object({ title: z.string().trim().min(2).max(190), body: z.string().trim().min(2).max(4000) }), req.body);
  await query("INSERT INTO announcements (course_id, author_id, title, body, audience, published_at) VALUES (?,?,?,?, 'course', NOW())", [course.id, req.user.id, d.title, d.body]);
  await notifyMany(await studentUserIds(course.id), { type: 'announcement', title: `${course.code}: ${d.title}`, body: d.body.slice(0, 200), link: `/student/learning/${course.id}` });
  ok(res, { message: 'Announcement published.' }, 201);
}));

// ───────── Attendance ─────────
router.get('/courses/:id/attendance', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const sem = await currentSemester();
  const rows = await query(
    `SELECT s.id AS student_id, s.student_no, u.full_name, a.status FROM course_registrations cr JOIN students s ON s.id = cr.student_id JOIN users u ON u.id = s.user_id
       LEFT JOIN attendance a ON a.student_id = s.id AND a.course_id = cr.course_id AND a.session_date = ?
      WHERE cr.course_id = ? AND cr.semester_id = ? AND cr.status = 'registered' ORDER BY u.full_name`,
    [date, course.id, sem?.id ?? 0],
  );
  ok(res, { date, rows });
}));

router.post('/courses/:id/attendance', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const d = parse(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), records: z.array(z.object({ studentId: z.number().int().positive(), status: z.enum(['present', 'absent', 'late', 'excused']) })).min(1) }), req.body);
  const allowed = new Set((await query("SELECT student_id FROM course_registrations WHERE course_id = ? AND status = 'registered'", [course.id])).map((r) => r.student_id));
  await transaction(async (q) => {
    for (const r of d.records) {
      if (!allowed.has(r.studentId)) continue;
      await q('INSERT INTO attendance (course_id, student_id, session_date, status, recorded_by) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE status = VALUES(status), recorded_by = VALUES(recorded_by)', [course.id, r.studentId, d.date, r.status, req.user.id]);
    }
  });
  ok(res, { message: 'Attendance saved.' });
}));

// ───────── Examination marks (published only after registrar/admin approval) ─────────
router.get('/courses/:id/results', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const sem = await currentSemester();
  const rows = await query(
    `SELECT s.id AS student_id, s.student_no, u.full_name, r.continuous_score, r.exam_score, r.total_score, r.grade_letter, r.status
       FROM course_registrations cr JOIN students s ON s.id = cr.student_id JOIN users u ON u.id = s.user_id
       LEFT JOIN results r ON r.student_id = s.id AND r.course_id = cr.course_id AND r.semester_id = cr.semester_id
      WHERE cr.course_id = ? AND cr.semester_id = ? AND cr.status = 'registered' ORDER BY u.full_name`,
    [course.id, sem?.id ?? 0],
  );
  ok(res, { semester: sem, rows });
}));

router.post('/courses/:id/results', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const d = parse(z.object({
    submit: z.boolean().default(false),
    marks: z.array(z.object({ studentId: z.number().int().positive(), continuous: z.number().min(0).max(40).nullable(), exam: z.number().min(0).max(60).nullable() })).min(1),
  }), req.body);
  const sem = await currentSemester();
  if (!sem) throw new AppError(409, 'No active semester.');
  const registered = new Set((await query("SELECT student_id FROM course_registrations WHERE course_id = ? AND semester_id = ? AND status = 'registered'", [course.id, sem.id])).map((r) => r.student_id));
  let saved = 0;
  for (const m of d.marks) {
    if (!registered.has(m.studentId)) continue;
    const existing = await queryOne('SELECT status FROM results WHERE student_id = ? AND course_id = ? AND semester_id = ?', [m.studentId, course.id, sem.id]);
    if (existing?.status === 'published') continue; // published results are locked
    const total = m.continuous == null && m.exam == null ? null : (m.continuous ?? 0) + (m.exam ?? 0);
    const g = await gradeFor(total);
    await query(
      `INSERT INTO results (student_id, course_id, semester_id, continuous_score, exam_score, total_score, grade_letter, grade_point, status, recorded_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE continuous_score = VALUES(continuous_score), exam_score = VALUES(exam_score), total_score = VALUES(total_score),
         grade_letter = VALUES(grade_letter), grade_point = VALUES(grade_point), status = VALUES(status), recorded_by = VALUES(recorded_by)`,
      [m.studentId, course.id, sem.id, m.continuous, m.exam, total, g.letter, g.point, d.submit ? 'pending_approval' : 'draft', req.user.id],
    );
    saved++;
  }
  await audit(req, d.submit ? 'results.submit' : 'results.save', 'course', course.id, { saved });
  ok(res, { message: d.submit ? 'Marks submitted for approval. Students will see them once approved.' : 'Draft marks saved.', saved });
}));

// ───────── Class report ─────────
router.get('/courses/:id/report', wrap(async (req, res) => {
  const course = await ownCourse(req, req.params.id);
  const sem = await currentSemester();
  const dist = await query('SELECT grade_letter AS letter, COUNT(*) AS n FROM results WHERE course_id = ? AND semester_id = ? AND grade_letter IS NOT NULL GROUP BY grade_letter ORDER BY grade_letter', [course.id, sem?.id ?? 0]);
  const avg = await queryOne('SELECT AVG(total_score) AS avg, MIN(total_score) AS min, MAX(total_score) AS max FROM results WHERE course_id = ? AND semester_id = ? AND total_score IS NOT NULL', [course.id, sem?.id ?? 0]);
  const att = await queryOne("SELECT COALESCE(ROUND(100 * SUM(status IN ('present','late')) / NULLIF(COUNT(*),0)),0) AS pct FROM attendance WHERE course_id = ?", [course.id]);
  const subs = await query('SELECT a.title, (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submitted, (SELECT AVG(s.score) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS avg_score FROM assignments a WHERE a.course_id = ? AND a.deleted_at IS NULL', [course.id]);
  const enrolled = await queryOne("SELECT COUNT(*) AS n FROM course_registrations WHERE course_id = ? AND semester_id = ? AND status = 'registered'", [course.id, sem?.id ?? 0]);
  ok(res, { course, enrolled: enrolled.n, distribution: dist.map((d1) => ({ letter: d1.letter, count: Number(d1.n) })), scores: avg, attendancePercent: Number(att.pct), assignments: subs.map((s) => ({ ...s, submitted: Number(s.submitted), avg_score: s.avg_score == null ? null : Number(s.avg_score) })) });
}));

export default router;
