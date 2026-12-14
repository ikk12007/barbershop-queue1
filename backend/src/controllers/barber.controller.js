'use strict';
const { query, withTransaction } = require('../config/db');
const env = require('../config/env');
const { ACTIVE_STATUSES } = require('../config/constants');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { todayInTz, addDays } = require('../utils/time');
const queue = require('../services/queueService');
const earnings = require('../services/earningsService');

// ----------------------------------------------------------------- queue
const getQueue = asyncHandler(async (req, res) => {
  res.json({ data: await queue.getBarberQueue(req.user.id) });
});

/** Quick-action buttons: waiting -> cutting -> almost_done -> completed (or cancelled). */
const addWalkIn = asyncHandler(async (req, res) => {
  const data = await queue.addWalkIn({
    barberId: req.user.id,
    haircutId: req.body.haircut_id,
    customerName: req.body.customer_name,
    note: req.body.note,
  });
  res.status(201).json({ data });
});

const setStatus = asyncHandler(async (req, res) => {
  const data = await queue.transition({ bookingId: req.params.id, actor: req.user, newStatus: req.body.status });
  res.json({ data });
});

// -------------------------------------------------------------- location & profile
const LOCATION_COLS = 'current_lat AS lat, current_lng AS lng, location_updated_at AS updated_at, is_on_break, avatar_url';

const getLocation = asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT ${LOCATION_COLS} FROM users WHERE id = $1`, [req.user.id]);
  res.json({ data: rows[0] });
});

/** The barber's chair position: what customers' radar is measured against. */
const setLocation = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE users SET current_lat = $2, current_lng = $3, location_updated_at = NOW()
      WHERE id = $1 RETURNING ${LOCATION_COLS}`,
    [req.user.id, req.body.lat, req.body.lng],
  );
  res.json({ data: rows[0] });
});

/** Stop sharing: the barber disappears from every customer's radar. */
const clearLocation = asyncHandler(async (req, res) => {
  await query(
    'UPDATE users SET current_lat = NULL, current_lng = NULL, location_updated_at = NULL WHERE id = $1',
    [req.user.id],
  );
  res.status(204).end();
});

/** Toggle barber break status (stops new bookings while keeping chair location visible). */
const setBreak = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE users SET is_on_break = $2 WHERE id = $1 RETURNING is_on_break`,
    [req.user.id, req.body.is_on_break],
  );
  res.json({ data: rows[0] });
});

/** Update barber profile photo (avatar). */
const setAvatar = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE users SET avatar_url = $2 WHERE id = $1 RETURNING avatar_url`,
    [req.user.id, req.body.avatar_url ?? null],
  );
  res.json({ data: rows[0] });
});

// -------------------------------------------------------------- days off
const getSchedule = asyncHandler(async (req, res) => {
  const today = todayInTz(env.APP_TIMEZONE);
  const from = req.query.from ?? today;
  const to = req.query.to ?? addDays(from, 120);
  const { rows } = await query(
    `SELECT day_off_date AS date, is_available FROM barber_schedules
      WHERE barber_id = $1 AND day_off_date BETWEEN $2::date AND $3::date ORDER BY day_off_date`,
    [req.user.id, from, to],
  );
  res.json({ data: rows });
});

/** Bulk upsert. { days: [{ date, is_available: false }] } marks days off; is_available: true clears one. */
const setSchedule = asyncHandler(async (req, res) => {
  const today = todayInTz(env.APP_TIMEZONE);
  const byDate = new Map();
  for (const d of req.body.days) byDate.set(d.date, d.is_available); // last entry for a date wins

  const past = [...byDate.keys()].filter((d) => d < today);
  if (past.length) throw new AppError(400, 'Days off cannot be changed for past dates', 'DATE_IN_PAST', { dates: past });

  const rows = await withTransaction(async (client) => {
    await client.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [req.user.id]);
    if (byDate.get(today) === false) {
      const busy = await client.query(
        `SELECT 1 FROM bookings WHERE barber_id = $1 AND queue_date = $2::date AND status = ANY($3::text[]) LIMIT 1`,
        [req.user.id, today, ACTIVE_STATUSES],
      );
      if (busy.rowCount) {
        throw new AppError(409, 'You still have customers in your queue today. Finish or cancel them first.', 'QUEUE_NOT_EMPTY');
      }
    }
    const res2 = await client.query(
      `INSERT INTO barber_schedules (barber_id, day_off_date, is_available)
       SELECT $1, d, a FROM unnest($2::date[], $3::boolean[]) AS t(d, a)
       ON CONFLICT (barber_id, day_off_date) DO UPDATE SET is_available = EXCLUDED.is_available
       RETURNING day_off_date AS date, is_available`,
      [req.user.id, [...byDate.keys()], [...byDate.values()]],
    );
    return res2.rows;
  });
  rows.sort((a, b) => (a.date < b.date ? -1 : 1));
  res.json({ data: rows });
});

// -------------------------------------------------------------- earnings
const getEarnings = asyncHandler(async (req, res) => {
  res.json({ data: await earnings.getEarnings(req.user.id, req.query.date) });
});

const getTransactions = asyncHandler(async (req, res) => {
  const { rows, has_more } = await earnings.listTransactions(req.user.id, req.query);
  res.json({ data: rows, meta: { limit: req.query.limit, offset: req.query.offset, has_more } });
});

// ---------------------------------------------------------------- skills
const listSkills = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT h.id AS haircut_id, h.name, h.price, h.duration_minutes, h.image_url, bs.portfolio_image_url
       FROM barber_skills bs JOIN haircuts h ON h.id = bs.haircut_id
      WHERE bs.barber_id = $1 ORDER BY h.id`, [req.user.id],
  );
  res.json({ data: rows });
});

/** Add a style this barber can cut, with their own sample photo of it (or replace that photo). */
const putSkill = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `INSERT INTO barber_skills (barber_id, haircut_id, portfolio_image_url) VALUES ($1, $2, $3)
     ON CONFLICT (barber_id, haircut_id) DO UPDATE SET portfolio_image_url = EXCLUDED.portfolio_image_url
     RETURNING haircut_id, portfolio_image_url`,
    [req.user.id, req.params.haircutId, req.body.portfolio_image_url ?? null],
  );
  res.json({ data: rows[0] });
});

const deleteSkill = asyncHandler(async (req, res) => {
  const { rowCount } = await query('DELETE FROM barber_skills WHERE barber_id = $1 AND haircut_id = $2',
    [req.user.id, req.params.haircutId]);
  if (!rowCount) throw new AppError(404, 'Skill not found', 'SKILL_NOT_FOUND');
  res.status(204).end();
});

module.exports = {
  getQueue, addWalkIn, setStatus, getLocation, setLocation, clearLocation, setBreak, setAvatar,
  getSchedule, setSchedule, getEarnings, getTransactions, listSkills, putSkill, deleteSkill,
};
