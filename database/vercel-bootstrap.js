// Build-time bootstrap for Vercel.
// Vercel functions have a read-only filesystem, so we create the embedded SQLite database
// and placeholder uploads at build time and bundle them with the function. At runtime the
// server copies them into /tmp (see server/lib/db.js and server/services/upload.js).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dbFile = path.join(root, 'database', 'data', 'new_life_college.sqlite');

if (!process.env.VERCEL && fs.existsSync(dbFile)) {
  console.log('[vercel-bootstrap] database already present; skipping seed bootstrap.');
  process.exit(0);
}

const env = {
  ...process.env,
  // Force a non-production build seed so the public demonstration content is available.
  NODE_ENV: 'development',
  VERCEL: '',
  DB_FILE: dbFile,
  JWT_SECRET: process.env.JWT_SECRET || 'vercel-build-only-secret',
  COOKIE_SECURE: 'false',
};

for (const script of ['database/migrate.js', 'database/seed.js']) {
  const result = spawnSync(process.execPath, [script], { stdio: 'inherit', env, cwd: root });
  if (result.status !== 0) {
    console.error(`[vercel-bootstrap] ${script} failed.`);
    process.exit(result.status || 1);
  }
}

console.log('[vercel-bootstrap] database and uploads are ready for deployment.');
