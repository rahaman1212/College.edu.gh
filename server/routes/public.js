import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { query, queryOne } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { config } from '../lib/config.js';

const router = Router();

const formLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: config.isProd ? 15 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: { message: 'Too many submissions. Please try again shortly.' } },
});

// News is visible once published, or once its scheduled time has passed.
export const NEWS_VISIBLE = "deleted_at IS NULL AND (status = 'published' OR (status = 'scheduled' AND publish_at <= NOW()))";

const img = (p) => (p ? `/uploads/public/${p}` : null);
const mapProgramme = (p) => ({ ...p, image: img(p.image_path), brochure: p.brochure_path ? `/uploads/public/${p.brochure_path}` : null });
const mapNews = (n) => ({ ...n, image: img(n.image_path) });

export async function publicSettings() {
  const rows = await query('SELECT setting_key, setting_value FROM system_settings WHERE is_public = 1');
  return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
}

router.get('/settings', wrap(async (_req, res) => ok(res, await publicSettings())));

router.get('/home', wrap(async (_req, res) => {
  const [settings, programmes, news, testimonials, gallery, events, pages] = await Promise.all([
    publicSettings(),
    query("SELECT id, slug, title, icon, summary, duration, image_path, applications_open FROM programmes WHERE status = 'published' AND deleted_at IS NULL ORDER BY sort_order, title LIMIT 8"),
    query(`SELECT id, slug, title, excerpt, category, image_path, publish_at, created_at FROM news_articles WHERE ${NEWS_VISIBLE} ORDER BY is_featured DESC, COALESCE(publish_at, created_at) DESC LIMIT 4`),
    query('SELECT id, name, programme, quote, graduation_year, photo_path, is_sample FROM testimonials WHERE is_approved = 1 AND deleted_at IS NULL ORDER BY id DESC LIMIT 8'),
    query('SELECT id, file_path, thumb_path, caption, kind, is_placeholder FROM gallery_images WHERE deleted_at IS NULL AND is_featured = 1 ORDER BY sort_order, id DESC LIMIT 8'),
    query("SELECT id, slug, title, starts_at, location FROM events WHERE status = 'published' AND deleted_at IS NULL AND starts_at >= NOW() ORDER BY starts_at LIMIT 3"),
    query("SELECT page_key, content, is_placeholder FROM page_content WHERE page_key IN ('welcome','why_choose','admissions_banner')"),
  ]);
  ok(res, {
    settings,
    programmes: programmes.map(mapProgramme),
    news: news.map(mapNews),
    testimonials: testimonials.map((t) => ({ ...t, photo: img(t.photo_path) })),
    gallery: gallery.map((g) => ({ ...g, url: img(g.file_path), thumb: img(g.thumb_path || g.file_path) })),
    events,
    pages: Object.fromEntries(pages.map((p) => [p.page_key, { ...p.content, is_placeholder: !!p.is_placeholder }])),
  });
}));

router.get('/pages/:key', wrap(async (req, res) => {
  const row = await queryOne('SELECT page_key, title, content, is_placeholder FROM page_content WHERE page_key = ?', [req.params.key]);
  if (!row) throw new AppError(404, 'Page not found.');
  ok(res, { ...row, is_placeholder: !!row.is_placeholder });
}));

router.get('/leadership', wrap(async (_req, res) => {
  const rows = await query(
    `SELECT sp.id, u.full_name, sp.job_title, sp.qualifications, sp.leadership_bio, sp.photo_path
       FROM staff_profiles sp JOIN users u ON u.id = sp.user_id
      WHERE sp.show_on_leadership = 1 AND sp.deleted_at IS NULL AND u.deleted_at IS NULL ORDER BY sp.sort_order, sp.id`,
  );
  ok(res, rows.map((r) => ({ ...r, photo: img(r.photo_path) })));
}));

router.get('/programmes', wrap(async (_req, res) => {
  const rows = await query("SELECT id, slug, title, icon, summary, duration, image_path, applications_open FROM programmes WHERE status = 'published' AND deleted_at IS NULL ORDER BY sort_order, title");
  ok(res, rows.map(mapProgramme));
}));

router.get('/programmes/:slug', wrap(async (req, res) => {
  const p = await queryOne("SELECT * FROM programmes WHERE slug = ? AND status = 'published' AND deleted_at IS NULL", [req.params.slug]);
  if (!p) throw new AppError(404, 'Programme not found.');
  const courses = await query('SELECT code, title, credit_hours, level, semester_no FROM courses WHERE programme_id = ? AND deleted_at IS NULL ORDER BY level, semester_no, code', [p.id]);
  const fees = await query('SELECT name, amount, currency, level, semester_no, is_demo FROM fee_structures WHERE programme_id = ? AND deleted_at IS NULL ORDER BY level, semester_no', [p.id]);
  ok(res, { ...mapProgramme(p), courses, fees });
}));

router.get('/news', wrap(async (req, res) => {
  const { search = '', category = '', page = '1' } = req.query;
  const pageNo = Math.max(1, Number(page) || 1);
  const size = 9;
  const where = [NEWS_VISIBLE];
  const params = [];
  if (category) { where.push('category = ?'); params.push(String(category)); }
  if (search) { where.push('(title LIKE ? OR excerpt LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  const rows = await query(
    `SELECT id, slug, title, excerpt, category, image_path, is_featured, COALESCE(publish_at, created_at) AS published FROM news_articles
      WHERE ${where.join(' AND ')} ORDER BY is_featured DESC, published DESC LIMIT ? OFFSET ?`,
    [...params, size, (pageNo - 1) * size],
  );
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM news_articles WHERE ${where.join(' AND ')}`, params)).n;
  const cats = await query(`SELECT DISTINCT category FROM news_articles WHERE ${NEWS_VISIBLE} ORDER BY category`);
  ok(res, { items: rows.map(mapNews), total, pages: Math.ceil(total / size), categories: cats.map((c) => c.category) });
}));

router.get('/news/:slug', wrap(async (req, res) => {
  const a = await queryOne(`SELECT * FROM news_articles WHERE slug = ? AND ${NEWS_VISIBLE}`, [req.params.slug]);
  if (!a) throw new AppError(404, 'Article not found.');
  ok(res, mapNews(a));
}));

router.get('/events', wrap(async (req, res) => {
  const rows = await query(
    `SELECT id, slug, title, description, location, starts_at, ends_at, image_path, registration_url FROM events
      WHERE status = 'published' AND deleted_at IS NULL ORDER BY starts_at`,
  );
  ok(res, rows.map((e) => ({ ...e, image: img(e.image_path) })));
}));

router.get('/announcements', wrap(async (_req, res) => {
  const rows = await query("SELECT id, title, body, published_at FROM announcements WHERE audience = 'public' AND deleted_at IS NULL AND published_at <= NOW() ORDER BY published_at DESC LIMIT 30");
  ok(res, rows);
}));

router.get('/gallery', wrap(async (req, res) => {
  const { category = '', search = '' } = req.query;
  const where = ['g.deleted_at IS NULL'];
  const params = [];
  if (category) { where.push('c.slug = ?'); params.push(String(category)); }
  if (search) { where.push('(g.caption LIKE ? OR g.description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  const rows = await query(
    `SELECT g.id, g.kind, g.file_path, g.thumb_path, g.caption, g.description, g.is_featured, g.is_placeholder, c.slug AS category, c.name AS category_name
       FROM gallery_images g LEFT JOIN gallery_categories c ON c.id = g.category_id
      WHERE ${where.join(' AND ')} ORDER BY g.sort_order, g.id DESC LIMIT 200`,
    params,
  );
  const cats = await query('SELECT slug, name FROM gallery_categories ORDER BY sort_order, name');
  ok(res, { items: rows.map((g) => ({ ...g, url: img(g.file_path), thumb: img(g.thumb_path || g.file_path) })), categories: cats });
}));

router.get('/testimonials', wrap(async (_req, res) => {
  const rows = await query('SELECT id, name, programme, quote, graduation_year, photo_path, is_sample FROM testimonials WHERE is_approved = 1 AND deleted_at IS NULL ORDER BY id DESC');
  ok(res, rows.map((t) => ({ ...t, photo: img(t.photo_path) })));
}));

// ───────── Newsletter ─────────
router.post('/newsletter/subscribe', formLimiter, wrap(async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address').max(190) }), req.body);
  const existing = await queryOne('SELECT id, status FROM newsletter_subscribers WHERE email = ?', [email]);
  if (existing?.status === 'subscribed') return ok(res, { message: 'You are already subscribed — thank you!', duplicate: true });
  if (existing) {
    await query("UPDATE newsletter_subscribers SET status = 'subscribed', unsubscribed_at = NULL WHERE id = ?", [existing.id]);
    return ok(res, { message: 'Welcome back! You are subscribed again.' });
  }
  await query('INSERT INTO newsletter_subscribers (email, unsubscribe_token) VALUES (?, ?)', [email, nanoid(32)]);
  ok(res, { message: 'Thank you for subscribing to NEW LIFE COLLEGE updates.' }, 201);
}));

router.post('/newsletter/unsubscribe', formLimiter, wrap(async (req, res) => {
  const { token } = parse(z.object({ token: z.string().length(32) }), req.body);
  const result = await query("UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = NOW() WHERE unsubscribe_token = ?", [token]);
  if (!result.affectedRows) throw new AppError(404, 'This unsubscribe link is not valid.');
  ok(res, { message: 'You have been unsubscribed.' });
}));

// ───────── Contact form / public support ticket ─────────
const contactSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(160),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(190),
  subject: z.string().trim().min(3, 'Add a subject').max(190),
  message: z.string().trim().min(10, 'Please write a little more detail').max(4000),
  category: z.enum(['general', 'academic', 'finance', 'technical', 'complaint', 'advising', 'document']).default('general'),
});

router.post('/contact', formLimiter, wrap(async (req, res) => {
  const d = parse(contactSchema, req.body);
  const ticketNo = `NLC-T-${nanoid(8).toUpperCase().replace(/[-_]/g, 'X')}`;
  await query(
    'INSERT INTO support_tickets (ticket_no, user_id, name, email, category, subject, body) VALUES (?,?,?,?,?,?,?)',
    [ticketNo, req.user?.id ?? null, d.name, d.email, d.category, d.subject, d.message],
  );
  ok(res, { ticketNo, message: `Thank you — your message was received. Reference: ${ticketNo}` }, 201);
}));

// ───────── Global search (results are filtered by what the current user may see) ─────────
router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return ok(res, { query: q, results: [] });
  const like = `%${q}%`;
  const results = [];

  const [programmes, news, events, gallery, pages] = await Promise.all([
    query("SELECT slug, title, summary FROM programmes WHERE status = 'published' AND deleted_at IS NULL AND (title LIKE ? OR summary LIKE ? OR overview LIKE ?) LIMIT 6", [like, like, like]),
    query(`SELECT slug, title, excerpt FROM news_articles WHERE ${NEWS_VISIBLE} AND (title LIKE ? OR excerpt LIKE ? OR body LIKE ?) LIMIT 6`, [like, like, like]),
    query("SELECT slug, title, location FROM events WHERE status = 'published' AND deleted_at IS NULL AND (title LIKE ? OR description LIKE ?) LIMIT 5", [like, like]),
    query('SELECT id, caption FROM gallery_images WHERE deleted_at IS NULL AND (caption LIKE ? OR description LIKE ?) LIMIT 5', [like, like]),
    query('SELECT page_key, title FROM page_content WHERE title LIKE ? LIMIT 5', [like]),
  ]);
  programmes.forEach((p) => results.push({ type: 'Programme', title: p.title, snippet: p.summary, href: `/academics/${p.slug}` }));
  news.forEach((n) => results.push({ type: 'News', title: n.title, snippet: n.excerpt, href: `/news/${n.slug}` }));
  events.forEach((e) => results.push({ type: 'Event', title: e.title, snippet: e.location, href: '/events' }));
  gallery.forEach((g) => results.push({ type: 'Gallery', title: g.caption || 'Gallery image', snippet: null, href: '/gallery' }));
  pages.forEach((p) => results.push({ type: 'Page', title: p.title, snippet: null, href: `/about/${p.page_key}` }));

  if (req.user) {
    const u = req.user;
    const isStaff = u.permissions.length > 0;
    const isStudent = u.roles.includes('student');
    if (isStaff || u.roles.includes('lecturer')) {
      const courses = await query('SELECT id, code, title FROM courses WHERE deleted_at IS NULL AND (title LIKE ? OR code LIKE ?) LIMIT 6', [like, like]);
      courses.forEach((c) => results.push({ type: 'Course', title: `${c.code} — ${c.title}`, snippet: null, href: isStaff ? '/admin/academics' : '/lecturer' }));
    }
    if (isStudent) {
      const own = await query(
        `SELECT DISTINCT c.id, c.code, c.title FROM courses c
           JOIN course_registrations cr ON cr.course_id = c.id JOIN students s ON s.id = cr.student_id
          WHERE s.user_id = ? AND cr.status = 'registered' AND (c.title LIKE ? OR c.code LIKE ?) LIMIT 6`,
        [u.id, like, like],
      );
      own.forEach((c) => results.push({ type: 'Course', title: `${c.code} — ${c.title}`, snippet: null, href: `/student/learning/${c.id}` }));
      const mats = await query(
        `SELECT m.id, m.title, c.id AS course_id FROM learning_materials m JOIN courses c ON c.id = m.course_id
           JOIN course_registrations cr ON cr.course_id = c.id JOIN students s ON s.id = cr.student_id
          WHERE s.user_id = ? AND cr.status = 'registered' AND m.deleted_at IS NULL AND m.title LIKE ? LIMIT 6`,
        [u.id, like],
      );
      mats.forEach((m) => results.push({ type: 'Lecture material', title: m.title, snippet: null, href: `/student/learning/${m.course_id}` }));
      const asg = await query(
        `SELECT a.id, a.title, c.id AS course_id FROM assignments a JOIN courses c ON c.id = a.course_id
           JOIN course_registrations cr ON cr.course_id = c.id JOIN students s ON s.id = cr.student_id
          WHERE s.user_id = ? AND cr.status = 'registered' AND a.deleted_at IS NULL AND a.title LIKE ? LIMIT 6`,
        [u.id, like],
      );
      asg.forEach((a) => results.push({ type: 'Assignment', title: a.title, snippet: null, href: `/student/learning/${a.course_id}` }));
    }
    const anns = await query(
      `SELECT id, title FROM announcements WHERE deleted_at IS NULL AND published_at <= NOW() AND audience IN ('public','students') AND (title LIKE ? OR body LIKE ?) LIMIT 5`,
      [like, like],
    );
    if (isStudent || isStaff) anns.forEach((a) => results.push({ type: 'Announcement', title: a.title, snippet: null, href: '/student/announcements' }));
  }
  ok(res, { query: q, results });
}));

// ───────── Public document verification — returns only non-private facts ─────────
router.get('/verify/:code', wrap(async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 16) throw new AppError(400, 'Verification codes are 16 characters long.');
  const doc = await queryOne('SELECT doc_type, title, issued_at, revoked_at FROM certificates WHERE verification_code = ?', [code]);
  if (!doc) {
    const rec = await queryOne('SELECT r.receipt_no, r.issued_at FROM receipts r WHERE r.verification_code = ?', [code]);
    if (rec) return ok(res, { valid: true, type: 'receipt', title: 'Payment receipt', reference: rec.receipt_no, issued_at: rec.issued_at });
    throw new AppError(404, 'No document matches that verification code.');
  }
  ok(res, { valid: !doc.revoked_at, revoked: !!doc.revoked_at, type: doc.doc_type, title: doc.title, issued_at: doc.issued_at });
}));

export default router;
