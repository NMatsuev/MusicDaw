import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { AppError } from '../middleware/errors.js';
import { MIME_EXT, baseMime } from '../middleware/upload.js';
import { withTransaction } from '../db/pool.js';
import * as samples from '../repositories/sampleRepository.js';

// multer отдаёт имя в latin1 — восстанавливаем UTF-8
const fixName = (n) => Buffer.from(n, 'latin1').toString('utf8').slice(0, 255);

export async function store(userId, projectId, file, meta, displayName = fixName(file.originalname)) {
  const mime = baseMime(file.mimetype);
  const ext = MIME_EXT[mime];
  // имя на диске формирует сервер (UUID): имя от пользователя в путь не попадает
  const relPath = path.posix.join('samples', String(projectId), `${randomUUID()}.${ext}`);
  const absPath = path.join(config.storageDir, relPath);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.rename(file.path, absPath);

  try {
    const fileId = await withTransaction((client) =>
      samples.register(client, userId, projectId, {
        name: displayName, path: relPath, mime, size: file.size,
        durationSec: meta.durationSec, sampleRate: meta.sampleRate, source: meta.source,
      }));
    return { id: fileId, name: displayName, durationSec: meta.durationSec, source: meta.source };
  } catch (err) {
    await fs.unlink(absPath).catch(() => {});
    throw err;
  }
}

export async function discardTemp(file) {
  if (file?.path) await fs.unlink(file.path).catch(() => {});
}

export async function locate(userId, fileId) {
  const rec = await samples.findForUser(fileId, userId);
  if (!rec) throw new AppError(404, 'not_found', 'Файл не найден');
  const abs = path.resolve(config.storageDir, rec.storage_path);
  if (!abs.startsWith(config.storageDir + path.sep)) throw new AppError(404, 'not_found', 'Файл не найден');
  return { abs, mime: rec.mime_type, name: rec.original_name };
}
