import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import {
  hashPassword, verifyPassword, DUMMY_HASH, sha256, randomToken, signSession, passwordProblems,
  COOKIE_NAME, cookieOptions,
} from '../lib/security.js';
import { SELF_REGISTER_ROLES } from '../lib/rbac.js';
import { config } from '../lib/config.js';
import { sendMail } from '../services/mail.js';
import { audit } from '../services/audit.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isProd ? 20 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: { message: 'Too many attempts. Please wait a few minutes and try again.' } },
});

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

const passwordField = z.string().superRefine((val, ctx) => {
  const problems = passwordProblems(val);
  if (problems.length) ctx.addIssue({ code: 'custom', message: `Password needs ${problems.join(', ')}.` });
});

const registerSchema = z
  .object({
    fullName: z.string().trim().min(3, 'Enter your full name').max(160),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(190),
    phone: z.string().trim().min(7, 'Enter a valid phone number').max(40),
    password: passwordField,
    confirmPassword: z.string(),
    userType: z.enum(['prospective_student', 'student']),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms to continue' }) }),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

async function issueVerification(userId, email, fullName) {
  const token = randomToken();
  await query('UPDATE users SET verification_token_hash = ? WHERE id = ?', [sha256(token), userId]);
  const url = `${config.clientUrl}/verify-email?token=${token}`;
  await sendMail({
    to: email,
    subject: 'Verify your NEW LIFE COLLEGE account',
    heading: `Welcome, ${fullName.split(' ')[0]}`,
    paragraphs: ['Please confirm your email address to activate your NEW LIFE COLLEGE account.'],
    button: { label: 'Verify email', url },
  });
  return url;
}

router.post('/register', authLimiter, wrap(async (req, res) => {
  const data = parse(registerSchema, req.body);
  // Privileged roles can never be chosen here — enforced server-side, not only in the form.
  if (!SELF_REGISTER_ROLES.includes(data.userType)) throw new AppError(403, 'Invalid account type.');

  const existing = await queryOne('SELECT id FROM users WHERE email = ?', [data.email]);
  if (existing) throw new AppError(409, 'An account with this email already exists. Try signing in instead.', { email: 'Email already registered' });

  const hash = await hashPassword(data.password);
  const userId = await transaction(async (q) => {
    const r = await q(
      "INSERT INTO users (full_name, email, phone, password_hash, status) VALUES (?,?,?,?, 'active')",
      [data.fullName, data.email, data.phone, hash],
    );
    // Enrolled students are created by the registrar (they receive a student ID). Anyone registering
    // publicly — even choosing "student" — starts as a prospective student and is upgraded on enrolment.
    const [role] = await q("SELECT id FROM roles WHERE slug = 'prospective_student'");
    await q('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)', [r.insertId, role.id]);
    return r.insertId;
  });

  const devVerifyUrl = await issueVerification(userId, data.email, data.fullName);
  await audit({ ip: req.ip, user: { id: userId } }, 'auth.register', 'user', userId);
  ok(res, {
    message: 'Account created. Check your email to verify your address.',
    ...(config.isProd ? {} : { devVerifyUrl }),
  }, 201);
}));

router.post('/verify-email', authLimiter, wrap(async (req, res) => {
  const { token } = parse(z.object({ token: z.string().min(10) }), req.body);
  const user = await queryOne('SELECT id FROM users WHERE verification_token_hash = ?', [sha256(token)]);
  if (!user) throw new AppError(400, 'This verification link is invalid or has already been used.');
  await query('UPDATE users SET email_verified_at = NOW(), verification_token_hash = NULL WHERE id = ?', [user.id]);
  ok(res, { message: 'Email verified. You can now sign in.' });
}));

router.post('/resend-verification', requireAuth, authLimiter, wrap(async (req, res) => {
  if (req.user.email_verified_at) return ok(res, { message: 'Your email is already verified.' });
  await issueVerification(req.user.id, req.user.email, req.user.full_name);
  ok(res, { message: 'Verification email sent.' });
}));

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or student ID'),
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean().optional(),
});

router.post('/login', authLimiter, wrap(async (req, res) => {
  const { identifier, password, remember } = parse(loginSchema, req.body);
  const generic = new AppError(401, 'Incorrect email/student ID or password.');

  const user = identifier.includes('@')
    ? await queryOne('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', [identifier.toLowerCase()])
    : await queryOne(
        'SELECT u.* FROM users u JOIN students s ON s.user_id = u.id WHERE s.student_no = ? AND u.deleted_at IS NULL',
        [identifier.toUpperCase()],
      );
  if (!user) {
    await verifyPassword(DUMMY_HASH, password); // equalise timing so unknown accounts are not detectable
    throw generic;
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new AppError(423, 'Too many failed attempts. This account is temporarily locked — try again in a few minutes.');
  }

  const valid = await verifyPassword(user.password_hash, password);
  if (!valid) {
    const failed = user.failed_logins + 1;
    if (failed >= MAX_FAILED) {
      await query('UPDATE users SET failed_logins = 0, locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id = ?', [LOCK_MINUTES, user.id]);
      await audit({ ip: req.ip, user: { id: user.id } }, 'auth.lockout', 'user', user.id);
    } else {
      await query('UPDATE users SET failed_logins = ? WHERE id = ?', [failed, user.id]);
    }
    throw generic;
  }

  if (user.status === 'suspended') throw new AppError(403, 'This account has been suspended. Please contact the college.');
  if (user.status === 'archived') throw generic;

  await query('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?', [user.id]);
  const token = await signSession({ uid: user.id }, !!remember);
  res.cookie(COOKIE_NAME, token, cookieOptions(!!remember));
  await audit({ ip: req.ip, user: { id: user.id } }, 'auth.login', 'user', user.id);

  const roles = (await query('SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?', [user.id])).map((r) => r.slug);
  ok(res, { roles });
}));

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  ok(res, { message: 'Signed out.' });
});

router.get('/me', wrap(async (req, res) => {
  if (!req.user) return ok(res, null);
  const u = req.user;
  const student = await queryOne(
    `SELECT s.id, s.student_no, s.level, s.registration_status, p.title AS programme
       FROM students s LEFT JOIN programmes p ON p.id = s.programme_id WHERE s.user_id = ? AND s.deleted_at IS NULL`,
    [u.id],
  );
  const unread = await queryOne('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', [u.id]);
  ok(res, {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    phone: u.phone,
    avatar: u.avatar_path ? `/uploads/public/${u.avatar_path}` : null,
    emailVerified: !!u.email_verified_at,
    roles: u.roles,
    permissions: u.permissions,
    student,
    unreadNotifications: unread.n,
  });
}));

// Same response whether or not the email exists, to prevent account enumeration.
router.post('/forgot-password', authLimiter, wrap(async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email() }), req.body);
  const user = await queryOne('SELECT id, full_name FROM users WHERE email = ? AND deleted_at IS NULL', [email]);
  let devResetUrl;
  if (user) {
    const token = randomToken();
    await query('UPDATE users SET reset_token_hash = ?, reset_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE id = ?', [sha256(token), user.id]);
    devResetUrl = `${config.clientUrl}/reset-password?token=${token}`;
    await sendMail({
      to: email,
      subject: 'Reset your NEW LIFE COLLEGE password',
      heading: 'Password reset',
      paragraphs: ['We received a request to reset your password. This link expires in one hour. If you did not ask for this, you can ignore this email.'],
      button: { label: 'Choose a new password', url: devResetUrl },
    });
  }
  ok(res, {
    message: 'If an account exists for that email, a reset link has been sent.',
    ...(!config.isProd && devResetUrl ? { devResetUrl } : {}),
  });
}));

router.post('/reset-password', authLimiter, wrap(async (req, res) => {
  const { token, password } = parse(z.object({ token: z.string().min(10), password: passwordField }), req.body);
  const user = await queryOne('SELECT id FROM users WHERE reset_token_hash = ? AND reset_expires_at > NOW()', [sha256(token)]);
  if (!user) throw new AppError(400, 'This reset link is invalid or has expired.');
  const hash = await hashPassword(password);
  await query(
    'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL, failed_logins = 0, locked_until = NULL WHERE id = ?',
    [hash, user.id],
  );
  await audit({ ip: req.ip, user: { id: user.id } }, 'auth.password_reset', 'user', user.id);
  ok(res, { message: 'Password updated. You can now sign in.' });
}));

router.post('/change-password', requireAuth, wrap(async (req, res) => {
  const { current, password } = parse(z.object({ current: z.string().min(1), password: passwordField }), req.body);
  const row = await queryOne('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await verifyPassword(row.password_hash, current))) throw new AppError(400, 'Your current password is incorrect.', { current: 'Incorrect password' });
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(password), req.user.id]);
  await audit(req, 'auth.password_change', 'user', req.user.id);
  ok(res, { message: 'Password changed.' });
}));

export default router;
