'use strict';
const { query } = require('../config/db');
const { PROXIMITY_RADIUS_M } = require('../config/constants');
const asyncHandler = require('../utils/asyncHandler');
const { findNearbyBarbers } = require('../services/nearbyService');
const queue = require('../services/queueService');
const AppError = require('../utils/AppError');

const LOYALTY_CYCLE = 5;
const LOYALTY_DISCOUNT_BAHT = 50;

const listHaircuts = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    'SELECT id, name, description, price, duration_minutes, image_url FROM haircuts ORDER BY price, id',
  );
  res.json({ data: rows });
});

const getShopSettings = asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT key, value FROM shop_settings');
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json({
    data: {
      promptpay_id: map.promptpay_id ?? '0812345678',
      shop_name: map.shop_name ?? 'Barbershop Queue',
    },
  });
});

/**
 * GET /api/barbers/nearby?lat=&lng=
 * Only barbers within PROXIMITY_RADIUS_M from the given point are returned, nearest first.
 */
const nearby = asyncHandler(async (req, res) => {
  const barbers = await findNearbyBarbers({ lat: req.query.lat, lng: req.query.lng });
  res.json({ data: { radius_m: PROXIMITY_RADIUS_M, barbers } });
});

const joinQueue = asyncHandler(async (req, res) => {
  const { barber_id, haircut_id, lat, lng, note } = req.body;
  const booking = await queue.joinQueue({
    customerId: req.user.id, barberId: barber_id, haircutId: haircut_id, lat, lng, note,
  });
  res.status(201).json({ data: booking });
});

const queueBoard = asyncHandler(async (_req, res) => {
  res.json({ data: await queue.getQueueBoard() });
});

const active = asyncHandler(async (req, res) => {
  res.json({ data: await queue.getActiveForCustomer(req.user.id) });
});

const history = asyncHandler(async (req, res) => {
  const [listRes, countRes] = await Promise.all([
    query(
      `SELECT b.id, b.queue_number, b.queue_date, b.status, b.price_charged, b.created_at, b.completed_at,
              b.barber_id, (bu.first_name || ' ' || bu.last_name) AS barber_name, bu.avatar_url AS barber_avatar,
              b.haircut_id, h.name AS haircut_name, h.price AS haircut_price, h.duration_minutes, h.image_url AS haircut_image,
              r.rating AS review_rating, r.comment AS review_comment
         FROM bookings b
         JOIN users bu ON bu.id = b.barber_id
         JOIN haircuts h ON h.id = b.haircut_id
         LEFT JOIN reviews r ON r.booking_id = b.id
        WHERE b.customer_id = $1
          AND b.status IN ('completed', 'cancelled')
        ORDER BY b.created_at DESC
        LIMIT 30`,
      [req.user.id],
    ),
    query(
      `SELECT COUNT(*)::int AS completed_count, (SELECT COUNT(*)::int FROM reviews WHERE customer_id = $1) AS reviews_count
         FROM bookings
        WHERE customer_id = $1 AND status = 'completed'`,
      [req.user.id],
    ),
  ]);
  const completedCount = countRes.rows[0]?.completed_count ?? 0;
  const reviewsCount = countRes.rows[0]?.reviews_count ?? 0;
  res.json({
    data: {
      bookings: listRes.rows,
      loyalty: {
        completed_count: completedCount,
        reviews_count: reviewsCount,
        stamps: completedCount % LOYALTY_CYCLE,
        cycle_size: LOYALTY_CYCLE,
        rewards_earned: Math.floor(completedCount / LOYALTY_CYCLE),
        discount_baht: LOYALTY_DISCOUNT_BAHT,
      },
    },
  });
});

const getBooking = asyncHandler(async (req, res) => {
  res.json({ data: await queue.getBookingForUser(req.params.id, req.user) });
});

const cancel = asyncHandler(async (req, res) => {
  const data = await queue.transition({ bookingId: req.params.id, actor: req.user, newStatus: 'cancelled' });
  res.json({ data });
});

const createReview = asyncHandler(async (req, res) => {
  const bookingId = req.params.id;
  const { rows: bRows } = await query(
    'SELECT id, customer_id, barber_id, status FROM bookings WHERE id = $1',
    [bookingId],
  );
  if (!bRows.length || bRows[0].customer_id !== req.user.id) {
    throw new AppError(404, 'Booking not found', 'BOOKING_NOT_FOUND');
  }
  if (bRows[0].status !== 'completed') {
    throw new AppError(409, 'Only completed haircuts can be reviewed', 'REVIEW_NOT_ALLOWED');
  }
  try {
    const { rows } = await query(
      `INSERT INTO reviews (booking_id, customer_id, barber_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, booking_id, barber_id, rating, comment, created_at`,
      [bookingId, req.user.id, bRows[0].barber_id, req.body.rating, req.body.comment ?? ''],
    );
    res.status(201).json({ data: rows[0] });
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'You already reviewed this haircut', 'ALREADY_REVIEWED');
    throw err;
  }
});

const listBarberReviews = asyncHandler(async (req, res) => {
  const barberId = req.params.id;
  const [agg, list] = await Promise.all([
    query('SELECT ROUND(AVG(rating)::numeric, 1)::float8 AS average, COUNT(*)::int AS count FROM reviews WHERE barber_id = $1', [barberId]),
    query(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.first_name AS customer_name, h.name AS haircut_name
         FROM reviews r
         JOIN users u ON u.id = r.customer_id
         JOIN bookings b ON b.id = r.booking_id
         JOIN haircuts h ON h.id = b.haircut_id
        WHERE r.barber_id = $1
        ORDER BY r.created_at DESC LIMIT 20`,
      [barberId],
    ),
  ]);
  res.json({ data: { average: agg.rows[0].average ?? null, count: agg.rows[0].count, reviews: list.rows } });
});

async function assertBookingParticipant(bookingId, user) {
  const { rows } = await query(
    'SELECT id, customer_id, barber_id, status FROM bookings WHERE id = $1',
    [bookingId],
  );
  if (!rows.length) throw new AppError(404, 'Booking not found', 'BOOKING_NOT_FOUND');
  const b = rows[0];
  const isParticipant = (user.role === 'customer' && b.customer_id === user.id)
    || (user.role === 'barber' && b.barber_id === user.id);
  if (!isParticipant) throw new AppError(403, 'You do not have access to this chat', 'FORBIDDEN');
  return b;
}

const listMessages = asyncHandler(async (req, res) => {
  await assertBookingParticipant(req.params.id, req.user);
  const { rows } = await query(
    `SELECT m.id, m.booking_id, m.sender_id, m.sender_role, m.message, m.image_data, m.created_at,
            (u.first_name || ' ' || u.last_name) AS sender_name
       FROM booking_messages m
       JOIN users u ON u.id = m.sender_id
      WHERE m.booking_id = $1
      ORDER BY m.id ASC
      LIMIT 100`,
    [req.params.id],
  );
  res.json({ data: rows });
});

const sendMessage = asyncHandler(async (req, res) => {
  await assertBookingParticipant(req.params.id, req.user);
  const { rows } = await query(
    `INSERT INTO booking_messages (booking_id, sender_id, sender_role, message, image_data)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, booking_id, sender_id, sender_role, message, image_data, created_at`,
    [req.params.id, req.user.id, req.user.role, req.body.message ?? '', req.body.image_data ?? null],
  );
  const uRes = await query('SELECT first_name, last_name FROM users WHERE id = $1', [req.user.id]);
  const sender_name = uRes.rows.length ? `${uRes.rows[0].first_name} ${uRes.rows[0].last_name}` : '';
  res.status(201).json({ data: { ...rows[0], sender_name } });
});


const createReport = asyncHandler(async (req, res) => {
  const { barber_id, booking_id, reason, extra_amount, details } = req.body;
  const bCheck = await query(`SELECT id FROM users WHERE id = $1 AND role = 'barber'`, [barber_id]);
  if (!bCheck.rowCount) throw new AppError(404, 'Barber not found', 'BARBER_NOT_FOUND');

  if (booking_id != null) {
    const bk = await query('SELECT id, customer_id, barber_id FROM bookings WHERE id = $1', [booking_id]);
    if (!bk.rowCount || bk.rows[0].customer_id !== req.user.id || bk.rows[0].barber_id !== barber_id) {
      throw new AppError(404, 'Booking not found', 'BOOKING_NOT_FOUND');
    }
  }

  const { rows } = await query(
    `INSERT INTO barber_reports (booking_id, customer_id, barber_id, reason, extra_amount, details)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, booking_id, barber_id, reason, extra_amount, details, status, admin_note, created_at`,
    [booking_id ?? null, req.user.id, barber_id, reason, reason === 'overcharge' ? (extra_amount ?? null) : null, details],
  );
  res.status(201).json({ data: rows[0] });
});

const listMyReports = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT r.id, r.booking_id, r.barber_id, r.reason, r.extra_amount, r.details, r.status, r.admin_note,
            r.created_at, r.resolved_at,
            (bu.first_name || ' ' || bu.last_name) AS barber_name, bu.shop_name AS barber_shop_name
       FROM barber_reports r
       JOIN users bu ON bu.id = r.barber_id
      WHERE r.customer_id = $1
      ORDER BY r.created_at DESC
      LIMIT 30`,
    [req.user.id],
  );
  res.json({ data: rows });
});

module.exports = {
  listHaircuts, getShopSettings, queueBoard, nearby, joinQueue, active, history, getBooking, cancel,
  createReview, listBarberReviews, listMessages, sendMessage, createReport, listMyReports,
};
