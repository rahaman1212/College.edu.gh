import { Router } from 'express';
import { query, queryOne } from './db.js';
import { ok, wrap, AppError } from './http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { audit } from '../services/audit.js';

const SAFE_PATH = /^(thumbs\/)?[\w.-]+$/;

function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 120) || 'item';
}

/** Validate one field value against its spec. Returns the cleaned value or throws a message. */
function clean(spec, value) {
  const empty = value === undefined || value === null || value === '';
  if (empty) {
    if (spec.required) throw 'Required';
    return spec.type === 'bool' ? 0 : null;
  }
  switch (spec.type) {
    case 'string':
    case 'text': {
      const s = String(value).trim();
      if (spec.required && !s) throw 'Required';
      if (s.length > (spec.max ?? (spec.type === 'text' ? 20000 : 255))) throw `Max ${spec.max ?? 255} characters`;
      return s;
    }
    case 'url': {
      const s = String(value).trim();
      try { const u = new URL(s); if (!['http:', 'https:'].includes(u.protocol)) throw 0; } catch { throw 'Enter a valid http(s) URL'; }
      return s.slice(0, 500);
    }
    case 'int': {
      const n = Number(value);
      if (!Number.isInteger(n)) throw 'Must be a whole number';
      if (spec.min != null && n < spec.min) throw `Minimum ${spec.min}`;
      if (spec.max != null && n > spec.max) throw `Maximum ${spec.max}`;
      return n;
    }
    case 'number': {
      const n = Number(value);
      if (!Number.isFinite(n)) throw 'Must be a number';
      if (spec.min != null && n < spec.min) throw `Minimum ${spec.min}`;
      return n;
    }
    case 'bool':
      return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
    case 'date':
    case 'datetime': {
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) throw 'Enter a valid date';
      return spec.type === 'date' ? d.toISOString().slice(0, 10) : d;
    }
    case 'enum':
      if (!spec.values.includes(value)) throw `Must be one of: ${spec.values.join(', ')}`;
      return value;
    case 'file': {
      const s = String(value);
      if (!SAFE_PATH.test(s)) throw 'Invalid file reference';
      return s;
    }
    case 'json': {
      try { return JSON.stringify(typeof value === 'string' ? JSON.parse(value) : value); } catch { throw 'Invalid JSON'; }
    }
    default:
      return value;
  }
}

/**
 * Build a permission-guarded CRUD router for a table from a declarative spec.
 * Only whitelisted `fields` can ever be written, every value is validated, and all SQL is parameterised.
 */
export function makeCrud({ table, perm, fields, search = [], orderBy = 'id DESC', soft = true, slugFrom = null, select = '*', joins = '', alias = 't', listFilters = [], afterWrite = null, audit: auditName = table }) {
  const r = Router();
  r.use(requireAuth, requirePermission(...(Array.isArray(perm) ? perm : [perm])));
  const A = alias;
  const notDeleted = soft ? `${A}.deleted_at IS NULL` : '1=1';

  r.get('/', wrap(async (req, res) => {
    const where = [notDeleted];
    const params = [];
    const q = String(req.query.q || '').trim();
    if (q && search.length) {
      where.push(`(${search.map((c) => `${A}.${c} LIKE ?`).join(' OR ')})`);
      search.forEach(() => params.push(`%${q}%`));
    }
    for (const f of listFilters) {
      if (req.query[f] !== undefined && req.query[f] !== '') { where.push(`${A}.${f} = ?`); params.push(req.query[f]); }
    }
    const size = Math.min(100, Number(req.query.pageSize) || 20);
    const page = Math.max(1, Number(req.query.page) || 1);
    const rows = await query(`SELECT ${select} FROM ${table} ${A} ${joins} WHERE ${where.join(' AND ')} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, size, (page - 1) * size]);
    const total = (await queryOne(`SELECT COUNT(*) AS n FROM ${table} ${A} WHERE ${where.join(' AND ')}`, params)).n;
    ok(res, { items: rows, total, pages: Math.ceil(total / size) });
  }));

  r.get('/:id', wrap(async (req, res) => {
    const row = await queryOne(`SELECT ${select} FROM ${table} ${A} ${joins} WHERE ${A}.id = ? AND ${notDeleted}`, [req.params.id]);
    if (!row) throw new AppError(404, 'Record not found.');
    ok(res, row);
  }));

  function collect(body, partial) {
    const out = {};
    const errors = {};
    for (const f of fields) {
      if (partial && body[f.name] === undefined) continue;
      try { out[f.name] = clean(f, body[f.name]); } catch (msg) { errors[f.name] = String(msg); }
    }
    if (Object.keys(errors).length) throw new AppError(422, 'Please check the highlighted fields.', errors);
    return out;
  }

  r.post('/', wrap(async (req, res) => {
    const data = collect(req.body || {}, false);
    if (slugFrom && !data.slug) {
      let base = slugify(data[slugFrom] || 'item');
      let slug = base;
      for (let i = 2; await queryOne(`SELECT id FROM ${table} WHERE slug = ?`, [slug]); i++) slug = `${base}-${i}`;
      data.slug = slug;
    }
    if (table === 'news_articles' || table === 'announcements') data.author_id = req.user.id;
    const cols = Object.keys(data);
    const result = await query(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((c) => data[c]));
    if (afterWrite) await afterWrite({ id: result.insertId, data, req, created: true });
    await audit(req, `${auditName}.create`, table, result.insertId);
    ok(res, { id: result.insertId }, 201);
  }));

  r.patch('/:id', wrap(async (req, res) => {
    const exists = await queryOne(`SELECT id FROM ${table} WHERE id = ? ${soft ? 'AND deleted_at IS NULL' : ''}`, [req.params.id]);
    if (!exists) throw new AppError(404, 'Record not found.');
    const data = collect(req.body || {}, true);
    const cols = Object.keys(data);
    if (!cols.length) throw new AppError(422, 'Nothing to update.');
    await query(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => data[c]), req.params.id]);
    if (afterWrite) await afterWrite({ id: Number(req.params.id), data, req, created: false });
    await audit(req, `${auditName}.update`, table, req.params.id);
    ok(res, { message: 'Saved.' });
  }));

  r.delete('/:id', wrap(async (req, res) => {
    const result = soft
      ? await query(`UPDATE ${table} SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL`, [req.params.id])
      : await query(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
    if (!result.affectedRows) throw new AppError(404, 'Record not found.');
    await audit(req, `${auditName}.delete`, table, req.params.id);
    ok(res, { message: 'Deleted.' });
  }));

  return r;
}
