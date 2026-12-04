// Embedded SQLite data layer (node:sqlite). No external database server, PHP or XAMPP required.
// The public API mirrors the previous driver: query(), queryOne(), transaction(), pool.end().
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });

// Serverless runtimes ship the database read-only in the function bundle. Seed a writable
// copy in /tmp once per instance so reads and writes both work.
if (config.dbFile !== config.seedDbFile && !fs.existsSync(config.dbFile) && fs.existsSync(config.seedDbFile)) {
  fs.copyFileSync(config.seedDbFile, config.dbFile);
  for (const suffix of ['-wal', '-shm']) fs.rmSync(`${config.dbFile}${suffix}`, { force: true });
}

const db = new DatabaseSync(config.dbFile);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

// ── MySQL → SQLite dialect translation ──────────────────────────────────────
// The application queries were written for MySQL. SQLite is close enough that a
// small, explicit translation layer keeps every route unchanged and testable.
function translate(sql) {
  let s = sql;
  // Interval date arithmetic (must run before NOW()/CURDATE() replacement).
  s = s.replace(/DATE_ADD\(\s*NOW\(\),\s*INTERVAL\s+\?\s+(MINUTE|HOUR|DAY|MONTH|YEAR)\s*\)/gi,
    (_m, unit) => `datetime('now', '+' || ? || ' ${unit.toLowerCase()}s')`);
  s = s.replace(/DATE_ADD\(\s*NOW\(\),\s*INTERVAL\s+(\d+)\s+(MINUTE|HOUR|DAY|MONTH|YEAR)\s*\)/gi,
    (_m, n, unit) => `datetime('now','+${n} ${unit.toLowerCase()}s')`);
  s = s.replace(/DATE_ADD\(\s*CURDATE\(\),\s*INTERVAL\s+(\d+)\s+(DAY|MONTH|YEAR)\s*\)/gi,
    (_m, n, unit) => `date('now','+${n} ${unit.toLowerCase()}s')`);
  s = s.replace(/DATE_SUB\(\s*CURDATE\(\),\s*INTERVAL\s+(\d+)\s+(DAY|MONTH|YEAR)\s*\)/gi,
    (_m, n, unit) => `date('now','-${n} ${unit.toLowerCase()}s')`);
  s = s.replace(/NOW\(\)\s*-\s*INTERVAL\s+(\d+)\s+(DAY|HOUR|MINUTE)/gi,
    (_m, n, unit) => `datetime('now','-${n} ${unit.toLowerCase()}s')`);
  s = s.replace(/\bNOW\(\)/gi, 'CURRENT_TIMESTAMP');
  s = s.replace(/\bCURDATE\(\)/gi, "date('now')");
  // Date formatting
  s = s.replace(/DATE_FORMAT\(\s*([^,]+?)\s*,\s*'([^']+)'\s*\)/gi, "strftime('$2', $1)");
  // JSON helpers
  s = s.replace(/JSON_UNQUOTE\(\s*JSON_EXTRACT\(([^)]*)\)\s*\)/gi, 'json_extract($1)');
  s = s.replace(/JSON_EXTRACT\(/gi, 'json_extract(');
  s = s.replace(/JSON_ARRAY\(\)/gi, "'[]'");
  s = s.replace(/JSON_ARRAY_APPEND\((.*?),\s*'\$',\s*CAST\(\?\s+AS\s+JSON\)\)/gi, "json_insert($1, '$[#]', json(?))");
  s = s.replace(/CAST\(\?\s+AS\s+JSON\)/gi, 'json(?)');
  // Operators & upserts
  // MySQL IF(cond, then, else) -> CASE WHEN cond THEN then ELSE else END
  s = s.replace(/\bIF\(\s*([^,()]+?)\s*,\s*([^,()]+?)\s*,\s*([^()]+?)\s*\)/gi, 'CASE WHEN $1 THEN $2 ELSE $3 END');
  s = s.replace(/<=>/g, ' IS ');
  s = s.replace(/\bINSERT IGNORE\b/gi, 'INSERT OR IGNORE');
  s = s.replace(/\bON DUPLICATE KEY UPDATE\b/gi, 'ON CONFLICT DO UPDATE SET');
  s = s.replace(/\bVALUES\((\w+)\)/gi, 'excluded.$1');
  s = s.replace(/\bFOR UPDATE\b/gi, '');
  return s;
}

const JSON_COLUMNS = new Set([
  'objectives', 'entry_requirements', 'study_options', 'assessment_methods', 'career_opportunities', 'faqs',
  'personal', 'education', 'status_history', 'content', 'details', 'payload', 'answers', 'options', 'questions',
]);

function normalize(rows) {
  if (!Array.isArray(rows)) return rows;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    for (const key of Object.keys(row)) {
      if (JSON_COLUMNS.has(key) && typeof row[key] === 'string' && row[key] !== '') {
        try { row[key] = JSON.parse(row[key]); } catch { /* leave as-is */ }
      }
    }
  }
  return rows;
}

function bind(value) {
  if (value === undefined) return null;
  if (value === true) return 1;
  if (value === false) return 0;
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace('T', ' ');
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 19).replace('T', ' ');
  }
  if (typeof value === 'bigint') return Number(value);
  return value;
}

// Expand array parameters (mysql2 supported `IN (?)` with an array).
function bindAll(sql, params) {
  if (!params.some(Array.isArray)) return { sql, values: params.map(bind) };
  let i = 0;
  let out = '';
  const values = [];
  for (const ch of sql) {
    if (ch === '?') {
      const v = params[i++];
      if (Array.isArray(v)) {
        out += v.length ? v.map(() => '?').join(',') : 'NULL';
        for (const item of v) values.push(bind(item));
      } else {
        out += '?';
        values.push(bind(v));
      }
    } else {
      out += ch;
    }
  }
  return { sql: out, values };
}

function isRead(sql) {
  const head = sql.replace(/^\s*(?:--[^\n]*\n|\/\*[\s\S]*?\*\/|\s+)*/, '').trimStart().toUpperCase();
  return head.startsWith('SELECT') || head.startsWith('WITH') || head.startsWith('PRAGMA') || head.startsWith('EXPLAIN');
}

function mapError(err) {
  const msg = String(err?.message || '');
  if (msg.includes('UNIQUE constraint failed')) err.code = 'ER_DUP_ENTRY';
  else if (msg.includes('FOREIGN KEY constraint failed')) err.code = 'ER_NO_REFERENCED_ROW_2';
  else if (msg.includes('NOT NULL constraint failed')) err.code = 'ER_BAD_NULL_ERROR';
  return err;
}

function run(sql, params = []) {
  const text = translate(sql);
  const { sql: boundSql, values } = bindAll(text, params);
  const statement = db.prepare(boundSql);
  try {
    if (isRead(boundSql)) return normalize(statement.all(...values)).map((r) => ({ ...r }));
    const result = statement.run(...values);
    return {
      insertId: Number(result.lastInsertRowid),
      lastInsertRowid: Number(result.lastInsertRowid),
      affectedRows: Number(result.changes),
      changes: Number(result.changes),
    };
  } catch (err) {
    throw mapError(err);
  }
}

// Serialise normal queries around transactions so a transaction cannot be
// interleaved by another request (SQLite has one writer at a time anyway).
let chain = Promise.resolve();
function exclusive(fn) {
  const next = chain.then(fn, fn);
  chain = next.then(() => {}, () => {});
  return next;
}

export function query(sql, params = []) {
  return exclusive(() => run(sql, params));
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return Array.isArray(rows) ? rows[0] || null : rows;
}

/** Run several statements atomically. The callback receives a connection-bound `q` helper. */
export function transaction(fn) {
  return exclusive(async () => {
    db.exec('BEGIN IMMEDIATE');
    const q = async (sql, params = []) => run(sql, params);
    try {
      const result = await fn(q, db);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
      throw err;
    }
  });
}

/** Create a consistent copy of the live database (used by the admin backup module). */
export function backupTo(filePath) {
  const target = path.resolve(filePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.rmSync(target, { force: true });
  const escaped = target.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  return target;
}

export const pool = { end: () => db.close() };
export { db };
