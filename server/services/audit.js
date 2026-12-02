import { query } from '../lib/db.js';

/** Record a security- or business-relevant action. Never throws into the request flow. */
export async function audit(req, action, entity = null, entityId = null, details = null) {
  try {
    await query(
      'INSERT INTO audit_logs (user_id, action, entity, entity_id, details, ip_address) VALUES (?,?,?,?,?,?)',
      [
        req?.user?.id ?? null,
        action,
        entity,
        entityId != null ? String(entityId) : null,
        details ? JSON.stringify(details) : null,
        req?.ip ?? null,
      ],
    );
  } catch (err) {
    console.error('audit log failed', err.message);
  }
}
