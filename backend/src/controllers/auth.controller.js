'use strict';
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../middleware/auth');

const PUBLIC_COLUMNS = 'id, gmail, first_name, last_name, birth_date, role, created_at';
// Compared against when the Gmail is unknown, so response time does not reveal which accounts exist.
const DUMMY_HASH = bcrypt.hashSync('timing-attack-dummy-password', env.BCRYPT_ROUNDS);

/** Public sign-up. Always a 'customer': the role is never read from the request. */
const register = asyncHandler(async (req, res) => {
  const { gmail, password, first_name, last_name, birth_date } = req.body;
  const hash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  // A duplicate Gmail violates uq_users_gmail, which the error handler turns into 409 GMAIL_TAKEN.
  const { rows } = await query(
    `INSERT INTO users (gmail, password_hash, first_name, last_name, birth_date, role)
     VALUES ($1, $2, $3, $4, $5, 'customer') RETURNING ${PUBLIC_COLUMNS}`,
    [gmail, hash, first_name, last_name, birth_date],
  );
  res.status(201).json({ data: { user: rows[0], token: signToken(rows[0]) } });
});

const login = asyncHandler(async (req, res) => {
  const { gmail, password } = req.body;
  const { rows } = await query(`SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE gmail = $1`, [gmail]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'Invalid Gmail or password', 'INVALID_CREDENTIALS');
  const { password_hash: _omit, ...safe } = user;
  res.json({ data: { user: safe, token: signToken(user) } });
});

const me = asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [req.user.id]);
  if (!rows.length) throw new AppError(401, 'Account no longer exists', 'INVALID_TOKEN');
  res.json({ data: rows[0] });
});

module.exports = { register, login, me };
