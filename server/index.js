import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './lib/config.js';
import { errorHandler, notFound, ok, wrap } from './lib/http.js';
import { loadUser } from './middleware/auth.js';
import { csrfGuard } from './middleware/csrf.js';
import { pool, query } from './lib/db.js';
import { PUBLIC_DIR } from './services/upload.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import applicationRoutes from './routes/applications.js';
import studentRoutes from './routes/student.js';
import lecturerRoutes from './routes/lecturer.js';
import paymentRoutes, { webhookHandler } from './routes/payments.js';
import accountRoutes from './routes/account.js';
import documentRoutes from './routes/documents.js';
import adminCms from './routes/admin-cms.js';
import adminAcademics from './routes/admin-academics.js';
import adminPeople from './routes/admin-people.js';
import adminOps from './routes/admin-ops.js';
import { pruneBackups } from './services/backup.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.isProd ? 1 : false);
  app.disable('x-powered-by');

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https://images.unsplash.com'],
        'media-src': ["'self'", 'blob:'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'connect-src': ["'self'"],
        'frame-src': ["'self'", 'https://www.youtube.com'],
      },
    },
  }));
  app.use(cors({ origin: config.clientUrl, credentials: true }));

  // Webhook needs the raw body for signature verification, so it is registered before express.json().
  app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhookHandler);

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(csrfGuard);
  app.use(wrap(loadUser));

  // Public files only. Private uploads (application documents, materials, submissions) are never served statically.
  app.use('/uploads/public', express.static(PUBLIC_DIR, { maxAge: '7d', index: false, setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff') }));

  app.get('/api/health', wrap(async (_req, res) => { await query('SELECT 1'); ok(res, { status: 'ok' }); }));

  // Privacy-friendly visitor analytics: no cookies, no raw IPs — a daily-rotating salted hash.
  app.post('/api/track', wrap(async (req, res) => {
    const p = String(req.body?.path || '/').slice(0, 255);
    if (!p.startsWith('/') || p.startsWith('/admin') || p.startsWith('/student') || p.startsWith('/lecturer')) return res.sendStatus(204);
    const day = new Date().toISOString().slice(0, 10);
    const hash = crypto.createHash('sha256').update(`${req.ip}|${req.get('user-agent') || ''}|${day}|${config.jwtSecret}`).digest('hex').slice(0, 16);
    await query('INSERT INTO page_views (path, visitor_hash) VALUES (?,?)', [p, hash]);
    res.sendStatus(204);
  }));

  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/applications', applicationRoutes);
  app.use('/api/student', studentRoutes);
  app.use('/api/lecturer', lecturerRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/account', accountRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/admin', adminCms);
  app.use('/api/admin', adminAcademics);
  app.use('/api/admin', adminPeople);
  app.use('/api/admin', adminOps);

  // Production: serve the built React app.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get(/^\/(?!api|uploads).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

// Start listening only when run directly (tests import createApp instead).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp();
  app.listen(config.port, () => console.log(`NEW LIFE COLLEGE API listening on http://localhost:${config.port}`));
  // Publish scheduled news is time-based at read time; here we only prune old backups daily.
  setInterval(() => { try { pruneBackups(30); } catch { /* ignore */ } }, 24 * 3600 * 1000).unref();
}

export { pool };
