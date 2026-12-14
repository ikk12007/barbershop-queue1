'use strict';
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const { haversineMeters, destinationPoint } = require('../src/utils/geo');
const { todayInTz, addDays, weekRange, eachDate, isCalendarDate } = require('../src/utils/time');
const { remainingMinutes, estimateWaitMinutes } = require('../src/services/waitEstimate');
const s = require('../src/validators/schemas');

test('haversine matches known distances', () => {
  assert.equal(haversineMeters(13.7456, 100.534, 13.7456, 100.534), 0);
  // one degree of latitude is ~111.2 km on the mean sphere
  assert.ok(Math.abs(haversineMeters(0, 0, 1, 0) - 111195) < 10);
  // Bangkok -> Chiang Mai is roughly 580 km
  const d = haversineMeters(13.7563, 100.5018, 18.7883, 98.9853);
  assert.ok(d > 570_000 && d < 590_000, String(d));
});

test('destinationPoint round-trips through haversine', () => {
  for (const [m, brg] of [[12, 20], [29.9, 90], [30.1, 180], [55, 330]]) {
    const p = destinationPoint(13.7456, 100.534, m, brg);
    assert.ok(Math.abs(haversineMeters(13.7456, 100.534, p.lat, p.lng) - m) < 0.01);
  }
});

test('shop-local calendar helpers', () => {
  // 17:30 UTC on 22 Nov is already 00:30 on 23 Nov in Bangkok (UTC+7)
  assert.equal(todayInTz('Asia/Bangkok', new Date('2026-11-22T17:30:00Z')), '2026-11-23');
  assert.equal(todayInTz('UTC', new Date('2026-11-22T17:30:00Z')), '2026-11-22');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.ok(isCalendarDate('2026-11-25') && !isCalendarDate('2026-02-30') && !isCalendarDate('26-1-1'));
});

test('weeks run Monday to Sunday', () => {
  assert.deepEqual(weekRange('2026-11-25'), { start: '2026-11-23', end: '2026-11-29' }); // Wednesday
  assert.deepEqual(weekRange('2026-11-23'), { start: '2026-11-23', end: '2026-11-29' }); // Monday
  assert.deepEqual(weekRange('2026-11-29'), { start: '2026-11-23', end: '2026-11-29' }); // Sunday
  assert.deepEqual(weekRange('2026-11-30'), { start: '2026-11-30', end: '2026-12-06' });
  assert.deepEqual(weekRange('2027-01-01'), { start: '2026-12-28', end: '2027-01-03' }); // across new year
  assert.equal(eachDate('2026-11-23', '2026-11-29').length, 7);
});

test('wait estimate: waiting, cutting and almost_done', () => {
  const now = new Date('2026-11-25T10:00:00Z');
  assert.equal(remainingMinutes({ status: 'waiting', duration_minutes: 45 }, now), 45);
  assert.equal(remainingMinutes({ status: 'cutting', duration_minutes: 45, started_at: '2026-11-25T09:30:00Z' }, now), 15);
  assert.equal(remainingMinutes({ status: 'cutting', duration_minutes: 30, started_at: '2026-11-25T09:00:00Z' }, now), 3); // overran: floor
  assert.equal(remainingMinutes({ status: 'almost_done', duration_minutes: 45 }, now), 3);
  assert.equal(estimateWaitMinutes([
    { status: 'cutting', duration_minutes: 45, started_at: '2026-11-25T09:30:00Z' },
    { status: 'waiting', duration_minutes: 30 },
  ], now), 45);
  assert.equal(estimateWaitMinutes([], now), 0);
});

test('register schema: Gmail only, Thai names, password rules, birth date', () => {
  const ok = { gmail: ' Somchai@Gmail.com ', password: 'Passw0rd!x', first_name: 'สมชาย', last_name: 'ใจดี', birth_date: '1999-05-17' };
  const parsed = s.register.parse(ok);
  assert.equal(parsed.gmail, 'somchai@gmail.com');
  assert.throws(() => s.register.parse({ ...ok, gmail: 'a@yahoo.com' }));
  assert.throws(() => s.register.parse({ ...ok, gmail: 'a@gmail.com.evil.com' }));
  assert.throws(() => s.register.parse({ ...ok, password: 'short1' }));
  assert.throws(() => s.register.parse({ ...ok, password: 'allletters' }));
  assert.throws(() => s.register.parse({ ...ok, password: '12345678' }));
  assert.throws(() => s.register.parse({ ...ok, password: 'ก'.repeat(30) + '1' })); // > 72 bytes
  assert.throws(() => s.register.parse({ ...ok, first_name: '<script>' }));
  assert.throws(() => s.register.parse({ ...ok, birth_date: '2099-01-01' }));
  assert.throws(() => s.register.parse({ ...ok, birth_date: '2000-02-31' }));
  assert.throws(() => s.register.parse({ ...ok, role: 'admin' }), 'unknown keys (role escalation) are rejected');
});

test('coordinates: empty string must not become 0, range is enforced', () => {
  assert.deepEqual(s.nearbyQuery.parse({ lat: '13.7456', lng: '100.534' }), { lat: 13.7456, lng: 100.534 });
  assert.throws(() => s.nearbyQuery.parse({ lat: '', lng: '100' }));
  assert.throws(() => s.nearbyQuery.parse({ lng: '100' }));
  assert.throws(() => s.nearbyQuery.parse({ lat: '91', lng: '0' }));
  assert.throws(() => s.nearbyQuery.parse({ lat: '0', lng: '181' }));
  assert.throws(() => s.nearbyQuery.parse({ lat: 'abc', lng: '0' }));
});

test('access log never contains the query string (the customer GPS position)', async () => {
  const express = require('express');
  const { requestLogger } = require('../src/middleware/requestLogger');
  for (const mode of ['production', 'development']) {
    const lines = [];
    const app = express();
    app.use(requestLogger(mode, { stream: { write: (l) => lines.push(l) } }));
    app.get('/api/barbers/nearby', (_req, res) => res.json({ ok: true }));
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    await fetch(`http://127.0.0.1:${server.address().port}/api/barbers/nearby?lat=13.7456&lng=100.534`);
    for (let i = 0; i < 50 && !lines.length; i += 1) await new Promise((r) => setTimeout(r, 10)); // log is written on 'finish'
    await new Promise((resolve) => server.close(resolve));
    assert.equal(lines.length, 1, mode);
    assert.match(lines[0], /GET \/api\/barbers\/nearby/, mode);
    assert.doesNotMatch(lines[0], /lat=|lng=|13\.7456|100\.534|\?/, `${mode}: ${lines[0]}`);
  }
});

test('image references: https URL or site path only', () => {
  const ok = (v) => s.skillBody.parse({ portfolio_image_url: v });
  ok('https://cdn.example.com/a.jpg'); ok('/samples/a.svg');
  for (const bad of ['javascript:alert(1)', '//evil.com/a.jpg', '/../etc/passwd', 'data:text/html,x', 'ftp://x/a.jpg']) {
    assert.throws(() => ok(bad), bad);
  }
});

test('booking note schema: optional, trimmed, max 200 chars', () => {
  const base = { barber_id: 1, haircut_id: 2, lat: 13.7456, lng: 100.534 };
  assert.equal(s.joinQueue.parse(base).note, '');
  assert.equal(s.joinQueue.parse({ ...base, note: '  ข้างไถเบอร์ 1  ' }).note, 'ข้างไถเบอร์ 1');
  assert.throws(() => s.joinQueue.parse({ ...base, note: 'x'.repeat(201) }));
  assert.equal(s.walkInBody.parse({ haircut_id: 2, note: 'เล็มปลาย' }).note, 'เล็มปลาย');
});
