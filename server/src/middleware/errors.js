import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const send = (res, status, code, message, details) =>
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });

export function notFound(_req, res) {
  send(res, 404, 'not_found', 'Маршрут не найден');
}

// Централизованный обработчик: исключения слоёв -> коды состояния HTTP
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) return send(res, err.status, err.code, err.message);

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    const first = details[0];
    return send(res, 400, 'validation_error',
      first ? `${first.path || 'body'}: ${first.message}` : 'Некорректные данные', details);
  }

  if (err.type === 'entity.too.large') return send(res, 413, 'payload_too_large', 'Тело запроса слишком большое');
  if (err.type === 'entity.parse.failed') return send(res, 400, 'bad_json', 'Некорректный JSON');

  if (err.name === 'MulterError') {
    return err.code === 'LIMIT_FILE_SIZE'
      ? send(res, 413, 'payload_too_large', 'Файл больше 30 МБ')
      : send(res, 400, 'upload_error', err.message);
  }

  // Коды PostgreSQL
  switch (err.code) {
    case '23505': return send(res, 409, 'conflict', 'Запись с такими данными уже существует');
    case '23514':
    case '23503':
    case '23502':
    case '22P02':
    case '22003':
    case '22007':
    case '22001': return send(res, 422, 'constraint_violation', 'Данные нарушают ограничения проекта');
    case 'P0002': return send(res, 404, 'not_found', 'Проект не найден'); // no_data_found
    default: break;
  }

  console.error('[error]', err);
  return send(res, 500, 'internal_error', 'Внутренняя ошибка сервера');
}
