# Backup & recovery

**Create a backup:** Admin → *Backups* → *Create backup now*. This uses SQLite's `VACUUM INTO` to write a consistent snapshot to `backups/nlc-<timestamp>.sqlite` — no external `mysqldump` binary is needed.
Equivalent CLI (while the app is running or stopped):
```bash
node -e "const {DatabaseSync}=require('node:sqlite'); new DatabaseSync('database/data/new_life_college.sqlite').exec(\"VACUUM INTO 'backups/manual.sqlite'\")"
```

**What to back up:** the SQLite database file **and** the `uploads/` folder (logos, gallery, student documents). Copy `backups/*.sqlite` off the server.

**Schedule:** nightly cron / Task Scheduler running the CLI command above or calling the admin endpoint; copy files to a different machine/region. The app prunes backups older than 30 days; keep your own off-site retention.

**Restore:**
1. Stop the app.
2. Copy the chosen snapshot over the live database file (or point `DB_FILE` at it):
   ```bash
   cp backups/nlc-<timestamp>.sqlite database/data/new_life_college.sqlite
   ```
   Remove stale `-wal` and `-shm` files next to the database if present.
3. Restore `uploads/`.
4. Start the app and run `node database/migrate.js` (applies any newer migrations).

**Test a restore on a spare database regularly** — an untested backup is not a backup.
