import crypto from 'node:crypto';
import argon2 from 'argon2';
import { SignJWT, jwtVerify } from 'jose';
import { config } from './config.js';

const secretKey = new TextEncoder().encode(config.jwtSecret);

export const hashPassword = (plain) => argon2.hash(plain, { type: argon2.argon2id });
export const verifyPassword = (hash, plain) => argon2.verify(hash, plain).catch(() => false);

// A real argon2 hash used to equalise response time when the account does not exist.
export const DUMMY_HASH = await argon2.hash('timing-equaliser', { type: argon2.argon2id });

export const sha256 =(value) => crypto.createHash('sha256').update(value).digest('hex');
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

/** Human-friendly unique code used for document verification (no ambiguous characters). */
export function verificationCode(length = 16) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export async function signSession(payload, remember) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(remember ? '30d' : '12h')
    .sign(secretKey);
}

export async function readSession(token) {
  try {
    const { payload } = await jwtVerify(token, secretKey, { algorithms: ['HS256'] });
    return payload;
  } catch {
    return null;
  }
}

export const COOKIE_NAME = 'nlc_session';

export function cookieOptions(remember) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: remember ? 30 * 24 * 3600 * 1000 : undefined,
  };
}

export function passwordProblems(pw) {
  const issues = [];
  if (pw.length < 10) issues.push('at least 10 characters');
  if (!/[a-z]/.test(pw)) issues.push('a lowercase letter');
  if (!/[A-Z]/.test(pw)) issues.push('an uppercase letter');
  if (!/[0-9]/.test(pw)) issues.push('a number');
  return issues;
}
