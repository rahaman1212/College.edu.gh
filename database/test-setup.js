import { spawnSync } from 'node:child_process';

process.env.DB_FILE ||= 'database/data/new_life_college_test.sqlite';

for (const script of ['database/migrate.js', 'database/seed.js']) {
  const r = spawnSync(process.execPath, [script], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
