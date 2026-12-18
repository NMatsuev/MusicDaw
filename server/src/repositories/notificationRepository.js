import { query } from '../db/pool.js';

const COLUMNS = `notification_id AS id, notif_type AS type, title, body, data, is_read AS "isRead", created_at AS "createdAt"`;

export async function create(userId, { type, title, body = '', data = {} }) {
  const { rows } = await query(
    `INSERT INTO notifications (user_id, notif_type, title, body, data)
     VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING ${COLUMNS}`,
    [userId, type, title.slice(0, 150), body.slice(0, 500), JSON.stringify(data)],
  );
  return rows[0];
}

export async function list(userId, { unreadOnly, limit }) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM notifications
     WHERE user_id = $1 AND ($2::boolean = false OR NOT is_read)
     ORDER BY created_at DESC, notification_id DESC LIMIT $3`,
    [userId, unreadOnly, limit],
  );
  return rows;
}

export async function countUnread(userId) {
  const { rows } = await query('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND NOT is_read', [userId]);
  return rows[0].n;
}

export async function markRead(userId, id) {
  const { rowCount } = await query(
    'UPDATE notifications SET is_read = true WHERE notification_id = $1 AND user_id = $2', [id, userId]);
  return rowCount > 0;
}

export async function markAllRead(userId) {
  const { rowCount } = await query('UPDATE notifications SET is_read = true WHERE user_id = $1 AND NOT is_read', [userId]);
  return rowCount;
}

export async function remove(userId, id) {
  const { rowCount } = await query('DELETE FROM notifications WHERE notification_id = $1 AND user_id = $2', [id, userId]);
  return rowCount > 0;
}

export async function removeAll(userId) {
  const { rowCount } = await query('DELETE FROM notifications WHERE user_id = $1', [userId]);
  return rowCount;
}
