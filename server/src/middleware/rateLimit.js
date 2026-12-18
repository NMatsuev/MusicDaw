import rateLimit from 'express-rate-limit';
import { config } from '../config.js';

// Не более N запросов регистрации и входа за 15 минут с одного адреса
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimit,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ error: { code: 'too_many_requests', message: 'Слишком много попыток. Повторите позже' } }),
});

// Запросы к внешним сервисам: не более 30 в минуту с одного адреса (экономит квоту чужого API)
export const integrationLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ error: { code: 'too_many_requests', message: 'Слишком много запросов. Повторите через минуту' } }),
});
