import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

// WebSocket-хаб: доставляет события конкретному пользователю во все его открытые вкладки.
// Протокол (JSON):
//   клиент -> сервер: { type: 'auth', token }              — первое сообщение, в течение 5 секунд
//   сервер -> клиент: { type: 'ready' }                     — токен принят
//   сервер -> клиент: { type: 'notification', notification } — сохранённое уведомление
//   сервер -> клиент: { type: 'project_saved', projectId, updatedAt, clientId } — проект сохранён в другой вкладке
// Токен передаётся сообщением, а не в адресе, чтобы он не попадал в журналы прокси.
const AUTH_TIMEOUT_MS = 5000;
const HEARTBEAT_MS = 30000;
const MAX_CONNECTIONS_PER_USER = 10;

const sockets = new Map(); // userId -> Set<WebSocket>
let wss = null;
let heartbeat = null;

export function attachWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/api/ws', maxPayload: 4096 });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.userId = null;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => {});

    const timer = setTimeout(() => { if (!ws.userId) ws.close(4001, 'auth timeout'); }, AUTH_TIMEOUT_MS);

    ws.on('message', (raw) => {
      if (ws.userId) return; // после авторизации входящие сообщения не обрабатываются
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return ws.close(4000, 'bad message'); }
      if (msg?.type !== 'auth' || typeof msg.token !== 'string') return ws.close(4000, 'bad message');
      try {
        const payload = jwt.verify(msg.token, config.jwtSecret, { algorithms: ['HS256'] });
        const userId = Number(payload.sub);
        const set = sockets.get(userId) ?? new Set();
        if (set.size >= MAX_CONNECTIONS_PER_USER) return ws.close(4003, 'too many connections');
        ws.userId = userId;
        set.add(ws);
        sockets.set(userId, set);
        clearTimeout(timer);
        ws.send(JSON.stringify({ type: 'ready' }));
      } catch {
        ws.close(4001, 'unauthorized');
      }
    });

    ws.on('close', () => {
      clearTimeout(timer);
      if (!ws.userId) return;
      const set = sockets.get(ws.userId);
      set?.delete(ws);
      if (set && set.size === 0) sockets.delete(ws.userId);
    });
  });

  // «Живые» соединения проверяются ping/pong, оборванные закрываются
  heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  return wss;
}

export function sendToUser(userId, payload) {
  const set = sockets.get(Number(userId));
  if (!set) return 0;
  const data = JSON.stringify(payload);
  let n = 0;
  for (const ws of set) {
    if (ws.readyState === ws.OPEN) { ws.send(data); n += 1; }
  }
  return n;
}

export function closeHub() {
  if (heartbeat) clearInterval(heartbeat);
  if (wss) for (const ws of wss.clients) ws.terminate();
  return new Promise((resolve) => (wss ? wss.close(() => resolve()) : resolve()));
}
