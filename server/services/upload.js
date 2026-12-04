import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { nanoid } from 'nanoid';
import { AppError } from '../lib/http.js';
import { config } from '../lib/config.js';

const root = config.uploadsDir;
export const PUBLIC_DIR = path.join(root, 'public'); // served openly at /uploads/public/*
export const PRIVATE_DIR = path.join(root, 'private'); // only served through authorised routes

// Serverless: copy the bundled seed uploads into the writable /tmp area on first use.
if (root !== config.seedUploadsDir && !fs.existsSync(PUBLIC_DIR) && fs.existsSync(config.seedUploadsDir)) {
  try {
    fs.cpSync(config.seedUploadsDir, root, { recursive: true });
  } catch (err) {
    console.warn('Could not seed uploads directory:', err.message);
  }
}
for (const d of [PUBLIC_DIR, PRIVATE_DIR, path.join(PUBLIC_DIR, 'thumbs')]) fs.mkdirSync(d, { recursive: true });

// Allow-list by MIME type AND extension; the stored name is always randomly generated.
const TYPES = {
  image: { mimes: ['image/jpeg', 'image/png', 'image/webp'], exts: ['.jpg', '.jpeg', '.png', '.webp'], max: 8 * 1024 * 1024 },
  video: { mimes: ['video/mp4'], exts: ['.mp4'], max: 200 * 1024 * 1024 },
  document: {
    mimes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
    ],
    exts: ['.pdf', '.docx', '.pptx', '.jpg', '.jpeg', '.png'],
    max: 15 * 1024 * 1024,
  },
  material: {
    mimes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'video/mp4',
      'image/jpeg',
      'image/png',
    ],
    exts: ['.pdf', '.docx', '.pptx', '.mp4', '.jpg', '.jpeg', '.png'],
    max: 200 * 1024 * 1024,
  },
  media: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'],
    exts: ['.jpg', '.jpeg', '.png', '.webp', '.mp4'],
    max: 200 * 1024 * 1024,
  },
};

/**
 * Build a multer instance.
 * @param kind  key of TYPES
 * @param area  'public' | 'private'
 */
export function uploader(kind, area = 'private') {
  const rule = TYPES[kind];
  const dir = area === 'public' ? PUBLIC_DIR : PRIVATE_DIR;
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, dir),
      filename: (_req, file, cb) => cb(null, `${Date.now()}-${nanoid(12)}${path.extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: rule.max, files: 12 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!rule.mimes.includes(file.mimetype) || !rule.exts.includes(ext)) {
        return cb(new AppError(415, `Unsupported file type. Allowed: ${rule.exts.join(', ')}`));
      }
      cb(null, true);
    },
  });
}

/** Verify image bytes are really an image (not just a renamed file), then make a thumbnail. */
export async function processImage(file, { width = 1920, thumb = true } = {}) {
  const full = file.path;
  try {
    const tmp = `${full}.tmp`;
    await sharp(full).rotate().resize({ width, withoutEnlargement: true }).toFile(tmp);
    fs.renameSync(tmp, full);
    let thumbName = null;
    if (thumb) {
      thumbName = `thumbs/${path.basename(full)}`;
      await sharp(full).resize({ width: 480 }).toFile(path.join(PUBLIC_DIR, thumbName));
    }
    return { file: path.basename(full), thumb: thumbName };
  } catch {
    fs.rmSync(full, { force: true });
    throw new AppError(415, 'That file is not a valid image.');
  }
}

/** Public URL for a file stored in the public area. */
export const publicUrl = (name) => (name ? `/uploads/public/${name}` : null);

export function removeFile(area, name) {
  if (!name) return;
  const base = area === 'public' ? PUBLIC_DIR : PRIVATE_DIR;
  const target = path.resolve(base, name);
  if (target.startsWith(base)) fs.rmSync(target, { force: true });
}

export function privatePath(name) {
  const target = path.resolve(PRIVATE_DIR, name);
  if (!target.startsWith(PRIVATE_DIR)) throw new AppError(400, 'Invalid file path.');
  return target;
}
