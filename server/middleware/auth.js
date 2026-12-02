import { COOKIE_NAME, readSession } from '../lib/security.js';
import { query, queryOne } from '../lib/db.js';
import { permissionsFor } from '../lib/rbac.js';
import { AppError } from '../lib/http.js';

/** Attach req.user (fresh from the DB, so suspensions and role changes apply immediately). */
export async function loadUser(req, _res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return next();
    const session = await readSession(token);
    if (!session?.uid) return next();

    const user = await queryOne(
      'SELECT id, full_name, email, phone, avatar_path, status, email_verified_at FROM users WHERE id = ? AND deleted_at IS NULL',
      [session.uid],
    );
    if (!user || user.status === 'suspended' || user.status === 'archived') return next();

    const roleRows = await query(
      'SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?',
      [user.id],
    );
    user.roles = roleRows.map((r) => r.slug);
    // Permissions come from the database so a Super Admin can adjust them without a deploy.
    const permRows = await query(
      `SELECT DISTINCT p.slug FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id
         JOIN permissions p ON p.id = rp.permission_id WHERE ur.user_id = ?`,
      [user.id],
    );
    user.permissions = permRows.map((r) => r.slug);
    // The Super Admin always holds every permission, so the system can never be locked out of its own settings.
    if (user.roles.includes('super_admin')) user.permissions = permissionsFor(['super_admin']);
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(new AppError(401, 'Please sign in to continue.'));
  next();
}

export const requireVerified = (req, _res, next) =>
  req.user?.email_verified_at ? next() : next(new AppError(403, 'Please verify your email address first.'));

/** Allow access if the user holds ANY of the listed permissions. */
export const requirePermission =
  (...perms) =>
  (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'Please sign in to continue.'));
    if (perms.some((p) => req.user.permissions.includes(p))) return next();
    next(new AppError(403, 'You do not have permission to perform this action.'));
  };

/** Allow access if the user holds ANY of the listed roles. */
export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'Please sign in to continue.'));
    if (roles.some((r) => req.user.roles.includes(r))) return next();
    next(new AppError(403, 'You do not have access to this area.'));
  };

export const hasRole = (user, ...roles) => roles.some((r) => user.roles.includes(r));
