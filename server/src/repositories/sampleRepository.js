import { query } from '../db/pool.js';

export async function register(client, userId, projectId, m) {
  const { rows } = await client.query(
    'CALL sp_register_audio_file($1::int, $2::int, $3::varchar, $4::varchar, $5::varchar, $6::bigint, $7::numeric, $8::int, $9::varchar, NULL::int)',
    [userId, projectId, m.name, m.path, m.mime, m.size, m.durationSec, m.sampleRate ?? null, m.source],
  );
  return rows[0].p_file_id;
}

// Файл доступен только владельцу проекта
export async function findForUser(fileId, userId) {
  const { rows } = await query(
    `SELECT f.storage_path, f.mime_type, f.original_name
     FROM audio_files f JOIN projects p ON p.project_id = f.project_id
     WHERE f.file_id = $1 AND p.user_id = $2`,
    [fileId, userId],
  );
  return rows[0] || null;
}
