import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../lib/config.js';
import { backupTo } from '../lib/db.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backups');

/**
 * Create a consistent snapshot of the embedded SQLite database using `VACUUM INTO`.
 * No external mysqldump binary is needed. Copy the produced file off the server.
 */
export async function createBackup() {
  fs.mkdirSync(dir, { recursive: true });
  const name = `nlc-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`;
  const target = path.join(dir, name);
  backupTo(target);
  return name;
}

/** Delete backups older than `days`. */
export function pruneBackups(days = 30) {
  if (!fs.existsSync(dir)) return 0;
  const cutoff = Date.now() - days * 864e5;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if ((f.endsWith('.sqlite') || f.endsWith('.sql')) && fs.statSync(p).mtimeMs < cutoff) { fs.rmSync(p); n++; }
  }
  return n;
}

export const backupDir = dir;
export const databaseFile = config.dbFile;
