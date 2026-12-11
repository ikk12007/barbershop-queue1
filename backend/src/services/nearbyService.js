'use strict';
const { query } = require('../config/db');
const env = require('../config/env');
const { todayInTz } = require('../utils/time');
const { PROXIMITY_RADIUS_M, ACTIVE_STATUSES } = require('../config/constants');
const { estimateWaitMinutes } = require('./waitEstimate');

function computeBarberLevel(completedCuts) {
  const n = Number(completedCuts) || 0;
  if (n >= 50) return 'grand_master';
  if (n >= 20) return 'master';
  if (n >= 5) return 'pro';
  return 'rookie';
}

/**
 * Barbers whose shared location is within PROXIMITY_RADIUS_M of the customer, nearest first.
 */
async function findNearbyBarbers({ lat, lng }, now = new Date()) {
  const today = todayInTz(env.APP_TIMEZONE, now);

  const { rows } = await query(
    `SELECT u.id, u.first_name, u.last_name, u.avatar_url,
            u.shop_name, u.open_time, u.close_time,
            u.current_lat AS lat, u.current_lng AS lng, u.location_updated_at, u.is_on_break,
            ST_Distance(u.location, me.g) AS distance_m,
            EXISTS (SELECT 1 FROM barber_schedules s
                     WHERE s.barber_id = u.id AND s.day_off_date = $4::date AND s.is_available = FALSE) AS on_day_off
       FROM users u
      CROSS JOIN (SELECT ST_SetSRID(ST_MakePoint($2::float8, $1::float8), 4326)::geography AS g) me
      WHERE u.role = 'barber'
        AND u.location IS NOT NULL
        AND ST_DWithin(u.location, me.g, $3::float8)
      ORDER BY distance_m ASC, u.id ASC`,
    [lat, lng, PROXIMITY_RADIUS_M, today],
  );
  if (!rows.length) return [];

  const ids = rows.map((r) => r.id);
  const [queueRes, skillsRes, reviewRes, cutsRes] = await Promise.all([
    query(
      `SELECT b.barber_id, b.status, b.started_at, h.duration_minutes
         FROM bookings b JOIN haircuts h ON h.id = b.haircut_id
        WHERE b.barber_id = ANY($1::int[]) AND b.queue_date = $2::date AND b.status = ANY($3::text[])`,
      [ids, today, ACTIVE_STATUSES],
    ),
    query(
      `SELECT bs.barber_id, h.id AS haircut_id, h.name, h.description, h.price, h.duration_minutes,
              h.image_url, bs.portfolio_image_url
         FROM barber_skills bs JOIN haircuts h ON h.id = bs.haircut_id
        WHERE bs.barber_id = ANY($1::int[])
        ORDER BY h.price, h.id`,
      [ids],
    ),
    query(
      `SELECT barber_id, ROUND(AVG(rating)::numeric, 1)::float8 AS rating_avg, COUNT(*)::int AS review_count
         FROM reviews WHERE barber_id = ANY($1::int[]) GROUP BY barber_id`,
      [ids],
    ),
    query(
      `SELECT barber_id, COUNT(*)::int AS completed_cuts
         FROM bookings WHERE barber_id = ANY($1::int[]) AND status = 'completed' GROUP BY barber_id`,
      [ids],
    ),
  ]);

  const queueBy = new Map();
  const skillsBy = new Map();
  const reviewBy = new Map(reviewRes.rows.map((r) => [r.barber_id, r]));
  const cutsBy = new Map(cutsRes.rows.map((r) => [r.barber_id, r.completed_cuts]));
  for (const q of queueRes.rows) (queueBy.get(q.barber_id) ?? queueBy.set(q.barber_id, []).get(q.barber_id)).push(q);
  for (const s of skillsRes.rows) (skillsBy.get(s.barber_id) ?? skillsBy.set(s.barber_id, []).get(s.barber_id)).push(s);

  return rows.map((r) => {
    const queue = queueBy.get(r.id) ?? [];
    const completedCuts = cutsBy.get(r.id) ?? 0;
    return {
      id: r.id,
      name: `${r.first_name} ${r.last_name}`,
      avatar_url: r.avatar_url ?? null,
      shop_name: r.shop_name || null,
      open_time: r.open_time || '09:00',
      close_time: r.close_time || '20:00',
      lat: r.lat,
      lng: r.lng,
      location_updated_at: r.location_updated_at,
      distance_m: Math.round(r.distance_m * 10) / 10,
      availability: r.on_day_off ? 'day_off' : r.is_on_break ? 'on_break' : 'available',
      is_available: !r.on_day_off && !r.is_on_break,
      is_on_break: !!r.is_on_break,
      rating_avg: reviewBy.get(r.id)?.rating_avg ?? null,
      review_count: reviewBy.get(r.id)?.review_count ?? 0,
      completed_cuts: completedCuts,
      level: computeBarberLevel(completedCuts),
      queue_count: queue.length,
      waiting_count: queue.filter((q) => q.status === 'waiting').length,
      in_service: queue.some((q) => q.status !== 'waiting'),
      estimated_wait_minutes: estimateWaitMinutes(queue, now),
      skills: (skillsBy.get(r.id) ?? []).map(({ barber_id: _b, ...skill }) => skill),
    };
  });
}

module.exports = { findNearbyBarbers, computeBarberLevel };
