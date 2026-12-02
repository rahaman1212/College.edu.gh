import { Router } from 'express';
import fs from 'node:fs';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploader, processImage, privatePath, removeFile } from '../services/upload.js';
import { currentSemester, publishedResults, gpaOf, graduationStatus, financeSummary } from '../services/academic.js';
import { notify } from '../services/notify.js';
import { audit } from '../services/audit.js';
import { nanoid } from 'nanoid';

const router = Router();
router.use(requireAuth, requireRole('student'));

// Every student route works on the caller's own student record — never an id from the client.
router.use(wrap(async (req, _res, next) => {
  const s = await queryOne(
    `SELECT s.*, p.title AS programme_title, ses.name AS session_name FROM students s
       LEFT JOIN programmes p ON p.id = s.programme_id LEFT JOIN academic_sessions ses ON ses.id = s.session_id
      WHERE s.user_id = ? AND s.deleted_at IS NULL`,
    [req.user.id],
  );
  if (!s) throw new AppError(404, 'Your student record has not been set up yet. Please contact the registrar.');
  req.student = s;
  next();
}));

async function registeredCourseIds(studentId) {
  const rows = await query("SELECT course_id FROM course_registrations WHERE student_id = ? AND status = 'registered'", [studentId]);
  return rows.map((r) => r.course_id);
}

async function assertRegistered(studentId, courseId) {
  const row = await queryOne("SELECT id FROM course_registrations WHERE student_id = ? AND course_id = ? AND status = 'registered'", [studentId, courseId]);
  if (!row) throw new AppError(403, 'You are not registered for this course.');
}

// ───────── Dashboard ─────────
router.get('/dashboard', wrap(async (req, res) => {
  const s = req.student;
  const sem = await currentSemester();
  const results = await publishedResults(s.id);
  const { gpa } = gpaOf(results);
  const fin = await financeSummary(s.id);
  const courseIds = await registeredCourseIds(s.id);
  let deadlines = [];
  if (courseIds.length) {
    deadlines = await query(
      `SELECT a.id, a.title, a.due_at, a.course_id, c.code FROM assignments a JOIN courses c ON c.id = a.course_id
        WHERE a.course_id IN (?) AND a.deleted_at IS NULL AND a.due_at >= NOW()
          AND NOT EXISTS (SELECT 1 FROM assignment_submissions sub WHERE sub.assignment_id = a.id AND sub.student_id = ?)
        ORDER BY a.due_at LIMIT 5`,
      [courseIds, s.id],
    );
  }
  const notifications = await query('SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5', [req.user.id]);
  ok(res, {
    student: { studentNo: s.student_no, programme: s.programme_title, level: s.level, session: s.session_name, semester: sem?.name, registrationStatus: s.registration_status, studyMode: s.study_mode, avatar: req.user.avatar_path ? `/uploads/public/${req.user.avatar_path}` : null },
    cgpa: gpa, registeredCourses: courseIds.length, balance: fin.balance, deadlines, notifications,
  });
}));

// ───────── Profile ─────────
router.get('/profile', wrap(async (req, res) => {
  const s = req.student;
  ok(res, {
    fullName: req.user.full_name, email: req.user.email, phone: req.user.phone,
    studentNo: s.student_no, programme: s.programme_title, level: s.level, session: s.session_name, studyMode: s.study_mode,
    dateOfBirth: s.date_of_birth, gender: s.gender, nationality: s.nationality, address: s.address,
    emergencyContactName: s.emergency_contact_name, emergencyContactPhone: s.emergency_contact_phone,
    avatar: req.user.avatar_path ? `/uploads/public/${req.user.avatar_path}` : null,
  });
}));

// Students may only change contact details. Name, programme, level and ID need registrar approval.
const profileSchema = z.object({
  phone: z.string().trim().min(7).max(40),
  address: z.string().trim().max(255).optional().default(''),
  emergencyContactName: z.string().trim().max(160).optional().default(''),
  emergencyContactPhone: z.string().trim().max(40).optional().default(''),
});
router.patch('/profile', wrap(async (req, res) => {
  const d = parse(profileSchema, req.body);
  await transaction(async (q) => {
    await q('UPDATE users SET phone = ? WHERE id = ?', [d.phone, req.user.id]);
    await q('UPDATE students SET address = ?, emergency_contact_name = ?, emergency_contact_phone = ? WHERE id = ?', [d.address, d.emergencyContactName, d.emergencyContactPhone, req.student.id]);
  });
  await audit(req, 'student.profile_update', 'student', req.student.id);
  ok(res, { message: 'Profile updated.' });
}));

router.post('/profile/photo', uploader('image', 'public').single('photo'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(422, 'Choose a photo to upload.');
  const { file } = await processImage(req.file, { width: 600, thumb: false });
  if (req.user.avatar_path) removeFile('public', req.user.avatar_path);
  await query('UPDATE users SET avatar_path = ? WHERE id = ?', [file, req.user.id]);
  ok(res, { avatar: `/uploads/public/${file}` });
}));

// ───────── Course registration ─────────
router.get('/courses', wrap(async (req, res) => {
  const s = req.student;
  const sem = await currentSemester();
  const registered = await query(
    `SELECT c.id, c.code, c.title, c.credit_hours, c.level, u.full_name AS lecturer FROM course_registrations cr
       JOIN courses c ON c.id = cr.course_id LEFT JOIN lecturers l ON l.id = c.lecturer_id LEFT JOIN users u ON u.id = l.user_id
      WHERE cr.student_id = ? AND cr.semester_id = ? AND cr.status = 'registered' ORDER BY c.code`,
    [s.id, sem?.id ?? 0],
  );
  const available = await query(
    `SELECT c.id, c.code, c.title, c.credit_hours, c.level FROM courses c
      WHERE c.programme_id = ? AND c.level = ? AND c.deleted_at IS NULL
        AND c.id NOT IN (SELECT course_id FROM course_registrations WHERE student_id = ? AND semester_id = ? AND status = 'registered')
      ORDER BY c.code`,
    [s.programme_id ?? 0, s.level, s.id, sem?.id ?? 0],
  );
  ok(res, { semester: sem, registered, available, totalCredits: registered.reduce((n, c) => n + c.credit_hours, 0) });
}));

router.post('/courses/register', wrap(async (req, res) => {
  const { courseIds } = parse(z.object({ courseIds: z.array(z.number().int().positive()).min(1, 'Select at least one course').max(12) }), req.body);
  const s = req.student;
  const sem = await currentSemester();
  if (!sem) throw new AppError(409, 'Course registration is not open yet.');
  const valid = await query('SELECT id, credit_hours FROM courses WHERE id IN (?) AND programme_id = ? AND deleted_at IS NULL', [courseIds, s.programme_id ?? 0]);
  if (valid.length !== courseIds.length) throw new AppError(422, 'One or more selected courses are not part of your programme.');
  const current = await queryOne("SELECT COALESCE(SUM(c.credit_hours),0) AS n FROM course_registrations cr JOIN courses c ON c.id = cr.course_id WHERE cr.student_id = ? AND cr.semester_id = ? AND cr.status = 'registered'", [s.id, sem.id]);
  const adding = valid.reduce((n, c) => n + c.credit_hours, 0);
  if (Number(current.n) + adding > 30) throw new AppError(422, 'This would exceed the 30 credit-hour limit for a semester.');
  await transaction(async (q) => {
    for (const c of valid) {
      await q("INSERT INTO course_registrations (student_id, course_id, semester_id, status) VALUES (?,?,?, 'registered') ON DUPLICATE KEY UPDATE status = 'registered'", [s.id, c.id, sem.id]);
    }
    await q("UPDATE students SET registration_status = 'registered' WHERE id = ?", [s.id]);
  });
  await audit(req, 'student.course_register', 'student', s.id, { courseIds });
  ok(res, { message: 'Courses registered.' }, 201);
}));

router.delete('/courses/:courseId', wrap(async (req, res) => {
  const sem = await currentSemester();
  const r = await query("UPDATE course_registrations SET status = 'dropped' WHERE student_id = ? AND course_id = ? AND semester_id = ?", [req.student.id, req.params.courseId, sem?.id ?? 0]);
  if (!r.affectedRows) throw new AppError(404, 'Registration not found.');
  ok(res, { message: 'Course dropped.' });
}));

// ───────── Results, progress, attendance ─────────
router.get('/results', wrap(async (req, res) => {
  const rows = await publishedResults(req.student.id);
  const bySemester = {};
  for (const r of rows) {
    const key = `${r.session} · ${r.semester}`;
    (bySemester[key] ||= []).push(r);
  }
  const terms = Object.entries(bySemester).map(([term, list]) => ({ term, results: list, gpa: gpaOf(list).gpa }));
  ok(res, { terms, cgpa: gpaOf(rows).gpa, credits: gpaOf(rows).credits });
}));

router.get('/attendance', wrap(async (req, res) => {
  const rows = await query(
    `SELECT c.id AS course_id, c.code, c.title, COUNT(*) AS total, SUM(a.status IN ('present','late')) AS attended
       FROM attendance a JOIN courses c ON c.id = a.course_id WHERE a.student_id = ? GROUP BY c.id, c.code, c.title ORDER BY c.code`,
    [req.student.id],
  );
  ok(res, rows.map((r) => ({ ...r, total: Number(r.total), attended: Number(r.attended), percent: Math.round((Number(r.attended) / Number(r.total)) * 100) })));
}));

router.get('/calendar', wrap(async (_req, res) => {
  const semesters = await query('SELECT s.name, s.starts_on, s.ends_on, s.is_current, a.name AS session FROM semesters s JOIN academic_sessions a ON a.id = s.session_id ORDER BY s.starts_on');
  const events = await query("SELECT id, title, category, location, starts_at, ends_at FROM events WHERE status = 'published' AND deleted_at IS NULL AND category IN ('academic_calendar','event') ORDER BY starts_at");
  ok(res, { semesters, events });
}));

router.get('/exams', wrap(async (req, res) => {
  const rows = await query(
    "SELECT id, title, location, starts_at, ends_at, description FROM events WHERE category = 'exam' AND status = 'published' AND deleted_at IS NULL AND starts_at >= NOW() - INTERVAL 1 DAY ORDER BY starts_at",
  );
  ok(res, rows);
}));

router.get('/graduation', wrap(async (req, res) => ok(res, await graduationStatus(req.student))));

// ───────── Finance ─────────
router.get('/finance', wrap(async (req, res) => {
  const fin = await financeSummary(req.student.id);
  const scholarships = await query('SELECT id, name, description, discount_percent, discount_amount, status FROM scholarships WHERE student_id = ? OR status = ?', [req.student.id, 'open']);
  ok(res, { ...fin, scholarships });
}));

// ───────── Learning ─────────
router.get('/learning', wrap(async (req, res) => {
  const sem = await currentSemester();
  const courses = await query(
    `SELECT c.id, c.code, c.title, c.description, u.full_name AS lecturer FROM course_registrations cr
       JOIN courses c ON c.id = cr.course_id LEFT JOIN lecturers l ON l.id = c.lecturer_id LEFT JOIN users u ON u.id = l.user_id
      WHERE cr.student_id = ? AND cr.semester_id = ? AND cr.status = 'registered' ORDER BY c.code`,
    [req.student.id, sem?.id ?? 0],
  );
  for (const c of courses) {
    const a = await queryOne('SELECT COUNT(*) AS n FROM assignments WHERE course_id = ? AND deleted_at IS NULL', [c.id]);
    const q = await queryOne('SELECT COUNT(*) AS n FROM quizzes WHERE course_id = ? AND is_published = 1', [c.id]);
    const sa = await queryOne('SELECT COUNT(*) AS n FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE a.course_id = ? AND s.student_id = ?', [c.id, req.student.id]);
    const sq = await queryOne('SELECT COUNT(*) AS n FROM quiz_attempts t JOIN quizzes z ON z.id = t.quiz_id WHERE z.course_id = ? AND t.student_id = ?', [c.id, req.student.id]);
    const total = a.n + q.n;
    c.progress = total ? Math.round(((sa.n + sq.n) / total) * 100) : 0;
  }
  ok(res, courses);
}));

router.get('/learning/:courseId', wrap(async (req, res) => {
  const courseId = Number(req.params.courseId);
  await assertRegistered(req.student.id, courseId);
  const course = await queryOne('SELECT c.id, c.code, c.title, c.description, u.full_name AS lecturer FROM courses c LEFT JOIN lecturers l ON l.id = c.lecturer_id LEFT JOIN users u ON u.id = l.user_id WHERE c.id = ?', [courseId]);
  const materials = await query('SELECT id, title, kind, module_name, external_url, (file_path IS NOT NULL) AS has_file, created_at FROM learning_materials WHERE course_id = ? AND deleted_at IS NULL ORDER BY module_name, created_at', [courseId]);
  const assignments = await query(
    `SELECT a.id, a.title, a.instructions, a.max_score, a.due_at, s.id AS submission_id, s.submitted_at, s.score, s.feedback
       FROM assignments a LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ? WHERE a.course_id = ? AND a.deleted_at IS NULL ORDER BY a.due_at`,
    [req.student.id, courseId],
  );
  const quizzes = await query(
    `SELECT z.id, z.title, z.time_limit_minutes, t.score, t.max_score FROM quizzes z LEFT JOIN quiz_attempts t ON t.quiz_id = z.id AND t.student_id = ? WHERE z.course_id = ? AND z.is_published = 1`,
    [req.student.id, courseId],
  );
  const announcements = await query("SELECT id, title, body, published_at FROM announcements WHERE course_id = ? AND deleted_at IS NULL AND published_at <= NOW() ORDER BY published_at DESC LIMIT 10", [courseId]);
  ok(res, { course, materials, assignments, quizzes, announcements });
}));

router.get('/materials/:id/file', wrap(async (req, res) => {
  const m = await queryOne('SELECT course_id, file_path, title FROM learning_materials WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!m?.file_path) throw new AppError(404, 'File not found.');
  await assertRegistered(req.student.id, m.course_id);
  const file = privatePath(m.file_path);
  if (!fs.existsSync(file)) throw new AppError(404, 'File is no longer available.');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(file);
}));

router.post('/assignments/:id/submit', uploader('document', 'private').single('file'), wrap(async (req, res) => {
  const a = await queryOne('SELECT id, course_id, title, due_at, created_by FROM assignments WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!a) { if (req.file) removeFile('private', req.file.filename); throw new AppError(404, 'Assignment not found.'); }
  try {
    await assertRegistered(req.student.id, a.course_id);
    if (new Date(a.due_at) < new Date()) throw new AppError(409, 'The deadline for this assignment has passed.');
    const text = String(req.body.answer || '').trim().slice(0, 10000);
    if (!req.file && !text) throw new AppError(422, 'Upload a file or write an answer.');
    await query(
      `INSERT INTO assignment_submissions (assignment_id, student_id, file_path, answer_text) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE file_path = VALUES(file_path), answer_text = VALUES(answer_text), submitted_at = NOW(), score = NULL, feedback = NULL, graded_at = NULL`,
      [a.id, req.student.id, req.file?.filename ?? null, text || null],
    );
    if (a.created_by) await notify(a.created_by, { type: 'assignment', title: 'New submission', body: `${req.user.full_name} submitted "${a.title}".`, link: '/lecturer' });
    ok(res, { message: 'Assignment submitted.' }, 201);
  } catch (e) {
    if (req.file) removeFile('private', req.file.filename);
    throw e;
  }
}));

router.get('/quizzes/:id', wrap(async (req, res) => {
  const quiz = await queryOne('SELECT id, course_id, title, time_limit_minutes FROM quizzes WHERE id = ? AND is_published = 1', [req.params.id]);
  if (!quiz) throw new AppError(404, 'Quiz not found.');
  await assertRegistered(req.student.id, quiz.course_id);
  const prior = await queryOne('SELECT score, max_score FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?', [quiz.id, req.student.id]);
  // Correct answers are never sent to the browser.
  const questions = await query('SELECT id, prompt, options, points FROM quiz_questions WHERE quiz_id = ? ORDER BY id', [quiz.id]);
  ok(res, { quiz, questions, prior });
}));

router.post('/quizzes/:id/attempt', wrap(async (req, res) => {
  const { answers } = parse(z.object({ answers: z.record(z.string(), z.number().int().min(0).max(10)) }), req.body);
  const quiz = await queryOne('SELECT id, course_id FROM quizzes WHERE id = ? AND is_published = 1', [req.params.id]);
  if (!quiz) throw new AppError(404, 'Quiz not found.');
  await assertRegistered(req.student.id, quiz.course_id);
  if (await queryOne('SELECT id FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?', [quiz.id, req.student.id])) throw new AppError(409, 'You have already completed this quiz.');
  const questions = await query('SELECT id, correct_index, points FROM quiz_questions WHERE quiz_id = ?', [quiz.id]);
  let score = 0;
  let max = 0;
  for (const q of questions) { max += Number(q.points); if (answers[q.id] === q.correct_index) score += Number(q.points); }
  await query('INSERT INTO quiz_attempts (quiz_id, student_id, answers, score, max_score) VALUES (?,?,?,?,?)', [quiz.id, req.student.id, JSON.stringify(answers), score, max]);
  ok(res, { score, max }, 201);
}));

router.get('/discussions/:courseId', wrap(async (req, res) => {
  await assertRegistered(req.student.id, Number(req.params.courseId));
  const posts = await query('SELECT d.id, d.parent_id, d.body, d.created_at, u.full_name FROM discussion_posts d JOIN users u ON u.id = d.user_id WHERE d.course_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at', [req.params.courseId]);
  ok(res, posts);
}));

router.post('/discussions/:courseId', wrap(async (req, res) => {
  const d = parse(z.object({ body: z.string().trim().min(2).max(3000), parentId: z.number().int().positive().optional() }), req.body);
  await assertRegistered(req.student.id, Number(req.params.courseId));
  await query('INSERT INTO discussion_posts (course_id, user_id, parent_id, body) VALUES (?,?,?,?)', [req.params.courseId, req.user.id, d.parentId ?? null, d.body]);
  ok(res, { message: 'Posted.' }, 201);
}));

// ───────── Document requests ─────────
router.get('/document-requests', wrap(async (req, res) => ok(res, await query('SELECT id, doc_type, note, status, created_at FROM document_requests WHERE student_id = ? ORDER BY created_at DESC', [req.student.id]))));
router.post('/document-requests', wrap(async (req, res) => {
  const d = parse(z.object({ docType: z.enum(['transcript', 'certificate', 'letter', 'id_card', 'statement']), note: z.string().trim().max(500).optional().default('') }), req.body);
  await query('INSERT INTO document_requests (student_id, doc_type, note) VALUES (?,?,?)', [req.student.id, d.docType, d.note]);
  ok(res, { message: 'Request submitted. The registrar will process it.' }, 201);
}));

// ───────── Careers / internships / surveys / elections (student side) ─────────
router.get('/internships', wrap(async (req, res) => ok(res, await query('SELECT id, organisation, supervisor, starts_on, ends_on, status FROM internship_placements WHERE student_id = ? ORDER BY created_at DESC', [req.student.id]))));
router.post('/internships', wrap(async (req, res) => {
  const d = parse(z.object({ organisation: z.string().trim().min(2).max(190), supervisor: z.string().trim().max(160).optional().default(''), opportunityId: z.number().int().positive().optional() }), req.body);
  await query("INSERT INTO internship_placements (student_id, opportunity_id, organisation, supervisor, status) VALUES (?,?,?,?, 'applied')", [req.student.id, d.opportunityId ?? null, d.organisation, d.supervisor]);
  ok(res, { message: 'Placement recorded.' }, 201);
}));

router.get('/elections', wrap(async (req, res) => {
  const elections = await query("SELECT id, title, description, opens_at, closes_at, status FROM elections WHERE status IN ('published','closed') ORDER BY opens_at DESC");
  for (const e of elections) {
    e.candidates = await query('SELECT id, position, name, manifesto FROM election_candidates WHERE election_id = ? ORDER BY position, name', [e.id]);
    e.open = e.status === 'published' && new Date(e.opens_at) <= new Date() && new Date(e.closes_at) >= new Date();
    const voter = voterHash(e.id, req.student.id);
    e.voted = (await query('SELECT position FROM election_votes WHERE election_id = ? AND voter_hash = ?', [e.id, voter])).map((v) => v.position);
  }
  ok(res, elections);
}));

import crypto from 'node:crypto';
function voterHash(electionId, studentId) {
  return crypto.createHash('sha256').update(`nlc-vote:${electionId}:${studentId}`).digest('hex');
}

router.post('/elections/:id/vote', wrap(async (req, res) => {
  const { candidateId } = parse(z.object({ candidateId: z.number().int().positive() }), req.body);
  const e = await queryOne("SELECT id, opens_at, closes_at, status FROM elections WHERE id = ?", [req.params.id]);
  if (!e || e.status !== 'published' || new Date(e.opens_at) > new Date() || new Date(e.closes_at) < new Date()) throw new AppError(409, 'Voting is not open for this election.');
  const cand = await queryOne('SELECT id, position FROM election_candidates WHERE id = ? AND election_id = ?', [candidateId, e.id]);
  if (!cand) throw new AppError(404, 'Candidate not found.');
  if (req.student.academic_status !== 'active') throw new AppError(403, 'Only active students may vote.');
  try {
    // Ballots store a one-way hash, so a vote cannot be traced back to a student, yet duplicates are rejected by a unique key.
    await query('INSERT INTO election_votes (election_id, candidate_id, position, voter_hash) VALUES (?,?,?,?)', [e.id, cand.id, cand.position, voterHash(e.id, req.student.id)]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, `You have already voted for ${cand.position}.`);
    throw err;
  }
  ok(res, { message: 'Your vote has been recorded.' }, 201);
}));

export default router;
