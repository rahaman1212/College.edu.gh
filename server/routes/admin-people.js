import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requirePermission, hasRole } from '../middleware/auth.js';
import { hashPassword, randomToken, sha256 } from '../lib/security.js';
import { ROLES, PERMISSIONS } from '../lib/rbac.js';
import { config } from '../lib/config.js';
import { sendMail } from '../services/mail.js';
import { audit } from '../services/audit.js';
import { nextStudentNo, nextStaffNo } from '../services/ids.js';

const router = Router();
const PRIVILEGED = ['super_admin', 'administrator'];

const emailField = z.string().trim().toLowerCase().email('Enter a valid email').max(190);

/** Accounts created by staff get a random password and a one-time link to choose their own. */
async function createAccount(q, { fullName, email, phone }) {
  const hash = await hashPassword(randomToken(16));
  const token = randomToken();
  const r = await q(
    "INSERT INTO users (full_name, email, phone, password_hash, status, email_verified_at, reset_token_hash, reset_expires_at) VALUES (?,?,?,?, 'active', NOW(), ?, DATE_ADD(NOW(), INTERVAL 48 HOUR))",
    [fullName, email, phone || null, hash, sha256(token)],
  );
  return { userId: r.insertId, token };
}
const welcomeMail = (email, fullName, token, extra = '') =>
  sendMail({ to: email, subject: 'Your NEW LIFE COLLEGE account', heading: `Welcome, ${fullName.split(' ')[0]}`, paragraphs: [`An account has been created for you at NEW LIFE COLLEGE. ${extra}Use the button below to choose your password (the link expires in 48 hours).`], button: { label: 'Set your password', url: `${config.clientUrl}/reset-password?token=${token}` } });

async function setRoles(q, userId, slugs) {
  await q('DELETE FROM user_roles WHERE user_id = ?', [userId]);
  for (const slug of slugs) {
    const [role] = await q('SELECT id FROM roles WHERE slug = ?', [slug]);
    if (role) await q('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)', [userId, role.id]);
  }
}

// ═════════ Users & roles (users.manage) ═════════
const users = Router();
users.use(requireAuth, requirePermission('users.manage'));

users.get('/', wrap(async (req, res) => {
  const { q = '', role = '', status = '', page = '1' } = req.query;
  const where = ['u.deleted_at IS NULL'];
  const params = [];
  if (q) { where.push('(u.full_name LIKE ? OR u.email LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (status) { where.push('u.status = ?'); params.push(status); }
  if (role) { where.push('EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.slug = ?)'); params.push(role); }
  const size = 20;
  const rows = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.last_login_at, u.created_at, GROUP_CONCAT(r.slug) AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id
      WHERE ${where.join(' AND ')} GROUP BY u.id ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    [...params, size, (Math.max(1, Number(page)) - 1) * size],
  );
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM users u WHERE ${where.join(' AND ')}`, params)).n;
  ok(res, { items: rows.map((r) => ({ ...r, roles: r.roles ? r.roles.split(',') : [] })), total, pages: Math.ceil(total / size) });
}));

const roleSlugs = z.array(z.enum(Object.keys(ROLES))).min(1, 'Choose at least one role');

function assertCanAssign(req, slugs) {
  if (slugs.some((s) => PRIVILEGED.includes(s)) && !hasRole(req.user, 'super_admin')) {
    throw new AppError(403, 'Only a Super Admin can assign the Super Admin or Administrator roles.');
  }
}

users.post('/', wrap(async (req, res) => {
  const d = parse(z.object({ fullName: z.string().trim().min(3).max(160), email: emailField, phone: z.string().trim().max(40).optional().default(''), roles: roleSlugs, jobTitle: z.string().trim().max(120).optional().default('') }), req.body);
  assertCanAssign(req, d.roles);
  if (d.roles.includes('student')) throw new AppError(422, 'Create students from the Students section so they receive a student ID.');
  if (await queryOne('SELECT id FROM users WHERE email = ?', [d.email])) throw new AppError(409, 'An account with this email already exists.', { email: 'Already registered' });
  const { userId, token } = await transaction(async (q) => {
    const acct = await createAccount(q, d);
    await setRoles(q, acct.userId, d.roles);
    if (d.roles.includes('lecturer')) await q('INSERT INTO lecturers (user_id, staff_no) VALUES (?,?)', [acct.userId, await nextStaffNo(q)]);
    if (d.roles.some((r) => !['lecturer', 'prospective_student'].includes(r))) await q('INSERT INTO staff_profiles (user_id, job_title) VALUES (?,?)', [acct.userId, d.jobTitle || null]);
    return acct;
  });
  await welcomeMail(d.email, d.fullName, token);
  await audit(req, 'user.create', 'user', userId, { roles: d.roles });
  ok(res, { id: userId }, 201);
}));

users.patch('/:id', wrap(async (req, res) => {
  const d = parse(z.object({ fullName: z.string().trim().min(3).max(160).optional(), phone: z.string().trim().max(40).optional(), status: z.enum(['active', 'suspended', 'archived']).optional(), roles: roleSlugs.optional() }), req.body);
  const target = await queryOne('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!target) throw new AppError(404, 'User not found.');
  const targetRoles = (await query('SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?', [target.id])).map((r) => r.slug);
  // Protect privileged accounts from non-super-admins, and protect against self-lockout.
  if (targetRoles.some((r) => PRIVILEGED.includes(r))) assertCanAssign(req, targetRoles);
  if (d.roles) assertCanAssign(req, d.roles);
  if (target.id === req.user.id && (d.status && d.status !== 'active')) throw new AppError(409, 'You cannot suspend your own account.');
  if (target.id === req.user.id && d.roles && !d.roles.includes('super_admin') && hasRole(req.user, 'super_admin')) throw new AppError(409, 'You cannot remove your own Super Admin role.');

  await transaction(async (q) => {
    const sets = []; const params = [];
    if (d.fullName !== undefined) { sets.push('full_name = ?'); params.push(d.fullName); }
    if (d.phone !== undefined) { sets.push('phone = ?'); params.push(d.phone); }
    if (d.status !== undefined) { sets.push('status = ?'); params.push(d.status); }
    if (sets.length) await q(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, target.id]);
    if (d.roles) await setRoles(q, target.id, d.roles);
  });
  await audit(req, 'user.update', 'user', target.id, { status: d.status, roles: d.roles });
  ok(res, { message: 'User updated.' });
}));

users.post('/:id/send-reset', wrap(async (req, res) => {
  const u = await queryOne('SELECT id, email, full_name FROM users WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!u) throw new AppError(404, 'User not found.');
  const token = randomToken();
  await query('UPDATE users SET reset_token_hash = ?, reset_expires_at = DATE_ADD(NOW(), INTERVAL 24 HOUR), failed_logins = 0, locked_until = NULL WHERE id = ?', [sha256(token), u.id]);
  await welcomeMail(u.email, u.full_name, token, 'A password reset was requested on your behalf. ');
  await audit(req, 'user.send_reset', 'user', u.id);
  ok(res, { message: 'Reset link emailed.' });
}));
router.use('/users', users);

// ═════════ Roles & permissions matrix (Super Admin) ═════════
const roles = Router();
roles.use(requireAuth, requirePermission('roles.manage'));
roles.get('/', wrap(async (_req, res) => {
  const rs = await query('SELECT id, slug, name FROM roles ORDER BY id');
  const rp = await query('SELECT r.slug AS role, p.slug AS permission FROM role_permissions rp JOIN roles r ON r.id = rp.role_id JOIN permissions p ON p.id = rp.permission_id');
  ok(res, { roles: rs.map((r) => ({ ...r, permissions: rp.filter((x) => x.role === r.slug).map((x) => x.permission) })), permissions: Object.entries(PERMISSIONS).map(([slug, description]) => ({ slug, description })) });
}));
roles.put('/:slug/permissions', wrap(async (req, res) => {
  const { permissions } = parse(z.object({ permissions: z.array(z.string()) }), req.body);
  if (req.params.slug === 'super_admin') throw new AppError(409, 'The Super Admin role always holds every permission.');
  const role = await queryOne('SELECT id FROM roles WHERE slug = ?', [req.params.slug]);
  if (!role) throw new AppError(404, 'Role not found.');
  const valid = permissions.filter((p) => p in PERMISSIONS);
  await transaction(async (q) => {
    await q('DELETE FROM role_permissions WHERE role_id = ?', [role.id]);
    for (const slug of valid) { const [p] = await q('SELECT id FROM permissions WHERE slug = ?', [slug]); if (p) await q('INSERT INTO role_permissions (role_id, permission_id) VALUES (?,?)', [role.id, p.id]); }
  });
  await audit(req, 'role.permissions', 'role', req.params.slug, { permissions: valid });
  ok(res, { message: 'Permissions updated.' });
}));
router.use('/roles', roles);

// ═════════ Students ═════════
const students = Router();
students.use(requireAuth);

const studentSelect = `s.id, s.student_no, s.level, s.study_mode, s.registration_status, s.academic_status, s.programme_id, s.session_id, u.id AS user_id, u.full_name, u.email, u.phone, u.status, p.title AS programme`;
const studentJoin = 'JOIN users u ON u.id = s.user_id LEFT JOIN programmes p ON p.id = s.programme_id';

students.get('/', requirePermission('students.view'), wrap(async (req, res) => {
  const { q = '', programme = '', level = '', status = '', page = '1' } = req.query;
  const where = ['s.deleted_at IS NULL'];
  const params = [];
  if (q) { where.push('(u.full_name LIKE ? OR u.email LIKE ? OR s.student_no LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (programme) { where.push('s.programme_id = ?'); params.push(Number(programme)); }
  if (level) { where.push('s.level = ?'); params.push(Number(level)); }
  if (status) { where.push('s.academic_status = ?'); params.push(status); }
  const size = 20;
  const rows = await query(`SELECT ${studentSelect} FROM students s ${studentJoin} WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT ? OFFSET ?`, [...params, size, (Math.max(1, Number(page)) - 1) * size]);
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM students s ${studentJoin} WHERE ${where.join(' AND ')}`, params)).n;
  ok(res, { items: rows, total, pages: Math.ceil(total / size) });
}));

students.get('/export', requirePermission('students.view'), requirePermission('reports.view'), wrap(async (_req, res) => {
  const rows = await query(`SELECT ${studentSelect} FROM students s ${studentJoin} WHERE s.deleted_at IS NULL ORDER BY s.student_no`);
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const csv = ['Student ID,Name,Email,Phone,Programme,Level,Study mode,Status', ...rows.map((r) => [r.student_no, r.full_name, r.email, r.phone, r.programme, r.level, r.study_mode, r.academic_status].map(cell).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="students.csv"');
  res.send(csv);
}));

students.get('/:id', requirePermission('students.view'), wrap(async (req, res) => {
  const s = await queryOne(`SELECT s.*, u.full_name, u.email, u.phone, u.status AS account_status, p.title AS programme FROM students s ${studentJoin} WHERE s.id = ? AND s.deleted_at IS NULL`, [req.params.id]);
  if (!s) throw new AppError(404, 'Student not found.');
  ok(res, s);
}));

const studentBody = z.object({
  fullName: z.string().trim().min(3).max(160), email: emailField, phone: z.string().trim().max(40).optional().default(''),
  programmeId: z.number().int().positive(), level: z.number().int().min(100).max(800).default(100),
  sessionId: z.number().int().positive().optional(), studyMode: z.enum(['regular', 'weekend', 'evening', 'online']).default('regular'),
});

async function insertStudent(q, d) {
  const { userId, token } = await createAccount(q, d);
  await setRoles(q, userId, ['student']);
  const studentNo = await nextStudentNo(q);
  const cur = d.sessionId ? null : (await q('SELECT id FROM academic_sessions WHERE is_current = 1'))[0];
  await q('INSERT INTO students (user_id, student_no, programme_id, level, session_id, study_mode) VALUES (?,?,?,?,?,?)', [userId, studentNo, d.programmeId, d.level, d.sessionId ?? cur?.id ?? null, d.studyMode]);
  return { userId, token, studentNo };
}

students.post('/', requirePermission('students.manage'), wrap(async (req, res) => {
  const d = parse(studentBody, req.body);
  if (await queryOne('SELECT id FROM users WHERE email = ?', [d.email])) throw new AppError(409, 'An account with this email already exists.', { email: 'Already registered' });
  const r = await transaction((q) => insertStudent(q, d));
  await welcomeMail(d.email, d.fullName, r.token, `Your student ID is ${r.studentNo}. `);
  await audit(req, 'student.create', 'student', r.studentNo);
  ok(res, { studentNo: r.studentNo }, 201);
}));

// Bulk import: JSON array of rows parsed from CSV in the browser. Rows that fail are reported, the rest are saved.
students.post('/import', requirePermission('students.manage'), wrap(async (req, res) => {
  const { rows } = parse(z.object({ rows: z.array(z.record(z.string(), z.any())).min(1).max(500) }), req.body);
  const progs = await query('SELECT id, title, slug FROM programmes WHERE deleted_at IS NULL');
  const report = { created: 0, errors: [] };
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const prog = progs.find((p) => [p.slug, p.title.toLowerCase()].includes(String(row.programme || '').trim().toLowerCase()));
      const d = parse(studentBody, { fullName: String(row.name || row.fullName || '').trim(), email: String(row.email || '').trim().toLowerCase(), phone: String(row.phone || ''), programmeId: prog?.id, level: Number(row.level) || 100, studyMode: row.studyMode || 'regular' });
      if (await queryOne('SELECT id FROM users WHERE email = ?', [d.email])) throw new Error('Email already registered');
      const r = await transaction((q) => insertStudent(q, d));
      await welcomeMail(d.email, d.fullName, r.token, `Your student ID is ${r.studentNo}. `);
      report.created++;
    } catch (e) {
      report.errors.push({ row: i + 1, message: e.details ? Object.values(e.details).join('; ') : e.message });
    }
  }
  await audit(req, 'student.import', 'student', null, { created: report.created, failed: report.errors.length });
  ok(res, report);
}));

students.patch('/:id', requirePermission('students.manage'), wrap(async (req, res) => {
  const d = parse(z.object({
    programmeId: z.number().int().positive().optional(), level: z.number().int().min(100).max(800).optional(), studyMode: z.enum(['regular', 'weekend', 'evening', 'online']).optional(),
    academicStatus: z.enum(['active', 'deferred', 'graduated', 'withdrawn']).optional(), registrationStatus: z.enum(['registered', 'not_registered']).optional(),
    accountStatus: z.enum(['active', 'suspended']).optional(), sessionId: z.number().int().positive().optional(),
  }), req.body);
  const s = await queryOne('SELECT id, user_id FROM students WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!s) throw new AppError(404, 'Student not found.');
  const map = { programmeId: 'programme_id', level: 'level', studyMode: 'study_mode', academicStatus: 'academic_status', registrationStatus: 'registration_status', sessionId: 'session_id' };
  const sets = []; const params = [];
  for (const [k, col] of Object.entries(map)) if (d[k] !== undefined) { sets.push(`${col} = ?`); params.push(d[k]); }
  await transaction(async (q) => {
    if (sets.length) await q(`UPDATE students SET ${sets.join(', ')} WHERE id = ?`, [...params, s.id]);
    if (d.accountStatus) await q('UPDATE users SET status = ? WHERE id = ?', [d.accountStatus, s.user_id]);
  });
  await audit(req, 'student.update', 'student', s.id, d);
  ok(res, { message: 'Student updated.' });
}));

students.delete('/:id', requirePermission('students.manage'), wrap(async (req, res) => {
  const s = await queryOne('SELECT id, user_id FROM students WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!s) throw new AppError(404, 'Student not found.');
  await transaction(async (q) => { await q('UPDATE students SET deleted_at = NOW() WHERE id = ?', [s.id]); await q("UPDATE users SET status = 'archived' WHERE id = ?", [s.user_id]); });
  await audit(req, 'student.archive', 'student', s.id);
  ok(res, { message: 'Student record archived.' });
}));
router.use('/students', students);

// ═════════ Staff & lecturers ═════════
const staff = Router();
staff.use(requireAuth, requirePermission('staff.manage'));

staff.get('/', wrap(async (_req, res) => {
  const rows = await query(
    `SELECT u.id AS user_id, u.full_name, u.email, u.phone, u.status, GROUP_CONCAT(DISTINCT r.slug) AS roles,
            l.id AS lecturer_id, l.staff_no, l.qualifications AS l_quals, l.department_id AS l_dept, sp.id AS profile_id, sp.job_title, sp.show_on_leadership, sp.leadership_bio, sp.sort_order, sp.photo_path, sp.qualifications AS sp_quals, sp.department_id AS sp_dept
       FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
       LEFT JOIN lecturers l ON l.user_id = u.id AND l.deleted_at IS NULL LEFT JOIN staff_profiles sp ON sp.user_id = u.id AND sp.deleted_at IS NULL
      WHERE u.deleted_at IS NULL AND r.slug NOT IN ('student','prospective_student') GROUP BY u.id, l.id, sp.id ORDER BY u.full_name`,
  );
  ok(res, rows.map((r) => ({ ...r, roles: r.roles.split(','), qualifications: r.l_quals || r.sp_quals, department_id: r.l_dept || r.sp_dept, photo: r.photo_path ? `/uploads/public/${r.photo_path}` : null })));
}));

staff.patch('/:userId', wrap(async (req, res) => {
  const d = parse(z.object({
    jobTitle: z.string().trim().max(120).optional(), qualifications: z.string().trim().max(255).optional(), departmentId: z.number().int().positive().nullable().optional(),
    showOnLeadership: z.boolean().optional(), leadershipBio: z.string().trim().max(3000).optional(), sortOrder: z.number().int().optional(), photoPath: z.string().regex(/^[\w.-]+$/).optional(),
  }), req.body);
  const uid = Number(req.params.userId);
  if (!(await queryOne('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL', [uid]))) throw new AppError(404, 'User not found.');
  await transaction(async (q) => {
    if (!(await q('SELECT id FROM staff_profiles WHERE user_id = ?', [uid])).length) await q('INSERT INTO staff_profiles (user_id) VALUES (?)', [uid]);
    const map = { jobTitle: 'job_title', qualifications: 'qualifications', departmentId: 'department_id', leadershipBio: 'leadership_bio', sortOrder: 'sort_order', photoPath: 'photo_path' };
    const sets = []; const params = [];
    for (const [k, col] of Object.entries(map)) if (d[k] !== undefined) { sets.push(`${col} = ?`); params.push(d[k]); }
    if (d.showOnLeadership !== undefined) { sets.push('show_on_leadership = ?'); params.push(d.showOnLeadership ? 1 : 0); }
    if (sets.length) await q(`UPDATE staff_profiles SET ${sets.join(', ')} WHERE user_id = ?`, [...params, uid]);
    if (d.qualifications !== undefined || d.departmentId !== undefined) {
      await q('UPDATE lecturers SET qualifications = COALESCE(?, qualifications), department_id = COALESCE(?, department_id) WHERE user_id = ?', [d.qualifications ?? null, d.departmentId ?? null, uid]);
    }
  });
  await audit(req, 'staff.update', 'user', uid);
  ok(res, { message: 'Staff profile saved.' });
}));
router.use('/staff', staff);

export default router;
