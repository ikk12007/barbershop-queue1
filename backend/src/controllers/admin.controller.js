'use strict';
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { buildUpdate } = require('../utils/sql');
const { todayInTz, addDays } = require('../utils/time');

const HAIRCUT_COLS = 'id, name, description, price, duration_minutes, image_url';
const ADMIN_COMMISSION_RATE = 0.03;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Barbers cannot self-register; an admin creates the account, then the barber shares a location and adds skills. */
const createBarber = asyncHandler(async (req, res) => {
  const { gmail, password, first_name, last_name, birth_date, national_id } = req.body;
  const hash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const { rows } = await query(
    `INSERT INTO users (gmail, password_hash, first_name, last_name, birth_date, national_id, role)
     VALUES ($1, $2, $3, $4, $5, $6, 'barber')
     RETURNING id, gmail, first_name, last_name, birth_date, national_id, role, open_time, close_time, created_at`,
    [gmail, hash, first_name, last_name, birth_date, national_id],
  );
  res.status(201).json({ data: rows[0] });
});

const listBarbers = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, gmail, first_name, last_name, national_id, is_on_break, avatar_url,
            shop_name, open_time, close_time,
            current_lat AS lat, current_lng AS lng, location_updated_at
       FROM users WHERE role = 'barber' ORDER BY id`,
  );
  res.json({ data: rows });
});

/** Admin sets a barber's shop location (pin) and opening/closing hours. */
const updateBarberShop = asyncHandler(async (req, res) => {
  const { lat, lng, shop_name, open_time, close_time } = req.body;
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const { rows } = await query(
    hasCoords
      ? `UPDATE users
            SET shop_name = $2, open_time = $3, close_time = $4,
                current_lat = $5, current_lng = $6, location_updated_at = NOW()
          WHERE id = $1 AND role = 'barber'
          RETURNING id, gmail, first_name, last_name, shop_name, open_time, close_time,
                    current_lat AS lat, current_lng AS lng, location_updated_at`
      : `UPDATE users
            SET shop_name = $2, open_time = $3, close_time = $4
          WHERE id = $1 AND role = 'barber'
          RETURNING id, gmail, first_name, last_name, shop_name, open_time, close_time,
                    current_lat AS lat, current_lng AS lng, location_updated_at`,
    hasCoords
      ? [req.params.id, shop_name || null, open_time, close_time, lat, lng]
      : [req.params.id, shop_name || null, open_time, close_time],
  );
  if (!rows.length) throw new AppError(404, 'Barber not found', 'NOT_A_BARBER');
  res.json({ data: rows[0] });
});

const createHaircut = asyncHandler(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `INSERT INTO haircuts (name, description, price, duration_minutes, image_url)
     VALUES ($1, $2, $3, $4, $5) RETURNING ${HAIRCUT_COLS}`,
    [b.name, b.description, b.price, b.duration_minutes, b.image_url ?? null],
  );
  res.status(201).json({ data: rows[0] });
});

const updateHaircut = asyncHandler(async (req, res) => {
  const q = buildUpdate('haircuts', req.params.id, req.body, ['name', 'description', 'price', 'duration_minutes', 'image_url']);
  const { rows } = await query(q.text, q.values);
  if (!rows.length) throw new AppError(404, 'Haircut not found', 'HAIRCUT_NOT_FOUND');
  const { id, name, description, price, duration_minutes, image_url } = rows[0];
  res.json({ data: { id, name, description, price, duration_minutes, image_url } });
});

/** A haircut that appears in any booking cannot be deleted (409 RESOURCE_IN_USE); history stays intact. */
const deleteHaircut = asyncHandler(async (req, res) => {
  const { rowCount } = await query('DELETE FROM haircuts WHERE id = $1', [req.params.id]);
  if (!rowCount) throw new AppError(404, 'Haircut not found', 'HAIRCUT_NOT_FOUND');
  res.status(204).end();
});

const getAnalytics = asyncHandler(async (_req, res) => {
  const today = todayInTz(env.APP_TIMEZONE);
  const weekStart = addDays(today, -6);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [summaryRes, userCountsRes, dailyRes, topBarbersRes, topHaircutsRes] = await Promise.all([
    query(
      `SELECT
         COALESCE(SUM(CASE WHEN queue_date = $1::date THEN price_charged ELSE 0 END), 0)::float8 AS today_revenue,
         COUNT(*) FILTER (WHERE queue_date = $1::date)::int AS today_cuts,
         COALESCE(SUM(CASE WHEN queue_date >= $2::date THEN price_charged ELSE 0 END), 0)::float8 AS week_revenue,
         COUNT(*) FILTER (WHERE queue_date >= $2::date)::int AS week_cuts,
         COALESCE(SUM(CASE WHEN queue_date >= $3::date THEN price_charged ELSE 0 END), 0)::float8 AS month_revenue,
         COUNT(*) FILTER (WHERE queue_date >= $3::date)::int AS month_cuts,
         COALESCE(SUM(price_charged), 0)::float8 AS total_revenue,
         COUNT(*)::int AS total_cuts
       FROM bookings
       WHERE status = 'completed'`,
      [today, weekStart, monthStart],
    ),
    query(
      `SELECT
         COUNT(*) FILTER (WHERE role = 'barber')::int AS total_barbers,
         COUNT(*) FILTER (WHERE role = 'barber' AND current_lat IS NOT NULL)::int AS active_barbers,
         COUNT(*) FILTER (WHERE role = 'customer')::int AS total_customers
       FROM users`,
    ),
    query(
      `SELECT queue_date::text AS date, COALESCE(SUM(price_charged), 0)::float8 AS revenue, COUNT(*)::int AS cuts
         FROM bookings
        WHERE status = 'completed' AND queue_date BETWEEN $1::date AND $2::date
        GROUP BY queue_date
        ORDER BY queue_date ASC`,
      [weekStart, today],
    ),
    query(
      `SELECT u.id, (u.first_name || ' ' || u.last_name) AS name, u.avatar_url, u.shop_name,
              COUNT(b.id)::int AS cuts,
              COALESCE(SUM(b.price_charged), 0)::float8 AS revenue,
              (SELECT ROUND(AVG(r.rating)::numeric, 1)::float8 FROM reviews r WHERE r.barber_id = u.id) AS rating_avg
         FROM users u
         LEFT JOIN bookings b ON b.barber_id = u.id AND b.status = 'completed'
        WHERE u.role = 'barber'
        GROUP BY u.id
        ORDER BY revenue DESC, cuts DESC, u.id ASC`,
    ),
    query(
      `SELECT h.id, h.name, h.price,
              COUNT(b.id)::int AS cuts,
              COALESCE(SUM(b.price_charged), 0)::float8 AS revenue
         FROM haircuts h
         LEFT JOIN bookings b ON b.haircut_id = h.id AND b.status = 'completed'
        GROUP BY h.id
        ORDER BY cuts DESC, revenue DESC, h.id ASC
        LIMIT 10`,
    ),
  ]);

  const dailyMap = new Map(dailyRes.rows.map((r) => [r.date, r]));
  const daily = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    const hit = dailyMap.get(d);
    daily.push({ date: d, revenue: hit?.revenue ?? 0, cuts: hit?.cuts ?? 0 });
  }

  const s = summaryRes.rows[0];
  const topBarbers = topBarbersRes.rows.map((b) => {
    const commission = round2(b.revenue * ADMIN_COMMISSION_RATE);
    return {
      ...b,
      admin_commission: commission,
      barber_net: round2(b.revenue - commission),
    };
  });

  res.json({
    data: {
      today,
      commission_rate: ADMIN_COMMISSION_RATE,
      summary: {
        ...s,
        ...userCountsRes.rows[0],
        today_commission: round2(s.today_revenue * ADMIN_COMMISSION_RATE),
        week_commission: round2(s.week_revenue * ADMIN_COMMISSION_RATE),
        month_commission: round2(s.month_revenue * ADMIN_COMMISSION_RATE),
        total_commission: round2(s.total_revenue * ADMIN_COMMISSION_RATE),
      },
      daily,
      top_barbers: topBarbers,
      top_haircuts: topHaircutsRes.rows,
    },
  });
});

const updateSettings = asyncHandler(async (req, res) => {
  const promptpayId = req.body.promptpay_id.replace(/[^0-9]/g, '');
  await query(
    `INSERT INTO shop_settings (key, value, updated_at) VALUES ('promptpay_id', $1, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [promptpayId],
  );
  if (req.body.shop_name) {
    await query(
      `INSERT INTO shop_settings (key, value, updated_at) VALUES ('shop_name', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [req.body.shop_name],
    );
  }
  const { rows } = await query('SELECT key, value FROM shop_settings');
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json({
    data: {
      promptpay_id: map.promptpay_id ?? '0812345678',
      shop_name: map.shop_name ?? 'Barbershop Queue',
    },
  });
});

module.exports = {
  createBarber, listBarbers, updateBarberShop, createHaircut, updateHaircut, deleteHaircut,
  getAnalytics, updateSettings,
};
