'use strict';
const { Fixture, pointAt, query } = require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const { todayInTz, addDays } = require('../src/utils/time');

const fx = new Fixture();
test.before(async () => { await fx.start(); });
test.after(async () => { await fx.stop(); });
const it = (name, fn) => test(name, async (t) => {
  if (!fx.db) return t.skip('PostgreSQL/PostGIS not reachable');
  return fn(t);
});
const today = () => todayInTz('Asia/Bangkok');

// ===================================================== earnings analytics
test.describe('earnings (completed bookings, shop-local days, Monday-Sunday weeks)', () => {
  const ctx = {};
  // `at` is written as Bangkok local time (+07:00). The 00:15 and 23:45 cases sit on a different UTC date.
  const add = (price, at, hc, n, status = 'completed') => query(
    `INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date, status, started_at, completed_at)
     VALUES ($1, $2, $3, $4, $5, ($6::timestamptz AT TIME ZONE 'Asia/Bangkok')::date, $7::text,
             $6::timestamptz - interval '30 minutes', CASE WHEN $7::text = 'completed' THEN $6::timestamptz ELSE NULL END)`,
    [ctx.cust.id, ctx.barber.id, hc, price, n, at, status],
  );

  test.before(async () => {
    if (!fx.db) return;
    ctx.hcA = await fx.haircut({ name: `Earn A ${Date.now()}`, price: 100 });
    ctx.hcB = await fx.haircut({ name: `Earn B ${Date.now()}`, price: 300 });
    ctx.barber = await fx.user({ role: 'barber', first: 'Money', last: 'Maker' });
    ctx.cust = await fx.user({ first: 'Pay' });
    await add(100, '2026-11-22T23:30:00+07:00', ctx.hcA, 1);  // Sunday of the PREVIOUS week
    await add(200, '2026-11-23T00:15:00+07:00', ctx.hcA, 2);  // Monday 00:15 local (= Sunday 17:15 UTC)
    await add(300, '2026-11-25T09:00:00+07:00', ctx.hcB, 3);  // Wednesday
    await add(150, '2026-11-25T18:30:00+07:00', ctx.hcA, 4);  // Wednesday
    await add(120, '2026-11-29T23:45:00+07:00', ctx.hcA, 5);  // Sunday 23:45 local
    await add(80, '2026-11-30T00:10:00+07:00', ctx.hcA, 6);   // Monday of the NEXT week
    await add(999, '2026-11-25T12:00:00+07:00', ctx.hcA, 7, 'cancelled'); // never counted
    const other = await fx.user();
    await query(`INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date, status)
                 VALUES ($1, $2, $3, 777, 8, '2026-11-25', 'waiting')`, [other.id, ctx.barber.id, ctx.hcA]); // not paid yet
  });

  const earnings = (date) => fx.call('GET', `/api/barber/earnings${date ? `?date=${date}` : ''}`, { token: ctx.barber.token });

  it('daily and weekly totals count only completed bookings, on shop-local days', async () => {
    const r = await earnings('2026-11-25');
    assert.equal(r.status, 200);
    const d = r.body.data;
    assert.equal(d.timezone, 'Asia/Bangkok');
    assert.deepEqual(d.today, { date: '2026-11-25', revenue: 450, cuts: 2 });
    assert.deepEqual([d.week.start, d.week.end, d.week.revenue, d.week.cuts, d.week.average_price],
      ['2026-11-23', '2026-11-29', 770, 4, 192.5]);
    assert.deepEqual(d.week.by_day.map((x) => [x.date.slice(8), x.revenue, x.cuts]),
      [['23', 200, 1], ['24', 0, 0], ['25', 450, 2], ['26', 0, 0], ['27', 0, 0], ['28', 0, 0], ['29', 120, 1]]);
    assert.deepEqual(d.week.by_style.map((s) => [s.haircut_id, s.cuts, s.revenue]), [[ctx.hcA, 3, 470], [ctx.hcB, 1, 300]]);
  });

  it('any day of the week selects the same Monday-Sunday week; neighbours are separate', async () => {
    for (const day of ['2026-11-23', '2026-11-29']) assert.equal((await earnings(day)).body.data.week.revenue, 770, day);
    const next = (await earnings('2026-11-30')).body.data;
    assert.deepEqual([next.week.start, next.week.revenue, next.today.revenue, next.today.cuts], ['2026-11-30', 80, 80, 1]);
    assert.equal((await earnings('2026-11-22')).body.data.week.revenue, 100);
  });

  it('defaults to today, validates the date, and is barber-only', async () => {
    const now = (await earnings()).body.data;
    assert.equal(now.date, today());
    assert.equal((await earnings('2026-13-45')).status, 400);
    assert.equal((await fx.call('GET', '/api/barber/earnings', { token: ctx.cust.token })).status, 403);
  });

  it('lists transactions newest first with the price of each haircut, paginated', async () => {
    const tx = (qs) => fx.call('GET', `/api/barber/transactions?${qs}`, { token: ctx.barber.token });
    const p1 = await tx('limit=2&offset=0');
    assert.deepEqual(p1.body.data.map((t) => t.price_charged), [80, 120]);
    assert.equal(p1.body.meta.has_more, true);
    assert.deepEqual(Object.keys(p1.body.data[0]).sort(),
      ['completed_at', 'customer_name', 'haircut_id', 'haircut_name', 'id', 'price_charged', 'queue_number']);
    assert.equal(p1.body.data[0].customer_name, 'Pay');
    const p3 = await tx('limit=2&offset=4');
    assert.deepEqual([p3.body.data.map((t) => t.price_charged), p3.body.meta.has_more], [[200, 100], false]);
    assert.deepEqual((await tx('from=2026-11-25&to=2026-11-25')).body.data.map((t) => t.price_charged), [150, 300]);
    assert.deepEqual((await tx('from=2026-11-23&to=2026-11-23')).body.data.map((t) => t.price_charged), [200], 'Monday 00:15 local belongs to Monday');
  });
});

// ============================================================== days off
test.describe('days off', () => {
  const BASE = { lat: 16.0, lng: 103.0 };
  const ctx = {};
  const put = (days, token = ctx.barber.token) => fx.call('PUT', '/api/barber/schedule', { token, body: { days } });
  const radar = async () => (await fx.call('GET', `/api/barbers/nearby?lat=${BASE.lat}&lng=${BASE.lng}`, { token: ctx.cust.token }))
    .body.data.barbers.find((b) => b.id === ctx.barber.id);

  test.before(async () => {
    if (!fx.db) return;
    ctx.hc = await fx.haircut({ price: 200, minutes: 30 });
    ctx.barber = await fx.user({ role: 'barber', first: 'Rest', last: 'Day', at: await pointAt(BASE, 6, 0) });
    await fx.skill(ctx.barber.id, ctx.hc);
    ctx.cust = await fx.user();
  });

  it('saves, lists and clears future days off; the last entry for a date wins', async () => {
    const d1 = addDays(today(), 1);
    const d2 = addDays(today(), 2);
    const saved = await put([{ date: d2, is_available: false }, { date: d1, is_available: false }, { date: d2, is_available: true }]);
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.data.map((r) => [r.date, r.is_available]), [[d1, false], [d2, true]]);
    const list = await fx.call('GET', '/api/barber/schedule', { token: ctx.barber.token });
    assert.deepEqual(list.body.data.filter((r) => !r.is_available).map((r) => r.date), [d1]);
    assert.equal((await radar()).availability, 'available', "tomorrow's day off does not affect today");
    await put([{ date: d1, is_available: true }]);
  });

  it('rejects past dates, bad payloads and non-barbers', async () => {
    const past = await put([{ date: addDays(today(), -1), is_available: false }]);
    assert.equal(past.status, 400);
    assert.equal(past.body.error.code, 'DATE_IN_PAST');
    for (const days of [[], [{ date: 'tomorrow', is_available: false }], [{ date: today() }]]) assert.equal((await put(days)).status, 400);
    assert.equal((await put([{ date: today(), is_available: false }], ctx.cust.token)).status, 403);
  });

  it('refuses a day off today while customers are still queued; works once the queue is clear', async () => {
    const join = await fx.call('POST', '/api/bookings', { token: ctx.cust.token, body: { barber_id: ctx.barber.id, haircut_id: ctx.hc, lat: BASE.lat, lng: BASE.lng } });
    assert.equal(join.status, 201);
    const blocked = await put([{ date: today(), is_available: false }]);
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, 'QUEUE_NOT_EMPTY');
    await fx.call('PATCH', `/api/barber/bookings/${join.body.data.id}/status`, { token: ctx.barber.token, body: { status: 'cancelled' } });
    assert.equal((await put([{ date: today(), is_available: false }])).status, 200);
  });

  it('on a day off the barber shows as unavailable and cannot be joined; clearing restores both', async () => {
    const off = await radar();
    assert.deepEqual([off.availability, off.is_available], ['day_off', false]);
    const join = await fx.call('POST', '/api/bookings', { token: ctx.cust.token, body: { barber_id: ctx.barber.id, haircut_id: ctx.hc, lat: BASE.lat, lng: BASE.lng } });
    assert.equal(join.body.error.code, 'BARBER_DAY_OFF');
    await put([{ date: today(), is_available: true }]);
    assert.equal((await radar()).availability, 'available');
    assert.equal((await fx.call('POST', '/api/bookings', { token: ctx.cust.token, body: { barber_id: ctx.barber.id, haircut_id: ctx.hc, lat: BASE.lat, lng: BASE.lng } })).status, 201);
  });
});

// ================================================== location and portfolio
test.describe('barber location and skills', () => {
  const BASE = { lat: 17.0, lng: 104.0 };
  const ctx = {};

  test.before(async () => {
    if (!fx.db) return;
    ctx.barber = await fx.user({ role: 'barber', first: 'Moving', last: 'Chair' });
    ctx.cust = await fx.user();
    ctx.hc = await fx.haircut({ price: 150, minutes: 25 });
  });

  const seen = async () => (await fx.call('GET', `/api/barbers/nearby?lat=${BASE.lat}&lng=${BASE.lng}`, { token: ctx.cust.token }))
    .body.data.barbers.some((b) => b.id === ctx.barber.id);

  it('appears on the radar only while sharing a location close by', async () => {
    assert.equal(await seen(), false, 'no location yet');
    const near = await pointAt(BASE, 10, 0);
    const set = await fx.call('PUT', '/api/barber/location', { token: ctx.barber.token, body: near });
    assert.equal(set.status, 200);
    assert.ok(set.body.data.updated_at);
    assert.equal(await seen(), true);
    assert.equal((await fx.call('GET', '/api/barber/location', { token: ctx.barber.token })).body.data.lat, near.lat);
    await fx.call('PUT', '/api/barber/location', { token: ctx.barber.token, body: await pointAt(BASE, 200, 0) });
    assert.equal(await seen(), false, 'moved out of range');
    await fx.call('PUT', '/api/barber/location', { token: ctx.barber.token, body: near });
    assert.equal((await fx.call('DELETE', '/api/barber/location', { token: ctx.barber.token })).status, 204);
    assert.equal(await seen(), false, 'stopped sharing');
    assert.equal((await fx.call('GET', '/api/barber/location', { token: ctx.barber.token })).body.data, null);
  });

  it('validates coordinates and role', async () => {
    assert.equal((await fx.call('PUT', '/api/barber/location', { token: ctx.barber.token, body: { lat: 91, lng: 0 } })).status, 400);
    assert.equal((await fx.call('PUT', '/api/barber/location', { token: ctx.barber.token, body: { lat: 'x', lng: 0 } })).status, 400);
    assert.equal((await fx.call('PUT', '/api/barber/location', { token: ctx.cust.token, body: BASE })).status, 403);
  });

  it('manages the styles a barber offers, each with their own sample photo', async () => {
    const put = (body) => fx.call('PUT', `/api/barber/skills/${ctx.hc}`, { token: ctx.barber.token, body });
    assert.equal((await put({ portfolio_image_url: '/samples/mine.svg' })).status, 200);
    assert.equal((await put({ portfolio_image_url: 'https://cdn.example.com/mine2.jpg' })).body.data.portfolio_image_url, 'https://cdn.example.com/mine2.jpg');
    assert.equal((await put({ portfolio_image_url: 'javascript:alert(1)' })).status, 400);
    const list = await fx.call('GET', '/api/barber/skills', { token: ctx.barber.token });
    assert.deepEqual(list.body.data.map((s) => s.haircut_id), [ctx.hc]);
    const missing = await fx.call('PUT', '/api/barber/skills/999999', { token: ctx.barber.token, body: {} });
    assert.equal(missing.body.error.code, 'INVALID_REFERENCE');
    assert.equal((await fx.call('DELETE', `/api/barber/skills/${ctx.hc}`, { token: ctx.barber.token })).status, 204);
    assert.equal((await fx.call('DELETE', `/api/barber/skills/${ctx.hc}`, { token: ctx.barber.token })).status, 404);
  });
});

// ==================================================================== admin
test.describe('admin', () => {
  const ctx = {};
  test.before(async () => {
    if (!fx.db) return;
    ctx.admin = await fx.user({ role: 'admin', first: 'Boss', last: 'Admin' });
    ctx.cust = await fx.user();
  });
  const call = (m, p, body, token = ctx.admin.token) => fx.call(m, `/api/admin${p}`, { token, body });

  it('is closed to everyone else', async () => {
    assert.equal((await call('GET', '/barbers', undefined, ctx.cust.token)).status, 403);
    assert.equal((await fx.call('GET', '/api/admin/barbers')).status, 401);
  });

  it('creates barber accounts (Gmail only, no duplicates)', async () => {
    const gmail = `newbarber${Date.now()}@gmail.com`;
    const body = { gmail, password: 'Passw0rd!x', first_name: 'ช่าง', last_name: 'ใหม่', birth_date: '1992-02-02' };
    const r = await call('POST', '/barbers', body);
    assert.equal(r.status, 201);
    fx.userIds.push(r.body.data.id);
    assert.equal(r.body.data.role, 'barber');
    assert.equal((await call('POST', '/barbers', body)).body.error.code, 'GMAIL_TAKEN');
    assert.equal((await call('POST', '/barbers', { ...body, gmail: 'x@outlook.com' })).status, 400);
    assert.ok((await call('GET', '/barbers')).body.data.some((b) => b.id === r.body.data.id));
  });

  it('maintains the haircut catalogue; styles used by bookings cannot be deleted', async () => {
    const name = `Admin cut ${Date.now()}`;
    const made = await call('POST', '/haircuts', { name, description: 'x', price: 220, duration_minutes: 35, image_url: '/samples/x.svg' });
    assert.equal(made.status, 201);
    const id = made.body.data.id;
    fx.haircutIds.push(id);
    assert.equal((await call('POST', '/haircuts', { name, price: 1, duration_minutes: 10 })).body.error.code, 'HAIRCUT_EXISTS');
    assert.equal((await call('POST', '/haircuts', { name: 'bad', price: -5, duration_minutes: 10 })).status, 400);
    assert.equal((await call('POST', '/haircuts', { name: 'bad2', price: 5, duration_minutes: 10, image_url: 'javascript:1' })).status, 400);
    const upd = await call('PUT', `/haircuts/${id}`, { price: 260 });
    assert.equal(upd.body.data.price, 260);
    assert.equal((await call('PUT', `/haircuts/${id}`, {})).body.error.code, 'NO_FIELDS');
    assert.equal((await call('PUT', '/haircuts/999999', { price: 1 })).status, 404);

    const barber = await fx.user({ role: 'barber' });
    await query(`INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date, status)
                 VALUES ($1, $2, $3, 260, 1, CURRENT_DATE, 'waiting')`, [ctx.cust.id, barber.id, id]);
    assert.equal((await call('DELETE', `/haircuts/${id}`)).body.error.code, 'RESOURCE_IN_USE');
    const spare = await call('POST', '/haircuts', { name: `${name} spare`, price: 1, duration_minutes: 10 });
    fx.haircutIds.push(spare.body.data.id);
    assert.equal((await call('DELETE', `/haircuts/${spare.body.data.id}`)).status, 204);
  });
});

// ============================ the database is the last line of defence
test.describe('database guarantees (bypassing the API)', () => {
  const violation = async (sql, params) => {
    try { await query(sql, params); } catch (e) { return e; }
    return null;
  };

  it('rejects two active queue entries for one customer, and two customers in one chair', async () => {
    const hc = await fx.haircut();
    const [c, c2, b] = [await fx.user(), await fx.user(), await fx.user({ role: 'barber' })];
    const ins = (cust, n, status) => query(
      `INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date, status, started_at)
       VALUES ($1, $2, $3, 1, $4, '2030-01-01', $5, NOW())`, [cust, b.id, hc, n, status]);
    await ins(c.id, 1, 'waiting');
    const twice = await violation(`INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date)
      VALUES ($1, $2, $3, 1, 2, '2030-01-01')`, [c.id, b.id, hc]);
    assert.equal(twice?.constraint, 'uq_one_active_per_customer');
    await ins(c2.id, 2, 'cutting');
    const c3 = await fx.user();
    const chair = await violation(`INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date, status, started_at)
      VALUES ($1, $2, $3, 1, 3, '2030-01-01', 'cutting', NOW())`, [c3.id, b.id, hc]);
    assert.equal(chair?.constraint, 'uq_one_in_chair');
    const dup = await violation(`INSERT INTO bookings (customer_id, barber_id, haircut_id, price_charged, queue_number, queue_date)
      VALUES ($1, $2, $3, 1, 1, '2030-01-01')`, [c3.id, b.id, hc]);
    assert.equal(dup?.constraint, 'uq_queue_number');
  });

  it('keeps barber-only tables barber-only, and rejects nonsense values', async () => {
    const hc = await fx.haircut();
    const customer = await fx.user();
    assert.equal((await violation('INSERT INTO barber_skills (barber_id, haircut_id) VALUES ($1, $2)', [customer.id, hc]))?.constraint, 'chk_is_barber');
    assert.equal((await violation(`INSERT INTO barber_schedules (barber_id, day_off_date) VALUES ($1, '2030-01-01')`, [customer.id]))?.constraint, 'chk_is_barber');
    assert.equal((await violation(`UPDATE users SET current_lat = 95, current_lng = 0 WHERE id = $1`, [customer.id]))?.constraint, 'chk_users_lat');
    assert.equal((await violation(`UPDATE users SET current_lat = 10 WHERE id = $1`, [customer.id]))?.constraint, 'chk_users_latlng_pair');
    assert.equal((await violation(`UPDATE users SET gmail = 'x@yahoo.com' WHERE id = $1`, [customer.id]))?.constraint, 'chk_users_gmail');
    assert.equal((await violation(`UPDATE users SET role = 'owner' WHERE id = $1`, [customer.id]))?.constraint, 'chk_users_role');
  });
});
