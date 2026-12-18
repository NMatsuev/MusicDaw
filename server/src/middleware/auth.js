import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { AppError } from './errors.js';

// Проверка подписи и срока токена JWT; id пользователя берётся только из токена
export function authRequired(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AppError(401, 'unauthorized', 'Требуется авторизация'));
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.userId = Number(payload.sub);
    req.userLogin = payload.login;
    return next();
  } catch {
    return next(new AppError(401, 'unauthorized', 'Недействительный или просроченный токен'));
  }
}
