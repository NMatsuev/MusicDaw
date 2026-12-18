import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from '../config.js';
import { AppError } from '../middleware/errors.js';
import * as samples from './sampleService.js';
import * as notifications from './notificationService.js';

// Интеграция с внешним сервисом Freesound (https://freesound.org/docs/api/):
// поиск звуков в каталоге и импорт их предпрослушивания (MP3) в библиотеку проекта.
const API = 'https://freesound.org/apiv2';
const TIMEOUT_MS = 10000;

export const isEnabled = () => Boolean(config.freesoundApiKey);

function requireKey() {
  if (!isEnabled()) {
    throw new AppError(503, 'integration_disabled', 'Интеграция с Freesound не настроена: задайте FREESOUND_API_KEY');
  }
}

async function call(url) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: 'application/json' } });
  } catch {
    throw new AppError(502, 'upstream_unavailable', 'Сервис Freesound недоступен, попробуйте позже');
  }
  if (res.status === 404) throw new AppError(404, 'not_found', 'Звук не найден в каталоге Freesound');
  if (res.status === 401 || res.status === 403) {
    throw new AppError(502, 'upstream_auth', 'Ключ Freesound API отклонён сервисом');
  }
  if (res.status === 429) throw new AppError(429, 'too_many_requests', 'Freesound ограничил число запросов, повторите позже');
  if (!res.ok) throw new AppError(502, 'upstream_error', `Freesound вернул ошибку ${res.status}`);
  return res.json();
}

const withKey = (base, params) => {
  const u = new URL(base);
  for (const [k, v] of Object.entries({ ...params, token: config.freesoundApiKey })) u.searchParams.set(k, String(v));
  return u;
};

const FIELDS = 'id,name,username,duration,license,previews,tags';

const toItem = (s) => ({
  id: s.id,
  name: s.name,
  author: s.username,
  durationSec: Number(s.duration),
  license: s.license,
  tags: (s.tags || []).slice(0, 5),
  previewUrl: s.previews?.['preview-hq-mp3'] || s.previews?.['preview-lq-mp3'] || null,
  pageUrl: `https://freesound.org/s/${s.id}/`,
});

export async function search({ q, page, sort, maxDuration }) {
  requireKey();
  const url = withKey(`${API}/search/text/`, {
    query: q, page, sort, page_size: 15, fields: FIELDS,
    filter: `duration:[0.05 TO ${maxDuration}]`,
  });
  const data = await call(url);
  return {
    total: data.count ?? 0,
    page,
    hasNext: Boolean(data.next),
    items: (data.results || []).map(toItem).filter((i) => i.previewUrl),
  };
}

// Адрес для скачивания должен принадлежать freesound.org: чужие адреса сервер не загружает
function assertFreesoundUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new AppError(502, 'upstream_error', 'Некорректный адрес файла'); }
  const okHost = u.hostname === 'freesound.org' || u.hostname.endsWith('.freesound.org');
  if (u.protocol !== 'https:' || !okHost) throw new AppError(502, 'upstream_error', 'Недопустимый адрес файла');
  return u;
}

// Скачивание с ограничением размера: поток прерывается, как только лимит превышен
async function download(url, destPath, maxBytes) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  } catch {
    throw new AppError(502, 'upstream_unavailable', 'Не удалось скачать файл из Freesound');
  }
  if (!res.ok || !res.body) throw new AppError(502, 'upstream_error', 'Не удалось скачать файл из Freesound');
  const declared = Number(res.headers.get('content-length'));
  if (declared > maxBytes) throw new AppError(413, 'payload_too_large', 'Файл больше 30 МБ');

  let size = 0;
  const limiter = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > maxBytes) return cb(new AppError(413, 'payload_too_large', 'Файл больше 30 МБ'));
      return cb(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(res.body), limiter, fs.createWriteStream(destPath));
  return size;
}

export async function importSound(userId, projectId, soundId) {
  requireKey();
  const sound = await call(withKey(`${API}/sounds/${soundId}/`, { fields: FIELDS }));
  const item = toItem(sound);
  if (!item.previewUrl) throw new AppError(502, 'upstream_error', 'У звука нет доступного файла предпрослушивания');
  const url = assertFreesoundUrl(item.previewUrl);

  const tmpDir = path.join(config.storageDir, 'tmp');
  await fsp.mkdir(tmpDir, { recursive: true });
  const tmpPath = path.join(tmpDir, `fs-${randomUUID()}`);
  try {
    const size = await download(url, tmpPath, config.maxSampleBytes);
    if (size === 0) throw new AppError(502, 'upstream_error', 'Получен пустой файл');
    // в названии сохраняются автор и источник — этого требуют лицензии Creative Commons
    const displayName = `${item.name} — ${item.author} (Freesound)`.slice(0, 255);
    const meta = await samples.store(
      userId, projectId,
      { path: tmpPath, mimetype: 'audio/mpeg', size },
      { durationSec: Math.round(item.durationSec * 1000) / 1000, sampleRate: 44100, source: 'upload' },
      displayName,
    );
    notifications.notify(userId, {
      type: 'sample_imported', title: 'Звук импортирован из Freesound',
      body: displayName, data: { projectId, fileId: meta.id, soundId: item.id, license: item.license },
    });
    return { ...meta, license: item.license, pageUrl: item.pageUrl };
  } catch (err) {
    await samples.discardTemp({ path: tmpPath });
    throw err;
  }
}
