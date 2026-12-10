'use strict';
const env = require('./config/env');
const { pool } = require('./config/db');
const app = require('./app');
const { expireStaleBookings } = require('./services/queueService');

const server = app.listen(env.PORT, () => {
  console.log(`Barbershop queue API listening on :${env.PORT} (${env.NODE_ENV}, tz ${env.APP_TIMEZONE})`);
});

// Close queues left open from an earlier day (also done at join time; this keeps the table tidy).
const sweep = () => expireStaleBookings().then((n) => n && console.log(`Closed ${n} stale queue entries`)).catch(() => {});
sweep();
const sweeper = setInterval(sweep, 10 * 60 * 1000);
sweeper.unref();

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down...`);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => { await pool.end().catch(() => {}); process.exit(0); });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));
