'use strict';
// Test environment: must be set before src/config/env is first required.
process.env.NODE_ENV = 'test';
process.env.DB_USER ??= 'barbershop';
process.env.DB_PASSWORD ??= 'testpw';
process.env.DB_NAME ??= 'barbershop';
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-test-1234';
process.env.BCRYPT_ROUNDS = '10';
process.env.APP_TIMEZONE = 'Asia/Bangkok';

const http = require('node:http');
const bcrypt = require('bcryptjs');
const { query, pool } = require('../src/config/db');
const app = require('../src/app');
const { signToken } = require('../src/middleware/auth');

const PASSWORD = 'Passw0rd!x';
const HASH = bcrypt.hashSync(PASSWORD, 10);
let counter = 0;

/** Integration fixture: in-process API server + rows that are removed again afterwards. */
class Fixture {
  constructor() { this.userIds = []; this.haircutIds = []; }

  async start() {
    try { await query('SELECT 1'); this.db = true; } catch { this.db = false; return this; }
    this.server = http.createServer(app);
    await new Promise((r) => this.server.listen(0, '127.0.0.1', r));
    this.base = `http://127.0.0.1:${this.server.address().port}`;
    return this;
  }

  async stop() {
    if (this.db) {
      const ids = this.userIds;
      await query('DELETE FROM bookings WHERE customer_id = ANY($1::int[]) OR barber_id = ANY($1::int[])', [ids]);
      await query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
      await query('DELETE FROM haircuts WHERE id = ANY($1::int[])', [this.haircutIds]);
      await new Promise((r) => this.server.close(r));
    }
    await pool.end();
  }

  /** Raw HTTP call. Returns { status, body }. */
  async call(method, path, { body, token } = {}) {
    const res = await fetch(this.base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json = null;
    try { json = await res.json(); } catch { /* 204 */ }
    return { status: res.status, body: json };
  }

  /** Insert a user straight into the database and sign a token for them. */
  async user({ role = 'customer', first = 'Test', last = 'User', at = null } = {}) {
    counter += 1;
    const gmail = `t${process.pid}x${counter}${Date.now() % 100000}@gmail.com`;
    const { rows } = await query(
      `INSERT INTO users (gmail, password_hash, first_name, last_name, birth_date, role, current_lat, current_lng, location_updated_at)
       VALUES ($1, $2, $3, $4, '1995-04-01', $5, $6, $7, CASE WHEN $6::float8 IS NULL THEN NULL ELSE NOW() END)
       RETURNING id, role`,
      [gmail, HASH, first, last, role, at?.lat ?? null, at?.lng ?? null],
    );
    this.userIds.push(rows[0].id);
    return { id: rows[0].id, gmail, token: signToken(rows[0]) };
  }

  async haircut({ name, price = 200, minutes = 30 } = {}) {
    counter += 1;
    const { rows } = await query(
      'INSERT INTO haircuts (name, price, duration_minutes) VALUES ($1, $2, $3) RETURNING id',
      [name ?? `Test cut ${process.pid}-${counter}-${Date.now()}`, price, minutes],
    );
    this.haircutIds.push(rows[0].id);
    return rows[0].id;
  }

  async skill(barberId, haircutId, photo = null) {
    await query('INSERT INTO barber_skills (barber_id, haircut_id, portfolio_image_url) VALUES ($1,$2,$3)', [barberId, haircutId, photo]);
  }
}

/** A point exactly `meters` from `base` along `bearingDeg`, computed by PostGIS (geodesic, WGS84). */
async function pointAt(base, meters, bearingDeg = 0) {
  const { rows } = await query(
    `SELECT ST_Y(p::geometry) AS lat, ST_X(p::geometry) AS lng
       FROM (SELECT ST_Project(ST_SetSRID(ST_MakePoint($2::float8, $1::float8), 4326)::geography,
                               $3::float8, radians($4::float8)) AS p) t`,
    [base.lat, base.lng, meters, bearingDeg],
  );
  return rows[0];
}

module.exports = { Fixture, pointAt, query, PASSWORD };
