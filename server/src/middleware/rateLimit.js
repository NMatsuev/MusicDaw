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
