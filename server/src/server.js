import http from 'node:http';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { createApp } from './app.js';
import { attachWebSocket, closeHub } from './realtime/hub.js';

const server = http.createServer(createApp());
attachWebSocket(server); // уведомления: ws://<хост>/api/ws
server.listen(config.port, () => console.log(`[server] http://0.0.0.0:${config.port}`));

const shutdown = async () => {
  await closeHub();
  server.close(() => pool.end().finally(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
