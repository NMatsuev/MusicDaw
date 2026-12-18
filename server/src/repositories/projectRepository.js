import { query } from '../db/pool.js';

export async function listByUser(userId) {
  const { rows } = await query(
    `SELECT project_id AS id, name, bpm, time_signature, length_bars, tracks_count, notes_count, updated_at
     FROM v_project_summary WHERE user_id = $1 ORDER BY updated_at DESC`,
    [userId],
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
