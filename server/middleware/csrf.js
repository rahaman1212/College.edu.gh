import { AppError } from '../lib/http.js';
import { config } from '../lib/config.js';

// CSRF defence for a cookie-session API:
//  1. Session cookie is SameSite=Lax + HttpOnly.
//  2. Every state-changing request must carry a custom header that browsers will not
//     send cross-site without a CORS preflight (which our CORS policy rejects).
//  3. If an Origin header is present it must match our client origin.
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

// Webhooks are authenticated by signature, not by cookies.
const EXEMPT_PREFIXES = ['/api/payments/webhook'];

export function csrfGuard(req, _res, next) {
  if (SAFE.has(req.method)) return next();
  if (EXEMPT_PREFIXES.some((p) => req.originalUrl.startsWith(p))) return next();

  if (req.get('x-requested-with') !== 'nlc-web') {
    return next(new AppError(403, 'Request blocked by CSRF protection.'));
  }
  const origin = req.get('origin');
  if (origin) {
    let originHost = null;
    try { originHost = new URL(origin).host; } catch { /* ignore malformed Origin */ }
    const clientOrigin = config.clientUrl.replace(/\/+$/, '');
    const sameOrigin = originHost && originHost === req.get('host');
    const allowed = origin === clientOrigin || origin === `http://localhost:${config.port}` || sameOrigin;
    if (!allowed) return next(new AppError(403, 'Request blocked: unexpected origin.'));
  }
  next();
}
