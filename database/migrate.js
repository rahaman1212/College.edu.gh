// Creates/updates the embedded SQLite database and applies every migration once.
// No MySQL server, XAMPP, phpMyAdmin or PHP is involved.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../server/lib/config.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });

const db = new DatabaseSync(config.dbFile);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');

const applied = new Set(db.prepare('SELECT name FROM schema_migrations').all().map((r) => r.name));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (applied.has(file)) {
    console.log(`skip   ${file}`);
    continue;
  }
  console.log(`apply  ${file}`);
  db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run(file);
}

// Keep updated_at current on every table that has one (SQLite has no ON UPDATE clause).
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
for (const { name } of tables) {
  const cols = db.prepare(`PRAGMA table_info("${name}")`).all().map((c) => c.name);
  if (!cols.includes('updated_at') || !cols.includes('id')) continue;
  db.exec(`CREATE TRIGGER IF NOT EXISTS trg_${name}_updated AFTER UPDATE ON "${name}"
    FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at
    BEGIN UPDATE "${name}" SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id; END;`);
}

console.log(`Migrations complete. Database file: ${config.dbFile}`);
db.close();
