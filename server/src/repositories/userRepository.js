import { query } from '../db/pool.js';

export async function createUser({ login, email, passwordHash }) {
  const { rows } = await query(
    `INSERT INTO users (login, email, password_hash) VALUES ($1, $2, $3)
     RETURNING user_id AS id, login, email`,
    [login, email, passwordHash],
  );
  return rows[0];
}

export async function findByLoginOrEmail(value) {
  const { rows } = await query(
    `SELECT user_id AS id, login, email, password_hash
     FROM users WHERE lower(login) = lower($1) OR lower(email) = lower($1)
     LIMIT 1`,
    [value],
  );
  return rows[0] || null;
}
