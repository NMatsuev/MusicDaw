import { AppError } from '../middleware/errors.js';
import { sendToUser } from '../realtime/hub.js';
import * as repo from '../repositories/notificationRepository.js';

// Создаёт уведомление и сразу отправляет его по WebSocket во все открытые вкладки пользователя.
// Сбой уведомления никогда не должен ломать основную операцию, поэтому ошибки только логируются.
export async function notify(userId, payload) {
  try {
    const notification = await repo.create(userId, payload);
    sendToUser(userId, { type: 'notification', notification });
    return notification;
  } catch (err) {
    console.error('[notify]', err.message);
    return null;
  }
}

// Событие без записи в БД: проект сохранён в другой вкладке или на другом устройстве
export function projectSaved(userId, { projectId, updatedAt, clientId }) {
  sendToUser(userId, { type: 'project_saved', projectId, updatedAt, clientId: clientId ?? null });
}

export async function list(userId, { unreadOnly, limit }) {
  const [items, unread] = await Promise.all([repo.list(userId, { unreadOnly, limit }), repo.countUnread(userId)]);
  return { items, unread };
}

export async function markRead(userId, id) {
  if (!(await repo.markRead(userId, id))) throw new AppError(404, 'not_found', 'Уведомление не найдено');
}

export const markAllRead = (userId) => repo.markAllRead(userId);

export async function remove(userId, id) {
  if (!(await repo.remove(userId, id))) throw new AppError(404, 'not_found', 'Уведомление не найдено');
}

export const removeAll = (userId) => repo.removeAll(userId);
