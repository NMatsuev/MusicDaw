import { config } from './config.js';
import { pool } from './db/pool.js';
import { createApp } from './app.js';

const app = createApp();
const server = app.listen(config.port, () => console.log(`[server] http://0.0.0.0:${config.port}`));

const shutdown = () => server.close(() => pool.end().finally(() => process.exit(0)));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
