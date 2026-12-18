import 'dotenv/config';
import path from 'node:path';

const env = process.env;

export const config = {
  port: Number(env.PORT || 3000),
  databaseUrl: env.DATABASE_URL || 'postgres://daw:daw@localhost:5432/daw',
  jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '12h',
  clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',
  storageDir: path.resolve(env.STORAGE_DIR || './storage'),
  maxSampleBytes: 30 * 1024 * 1024,
  authRateLimit: Number(env.AUTH_RATE_LIMIT || 10),

  // Интеграция: каталог звуков Freesound (https://freesound.org/apiv2/apply). Без ключа функция отключена.
  freesoundApiKey: env.FREESOUND_API_KEY || '',
  // Интеграция: отправка писем по SMTP. Без SMTP_HOST письма не отправляются.
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'Студия <no-reply@studio.local>',
  },
  appUrl: env.APP_URL || env.CLIENT_ORIGIN || 'http://localhost:5173',
};

if (env.NODE_ENV === 'production' && config.jwtSecret === 'dev-secret-change-me') {
  console.warn('[config] JWT_SECRET не задан — используется небезопасное значение по умолчанию!');
}
