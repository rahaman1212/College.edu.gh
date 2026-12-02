import { query } from '../lib/db.js';

/** Create an in-app notification (email delivery is handled separately by sendMail). */
export async function notify(userId, { type, title, body = null, link = null }) {
  if (!userId) return;
  await query('INSERT INTO notifications (user_id, type, title, body, link) VALUES (?,?,?,?,?)', [
    userId,
    type,
    title,
    body,
    link,
  ]);
}

export async function notifyMany(userIds, payload) {
  await Promise.all([...new Set(userIds)].map((id) => notify(id, payload)));
}
