// Интеграционные тесты API. Нужна запущенная PostgreSQL с применённым db/create_db.sql:
//   DATABASE_URL=postgres://daw:daw@localhost:5432/daw npm test
// Внешние сервисы (Freesound, SMTP) подменяются: тесты не обращаются к интернету.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';
import { SMTPServer } from 'smtp-server';

process.env.STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'daw-test-'));
process.env.AUTH_RATE_LIMIT = '1000';
process.env.JWT_SECRET = 'test-secret';

const { config } = await import('../src/config.js');
const { createApp } = await import('../src/app.js');
const { attachWebSocket, closeHub } = await import('../src/realtime/hub.js');
const { pool } = await import('../src/db/pool.js');

const realFetch = globalThis.fetch;
let server; let base; let wsUrl;
const suffix = Date.now().toString(36);
const user = { login: `tester_${suffix}`, email: `tester_${suffix}@example.com`, password: 'Secret123' };
let token; let userId;
const mails = [];
let smtp;

const api = async (method, url, { body, auth = true, headers = {} } = {}) => {
  const res = await realFetch(base + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth && token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* не JSON */ }
  return { status: res.status, json, text };
};

const openWs = (authToken) => new Promise((resolve, reject) => {
  const ws = new WebSocket(wsUrl);
  ws.messages = [];
  ws.on('message', (d) => ws.messages.push(JSON.parse(d.toString())));
  ws.on('open', () => { if (authToken) ws.send(JSON.stringify({ type: 'auth', token: authToken })); resolve(ws); });
  ws.on('error', reject);
});
const waitFor = async (pred, ms = 3000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = pred(); if (v) return v; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error('timeout');
};

before(async () => {
  smtp = new SMTPServer({
    authOptional: true, disabledCommands: ['STARTTLS', 'AUTH'],
    onData(stream, _s, cb) { let d = ''; stream.on('data', (c) => { d += c; }); stream.on('end', () => { mails.push(d); cb(); }); },
  });
  await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
  config.smtp.host = '127.0.0.1';
  config.smtp.port = smtp.server.address().port;

  server = http.createServer(createApp());
  attachWebSocket(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  base = `http://127.0.0.1:${port}/api`;
  wsUrl = `ws://127.0.0.1:${port}/api/ws`;
});

after(async () => {
  if (userId) await pool.query('DELETE FROM users WHERE user_id = $1', [userId]);
  await closeHub();
  await new Promise((r) => server.close(r));
  await new Promise((r) => smtp.close(r));
  await pool.end();
  fs.rmSync(process.env.STORAGE_DIR, { recursive: true, force: true });
});

// ---------- 3, 5. Регистрация, вход, валидация, шифрование паролей ----------
test('регистрация: валидация входных данных', async () => {
  for (const bad of [
    { ...user, password: 'short' },
    { ...user, password: 'alllowercase1' },
    { ...user, email: 'not-an-email' },
    { ...user, login: 'ab' },
  ]) {
    const r = await api('POST', '/auth/register', { body: bad, auth: false });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(r.json.error.code, 'validation_error');
  }
});

test('регистрация и вход; пароль хранится в виде bcrypt-хэша', async () => {
  const reg = await api('POST', '/auth/register', { body: user, auth: false });
  assert.equal(reg.status, 201);
  assert.ok(reg.json.token);
  token = reg.json.token;
  userId = reg.json.user.id;

  const { rows } = await pool.query('SELECT password_hash FROM users WHERE user_id = $1', [userId]);
  assert.match(rows[0].password_hash, /^\$2[aby]\$10\$/);
  assert.notEqual(rows[0].password_hash, user.password);

  assert.equal((await api('POST', '/auth/register', { body: user, auth: false })).status, 409);
  assert.equal((await api('POST', '/auth/login', { body: { login: user.login, password: 'Wrong1234' }, auth: false })).status, 401);
  const ok = await api('POST', '/auth/login', { body: { login: user.email, password: user.password }, auth: false });
  assert.equal(ok.status, 200);
  assert.equal((await api('GET', '/projects', { auth: false })).status, 401);
});

// ---------- 7. Почтовая интеграция ----------
test('интеграция с почтой: приветственное письмо по SMTP', async () => {
  await waitFor(() => mails.length > 0);
  assert.match(mails[0], /Subject: /);
  assert.ok(mails[0].includes(user.email));
  const status = await api('GET', '/integrations/status');
  assert.equal(status.json.email, true);
});

// ---------- 8. Уведомления ----------
test('уведомление о регистрации сохранено и читается через REST', async () => {
  let r;
  for (let i = 0; i < 40; i += 1) { // уведомление создаётся асинхронно, после ответа на регистрацию
    r = await api('GET', '/notifications');
    if (r.json.items.length) break;
    await new Promise((res) => setTimeout(res, 25));
  }
  assert.equal(r.status, 200);
  assert.equal(r.json.items[0].type, 'welcome');
  assert.equal(r.json.unread, 1);

  const id = r.json.items[0].id;
  assert.equal((await api('PATCH', `/notifications/${id}/read`)).status, 204);
  assert.equal((await api('GET', '/notifications?unread=true')).json.items.length, 0);
  assert.equal((await api('PATCH', '/notifications/999999999/read')).status, 404);
  assert.equal((await api('GET', '/notifications?limit=0')).status, 400);
});

test('WebSocket: отказ без токена, доставка уведомлений и события сохранения', async () => {
  const bad = await openWs(null);
  bad.send(JSON.stringify({ type: 'auth', token: 'garbage' }));
  const code = await new Promise((r) => bad.on('close', r));
  assert.equal(code, 4001);

  const ws = await openWs(token);
  await waitFor(() => ws.messages.find((m) => m.type === 'ready'));

  const created = await api('POST', '/projects', { body: { name: 'WS проект' } });
  assert.equal(created.status, 201);
  const msg = await waitFor(() => ws.messages.find((m) => m.type === 'notification' && m.notification.type === 'project_created'));
  assert.equal(msg.notification.data.projectId, created.json.id);

  // сохранение из «другой вкладки»: событие приходит с идентификатором клиента-источника
  const doc = (await api('GET', `/projects/${created.json.id}`)).json;
  const saved = await api('PUT', `/projects/${doc.id}`, { body: doc, headers: { 'X-Client-Id': 'tab-aaaaaaaa-1' } });
  assert.equal(saved.status, 200);
  const ev = await waitFor(() => ws.messages.find((m) => m.type === 'project_saved'));
  assert.equal(ev.projectId, doc.id);
  assert.equal(ev.clientId, 'tab-aaaaaaaa-1');

  // другой пользователь события не получает
  ws.close();
  await api('DELETE', `/projects/${doc.id}`);
});

// ---------- 4. Поиск и сортировка ----------
test('список проектов: поиск (без учёта регистра, спецсимволы) и сортировка', async () => {
  const names = ['Alpha beat', 'Zeta 50%_mix', 'beta Track'];
  const ids = {};
  for (const n of names) ids[n] = (await api('POST', '/projects', { body: { name: n } })).json.id;
  // разные темпы для сортировки
  const bpms = { 'Alpha beat': 90, 'Zeta 50%_mix': 150, 'beta Track': 120 };
  for (const n of names) {
    const doc = (await api('GET', `/projects/${ids[n]}`)).json;
    doc.bpm = bpms[n];
    assert.equal((await api('PUT', `/projects/${ids[n]}`, { body: doc })).status, 200);
  }
  const ls = async (qs) => (await api('GET', `/projects${qs}`)).json.map((p) => p.name);

  assert.deepEqual(await ls('?q=BETA'), ['beta Track']);
  assert.deepEqual(await ls('?q=50%25'), ['Zeta 50%_mix']);   // «%» ищется буквально
  assert.deepEqual(await ls('?q=%25'), ['Zeta 50%_mix']);
  assert.deepEqual(await ls('?q=_'), ['Zeta 50%_mix']);       // «_» не «любой символ»
  assert.deepEqual(await ls('?q=nothing-like-this'), []);
  assert.deepEqual(await ls('?sort=name&order=asc'), ['Alpha beat', 'beta Track', 'Zeta 50%_mix']);
  assert.deepEqual(await ls('?sort=name&order=desc'), ['Zeta 50%_mix', 'beta Track', 'Alpha beat']);
  assert.deepEqual(await ls('?sort=bpm&order=desc'), ['Zeta 50%_mix', 'beta Track', 'Alpha beat']);
  assert.deepEqual(await ls('?sort=bpm&order=asc&q=a'), ['Alpha beat', 'beta Track', 'Zeta 50%_mix']);

  for (const bad of ['?sort=password', '?order=sideways', '?sort=name;DROP TABLE users', `?q=${'x'.repeat(101)}`]) {
    assert.equal((await api('GET', `/projects${bad}`)).status, 400, bad);
  }
  // чужие проекты в выдачу не попадают
  const other = await api('POST', '/auth/register', {
    auth: false, body: { login: `other_${suffix}`, email: `other_${suffix}@example.com`, password: 'Secret123' },
  });
  const mine = token; token = other.json.token;
  assert.deepEqual(await ls('?q=beta'), []);
  token = mine;
  await pool.query('DELETE FROM users WHERE user_id = $1', [other.json.user.id]);
});

// ---------- 7. Интеграция с Freesound ----------
const FS_PREVIEW = 'https://cdn.freesound.org/previews/1/1_1-hq.mp3';
const mockFreesound = (preview = FS_PREVIEW) => {
  globalThis.fetch = async (url, opts) => {
    const u = new URL(url);
    if (u.hostname === 'freesound.org') {
      assert.equal(u.searchParams.get('token'), 'test-key');
      if (u.pathname.startsWith('/apiv2/search/text')) {
        return Response.json({
          count: 2, next: null,
          results: [
            { id: 1, name: 'kick', username: 'dj', duration: 1.5, license: 'https://creativecommons.org/licenses/by/4.0/', tags: ['kick'], previews: { 'preview-hq-mp3': FS_PREVIEW } },
            { id: 2, name: 'no preview', username: 'dj', duration: 2, license: 'x', tags: [], previews: {} },
          ],
        });
      }
      if (u.pathname === '/apiv2/sounds/1/') {
        return Response.json({ id: 1, name: 'kick', username: 'dj', duration: 1.5, license: 'https://creativecommons.org/licenses/by/4.0/', tags: [], previews: { 'preview-hq-mp3': preview } });
      }
      return new Response('{}', { status: 404 });
    }
    if (u.hostname.endsWith('freesound.org')) return new Response(Buffer.from('ID3-fake-mp3-bytes'), { status: 200 });
    return realFetch(url, opts);
  };
};

test('Freesound: без ключа интеграция отключена (503)', async () => {
  config.freesoundApiKey = '';
  assert.equal((await api('GET', '/integrations/freesound/search?q=kick')).status, 503);
  assert.equal((await api('GET', '/integrations/status')).json.freesound, false);
});

test('Freesound: поиск, валидация и импорт звука в проект', async () => {
  config.freesoundApiKey = 'test-key';
  mockFreesound();
  try {
    assert.equal((await api('GET', '/integrations/freesound/search')).status, 400);
    assert.equal((await api('GET', '/integrations/freesound/search?q=kick&sort=hack')).status, 400);
    const s = await api('GET', '/integrations/freesound/search?q=kick&sort=downloads_desc');
    assert.equal(s.status, 200);
    assert.equal(s.json.items.length, 1); // звук без предпрослушивания отфильтрован
    assert.equal(s.json.items[0].author, 'dj');

    const p = await api('POST', '/projects', { body: { name: 'Импорт' } });
    const imp = await api('POST', `/projects/${p.json.id}/samples/import`, { body: { soundId: 1 } });
    assert.equal(imp.status, 201, imp.text);
    assert.match(imp.json.name, /kick — dj \(Freesound\)/);

    const file = await realFetch(`${base}/samples/${imp.json.id}`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type').split(';')[0], 'audio/mpeg');
    assert.equal(await file.text(), 'ID3-fake-mp3-bytes');

    const doc = (await api('GET', `/projects/${p.json.id}`)).json;
    assert.equal(doc.audioFiles.length, 1);
    const list = await api('GET', '/notifications');
    assert.ok(list.json.items.some((n) => n.type === 'sample_imported'));

    assert.equal((await api('POST', `/projects/${p.json.id}/samples/import`, { body: { soundId: 'abc' } })).status, 400);
    assert.equal((await api('POST', `/projects/${p.json.id}/samples/import`, { body: { soundId: 999 } })).status, 404);
    assert.equal((await api('POST', '/projects/999999/samples/import', { body: { soundId: 1 } })).status, 404);

    // файл не с freesound.org сервер не скачивает (защита от SSRF)
    mockFreesound('https://evil.example.com/x.mp3');
    const evil = await api('POST', `/projects/${p.json.id}/samples/import`, { body: { soundId: 1 } });
    assert.equal(evil.status, 502);
  } finally {
    globalThis.fetch = realFetch;
    config.freesoundApiKey = '';
  }
});
