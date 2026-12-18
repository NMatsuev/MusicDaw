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
};

if (env.NODE_ENV === 'production' && config.jwtSecret === 'dev-secret-change-me') {
  console.warn('[config] JWT_SECRET не задан — используется небезопасное значение по умолчанию!');
}
