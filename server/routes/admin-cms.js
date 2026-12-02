import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../lib/db.js';
import { ok, parse, wrap, AppError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { makeCrud } from '../lib/crud.js';
import { SETTING_DEFS } from '../lib/settings.js';
import { uploader, processImage, removeFile } from '../services/upload.js';
import { audit } from '../services/audit.js';
import { notifyMany } from '../services/notify.js';

const router = Router();

// ───────── Generic public-asset upload (images, hero video) ─────────
router.post('/upload', requireAuth, requirePermission('cms.manage', 'settings.manage', 'programmes.manage'), (req, res, next) => {
  const kind = req.query.kind === 'media' ? 'media' : req.query.kind === 'brochure' ? 'document' : 'image';
  uploader(kind, 'public').single('file')(req, res, (e) => (e ? next(e) : next()));
}, wrap(async (req, res) => {
  if (!req.file) throw new AppError(422, 'Choose a file to upload.');
  let name = req.file.filename;
  let thumb = null;
  if (req.file.mimetype.startsWith('image/')) {
    const done = await processImage(req.file, { width: req.query.kind === 'logo' ? 800 : 1920 });
    name = done.file; thumb = done.thumb;
  }
  await audit(req, 'upload', 'file', name);
  ok(res, { path: name, thumb, url: `/uploads/public/${name}`, kind: req.file.mimetype.startsWith('video/') ? 'video' : req.file.mimetype === 'application/pdf' ? 'pdf' : 'image' }, 201);
}));

// ───────── Settings ─────────
router.get('/settings', requireAuth, requirePermission('settings.manage', 'cms.manage'), wrap(async (req, res) => {
  const rows = await query('SELECT setting_key, setting_value FROM system_settings');
  const stored = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  const items = Object.entries(SETTING_DEFS)
    .filter(([, d]) => req.user.permissions.includes(d.perm))
    .map(([key, d]) => ({ key, group: d.group, label: d.label, type: d.type || 'text', placeholder: !!d.placeholder, value: stored[key] ?? d.value }));
  ok(res, items);
}));

router.put('/settings', requireAuth, wrap(async (req, res) => {
  const body = parse(z.object({ values: z.record(z.string(), z.string().max(2000)) }), req.body).values;
  const changed = [];
  for (const [key, value] of Object.entries(body)) {
    const def = SETTING_DEFS[key];
    if (!def) throw new AppError(422, `Unknown setting: ${key}`);
    if (!req.user.permissions.includes(def.perm)) throw new AppError(403, `You cannot change "${def.label}".`);
    if (def.type === 'color' && !/^#[0-9a-fA-F]{6}$/.test(value)) throw new AppError(422, `${def.label} must be a hex colour like #123B75.`);
    await query('INSERT INTO system_settings (setting_key, setting_value, is_public) VALUES (?,?,?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [key, value, def.public ? 1 : 0]);
    changed.push(key);
  }
  await audit(req, 'settings.update', 'settings', null, { keys: changed });
  ok(res, { message: 'Settings saved.' });
}));

// ───────── Page content (about pages, welcome text, admissions info, FAQs, etc.) ─────────
router.get('/pages', requireAuth, requirePermission('cms.manage'), wrap(async (_req, res) => ok(res, await query('SELECT page_key, title, is_placeholder, updated_at FROM page_content ORDER BY page_key'))));
router.get('/pages/:key', requireAuth, requirePermission('cms.manage'), wrap(async (req, res) => {
  const row = await queryOne('SELECT page_key, title, content, is_placeholder FROM page_content WHERE page_key = ?', [req.params.key]);
  ok(res, row || { page_key: req.params.key, title: '', content: {}, is_placeholder: 1 });
}));
router.put('/pages/:key', requireAuth, requirePermission('cms.manage'), wrap(async (req, res) => {
  if (!/^[a-z_]{2,60}$/.test(req.params.key)) throw new AppError(400, 'Invalid page key.');
  const d = parse(z.object({ title: z.string().trim().max(190).optional().default(''), content: z.record(z.string(), z.any()), isPlaceholder: z.boolean().optional().default(false) }), req.body);
  await query('INSERT INTO page_content (page_key, title, content, is_placeholder) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE title = VALUES(title), content = VALUES(content), is_placeholder = VALUES(is_placeholder)', [req.params.key, d.title, JSON.stringify(d.content), d.isPlaceholder ? 1 : 0]);
  await audit(req, 'page.update', 'page', req.params.key);
  ok(res, { message: 'Page saved.' });
}));

// ───────── Gallery / media centre ─────────
const gallery = Router();
gallery.use(requireAuth, requirePermission('cms.manage'));

gallery.get('/', wrap(async (req, res) => {
  const rows = await query(
    `SELECT g.id, g.kind, g.file_path, g.thumb_path, g.caption, g.description, g.is_featured, g.is_placeholder, g.sort_order, g.category_id, c.name AS category
       FROM gallery_images g LEFT JOIN gallery_categories c ON c.id = g.category_id WHERE g.deleted_at IS NULL ORDER BY g.sort_order, g.id DESC`,
  );
  ok(res, rows.map((g) => ({ ...g, url: `/uploads/public/${g.file_path}`, thumb: `/uploads/public/${g.thumb_path || g.file_path}` })));
}));

gallery.post('/', (req, res, next) => uploader('media', 'public').array('files', 12)(req, res, (e) => (e ? next(e) : next())), wrap(async (req, res) => {
  if (!req.files?.length) throw new AppError(422, 'Choose at least one photo or video.');
  const categoryId = req.body.categoryId ? Number(req.body.categoryId) : null;
  const caption = String(req.body.caption || '').slice(0, 255);
  const out = [];
  for (const f of req.files) {
    const isVideo = f.mimetype.startsWith('video/');
    let file = f.filename;
    let thumb = null;
    if (!isVideo) ({ file, thumb } = await processImage(f));
    const r = await query('INSERT INTO gallery_images (category_id, kind, file_path, thumb_path, caption, is_placeholder) VALUES (?,?,?,?,?,0)', [categoryId, isVideo ? 'video' : 'image', file, thumb, caption || null]);
    out.push(r.insertId);
  }
  await audit(req, 'gallery.upload', 'gallery', null, { count: out.length });
  ok(res, { ids: out }, 201);
}));

gallery.post('/:id/replace', (req, res, next) => uploader('image', 'public').single('file')(req, res, (e) => (e ? next(e) : next())), wrap(async (req, res) => {
  const g = await queryOne('SELECT id, file_path, thumb_path, kind FROM gallery_images WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!g) { if (req.file) removeFile('public', req.file.filename); throw new AppError(404, 'Image not found.'); }
  if (!req.file) throw new AppError(422, 'Choose a replacement image.');
  const { file, thumb } = await processImage(req.file);
  await query("UPDATE gallery_images SET file_path = ?, thumb_path = ?, kind = 'image', is_placeholder = 0 WHERE id = ?", [file, thumb, g.id]);
  removeFile('public', g.file_path); removeFile('public', g.thumb_path);
  ok(res, { message: 'Image replaced.' });
}));

gallery.patch('/reorder', wrap(async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(z.number().int().positive()).min(1).max(500) }), req.body);
  await transaction(async (q) => { for (let i = 0; i < ids.length; i++) await q('UPDATE gallery_images SET sort_order = ? WHERE id = ?', [i, ids[i]]); });
  ok(res, { message: 'Order saved.' });
}));

gallery.patch('/:id', wrap(async (req, res) => {
  const d = parse(z.object({ caption: z.string().trim().max(255).optional(), description: z.string().trim().max(2000).optional(), categoryId: z.number().int().positive().nullable().optional(), isFeatured: z.boolean().optional() }), req.body);
  const sets = []; const params = [];
  if (d.caption !== undefined) { sets.push('caption = ?'); params.push(d.caption); }
  if (d.description !== undefined) { sets.push('description = ?'); params.push(d.description); }
  if (d.categoryId !== undefined) { sets.push('category_id = ?'); params.push(d.categoryId); }
  if (d.isFeatured !== undefined) { sets.push('is_featured = ?'); params.push(d.isFeatured ? 1 : 0); }
  if (!sets.length) throw new AppError(422, 'Nothing to update.');
  await query(`UPDATE gallery_images SET ${sets.join(', ')} WHERE id = ? AND deleted_at IS NULL`, [...params, req.params.id]);
  ok(res, { message: 'Saved.' });
}));

gallery.delete('/:id', wrap(async (req, res) => {
  const r = await query('UPDATE gallery_images SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
  if (!r.affectedRows) throw new AppError(404, 'Image not found.');
  await audit(req, 'gallery.delete', 'gallery', req.params.id);
  ok(res, { message: 'Removed.' });
}));
router.use('/gallery', gallery);

// ───────── CRUD resources ─────────
router.use('/gallery-categories', makeCrud({ table: 'gallery_categories', perm: 'cms.manage', soft: false, orderBy: 't.sort_order, t.name', search: ['name'], slugFrom: 'name', fields: [
  { name: 'name', type: 'string', required: true, max: 120 }, { name: 'sort_order', type: 'int' } ] }));

router.use('/news', makeCrud({ table: 'news_articles', perm: 'cms.manage', slugFrom: 'title', search: ['title', 'excerpt'], orderBy: 't.created_at DESC', select: 't.id, t.slug, t.title, t.excerpt, t.body, t.category, t.image_path, t.is_featured, t.status, t.publish_at, t.created_at', fields: [
  { name: 'title', type: 'string', required: true, max: 220 }, { name: 'excerpt', type: 'string', max: 400 }, { name: 'body', type: 'text', required: true },
  { name: 'category', type: 'string', required: true, max: 60 }, { name: 'image_path', type: 'file' }, { name: 'is_featured', type: 'bool' },
  { name: 'status', type: 'enum', values: ['draft', 'scheduled', 'published', 'archived'], required: true }, { name: 'publish_at', type: 'datetime' } ] }));

router.use('/events', makeCrud({ table: 'events', perm: 'cms.manage', slugFrom: 'title', search: ['title', 'location'], orderBy: 't.starts_at DESC', fields: [
  { name: 'title', type: 'string', required: true, max: 190 }, { name: 'category', type: 'enum', values: ['event', 'exam', 'academic_calendar'], required: true }, { name: 'description', type: 'text' },
  { name: 'location', type: 'string', max: 190 }, { name: 'starts_at', type: 'datetime', required: true }, { name: 'ends_at', type: 'datetime' },
  { name: 'image_path', type: 'file' }, { name: 'registration_url', type: 'url' }, { name: 'status', type: 'enum', values: ['draft', 'published', 'archived'], required: true } ] }));

router.use('/testimonials', makeCrud({ table: 'testimonials', perm: 'cms.manage', search: ['name', 'quote'], fields: [
  { name: 'name', type: 'string', required: true, max: 160 }, { name: 'programme', type: 'string', max: 160 }, { name: 'quote', type: 'text', required: true, max: 1200 },
  { name: 'graduation_year', type: 'int', min: 1980, max: 2100 }, { name: 'photo_path', type: 'file' }, { name: 'is_sample', type: 'bool' }, { name: 'is_approved', type: 'bool' } ] }));

router.use('/announcements', makeCrud({ table: 'announcements', perm: 'cms.manage', search: ['title', 'body'], orderBy: 't.created_at DESC', fields: [
  { name: 'title', type: 'string', required: true, max: 190 }, { name: 'body', type: 'text', required: true, max: 5000 },
  { name: 'audience', type: 'enum', values: ['public', 'students', 'lecturers', 'staff'], required: true }, { name: 'published_at', type: 'datetime' } ],
  afterWrite: async ({ data, created }) => {
    if (!created || !data.published_at || new Date(data.published_at) > new Date()) return;
    const roles = { students: ['student'], lecturers: ['lecturer'], staff: ['administrator', 'super_admin', 'registrar', 'admissions_officer', 'finance_officer'] }[data.audience];
    if (!roles) return;
    const users = await query('SELECT DISTINCT ur.user_id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.slug IN (?)', [roles]);
    await notifyMany(users.map((u) => u.user_id), { type: 'announcement', title: data.title, body: String(data.body).slice(0, 200) });
  } }));

router.get('/subscribers', requireAuth, requirePermission('cms.manage'), wrap(async (_req, res) => ok(res, await query('SELECT id, email, status, created_at FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 1000'))));

export default router;
