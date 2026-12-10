'use strict';
const { Pool, types } = require('pg');
const env = require('./env');

// NUMERIC -> JS number, DATE -> 'YYYY-MM-DD' string (no timezone shifting).
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(1082, (v) => v);

const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => console.error('Unexpected idle PG client error:', err.message));

const query = (text, params) => pool.query(text, params);

/**
 * Runs `fn(client)` inside a transaction (BEGIN ... COMMIT).
 * Any thrown error triggers ROLLBACK and is re-thrown.
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* connection already broken */ }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
