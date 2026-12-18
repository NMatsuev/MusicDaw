import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { AppError } from './errors.js';
import { query } from '../db/pool.js';

export const MIME_EXT = {
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/vnd.wave': 'wav',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
  'audio/webm': 'webm', 'video/webm': 'webm',
  'audio/ogg': 'ogg', 'application/ogg': 'ogg',
};
export const baseMime = (m = '') => m.split(';')[0].trim().toLowerCase();

const tmpDir = path.join(config.storageDir, 'tmp');
fs.mkdirSync(tmpDir, { recursive: true });

// Файл принимается во временный каталог, ограничения: 30 МБ и тип
export const upload = multer({
  dest: tmpDir,
  limits: { fileSize: config.maxSampleBytes, files: 1 },
  fileFilter: (_req, file, cb) =>
    MIME_EXT[baseMime(file.mimetype)]
      ? cb(null, true)
      : cb(new AppError(415, 'unsupported_media_type', 'Допустимы WAV, MP3, WebM и OGG')),
});

// Владелец проверяется ДО приёма файла, чтобы не принимать данные в чужой проект
export async function requireProjectOwner(req, _res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new AppError(404, 'not_found', 'Проект не найден');
    const { rows } = await query('SELECT fn_user_owns_project($1, $2) AS ok', [req.userId, id]);
    if (!rows[0].ok) throw new AppError(404, 'not_found', 'Проект не найден');
    next();
  } catch (err) {
    next(err);
  }
}
