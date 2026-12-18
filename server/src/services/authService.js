import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { AppError } from '../middleware/errors.js';
import * as users from '../repositories/userRepository.js';
import * as notifications from './notificationService.js';
import * as mail from './mailService.js';

const issueToken = (user) =>
  jwt.sign({ sub: String(user.id), login: user.login }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });

export async function register({ login, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const user = await users.createUser({ login, email, passwordHash });
    // уведомление в приложении и приветственное письмо; сбой любого из них не отменяет регистрацию
    notifications.notify(user.id, {
      type: 'welcome', title: 'Добро пожаловать в Студию!',
      body: 'Создайте первый проект: на нём сразу готова MIDI-дорожка с синтезатором.',
    });
    mail.sendWelcome(user);
    return { token: issueToken(user), user };
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'conflict', 'Логин или e-mail уже заняты');
    throw err;
  }
}

export async function login({ login: id, password }) {
  const found = await users.findByLoginOrEmail(id);
  const ok = found && (await bcrypt.compare(password, found.password_hash));
  // одно и то же сообщение для неверного логина и пароля
  if (!ok) throw new AppError(401, 'invalid_credentials', 'Неверный логин или пароль');
  const user = { id: found.id, login: found.login, email: found.email };
  return { token: issueToken(user), user };
}
