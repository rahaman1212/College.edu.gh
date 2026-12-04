import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const isProd = process.env.NODE_ENV === 'production';
// Vercel (and other read-only serverless runtimes) cannot write to the deployment directory.
// We keep the bundled seed database/uploads read-only and copy them to /tmp at runtime.
const isVercel = Boolean(process.env.VERCEL);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dataRoot = path.join('/tmp', 'new-life-college');
const seedDbFile = path.resolve(root, 'database/data/new_life_college.sqlite');

let jwtSecret = process.env.JWT_SECRET;
if (isProd && (!jwtSecret || jwtSecret.startsWith('change-me'))) {
  if (isVercel) {
    // Do not take the whole site down if the operator forgot to set JWT_SECRET.
    jwtSecret = crypto.randomBytes(48).toString('hex');
    console.warn('JWT_SECRET is not set. Generated an ephemeral secret for this instance. Set JWT_SECRET in Vercel to keep sessions stable.');
  } else {
    throw new Error('JWT_SECRET must be set to a strong random value in production.');
  }
}

const resolveDbFile = () => {
  if (process.env.DB_FILE) {
    if (path.isAbsolute(process.env.DB_FILE)) return process.env.DB_FILE;
    return isVercel ? path.join(dataRoot, process.env.DB_FILE) : path.resolve(root, process.env.DB_FILE);
  }
  return isVercel ? path.join(dataRoot, 'new_life_college.sqlite') : seedDbFile;
};

const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;

export const config = {
  isProd,
  isVercel,
  root,
  port: Number(process.env.PORT || 4000),
  clientUrl: process.env.CLIENT_URL || (vercelHost ? `https://${vercelHost}` : 'http://localhost:5173'),
  jwtSecret: jwtSecret || 'dev-only-insecure-secret-change-me',
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProd,
  dbFile: resolveDbFile(),
  seedDbFile,
  uploadsDir: isVercel ? path.join(dataRoot, 'uploads') : path.resolve(root, 'uploads'),
  seedUploadsDir: path.resolve(root, 'uploads'),
  backupsDir: isVercel ? path.join(dataRoot, 'backups') : path.resolve(root, 'backups'),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'NEW LIFE COLLEGE <no-reply@example.com>',
  },
  paystack: {
    secret: process.env.PAYSTACK_SECRET_KEY || '',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
  },
  seedAdmin: {
    email: process.env.SEED_ADMIN_EMAIL || 'admin@example.com',
    password: process.env.SEED_ADMIN_PASSWORD || 'ChangeMe!2026',
  },
};
