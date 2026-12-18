import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { AppError } from '../middleware/errors.js';
import { withTransaction } from '../db/pool.js';
import * as projects from '../repositories/projectRepository.js';
import * as notifications from './notificationService.js';

const notFound = () => new AppError(404, 'not_found', 'Проект не найден');

export async function list(userId, filters) {
  const rows = await projects.listByUser(userId, filters);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    bpm: r.bpm,
    timeSignature: r.time_signature,
    lengthBars: r.length_bars,
    tracksCount: r.tracks_count,
    notesCount: r.notes_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function create(userId, name) {
  const id = await projects.create(userId, name);
  const doc = await projects.getJson(userId, id);
  notifications.notify(userId, {
    type: 'project_created', title: 'Проект создан', body: `«${doc.name}» готов к работе`,
    data: { projectId: id },
  });
  return doc;
}

export async function get(userId, projectId) {
  const doc = await projects.getJson(userId, projectId);
  if (!doc) throw notFound();
  return doc;
}

// Проект сохраняется целиком или не сохраняется вовсе (одна транзакция)
export async function save(userId, projectId, doc, clientId) {
  const updatedAt = await withTransaction((client) => projects.save(client, userId, projectId, doc));
  // другие открытые вкладки узнают, что проект изменился (clientId — чтобы источник игнорировал своё событие)
  notifications.projectSaved(userId, { projectId, updatedAt, clientId });
  return { id: projectId, updatedAt };
}

export async function remove(userId, projectId) {
  const name = (await projects.getJson(userId, projectId))?.name;
  const paths = await withTransaction((client) => projects.remove(client, userId, projectId));
  notifications.notify(userId, {
    type: 'project_deleted', title: 'Проект удалён', body: name ? `«${name}» удалён вместе с файлами` : 'Проект удалён',
    data: { projectId },
  });
  // файлы удаляются после успешной транзакции; ошибка удаления не отменяет удаление проекта
  for (const p of paths) {
    await fs.unlink(path.join(config.storageDir, p)).catch((e) => console.error('[storage] unlink', p, e.message));
  }
  await fs.rm(path.join(config.storageDir, 'samples', String(projectId)), { recursive: true, force: true })
    .catch(() => {});
}
