'use strict';
const { query, withTransaction } = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { todayInTz } = require('../utils/time');
const { PROXIMITY_RADIUS_M, ACTIVE_STATUSES, TRANSITIONS } = require('../config/constants');
const { remainingMinutes, estimateWaitMinutes } = require('./waitEstimate');

const shopToday = (now = new Date()) => todayInTz(env.APP_TIMEZONE, now);
const inChair = (e) => (e.status === 'cutting' || e.status === 'almost_done' ? 1 : 0);

// One shape for every place a booking is shown. The photo is the barber's own sample of that style,
// falling back to the catalogue photo.
const VIEW_SQL = `
  SELECT b.id, b.status, b.queue_number, b.queue_date, b.price_charged,
         b.created_at, b.started_at, b.completed_at, b.customer_id, b.barber_id, b.haircut_id,
         h.name AS haircut_name, h.duration_minutes,
         COALESCE(bs.portfolio_image_url, h.image_url) AS haircut_image_url,
         bu.first_name AS barber_first_name, bu.last_name AS barber_last_name,
         bu.shop_name AS barber_shop_name, bu.open_time AS barber_open_time, bu.close_time AS barber_close_time,
         ST_Y(bu.location::geometry) AS barber_lat, ST_X(bu.location::geometry) AS barber_lng,
         COALESCE(cu.first_name, b.walk_in_name, 'ลูกค้าหน้าร้าน') AS customer_first_name,
         b.walk_in_name, b.note
    FROM bookings b
    JOIN haircuts h ON h.id = b.haircut_id
    JOIN users   bu ON bu.id = b.barber_id
    LEFT JOIN users cu ON cu.id = b.customer_id
    LEFT JOIN barber_skills bs ON bs.barber_id = b.barber_id AND bs.haircut_id = b.haircut_id`;

function toView(r) {
  return {
    id: r.id,
    status: r.status,
    queue_number: r.queue_number,
    queue_date: r.queue_date,
    price_charged: r.price_charged,
    created_at: r.created_at,
    started_at: r.started_at,
    completed_at: r.completed_at,
    ahead: 0,
    estimated_wait_minutes: 0,
    haircut: { id: r.haircut_id, name: r.haircut_name, duration_minutes: r.duration_minutes, image_url: r.haircut_image_url },
    barber: {
      id: r.barber_id,
      name: `${r.barber_first_name} ${r.barber_last_name}`,
      shop_name: r.barber_shop_name ?? null,
      open_time: r.barber_open_time ?? '09:00',
      close_time: r.barber_close_time ?? '20:00',
      lat: r.barber_lat != null ? Number(r.barber_lat) : null,
      lng: r.barber_lng != null ? Number(r.barber_lng) : null,
    },
    customer: { name: r.customer_first_name }, // first name or walk-in label
    is_walk_in: r.customer_id == null,
    note: r.note ?? '',
  };
}

/** Adds "how many are ahead" and the wait estimate to a booking that is still in the queue. */
async function decorate(db, row, now = new Date()) {
  const view = toView(row);
  if (!ACTIVE_STATUSES.includes(row.status)) return view;
  const { rows } = await db.query(
    `SELECT b.status, b.started_at, h.duration_minutes
       FROM bookings b JOIN haircuts h ON h.id = b.haircut_id
      WHERE b.barber_id = $1 AND b.queue_date = $2::date
        AND b.status = ANY($3::text[]) AND b.queue_number < $4`,
    [row.barber_id, row.queue_date, ACTIVE_STATUSES, row.queue_number],
  );
  view.ahead = rows.length;
  view.estimated_wait_minutes = estimateWaitMinutes(rows, now);
  view.estimated_finish_minutes = Math.ceil(view.estimated_wait_minutes + remainingMinutes(row, now) - 1e-6);
  return view;
}

/** Queues are same-day: anything still unfinished from an earlier day is closed so it cannot block people. */
async function expireStaleBookings(db = { query }, today = shopToday()) {
  const res = await db.query(
    `UPDATE bookings SET status = 'cancelled'
      WHERE status = ANY($1::text[]) AND queue_date < $2::date`,
    [ACTIVE_STATUSES, today],
  );
  return res.rowCount;
}

// =====================================================================
//  JOIN A QUEUE  (one transaction; barber row lock serialises joiners)
// =====================================================================
async function joinQueue({ customerId, barberId, haircutId, lat, lng, note = '' }) {
  const today = shopToday();
  const cleanNote = String(note ?? '').trim().slice(0, 200);

  const bookingId = await withTransaction(async (client) => {
    await expireStaleBookings(client, today);

    // Lock the barber: queue numbers and the one-queue-per-customer rule are decided one joiner at a time.
    const barber = await client.query(`SELECT id, is_on_break FROM users WHERE id = $1 AND role = 'barber' FOR UPDATE`, [barberId]);
    if (!barber.rowCount) throw new AppError(404, 'Barber not found', 'BARBER_NOT_FOUND');

    // The 30 m rule, decided by PostGIS against the barber's stored location.
    const prox = await client.query(
      `SELECT (u.location IS NOT NULL) AS has_location,
              COALESCE(ST_DWithin(u.location, me.g, $4::float8), FALSE) AS within
         FROM users u
        CROSS JOIN (SELECT ST_SetSRID(ST_MakePoint($3::float8, $2::float8), 4326)::geography AS g) me
        WHERE u.id = $1`,
      [barberId, lat, lng, PROXIMITY_RADIUS_M],
    );
    if (!prox.rows[0].has_location) {
      throw new AppError(409, 'This barber is not sharing a location right now', 'BARBER_LOCATION_UNKNOWN');
    }
    if (!prox.rows[0].within) {
      // Deliberately no distance in the answer: it would let a caller measure where a barber is.
      throw new AppError(403, `You need to be within ${PROXIMITY_RADIUS_M} meters of the barber to join the queue`, 'OUT_OF_RANGE');
    }

    const off = await client.query(
      `SELECT 1 FROM barber_schedules WHERE barber_id = $1 AND day_off_date = $2::date AND is_available = FALSE`,
      [barberId, today],
    );
    if (off.rowCount) throw new AppError(409, 'This barber is off today', 'BARBER_DAY_OFF');
    if (barber.rows[0].is_on_break) throw new AppError(409, 'This barber is currently on a break', 'BARBER_ON_BREAK');

    const skill = await client.query(
      `SELECT h.price FROM barber_skills bs JOIN haircuts h ON h.id = bs.haircut_id
        WHERE bs.barber_id = $1 AND bs.haircut_id = $2`,
      [barberId, haircutId],
    );
    if (!skill.rowCount) throw new AppError(400, 'This barber does not offer the selected haircut', 'SKILL_MISMATCH');

    const existing = await client.query(
      `SELECT id FROM bookings WHERE customer_id = $1 AND status = ANY($2::text[]) LIMIT 1`,
      [customerId, ACTIVE_STATUSES],
    );
    if (existing.rowCount) {
      throw new AppError(409, 'You are already waiting in a queue', 'ALREADY_IN_QUEUE', { booking_id: existing.rows[0].id });
    }

    const next = await client.query(
      `SELECT COALESCE(MAX(queue_number), 0) + 1 AS n FROM bookings WHERE barber_id = $1 AND queue_date = $2::date`,
      [barberId, today],
    );
    const ins = await client.query(
      `INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date, note)
       VALUES ($1, $2, $3, $4, $5, $6::date, $7) RETURNING id`,
      [customerId, barberId, haircutId, skill.rows[0].price, next.rows[0].n, today, cleanNote],
    );
    return ins.rows[0].id;
  });

  return getBookingView(bookingId);
}


// =====================================================================
//  ADD WALK-IN CUSTOMER (barber adds a walk-in into the same serialised queue)
// =====================================================================
async function addWalkIn({ barberId, haircutId, customerName, note = '' }) {
  const today = shopToday();
  const label = (customerName ?? '').trim() || 'ลูกค้าหน้าร้าน';
  const cleanNote = String(note ?? '').trim().slice(0, 200);

  const bookingId = await withTransaction(async (client) => {
    await expireStaleBookings(client, today);
    const barber = await client.query(`SELECT id FROM users WHERE id = $1 AND role = 'barber' FOR UPDATE`, [barberId]);
    if (!barber.rowCount) throw new AppError(404, 'Barber not found', 'BARBER_NOT_FOUND');

    const cut = await client.query(`SELECT price FROM haircuts WHERE id = $1`, [haircutId]);
    if (!cut.rowCount) throw new AppError(404, 'Haircut not found', 'HAIRCUT_NOT_FOUND');

    const next = await client.query(
      `SELECT COALESCE(MAX(queue_number), 0) + 1 AS n FROM bookings WHERE barber_id = $1 AND queue_date = $2::date`,
      [barberId, today],
    );
    const ins = await client.query(
      `INSERT INTO bookings (customer_id, walk_in_name, barber_id, haircut_id, price_charged, queue_number, queue_date, note)
       VALUES (NULL, $1, $2, $3, $4, $5, $6::date, $7) RETURNING id`,
      [label, barberId, haircutId, cut.rows[0].price, next.rows[0].n, today, cleanNote],
    );
    return ins.rows[0].id;
  });

  return getBookingView(bookingId);
}

// =====================================================================
//  STATUS CHANGES  waiting -> cutting -> almost_done -> completed (+ cancelled)
// =====================================================================
async function transition({ bookingId, actor, newStatus }) {
  await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, status, customer_id, barber_id FROM bookings WHERE id = $1 FOR UPDATE`, [bookingId],
    );
    if (!rows.length) throw new AppError(404, 'Booking not found', 'BOOKING_NOT_FOUND');
    const b = rows[0];

    if (actor.role === 'barber' && b.barber_id !== actor.id) {
      throw new AppError(403, 'This booking belongs to another barber', 'FORBIDDEN');
    }
    if (actor.role === 'customer') {
      if (b.customer_id !== actor.id) throw new AppError(403, 'This is not your booking', 'FORBIDDEN');
      if (newStatus !== 'cancelled') throw new AppError(403, 'Customers can only leave the queue', 'FORBIDDEN');
      if (b.status !== 'waiting') {
        throw new AppError(409, 'You can only leave the queue before your cut starts', 'CANNOT_CANCEL_NOW');
      }
    }
    if (!TRANSITIONS[b.status].includes(newStatus)) {
      throw new AppError(409, `Cannot change status from '${b.status}' to '${newStatus}'`,
        'INVALID_STATUS_TRANSITION', { allowed: TRANSITIONS[b.status] });
    }

    // uq_one_in_chair (partial unique index) rejects a second customer in the chair -> 409 CHAIR_BUSY.
    await client.query(
      `UPDATE bookings
          SET status = $1::text,
              started_at   = CASE WHEN $1::text = 'cutting'   THEN NOW() ELSE started_at END,
              completed_at = CASE WHEN $1::text = 'completed' THEN NOW() ELSE completed_at END
        WHERE id = $2`,
      [newStatus, bookingId],
    );
  });
  return getBookingView(bookingId);
}

// =====================================================================
//  READS
// =====================================================================
async function getBookingView(bookingId) {
  const { rows } = await query(`${VIEW_SQL} WHERE b.id = $1`, [bookingId]);
  return rows.length ? decorate({ query }, rows[0]) : null;
}

/** A booking, visible only to its customer, its barber, or an admin (others get a plain 404). */
async function getBookingForUser(bookingId, user) {
  const view = await getBookingView(bookingId);
  const row = view && (await query('SELECT customer_id, barber_id FROM bookings WHERE id = $1', [bookingId])).rows[0];
  const allowed = row && (user.role === 'admin'
    || (user.role === 'customer' && row.customer_id === user.id)
    || (user.role === 'barber' && row.barber_id === user.id));
  if (!allowed) throw new AppError(404, 'Booking not found', 'BOOKING_NOT_FOUND');
  return view;
}

async function getActiveForCustomer(customerId) {
  const { rows } = await query(
    `${VIEW_SQL} WHERE b.customer_id = $1 AND b.status = ANY($2::text[]) AND b.queue_date = $3::date
      ORDER BY b.id DESC LIMIT 1`,
    [customerId, ACTIVE_STATUSES, shopToday()],
  );
  return rows.length ? decorate({ query }, rows[0]) : null;
}

/** The barber's live queue for today: person in the chair first, then waiting customers in order. */
async function getBarberQueue(barberId, now = new Date()) {
  const today = shopToday(now);
  const [active, counts] = await Promise.all([
    query(`${VIEW_SQL} WHERE b.barber_id = $1 AND b.queue_date = $2::date AND b.status = ANY($3::text[])
            ORDER BY b.queue_number`, [barberId, today, ACTIVE_STATUSES]),
    query(`SELECT status, COUNT(*)::int AS n FROM bookings
            WHERE barber_id = $1 AND queue_date = $2::date GROUP BY status`, [barberId, today]),
  ]);

  const queue = [];
  const before = [];
  for (const row of active.rows) {
    const view = toView(row);
    view.ahead = before.length;
    view.estimated_wait_minutes = estimateWaitMinutes(before, now);
    queue.push(view);
    before.push(row);
  }
  queue.sort((a, b) => inChair(b) - inChair(a) || a.queue_number - b.queue_number);

  const n = Object.fromEntries(counts.rows.map((r) => [r.status, r.n]));
  return {
    date: today,
    chair_busy: queue.some(inChair),
    summary: {
      waiting: n.waiting ?? 0,
      in_chair: (n.cutting ?? 0) + (n.almost_done ?? 0),
      completed: n.completed ?? 0,
      cancelled: n.cancelled ?? 0,
    },
    queue,
  };
}

/**
 * Public Shop TV Queue Display Board: privacy-safe snapshot of all barbers & live queues today.
 * Exposes only first name / walk-in label, queue numbers, haircut style, status and wait times.
 */
async function getQueueBoard(now = new Date()) {
  const today = shopToday(now);
  await expireStaleBookings({ query }, today);

  const [settingsRes, barbersRes, activeRes, completedRes] = await Promise.all([
    query(`SELECT value FROM shop_settings WHERE key = 'shop_name' LIMIT 1`).catch(() => ({ rows: [] })),
    query(
      `SELECT u.id, (u.first_name || ' ' || u.last_name) AS name, u.shop_name, u.avatar_url,
              u.open_time, u.close_time, u.is_on_break,
              COALESCE(bs.is_available, TRUE) AS is_working_today
         FROM users u
         LEFT JOIN barber_schedules bs ON bs.barber_id = u.id AND bs.day_off_date = $1::date
        WHERE u.role = 'barber'
        ORDER BY u.id`,
      [today],
    ),
    query(
      `SELECT b.id, b.barber_id, b.queue_number, b.status, b.started_at, b.note,
              h.name AS haircut_name, h.duration_minutes,
              COALESCE(cu.first_name, b.walk_in_name, 'ลูกค้าหน้าร้าน') AS customer_name,
              (b.customer_id IS NULL) AS is_walk_in
         FROM bookings b
         JOIN haircuts h ON h.id = b.haircut_id
         LEFT JOIN users cu ON cu.id = b.customer_id
        WHERE b.queue_date = $1::date AND b.status = ANY($2::text[])
        ORDER BY b.barber_id, b.queue_number`,
      [today, ACTIVE_STATUSES],
    ),
    query(
      `SELECT COUNT(*)::int AS n FROM bookings WHERE queue_date = $1::date AND status = 'completed'`,
      [today],
    ),
  ]);

  const byBarber = new Map();
  for (const row of activeRes.rows) {
    if (!byBarber.has(row.barber_id)) byBarber.set(row.barber_id, []);
    byBarber.get(row.barber_id).push(row);
  }

  let totalInChair = 0;
  let totalWaiting = 0;
  let availableBarbers = 0;

  const chairs = barbersRes.rows.map((b) => {
    const availability = !b.is_working_today ? 'day_off' : b.is_on_break ? 'on_break' : 'available';
    if (availability === 'available') availableBarbers += 1;

    const list = byBarber.get(b.id) ?? [];
    const currentRow = list.find((r) => r.status === 'cutting' || r.status === 'almost_done') ?? null;
    const waitingRows = list.filter((r) => r.status === 'waiting');
    if (currentRow) totalInChair += 1;
    totalWaiting += waitingRows.length;

    const waitMinutes = estimateWaitMinutes(list, now);

    return {
      id: b.id,
      name: b.name,
      shop_name: b.shop_name ?? null,
      avatar_url: b.avatar_url ?? null,
      open_time: b.open_time ?? '09:00',
      close_time: b.close_time ?? '20:00',
      availability,
      current: currentRow
        ? {
            id: currentRow.id,
            queue_number: currentRow.queue_number,
            status: currentRow.status,
            customer_name: currentRow.customer_name,
            haircut_name: currentRow.haircut_name,
            duration_minutes: currentRow.duration_minutes,
            started_at: currentRow.started_at,
            is_walk_in: !!currentRow.is_walk_in,
            note: currentRow.note ?? '',
          }
        : null,
      waiting: waitingRows.map((w) => ({
        id: w.id,
        queue_number: w.queue_number,
        customer_name: w.customer_name,
        haircut_name: w.haircut_name,
        duration_minutes: w.duration_minutes,
        is_walk_in: !!w.is_walk_in,
        note: w.note ?? '',
      })),
      waiting_count: waitingRows.length,
      estimated_wait_minutes: waitMinutes,
    };
  });

  // Sort: serving/busy first, then available, then on_break, then day_off
  const rank = (c) => (c.current ? 0 : c.availability === 'available' ? 1 : c.availability === 'on_break' ? 2 : 3);
  chairs.sort((a, b) => rank(a) - rank(b) || b.waiting_count - a.waiting_count || a.id - b.id);

  return {
    shop_name: settingsRes.rows[0]?.value ?? 'Barbershop Queue',
    date: today,
    timezone: env.APP_TIMEZONE,
    updated_at: now.toISOString(),
    summary: {
      total_barbers: chairs.length,
      available_barbers: availableBarbers,
      in_chair: totalInChair,
      waiting: totalWaiting,
      completed_today: completedRes.rows[0]?.n ?? 0,
    },
    chairs,
  };
}

module.exports = {
  joinQueue, addWalkIn, transition, getBookingView, getBookingForUser, getActiveForCustomer, getBarberQueue, getQueueBoard, expireStaleBookings,
};
