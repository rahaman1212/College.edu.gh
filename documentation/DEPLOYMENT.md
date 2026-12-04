# Production deployment

1. Provision a Linux server with Node 22.5+ (22.22+ recommended) and a reverse proxy (Nginx/Caddy) terminating **HTTPS**. No MySQL or PHP is required.
2. Set environment variables (never commit them): `NODE_ENV=production`, a strong unique `JWT_SECRET` (the server refuses to start in production with a `change-me` value), `CLIENT_URL=https://your-domain`, `COOKIE_SECURE=true`, `DB_FILE=/var/lib/new-life-college/new_life_college.sqlite`, SMTP settings, Paystack **live** keys.
3. `npm ci && npm run build && node database/migrate.js && node database/seed.js --base-only`
   (the seeder refuses to load demonstration data in production). Change the seeded Super Admin password at first login.
4. Run `node server/index.js` under a process manager (systemd / pm2). Express serves `dist/`, `/api` and `/uploads/public` on one port; proxy to it.
5. Configure the Paystack webhook URL to `https://your-domain/api/payments/webhook` (events `charge.success`, `charge.failed`). Payments are credited **only** after server-side verification with Paystack plus a valid HMAC-SHA512 signature.
6. Make the database directory, `uploads/` and `backups/` persistent and backed up. Only one app process should write to the SQLite file; use WAL mode (enabled by default) and keep the database on local disk, not a network share. `uploads/private` must never be exposed by the proxy directly.
7. Schedule `VACUUM INTO` snapshots (see BACKUP_RECOVERY.md), copy them off-site, and test a restore.
8. Review `documentation/SECURITY_AND_STATUS.md` and have the privacy/terms text reviewed against the Data Protection Act, 2012 (Act 843) before launch.

## Vercel (demo / preview deployment)

This repository includes a serverless adapter for Vercel:

- `api/index.js` exports the Express app as a Vercel Function.
- `vercel.json` builds Vite into `dist/` and routes `/api/*` and `/uploads/*` to the function.
- `database/vercel-bootstrap.js` runs as part of `npm run build` to migrate and load demonstration data, which is bundled into the function together with `uploads/`.

Set these Vercel project environment variables:

- `JWT_SECRET` — required in practice; without it sessions use an ephemeral per-instance secret.
- `CLIENT_URL` — optional; inferred from `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`.
- SMTP and Paystack keys only if those features are enabled.

**Persistence caveat:** Vercel Functions have a read-only filesystem except `/tmp`, so at start-up the app copies the bundled SQLite database and uploads into `/tmp/new-life-college`. Writes (registrations, applications, payments, admin edits, uploads) survive only for the life of that function instance and are lost on cold starts or redeploys. The public site and demonstration flows work, but for real production data use the persistent Node host above, or move the data layer to a managed database and object storage.
