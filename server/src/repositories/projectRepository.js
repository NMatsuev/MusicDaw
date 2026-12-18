import { query } from '../db/pool.js';

// Допустимые поля сортировки (имена колонок не берутся из запроса напрямую — защита от SQL-инъекций)
const SORT_COLUMNS = {
  updated: 'updated_at',
  created: 'created_at',
  name: 'lower(name)',
  bpm: 'bpm',
  tracks: 'tracks_count',
  notes: 'notes_count',
};

// Спецсимволы шаблона LIKE в строке поиска экранируются, чтобы «50%» искалось буквально
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

export async function listByUser(userId, { q, sort = 'updated', order = 'desc' } = {}) {
  const column = SORT_COLUMNS[sort] ?? SORT_COLUMNS.updated;
  const dir = order === 'asc' ? 'ASC' : 'DESC';
  const params = [userId];
  let where = 'user_id = $1';
  if (q) {
    params.push(`%${escapeLike(q)}%`);
    where += ` AND name ILIKE $${params.length}`;
  }
  const { rows } = await query(
    `SELECT project_id AS id, name, bpm, time_signature, length_bars, tracks_count, notes_count, created_at, updated_at
     FROM v_project_summary WHERE ${where}
     ORDER BY ${column} ${dir}, project_id ${dir}`,
    params,
  );
  return rows;
}

export async function create(userId, name) {
  const { rows } = await query('CALL sp_create_project($1::int, $2::varchar, NULL::int)', [userId, name]);
  return rows[0].p_project_id;
}

export async function getJson(userId, projectId) {
  const { rows } = await query('SELECT fn_get_project_json($1::int, $2::int) AS doc', [userId, projectId]);
  return rows[0].doc; // NULL для чужого / несуществующего проекта
}

// Вызывается внутри транзакции (client из withTransaction)
export async function save(client, userId, projectId, doc) {
  await client.query('CALL sp_save_project($1::int, $2::int, $3::jsonb)', [userId, projectId, JSON.stringify(doc)]);
  const { rows } = await client.query('SELECT updated_at FROM projects WHERE project_id = $1', [projectId]);
  return rows[0].updated_at;
}

export async function remove(client, userId, projectId) {
  const { rows } = await client.query('CALL sp_delete_project($1::int, $2::int, NULL::text[])', [userId, projectId]);
  return rows[0].p_file_paths || [];
}
