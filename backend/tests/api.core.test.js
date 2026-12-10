'use strict';
const { Fixture, pointAt, query } = require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const { haversineMeters } = require('../src/utils/geo');
const { todayInTz } = require('../src/utils/time');

const fx = new Fixture();
test.before(async () => { await fx.start(); });
test.after(async () => { await fx.stop(); });
const it = (name, fn) => test(name, async (t) => {
  if (!fx.db) return t.skip('PostgreSQL/PostGIS not reachable');
  return fn(t);
});
const today = () => todayInTz('Asia/Bangkok');
const uniq = () => `${Date.now()}${Math.random().toString(36).slice(2, 7)}`;

// ======================================================================= auth
test.describe('auth', () => {
  const reg = (over = {}) => ({
    gmail: `reg${uniq()}@gmail.com`, password: 'Passw0rd!x', first_name: 'สมหญิง', last_name: 'รักดี', birth_date: '1999-05-17', ...over,
  });

  it('registers a customer (Thai name, Gmail normalised) and returns a token', async () => {
    const body = reg({ gmail: `Reg${uniq()}@Gmail.com` });
    const r = await fx.call('POST', '/api/auth/register', { body });
    assert.equal(r.status, 201);
    fx.userIds.push(r.body.data.user.id);
    assert.equal(r.body.data.user.role, 'customer');
    assert.equal(r.body.data.user.gmail, body.gmail.toLowerCase());
    assert.equal(r.body.data.user.first_name, 'สมหญิง');
    assert.equal(r.body.data.user.password_hash, undefined);
    assert.ok(r.body.data.token.split('.').length === 3);
    const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [r.body.data.user.id]);
    assert.match(rows[0].password_hash, /^\$2[aby]\$/, 'stored as a bcrypt hash');
  });

  it('rejects invalid registrations with 400', async () => {
    for (const over of [{ gmail: 'x@yahoo.com' }, { password: 'abc' }, { password: 'noDigitsHere' },
      { birth_date: '2099-01-01' }, { birth_date: '2000-02-31' }, { first_name: '' }, { last_name: '<b>' }, { role: 'admin' }]) {
      const r = await fx.call('POST', '/api/auth/register', { body: reg(over) });
      assert.equal(r.status, 400, JSON.stringify(over));
      assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    }
  });

  it('a duplicate Gmail is a 409, whatever the letter case', async () => {
    const body = reg();
    const first = await fx.call('POST', '/api/auth/register', { body });
    fx.userIds.push(first.body.data.user.id);
    const again = await fx.call('POST', '/api/auth/register', { body: { ...body, gmail: body.gmail.toUpperCase() } });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'GMAIL_TAKEN');
  });

  it('login works; wrong password and unknown account are indistinguishable', async () => {
    const body = reg();
    const created = await fx.call('POST', '/api/auth/register', { body });
    fx.userIds.push(created.body.data.user.id);
    const ok = await fx.call('POST', '/api/auth/login', { body: { gmail: body.gmail, password: body.password } });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.data.token);
    const wrong = await fx.call('POST', '/api/auth/login', { body: { gmail: body.gmail, password: 'Wrong1234' } });
    const unknown = await fx.call('POST', '/api/auth/login', { body: { gmail: `nobody${uniq()}@gmail.com`, password: 'Wrong1234' } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
    const me = await fx.call('GET', '/api/auth/me', { token: ok.body.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.gmail, body.gmail);
  });

  it('protected routes need a genuine token', async () => {
    assert.equal((await fx.call('GET', '/api/auth/me')).status, 401);
    assert.equal((await fx.call('GET', '/api/auth/me', { token: 'not.a.jwt' })).status, 401);
    const u = await fx.user();
    const forged = `${u.token.slice(0, -4)}AAAA`;
    assert.equal((await fx.call('GET', '/api/auth/me', { token: forged })).status, 401);
  });
});

// ============================================================ 30 m radar
test.describe('GET /api/barbers/nearby (strict 30 m)', () => {
  const BASE = { lat: 13.0, lng: 100.0 };
  const ctx = {};

  test.before(async () => {
    if (!fx.db) return;
    ctx.hc = await fx.haircut({ price: 250, minutes: 45 });
    const mk = async (label, meters, bearing) => {
      const at = meters == null ? null : await pointAt(BASE, meters, bearing);
      const b = await fx.user({ role: 'barber', first: label, last: 'Barber', at });
      await fx.skill(b.id, ctx.hc, `/samples/${label}.svg`);
      return { ...b, meters };
    };
    ctx.b12 = await mk('B12', 12, 0);
    ctx.b20off = await mk('B20OFF', 20, 45);
    ctx.b299 = await mk('B299', 29.9, 90);
    ctx.b301 = await mk('B301', 30.1, 180);
    ctx.b60 = await mk('B60', 60, 270);
    ctx.bNoLoc = await mk('BNOLOC', null);
    await query('INSERT INTO barber_schedules (barber_id, day_off_date, is_available) VALUES ($1, $2, FALSE)', [ctx.b20off.id, today()]);
    await fx.user({ role: 'customer', at: await pointAt(BASE, 5, 0) }); // a customer with coordinates is not a barber
    ctx.me = await fx.user();
  });

  const nearby = (pos, token = ctx.me.token) => fx.call('GET', `/api/barbers/nearby?lat=${pos.lat}&lng=${pos.lng}`, { token });

  it('returns ONLY barbers within 30 m, nearest first', async () => {
    const r = await nearby(BASE);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.radius_m, 30);
    assert.deepEqual(r.body.data.barbers.map((b) => b.id), [ctx.b12.id, ctx.b20off.id, ctx.b299.id]);
    const d = r.body.data.barbers.map((b) => b.distance_m);
    assert.deepEqual(d, [...d].sort((a, b) => a - b));
  });

  it('hides barbers just outside the radius, far away, without a location, and non-barbers', async () => {
    const ids = (await nearby(BASE)).body.data.barbers.map((b) => b.id);
    for (const hidden of [ctx.b301, ctx.b60, ctx.bNoLoc]) assert.ok(!ids.includes(hidden.id), `${hidden.meters} m must be hidden`);
    assert.equal(ids.length, 3, 'nothing else (e.g. a customer with coordinates) is listed');
  });

  it('distances agree with the geodesic targets and with an independent haversine', async () => {
    const { barbers } = (await nearby(BASE)).body.data;
    const targets = new Map([[ctx.b12.id, 12], [ctx.b20off.id, 20], [ctx.b299.id, 29.9]]);
    for (const b of barbers) {
      assert.ok(Math.abs(b.distance_m - targets.get(b.id)) <= 0.15, `${b.name}: ${b.distance_m}`);
      // A sphere vs the WGS84 spheroid differ by up to ~0.5 % (about 0.15 m at 30 m): that is why the
      // API uses PostGIS as the single source of truth. Anything beyond 1 % would mean a real bug.
      const h = haversineMeters(BASE.lat, BASE.lng, b.lat, b.lng);
      assert.ok(Math.abs(h - b.distance_m) / b.distance_m < 0.01, `haversine ${h} vs ${b.distance_m}`);
    }
  });

  it('reports availability, queue state and skills with sample photos', async () => {
    const { barbers } = (await nearby(BASE)).body.data;
    const off = barbers.find((b) => b.id === ctx.b20off.id);
    assert.equal(off.availability, 'day_off');
    assert.equal(off.is_available, false);
    const b = barbers.find((x) => x.id === ctx.b12.id);
    assert.equal(b.availability, 'available');
    assert.deepEqual([b.queue_count, b.waiting_count, b.in_service, b.estimated_wait_minutes], [0, 0, false, 0]);
    assert.equal(b.name, 'B12 Barber');
    assert.deepEqual(b.skills.map((s) => [s.haircut_id, s.price, s.duration_minutes, s.portfolio_image_url]),
      [[ctx.hc, 250, 45, '/samples/B12.svg']]);
  });

  it('follows the customer: a different position gives a different result', async () => {
    const nearB60 = await pointAt(BASE, 60, 270);
    const r = await nearby(nearB60);
    assert.deepEqual(r.body.data.barbers.map((b) => b.id), [ctx.b60.id]);
    const nowhere = await nearby({ lat: -45, lng: 170 });
    assert.deepEqual(nowhere.body.data.barbers, []);
  });

  it('validates input and requires sign-in', async () => {
    assert.equal((await fx.call('GET', '/api/barbers/nearby?lat=13&lng=100')).status, 401);
    for (const q of ['lng=100', 'lat=13', 'lat=&lng=100', 'lat=91&lng=100', 'lat=13&lng=181', 'lat=abc&lng=100']) {
      const r = await fx.call('GET', `/api/barbers/nearby?${q}`, { token: ctx.me.token });
      assert.equal(r.status, 400, q);
    }
    assert.equal((await nearby(BASE, ctx.b12.token)).status, 200, 'any signed-in role may look');
  });
});

// ======================================================== joining a queue
test.describe('joining a queue', () => {
  const BASE = { lat: 14.0, lng: 101.0 };
  const ctx = {};
  const join = (customer, barberId, haircutId, pos = BASE) =>
    fx.call('POST', '/api/bookings', { token: customer.token, body: { barber_id: barberId, haircut_id: haircutId, lat: pos.lat, lng: pos.lng } });

  test.before(async () => {
    if (!fx.db) return;
    ctx.hcA = await fx.haircut({ price: 250, minutes: 45 });
    ctx.hcB = await fx.haircut({ price: 100, minutes: 20 });
    ctx.hcOther = await fx.haircut({ price: 90, minutes: 15 });
    const mk = async (meters, label, extra = {}) => {
      const b = await fx.user({ role: 'barber', first: label, last: 'Q', at: extra.noLoc ? null : await pointAt(BASE, meters, 0) });
      await fx.skill(b.id, ctx.hcA); await fx.skill(b.id, ctx.hcB);
      return b;
    };
    ctx.barber = await mk(10, 'Main');
    ctx.second = await mk(15, 'Second');
    ctx.noLoc = await mk(0, 'NoLoc', { noLoc: true });
    ctx.off = await mk(12, 'Off');
    await query('INSERT INTO barber_schedules (barber_id, day_off_date, is_available) VALUES ($1, $2, FALSE)', [ctx.off.id, today()]);
    [ctx.c1, ctx.c2, ctx.c3] = [await fx.user({ first: 'Ann' }), await fx.user({ first: 'Bob' }), await fx.user({ first: 'Cy' })];
  });

  it('refuses a customer who is more than 30 m away (403) and creates nothing', async () => {
    const far = await pointAt(BASE, 60, 270);
    const r = await join(ctx.c1, ctx.barber.id, ctx.hcA, far);
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'OUT_OF_RANGE');
    assert.equal(JSON.stringify(r.body).match(/distance/i), null, 'must not leak a measured distance');
    const { rowCount } = await query('SELECT 1 FROM bookings WHERE customer_id = $1', [ctx.c1.id]);
    assert.equal(rowCount, 0);
  });

  it('accepts a customer within 30 m: queue number 1, waiting, price snapshot', async () => {
    const r = await join(ctx.c1, ctx.barber.id, ctx.hcA);
    assert.equal(r.status, 201);
    const b = r.body.data;
    assert.deepEqual([b.status, b.queue_number, b.price_charged, b.ahead], ['waiting', 1, 250, 0]);
    assert.equal(b.barber.name, 'Main Q');
    ctx.b1 = b;
    await query('UPDATE haircuts SET price = 999 WHERE id = $1', [ctx.hcA]);
    const active = await fx.call('GET', '/api/bookings/active', { token: ctx.c1.token });
    assert.equal(active.body.data.price_charged, 250, 'later price changes do not alter an existing booking');
    await query('UPDATE haircuts SET price = 250 WHERE id = $1', [ctx.hcA]);
  });

  it('allows one queue per customer, across barbers too', async () => {
    const same = await join(ctx.c1, ctx.barber.id, ctx.hcB);
    assert.equal(same.status, 409);
    assert.equal(same.body.error.code, 'ALREADY_IN_QUEUE');
    assert.equal(same.body.error.details.booking_id, ctx.b1.id);
    assert.equal((await join(ctx.c1, ctx.second.id, ctx.hcB)).body.error.code, 'ALREADY_IN_QUEUE');
  });

  it('the next customer gets number 2 and sees who is ahead', async () => {
    const r = await join(ctx.c2, ctx.barber.id, ctx.hcB);
    assert.equal(r.status, 201);
    assert.deepEqual([r.body.data.queue_number, r.body.data.ahead, r.body.data.estimated_wait_minutes], [2, 1, 45]);
    ctx.b2 = r.body.data;
    const radar = (await fx.call('GET', `/api/barbers/nearby?lat=${BASE.lat}&lng=${BASE.lng}`, { token: ctx.c3.token }))
      .body.data.barbers.find((b) => b.id === ctx.barber.id);
    assert.deepEqual([radar.queue_count, radar.waiting_count, radar.estimated_wait_minutes], [2, 2, 65], 'a newcomer waits 45 + 20 min');
  });

  it('rejects styles the barber does not offer, unknown barbers and malformed bodies', async () => {
    assert.equal((await join(ctx.c3, ctx.barber.id, ctx.hcOther)).body.error.code, 'SKILL_MISMATCH');
    assert.equal((await join(ctx.c3, 999999, ctx.hcA)).status, 404);
    const bad = await fx.call('POST', '/api/bookings', { token: ctx.c3.token, body: { barber_id: 'x' } });
    assert.equal(bad.status, 400);
  });

  it('cannot join a barber who shares no location, or who is off today', async () => {
    assert.equal((await join(ctx.c3, ctx.noLoc.id, ctx.hcA)).body.error.code, 'BARBER_LOCATION_UNKNOWN');
    assert.equal((await join(ctx.c3, ctx.off.id, ctx.hcA)).body.error.code, 'BARBER_DAY_OFF');
  });

  it('only customers may join', async () => {
    assert.equal((await join(ctx.barber, ctx.second.id, ctx.hcA)).status, 403);
  });

  it('a booking is private to its customer and barber', async () => {
    const own = await fx.call('GET', `/api/bookings/${ctx.b1.id}`, { token: ctx.c1.token });
    assert.equal(own.status, 200);
    assert.equal((await fx.call('GET', `/api/bookings/${ctx.b1.id}`, { token: ctx.c2.token })).status, 404);
    assert.equal((await fx.call('GET', `/api/bookings/${ctx.b1.id}`, { token: ctx.barber.token })).status, 200);
    assert.equal((await fx.call('GET', `/api/bookings/${ctx.b1.id}`, { token: ctx.second.token })).status, 404);
    assert.equal((await fx.call('GET', '/api/bookings/active', { token: ctx.c3.token })).body.data, null);
  });

  it('leaving the queue frees the customer; numbers are never reused', async () => {
    const left = await fx.call('POST', `/api/bookings/${ctx.b2.id}/cancel`, { token: ctx.c2.token });
    assert.equal(left.status, 200);
    assert.equal(left.body.data.status, 'cancelled');
    assert.equal((await fx.call('POST', `/api/bookings/${ctx.b1.id}/cancel`, { token: ctx.c2.token })).status, 403, "not someone else's booking");
    const back = await join(ctx.c2, ctx.barber.id, ctx.hcB);
    assert.equal(back.body.data.queue_number, 3);
  });

  it('simultaneous joins get distinct, gap-free queue numbers', async () => {
    const barber = await fx.user({ role: 'barber', first: 'Rush', last: 'Hour', at: await pointAt(BASE, 8, 90) });
    await fx.skill(barber.id, ctx.hcB);
    const crowd = await Promise.all(Array.from({ length: 8 }, () => fx.user()));
    const results = await Promise.all(crowd.map((c) => join(c, barber.id, ctx.hcB)));
    assert.ok(results.every((r) => r.status === 201), results.map((r) => r.status).join());
    assert.deepEqual(results.map((r) => r.body.data.queue_number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('a double-tap from one customer creates exactly one booking', async () => {
    const c = await fx.user();
    const [x, y] = await Promise.all([join(c, ctx.barber.id, ctx.hcB), join(c, ctx.second.id, ctx.hcB)]);
    assert.deepEqual([x.status, y.status].sort(), [201, 409]);
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM bookings WHERE customer_id = $1 AND status = 'waiting'`, [c.id]);
    assert.equal(rows[0].n, 1);
  });
});

// ================================================== barber queue control
test.describe('barber queue control', () => {
  const BASE = { lat: 15.0, lng: 102.0 };
  const ctx = {};
  const status = (barber, id, s) => fx.call('PATCH', `/api/barber/bookings/${id}/status`, { token: barber.token, body: { status: s } });

  test.before(async () => {
    if (!fx.db) return;
    ctx.hc = await fx.haircut({ price: 300, minutes: 40 });
    ctx.barber = await fx.user({ role: 'barber', first: 'Pro', last: 'Cutter', at: await pointAt(BASE, 5, 0) });
    ctx.other = await fx.user({ role: 'barber', first: 'Other', last: 'Cutter', at: await pointAt(BASE, 9, 0) });
    await fx.skill(ctx.barber.id, ctx.hc, '/samples/pro.svg');
    ctx.cust = [await fx.user({ first: 'Ann' }), await fx.user({ first: 'Bob' }), await fx.user({ first: 'Cy' })];
    ctx.bk = [];
    for (const c of ctx.cust) {
      const r = await fx.call('POST', '/api/bookings', { token: c.token, body: { barber_id: ctx.barber.id, haircut_id: ctx.hc, lat: BASE.lat, lng: BASE.lng } });
      assert.equal(r.status, 201);
      ctx.bk.push(r.body.data);
    }
  });

  it('shows the queue in order with style photo, first name and waiting count', async () => {
    const r = await fx.call('GET', '/api/barber/queue', { token: ctx.barber.token });
    assert.equal(r.status, 200);
    const q = r.body.data;
    assert.deepEqual(q.queue.map((e) => e.customer.name), ['Ann', 'Bob', 'Cy']);
    assert.deepEqual(q.queue.map((e) => e.queue_number), [1, 2, 3]);
    assert.equal(q.queue[0].haircut.image_url, '/samples/pro.svg');
    assert.deepEqual([q.summary.waiting, q.summary.in_chair, q.chair_busy], [3, 0, false]);
    assert.equal(q.queue[2].ahead, 2);
    assert.equal(q.queue[2].estimated_wait_minutes, 80);
    assert.equal(JSON.stringify(q).includes('gmail'), false, 'no contact details leak to the barber');
  });

  it('enforces waiting -> cutting -> almost_done -> completed', async () => {
    const skip = await status(ctx.barber, ctx.bk[0].id, 'almost_done');
    assert.equal(skip.status, 409);
    assert.equal(skip.body.error.code, 'INVALID_STATUS_TRANSITION');
    assert.deepEqual(skip.body.error.details.allowed, ['cutting', 'cancelled']);
    assert.equal((await status(ctx.barber, ctx.bk[0].id, 'completed')).status, 409);
    assert.equal((await fx.call('PATCH', `/api/barber/bookings/${ctx.bk[0].id}/status`, { token: ctx.barber.token, body: { status: 'waiting' } })).status, 400);
  });

  it('one chair: while someone is cutting, nobody else can start (CHAIR_BUSY)', async () => {
    const go = await status(ctx.barber, ctx.bk[0].id, 'cutting');
    assert.equal(go.status, 200);
    assert.ok(go.body.data.started_at);
    const second = await status(ctx.barber, ctx.bk[1].id, 'cutting');
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'CHAIR_BUSY');
    const q = (await fx.call('GET', '/api/barber/queue', { token: ctx.barber.token })).body.data;
    assert.equal(q.queue[0].id, ctx.bk[0].id, 'the person in the chair is listed first');
    assert.deepEqual([q.chair_busy, q.summary.in_chair, q.summary.waiting], [true, 1, 2]);
  });

  it('customers can leave only while waiting, and cannot use barber endpoints', async () => {
    const late = await fx.call('POST', `/api/bookings/${ctx.bk[0].id}/cancel`, { token: ctx.cust[0].token });
    assert.equal(late.status, 409);
    assert.equal(late.body.error.code, 'CANNOT_CANCEL_NOW');
    assert.equal((await fx.call('GET', '/api/barber/queue', { token: ctx.cust[0].token })).status, 403);
    assert.equal((await fx.call('PATCH', `/api/barber/bookings/${ctx.bk[0].id}/status`, { token: ctx.cust[0].token, body: { status: 'completed' } })).status, 403);
  });

  it('the customer tracker follows every step', async () => {
    const watch = async () => (await fx.call('GET', '/api/bookings/active', { token: ctx.cust[0].token })).body.data;
    assert.equal((await watch()).status, 'cutting');
    await status(ctx.barber, ctx.bk[0].id, 'almost_done');
    const almost = await watch();
    assert.deepEqual([almost.status, almost.ahead, almost.estimated_finish_minutes], ['almost_done', 0, 3]);
  });

  it('completing records completed_at and frees the chair for the next customer', async () => {
    const done = await status(ctx.barber, ctx.bk[0].id, 'completed');
    assert.equal(done.status, 200);
    assert.ok(done.body.data.completed_at);
    assert.equal((await fx.call('GET', '/api/bookings/active', { token: ctx.cust[0].token })).body.data, null);
    assert.equal((await status(ctx.barber, ctx.bk[1].id, 'cutting')).status, 200);
    assert.equal((await status(ctx.barber, ctx.bk[0].id, 'cutting')).status, 409, 'completed is final');
  });

  it("a barber cannot touch another barber's booking; unknown ids are 404", async () => {
    assert.equal((await status(ctx.other, ctx.bk[2].id, 'cutting')).status, 403);
    assert.equal((await status(ctx.barber, 999999, 'cutting')).status, 404);
  });

  it('a no-show can be cancelled by the barber, freeing the customer to queue elsewhere', async () => {
    assert.equal((await status(ctx.barber, ctx.bk[2].id, 'cancelled')).body.data.status, 'cancelled');
    await fx.skill(ctx.other.id, ctx.hc);
    const rejoin = await fx.call('POST', '/api/bookings', { token: ctx.cust[2].token, body: { barber_id: ctx.other.id, haircut_id: ctx.hc, lat: BASE.lat, lng: BASE.lng } });
    assert.equal(rejoin.status, 201);
  });
});
