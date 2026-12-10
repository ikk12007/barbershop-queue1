'use strict';
const { query } = require('../config/db');
const env = require('../config/env');
const { todayInTz, weekRange, eachDate } = require('../utils/time');

// A shop-local date range [start, end] expressed as timestamptz bounds, so the
// (barber_id, completed_at) index is used and the shop's midnight is the day boundary.
const RANGE_SQL = `b.completed_at >= ($3::date)::timestamp AT TIME ZONE $2::text
              AND b.completed_at <  (($4::date + 1))::timestamp AT TIME ZONE $2::text`;

/**
 * Revenue of COMPLETED bookings only (price_charged), counted on the day it was completed.
 * "Week" is Monday..Sunday on the shop's calendar.
 */
async function getEarnings(barberId, dateStr) {
  const tz = env.APP_TIMEZONE;
  const date = dateStr ?? todayInTz(tz);
  const { start, end } = weekRange(date);

  const [daily, byStyle] = await Promise.all([
    query(
      `SELECT timezone($2::text, b.completed_at)::date AS day, COUNT(*)::int AS cuts,
              COALESCE(SUM(b.price_charged), 0) AS revenue
         FROM bookings b
        WHERE b.barber_id = $1 AND b.status = 'completed' AND ${RANGE_SQL}
        GROUP BY 1`,
      [barberId, tz, start, end],
    ),
    query(
      `SELECT h.id AS haircut_id, h.name, COUNT(*)::int AS cuts, COALESCE(SUM(b.price_charged), 0) AS revenue
         FROM bookings b JOIN haircuts h ON h.id = b.haircut_id
        WHERE b.barber_id = $1 AND b.status = 'completed' AND ${RANGE_SQL}
        GROUP BY h.id, h.name
        ORDER BY revenue DESC, cuts DESC, h.id`,
      [barberId, tz, start, end],
    ),
  ]);

  const byDate = new Map(daily.rows.map((r) => [r.day, r]));
  const by_day = eachDate(start, end).map((d) => ({
    date: d, revenue: byDate.get(d)?.revenue ?? 0, cuts: byDate.get(d)?.cuts ?? 0,
  }));
  const revenue = by_day.reduce((s, d) => s + d.revenue, 0);
  const cuts = by_day.reduce((s, d) => s + d.cuts, 0);
  const today = by_day.find((d) => d.date === date);

  return {
    timezone: tz,
    date,
    today: { date, revenue: today.revenue, cuts: today.cuts },
    week: {
      start, end, revenue, cuts,
      average_price: cuts ? Math.round((revenue / cuts) * 100) / 100 : 0,
      by_day,
      by_style: byStyle.rows,
    },
  };
}

/** Every completed haircut with the price charged, newest first. */
async function listTransactions(barberId, { limit, offset, from, to }) {
  const params = [barberId];
  const where = [`b.barber_id = $1`, `b.status = 'completed'`];
  // Midnight of a shop-local date (plus N days) as a timestamptz. The time zone is only bound when a bound is
  // used: a parameter that no SQL text refers to makes Postgres fail with "could not determine data type".
  const midnight = (date, plusDays) => {
    params.push(date, env.APP_TIMEZONE);
    return `(($${params.length - 1}::date + ${plusDays})::timestamp AT TIME ZONE $${params.length}::text)`;
  };
  if (from) where.push(`b.completed_at >= ${midnight(from, 0)}`);
  if (to) where.push(`b.completed_at < ${midnight(to, 1)}`);
  params.push(limit + 1, offset); // fetch one extra row to learn whether there is another page

  const { rows } = await query(
    `SELECT b.id, b.completed_at, b.price_charged, b.queue_number,
            h.id AS haircut_id, h.name AS haircut_name, COALESCE(cu.first_name, b.walk_in_name, 'ลูกค้าหน้าร้าน') AS customer_name
       FROM bookings b
       JOIN haircuts h ON h.id = b.haircut_id
       LEFT JOIN users cu ON cu.id = b.customer_id
      WHERE ${where.join(' AND ')}
      ORDER BY b.completed_at DESC, b.id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: rows.slice(0, limit), has_more: rows.length > limit };
}

module.exports = { getEarnings, listTransactions };
