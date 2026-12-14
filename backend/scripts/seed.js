'use strict';
// Idempotent bootstrap. Run:  npm run seed   (docker: docker compose exec backend npm run seed)
//  - always:           haircut catalogue (if empty) + admin account (when ADMIN_GMAIL / ADMIN_PASSWORD are set)
//  - SEED_DEMO=true:   4 demo barbers placed around SEED_LAT/SEED_LNG, their skills + portfolio photos,
//                      and one demo customer.
//  Re-running with different SEED_LAT/SEED_LNG moves the demo barbers, so you can test from where you are.
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const { pool, query } = require('../src/config/db');
const { destinationPoint } = require('../src/utils/geo');

const HAIRCUTS = [
  ['skin-fade', 'Skin Fade (สกินเฟด)', 'Clean skin fade with a sharp, blended finish.', 250, 45],
  ['undercut', 'Undercut (อันเดอร์คัท)', 'Short sides with a longer, styled top.', 220, 40],
  ['side-part', 'Classic Side Part (แสกข้างคลาสสิก)', 'Timeless side part, scissor-cut top.', 280, 45],
  ['pompadour', 'Pompadour (พอมปาดัวร์)', 'Retro volume swept up and back with pomade.', 350, 60],
  ['crew-cut', 'Crew Cut (ทรงรองทรงสูง)', 'Neat tapered sides, short top. Low maintenance.', 150, 30],
  ['buzz-cut', 'Buzz Cut (ทรงเกรียน)', 'Even clipper cut all over.', 120, 20],
];

// meters/bearing are relative to SEED_LAT/SEED_LNG; the last barber is deliberately OUTSIDE the 30 km radius.
const BARBERS = [
  { gmail: 'somchai.barber@gmail.com', first: 'สมชาย', last: 'ใจดี', meters: 500, bearing: 20,
    bio: 'Fades and classics', skills: ['skin-fade', 'undercut', 'side-part', 'pompadour', 'crew-cut', 'buzz-cut'] },
  { gmail: 'niran.barber@gmail.com', first: 'นิรันดร์', last: 'เจริญสุข', meters: 2500, bearing: 140,
    skills: ['skin-fade', 'undercut', 'pompadour', 'crew-cut'] },
  { gmail: 'anan.barber@gmail.com', first: 'Anan', last: 'Srisuk', meters: 8000, bearing: 350,
    skills: ['side-part', 'crew-cut', 'buzz-cut'] },
  { gmail: 'preecha.barber@gmail.com', first: 'Preecha', last: 'Wong', meters: 35000, bearing: 210,
    skills: ['skin-fade'] },
];

const passwordOk = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 72 && /\p{L}/u.test(p) && /\d/.test(p);

async function upsertUser({ gmail, first, last, role, password, birth = '1990-01-01' }) {
  const hash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const { rows } = await query(
    `INSERT INTO users (gmail, password_hash, first_name, last_name, birth_date, role)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (gmail) DO UPDATE SET first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name
     RETURNING id`,
    [gmail, hash, first, last, birth, role],
  );
  return rows[0].id;
}

(async () => {
  try {
    // ---- idempotent schema upgrades for existing volumes ----
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS national_id VARCHAR(13)`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_on_break BOOLEAN NOT NULL DEFAULT FALSE`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS shop_name VARCHAR(100)`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS open_time VARCHAR(5) NOT NULL DEFAULT '09:00'`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS close_time VARCHAR(5) NOT NULL DEFAULT '20:00'`);
    await query(`ALTER TABLE bookings ALTER COLUMN customer_id DROP NOT NULL`);
    await query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS walk_in_name VARCHAR(60)`);
    await query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS note VARCHAR(200) NOT NULL DEFAULT ''`);
    await query(`ALTER TABLE barber_skills ALTER COLUMN portfolio_image_url TYPE TEXT`);
    await query(`ALTER TABLE haircuts ALTER COLUMN image_url TYPE TEXT`);

    await query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        booking_id  INTEGER  NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
        customer_id INTEGER  NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        barber_id   INTEGER  NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment     TEXT     NOT NULL DEFAULT '',
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_reviews_barber ON reviews (barber_id, created_at DESC)`);

    await query(`
      CREATE TABLE IF NOT EXISTS booking_messages (
        id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        booking_id  INTEGER     NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        sender_id   INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        sender_role VARCHAR(16) NOT NULL CHECK (sender_role IN ('customer', 'barber')),
        message     TEXT        NOT NULL DEFAULT '',
        image_data  TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_booking_messages_booking ON booking_messages (booking_id, id ASC)`);

    await query(`
      CREATE TABLE IF NOT EXISTS shop_settings (
        key        VARCHAR(64) PRIMARY KEY,
        value      TEXT        NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await query(
      `INSERT INTO shop_settings (key, value) VALUES ('promptpay_id', '0812345678'), ('shop_name', 'Barbershop Queue')
       ON CONFLICT (key) DO NOTHING`,
    );


    await query(`
      CREATE TABLE IF NOT EXISTS barber_reports (
        id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        booking_id   INTEGER     REFERENCES bookings(id) ON DELETE SET NULL,
        customer_id  INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        barber_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason       VARCHAR(40) NOT NULL CHECK (reason IN ('overcharge', 'rude_behavior', 'no_show', 'hygiene', 'other')),
        extra_amount NUMERIC(10, 2),
        details      TEXT        NOT NULL,
        status       VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
        admin_note   TEXT        NOT NULL DEFAULT '',
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        resolved_at  TIMESTAMPTZ
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_barber_reports_status ON barber_reports (status, created_at DESC)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_barber_reports_barber ON barber_reports (barber_id, created_at DESC)`);

    // ---- catalogue ----
    const have = await query('SELECT COUNT(*)::int AS n FROM haircuts');
    if (have.rows[0].n === 0) {
      for (const [slug, name, description, price, minutes] of HAIRCUTS) {
        await query(
          'INSERT INTO haircuts (name, description, price, duration_minutes, image_url) VALUES ($1,$2,$3,$4,$5)',
          [name, description, price, minutes, `/samples/${slug}.svg`],
        );
      }
      console.log(`Inserted ${HAIRCUTS.length} haircuts`);
    } else {
      console.log('Haircuts already present, skipped');
    }

    // ---- admin ----
    if (env.ADMIN_GMAIL && env.ADMIN_PASSWORD) {
      if (!passwordOk(env.ADMIN_PASSWORD)) throw new Error('ADMIN_PASSWORD needs 8+ characters with a letter and a number');
      const r = await query(
        `INSERT INTO users (gmail, password_hash, first_name, last_name, birth_date, role)
         VALUES ($1, $2, 'Shop', 'Admin', '1990-01-01', 'admin') ON CONFLICT (gmail) DO NOTHING RETURNING id`,
        [env.ADMIN_GMAIL.toLowerCase(), await bcrypt.hash(env.ADMIN_PASSWORD, env.BCRYPT_ROUNDS)],
      );
      console.log(r.rowCount ? `Admin created: ${env.ADMIN_GMAIL}` : 'Admin already exists, skipped');
    }

    // ---- demo data ----
    if (env.SEED_DEMO) {
      if (!passwordOk(env.SEED_PASSWORD)) throw new Error('Set SEED_PASSWORD (8+ chars, a letter and a number) to create demo accounts');
      const slugToId = new Map((await query('SELECT id, image_url FROM haircuts')).rows
        .map((h) => [String(h.image_url).replace(/^\/samples\/(.+)\.svg$/, '$1'), h.id]));

      for (const [i, b] of BARBERS.entries()) {
        const id = await upsertUser({ gmail: b.gmail, first: b.first, last: b.last, role: 'barber', password: env.SEED_PASSWORD });
        const p = destinationPoint(env.SEED_LAT, env.SEED_LNG, b.meters, b.bearing);
        await query(
          'UPDATE users SET current_lat = $2, current_lng = $3, location_updated_at = NOW() WHERE id = $1',
          [id, p.lat, p.lng],
        );
        for (const slug of b.skills) {
          if (!slugToId.has(slug)) continue;
          await query(
            `INSERT INTO barber_skills (barber_id, haircut_id, portfolio_image_url) VALUES ($1,$2,$3)
             ON CONFLICT (barber_id, haircut_id) DO NOTHING`,
            [id, slugToId.get(slug), `/samples/portfolio-b${i + 1}-${slug}.svg`],
          );
        }
        console.log(`Demo barber ${b.gmail} placed ~${b.meters} m from (${env.SEED_LAT}, ${env.SEED_LNG})`);
      }
      await upsertUser({ gmail: 'demo.customer@gmail.com', first: 'Demo', last: 'Customer', role: 'customer', password: env.SEED_PASSWORD });
      console.log('Demo customer: demo.customer@gmail.com');
    }
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
