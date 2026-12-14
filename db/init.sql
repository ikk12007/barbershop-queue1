-- =====================================================================
--  Barbershop Queue System - database schema (PostgreSQL 16 + PostGIS)
--
--  Mounted into the postgis image at /docker-entrypoint-initdb.d and run
--  ONCE, when the data volume is first created. All customer, barber and
--  financial data then lives in the `pgdata` volume.
--  Columns/constraints marked [extra] go beyond the requested column list;
--  each one exists to make the queue rules enforceable by the database.
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS postgis;   -- geography type, ST_DWithin, ST_Distance
CREATE EXTENSION IF NOT EXISTS citext;    -- case-insensitive Gmail address

-- ---------------------------------------------------------------- users
CREATE TABLE users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gmail         CITEXT       NOT NULL,
  password_hash VARCHAR(100) NOT NULL,                       -- bcrypt
  first_name    VARCHAR(60)  NOT NULL,
  last_name     VARCHAR(60)  NOT NULL,
  birth_date    DATE         NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'customer',
  national_id   VARCHAR(13),
  is_on_break   BOOLEAN      NOT NULL DEFAULT FALSE,
  current_lat   DOUBLE PRECISION,                            -- barbers: shared chair location
  current_lng   DOUBLE PRECISION,
  location_updated_at TIMESTAMPTZ,                           -- [extra] when the barber last shared it
  -- [extra] PostGIS point derived from lat/lng; indexed so ST_DWithin is fast.
  location      geography(Point, 4326) GENERATED ALWAYS AS (
                  CASE WHEN current_lat IS NULL OR current_lng IS NULL THEN NULL
                       ELSE ST_SetSRID(ST_MakePoint(current_lng, current_lat), 4326)::geography END
                ) STORED,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_users_gmail UNIQUE (gmail),
  CONSTRAINT chk_users_gmail CHECK (gmail::text ~* '^[a-z0-9._%+-]+@gmail\.com$'),
  CONSTRAINT chk_users_role  CHECK (role IN ('customer', 'barber', 'admin')),
  CONSTRAINT chk_users_lat   CHECK (current_lat BETWEEN -90  AND 90),
  CONSTRAINT chk_users_lng   CHECK (current_lng BETWEEN -180 AND 180),
  CONSTRAINT chk_users_latlng_pair CHECK ((current_lat IS NULL) = (current_lng IS NULL)),
  CONSTRAINT chk_users_birth CHECK (birth_date >= DATE '1900-01-01'),
  CONSTRAINT chk_users_national_id CHECK (national_id IS NULL OR national_id ~ '^\d{13}$')
);
CREATE INDEX idx_users_barber_location ON users USING GIST (location) WHERE role = 'barber';

-- Child tables reference barbers through users(id); this guard makes sure the user really is a barber.
CREATE FUNCTION assert_is_barber() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.barber_id AND role = 'barber') THEN
    RAISE EXCEPTION 'user % is not a barber', NEW.barber_id
      USING ERRCODE = '23514', CONSTRAINT = 'chk_is_barber';
  END IF;
  RETURN NEW;
END $$;

-- ------------------------------------------------------------- haircuts
CREATE TABLE haircuts (
  id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name             VARCHAR(100)  NOT NULL,
  description      TEXT          NOT NULL DEFAULT '',
  price            NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  duration_minutes INTEGER       NOT NULL CHECK (duration_minutes BETWEEN 5 AND 480),
  image_url        TEXT,
  CONSTRAINT uq_haircuts_name UNIQUE (name)
);

-- ------------------------------------------------------- barber_skills
CREATE TABLE barber_skills (
  barber_id           INTEGER NOT NULL REFERENCES users(id)     ON DELETE CASCADE,
  haircut_id          INTEGER NOT NULL REFERENCES haircuts(id)  ON DELETE CASCADE,
  portfolio_image_url TEXT,                                  -- this barber's own photo of this style
  PRIMARY KEY (barber_id, haircut_id)
);
CREATE TRIGGER trg_skills_barber BEFORE INSERT OR UPDATE OF barber_id ON barber_skills
  FOR EACH ROW EXECUTE FUNCTION assert_is_barber();

-- ----------------------------------------------------- barber_schedules
-- One row per date the barber has declared. is_available = FALSE means "day off".
CREATE TABLE barber_schedules (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  barber_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_off_date DATE    NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_schedule_day UNIQUE (barber_id, day_off_date)
);
CREATE TRIGGER trg_schedules_barber BEFORE INSERT OR UPDATE OF barber_id ON barber_schedules
  FOR EACH ROW EXECUTE FUNCTION assert_is_barber();

-- ---------------------------------------------------------------- bookings
CREATE TABLE bookings (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id   INTEGER       REFERENCES users(id)    ON DELETE RESTRICT,
  walk_in_name  VARCHAR(60),
  note          VARCHAR(200)  NOT NULL DEFAULT '',
  barber_id     INTEGER       NOT NULL REFERENCES users(id)    ON DELETE RESTRICT,
  haircut_id    INTEGER       NOT NULL REFERENCES haircuts(id) ON DELETE RESTRICT,
  price_charged NUMERIC(10,2) NOT NULL CHECK (price_charged >= 0),   -- snapshot of the price at join time
  queue_number  INTEGER       NOT NULL CHECK (queue_number > 0),
  queue_date    DATE          NOT NULL,                       -- [extra] shop-local day; numbering restarts daily
  status        VARCHAR(20)   NOT NULL DEFAULT 'waiting',
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  started_at    TIMESTAMPTZ,                                  -- [extra] when cutting began (wait-time estimate)
  completed_at  TIMESTAMPTZ,
  CONSTRAINT chk_bookings_status CHECK (status IN ('waiting', 'cutting', 'almost_done', 'completed', 'cancelled')),
  CONSTRAINT chk_bookings_completed_at CHECK ((status = 'completed') = (completed_at IS NOT NULL)),
  CONSTRAINT uq_queue_number UNIQUE (barber_id, queue_date, queue_number)
);
-- A customer can stand in only one queue at a time.
CREATE UNIQUE INDEX uq_one_active_per_customer ON bookings (customer_id)
  WHERE status IN ('waiting', 'cutting', 'almost_done');
-- A barber has one chair: at most one customer being cut at any moment.
CREATE UNIQUE INDEX uq_one_in_chair ON bookings (barber_id)
  WHERE status IN ('cutting', 'almost_done');
CREATE INDEX idx_bookings_queue     ON bookings (barber_id, queue_date, status);
-- Tiny index (only unfinished rows) used by the daily clean-up of abandoned queues.
CREATE INDEX idx_bookings_active    ON bookings (queue_date) WHERE status IN ('waiting', 'cutting', 'almost_done');
CREATE INDEX idx_bookings_completed ON bookings (barber_id, completed_at) WHERE status = 'completed';
CREATE TRIGGER trg_bookings_barber BEFORE INSERT OR UPDATE OF barber_id ON bookings
  FOR EACH ROW EXECUTE FUNCTION assert_is_barber();

-- ---------------------------------------------------------------- reviews
CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id  INTEGER  NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id INTEGER  NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  barber_id   INTEGER  NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT     NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reviews_barber ON reviews (barber_id, created_at DESC);
