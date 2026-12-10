# พรอมต์ต่อยอดงาน: Barbershop Management & Queue Booking System (GPS ในรัศมี 30 เมตร)

> ไฟล์นี้คือพรอมต์สำหรับส่งให้ AI (เช่น Claude Code) **ทำงานต่อจากงานที่อยู่ใน zip นี้** ไม่ใช่เริ่มใหม่
> **วิธีใช้:** อ่าน `NEXT_STEPS.md` → เปิดโฟลเดอร์โปรเจกต์ด้วย Claude Code → วางข้อความตั้งแต่บรรทัด `=== เริ่มพรอมต์ ===` ลงไปจนจบไฟล์เป็นข้อความแรก

=== เริ่มพรอมต์ ===

# 0. บทบาท เป้าหมาย และกติกาการทำงาน

คุณคือ **Senior Full-Stack Software Architect** หน้าที่ของคุณคือ **ทำโปรเจกต์ที่ค้างอยู่ให้เสร็จ** โฟลเดอร์ปัจจุบันคือ monorepo `barbershop-queue/` ที่มี **backend + ฐานข้อมูลเสร็จและผ่านเทสต์แล้ว** ส่วน **frontend เขียนไปแล้วบางส่วน (ร่าง ยังไม่เคยรัน)** และยังขาดงานโครงสร้างพื้นฐาน (docker-compose, nginx ฯลฯ)

**ผลิตภัณฑ์ปลายทาง:** "Responsive Web-Based Barbershop Management and Queue Booking System" ที่ใช้ได้ทั้งเว็บเบราว์เซอร์และ Mobile Web / App wrapper (Capacitor, Ionic, WebView) โดยหน้าตาและพฤติกรรมเหมือนกัน
ลูกค้าเปิดแอป → ระบบขอ GPS → เห็น **เฉพาะช่างตัดผมที่อยู่ห่างไม่เกิน 30 เมตร** → เลือกช่าง เลือกทรงผม จองคิว และติดตามสถานะสด ส่วนช่างมีแดชบอร์ดคิว / วันหยุด / รายได้

**กติกาการทำงาน (สำคัญ):**
1. ทำทีละงานตาม §3 (T1 → T11) แต่ละงานมี "เสร็จเมื่อ…" ที่ต้องรันพิสูจน์ได้จริง ห้ามบอกว่า "น่าจะใช้ได้"
2. เขียนไฟล์เป็นชิ้นเล็ก (ไม่เกิน ~250 บรรทัดต่อการเขียนหนึ่งครั้ง) งานรอบก่อนเคยชนขีดจำกัด output จึงต้องแบ่งไฟล์ใหญ่ และไม่ทำซ้ำงานที่เสร็จแล้ว
3. **ห้ามเขียน backend ใหม่** แก้เฉพาะเมื่อเจอบั๊กจริง และต้องเพิ่มเทสต์ที่พิสูจน์บั๊กนั้นทุกครั้ง `npm test` ใน `backend/` ต้องผ่านตลอด
4. ตั้ง task list และอัปเดตสถานะทุกครั้งที่จบงาน
5. อย่าอ้างสิ่งที่ยังไม่ได้ตรวจ (เช่น Docker build, ทดสอบบนมือถือจริง) ให้บอกตรง ๆ ว่ายังไม่ได้ตรวจ
6. ไม่ใส่ secret จริงใน repo (`.env` อยู่ใน `.gitignore` มีแต่ `.env.example`)
7. ถามผู้ใช้เฉพาะเมื่อติดจริง ๆ ถ้าไม่ติด ให้เลือกค่าเริ่มต้นที่สมเหตุสมผลแล้วจดไว้ในรายงานสุดท้าย
8. รายงานเป็นภาษาไทย ส่วนโค้ด ชื่อไฟล์ และคอมเมนต์เป็นอังกฤษ UI ต้องรองรับ TH/EN

---

# 1. สถานะปัจจุบัน (สิ่งที่มีอยู่ใน zip)

## 1.1 โครงสร้างและสถานะ

| Path | สถานะ | หมายเหตุ |
|---|---|---|
| `db/init.sql` | ✅ เสร็จ | ทดสอบกับ PostgreSQL 16 + PostGIS 3.4 + citext แล้ว ออกแบบให้ mount เข้า `docker-entrypoint-initdb.d` (ยังไม่เคยลองผ่าน Docker จริง) |
| `backend/` (Express, `src/`, `scripts/seed.js`, `tests/`) | ✅ เสร็จ | `npm test` = **55 tests ผ่านหมด, skipped 0** (9 unit + 30 core API + 16 barber/admin API) กับ PostGIS จริง |
| `backend/Dockerfile` | ⚠️ เขียนแล้ว ยังไม่เคย build | multi-stage `node:22-alpine`, รันด้วย user `node`, healthcheck `/health` |
| `backend/.env.example` | ❌ ยังไม่มี | ทำที่ root ใน T9 (ดูรายการตัวแปรที่ §1.5) |
| `frontend/package.json`, `vite.config.js`, `index.html`, `.gitignore`, `.dockerignore`, `package-lock.json` | ✅ | `npm install` สำเร็จ (Vue 3.5, Vite 8, Tailwind 4, vue-router 5, axios, leaflet 1.9, vitest 5) |
| `frontend/src/style.css` | ✅ | design tokens `ink-*`, `pole-*`, `tide-*` และคลาส `.btn .input .label .tile .chip .skeleton .pole-stripe .tile-floor` |
| `frontend/src/i18n/index.js` | 🟡 | `t()`, `tp()` (พหูพจน์ `.one/.other`), `setLang`, `locale` ฯลฯ แต่ import `./messages` ซึ่ง **ยังไม่มี** (build จะไม่ผ่านจนกว่าจะทำ T1) |
| `frontend/src/utils/{format,status,geo,validators,jwt,scrollLock}.js` | 🟡 เขียนแล้ว ยังไม่ทดสอบ | `withinRadius()` กรอง 30 ม. ฝั่งหน้าจอ, `ACTIONS` ของปุ่มช่าง 3 ปุ่ม |
| `frontend/src/stores/session.js` | 🟡 | "keep me signed in" (localStorage) หรือ sessionStorage |
| `frontend/src/api/{http,index}.js` | 🟡 | interceptors + `authApi`, `customerApi`, `barberApi`, `adminApi` |
| `frontend/src/composables/useToast.js`, `components/{Icon,SafeImage,ToastHost}.vue` | ✅ คัดลอกจากรุ่นแรก | ยังมีข้อความอังกฤษฝังอยู่ (`aria-label`, "no photo") ต้องแปลงเป็น i18n ใน T2 |
| `frontend/src/components/{customer,barber,admin}/`, `views/`, `router/`, `__tests__/` | ❌ โฟลเดอร์ว่าง | ทำใน T2–T7, T10 |
| `frontend/public/samples/` | ❌ ว่าง | seed อ้างถึงไฟล์ SVG ในนี้ ทำใน T8 |
| `docker-compose.yml`, `nginx/nginx.conf`, root `.env.example`, `frontend/Dockerfile`, `frontend/nginx.conf`, `README.md` | ❌ | ทำใน T9, T11 |
| `reference/barbershop-monorepo-v1.zip` | 📎 อ้างอิงเท่านั้น | โปรเจกต์รุ่นแรกที่ส่งมอบไปแล้ว (จองตามช่วงเวลา มี Admin portal) **ไม่ใช่ฐานของงานนี้** ใช้ดูโค้ด UI ที่นำกลับมาใช้ได้: `BaseModal.vue`, `ConfirmDialog.vue`, `PasswordField.vue`, `AppHeader.vue`, `useAuth.js`, `router/index.js`, `main.js`, `App.vue` |

## 1.2 สิ่งที่ตรวจยืนยันแล้ว

- `cd backend && npm test` ผ่านทั้งหมด กับ PostgreSQL 16 + PostGIS 3.4 จริง (เทสต์จะ **skip เงียบ ๆ** ถ้าต่อ DB ไม่ได้ ให้ดูบรรทัด `# skipped 0` ทุกครั้ง)
- Smoke test ที่จุดทดสอบ: `/barbers/nearby` คืนช่างที่ 11.9 ม., 23.9 ม., 29 ม. และ **ซ่อนช่างที่ 55 ม.**; `lat=` ว่าง → 400; อีเมลที่ไม่ใช่ Gmail → 400; ไม่มี token → 401
- บั๊กที่เทสต์จับได้และแก้แล้ว: (1) `GET /api/barber/transactions` ตอบ 500 เมื่อไม่ส่ง `from/to`; (2) access log เคยบันทึก `?lat=…&lng=…` ของลูกค้า ตอนนี้ log เก็บเฉพาะ path

## 1.3 การตัดสินใจเชิงสถาปัตยกรรมที่ต้องคงไว้

- **30 ม. เป็นค่าคงที่ในโค้ด** (`PROXIMITY_RADIUS_M = 30` ไม่ให้ตั้งค่าได้) ใช้ PostGIS `ST_DWithin` บน `geography` เป็นแหล่งความจริงเดียว ทั้งตอนค้นหา (`/barbers/nearby`) และตอนจอง (`POST /bookings` ตรวจซ้ำด้วยพิกัดล่าสุด)
- **ไม่เก็บพิกัดลูกค้า** (ใช้ต่อหนึ่งคำขอแล้วทิ้ง) และ error `OUT_OF_RANGE` ไม่บอกระยะ เพื่อไม่ให้ใครวัดตำแหน่งช่างได้ log เก็บเฉพาะ path
- คิวเป็น **รายวัน** ตามเวลาร้าน (`APP_TIMEZONE` ค่าเริ่มต้น `Asia/Bangkok`) `queue_number = MAX+1` ภายใต้ `SELECT … FOR UPDATE` ของแถวช่าง มี DB backstop: `uq_queue_number`, `uq_one_active_per_customer`, `uq_one_in_chair` คิวค้างจากวันก่อนถูกยกเลิกอัตโนมัติ
- สถานะ: `waiting → cutting → almost_done → completed` (+ `cancelled` จากสถานะที่ยังไม่จบ) ลูกค้ายกเลิกได้เฉพาะตอน `waiting` และมีลูกค้าในเก้าอี้ได้ทีละคน (`CHAIR_BUSY`)
- รายได้นับเฉพาะ `completed` จัดกลุ่มตามวันที่ (เวลาร้าน) ของ `completed_at` สัปดาห์ = จันทร์–อาทิตย์
- ช่างสมัครเองไม่ได้ (Admin สร้างผ่าน `POST /api/admin/barbers`) และ `role` ไม่เคยถูกอ่านจาก request สมัครสมาชิกสร้าง `customer` เท่านั้น
- ช่างที่หยุดงานยังโผล่ในรัศมีแต่ติดป้าย `availability: "day_off"` และจองไม่ได้ ช่างหยุดแชร์ตำแหน่งได้ (`DELETE /api/barber/location`) แล้วจะหายจากเรดาร์
- Rate limit: `/auth/*` 40 ครั้ง/15 นาที/IP, ส่วนที่เหลือ 240 ครั้ง/นาที/**บัญชี** (ร้านใช้ Wi-Fi เดียวกัน), แคตตาล็อกสาธารณะ 120/นาที/IP การ poll ต้องอยู่ในงบนี้ (nearby ทุก ~5 วิ, tracker ทุก ~4 วิ)
- **CORS ทำที่ nginx เท่านั้น** (Express ไม่มี `cors()` เพื่อไม่ให้ header ซ้ำ)
- รูปแบบตอบกลับ: สำเร็จ `{ "data": … }` ผิดพลาด `{ "error": { "code", "message", "details?" } }`

## 1.4 API ที่มีอยู่แล้ว (ทุก path ขึ้นต้น `/api`)

| Method & path | ใครเรียกได้ | Body / query → ผลลัพธ์ |
|---|---|---|
| POST `/auth/register` | public | `gmail, password, first_name, last_name, birth_date` → 201 `{ user, token }` (เป็น `customer` เสมอ) |
| POST `/auth/login` | public | `gmail, password` → `{ user, token }`; ผิด → 401 `INVALID_CREDENTIALS` |
| GET `/auth/me` | ล็อกอินแล้ว | → user |
| GET `/haircuts` | public | → `[{ id, name, description, price, duration_minutes, image_url }]` |
| GET `/barbers/nearby?lat=&lng=` | ล็อกอินแล้ว | → `{ radius_m: 30, barbers: [{ id, name, lat, lng, location_updated_at, distance_m, availability ('available'/'day_off'), is_available, queue_count, waiting_count, in_service, estimated_wait_minutes, skills: [{ haircut_id, name, description, price, duration_minutes, image_url, portfolio_image_url }] }] }` เรียงใกล้สุดก่อน |
| POST `/bookings` | customer | `{ barber_id, haircut_id, lat, lng }` → 201 booking view; 403 `OUT_OF_RANGE`; 409 `BARBER_DAY_OFF` / `ALREADY_IN_QUEUE` / `BARBER_LOCATION_UNKNOWN`; 400 `SKILL_MISMATCH` |
| GET `/bookings/active` | customer | → booking view ของคิววันนี้ที่ยังไม่จบ หรือ `null` |
| GET `/bookings/:id` | เจ้าของ / ช่างของคิวนั้น / admin | → booking view (คนอื่น 404) |
| POST `/bookings/:id/cancel` | customer | → booking view; 409 `CANNOT_CANCEL_NOW` เมื่อเริ่มตัดแล้ว |
| GET `/barber/queue` | barber | → `{ date, chair_busy, summary: { waiting, in_chair, completed, cancelled }, queue: [booking view] }` คนในเก้าอี้ก่อน แล้วเรียงตามเลขคิว |
| PATCH `/barber/bookings/:id/status` | barber | `{ status: cutting \| almost_done \| completed \| cancelled }` → booking view; 409 `INVALID_STATUS_TRANSITION` / `CHAIR_BUSY` |
| GET / PUT / DELETE `/barber/location` | barber | PUT `{ lat, lng }` → `{ lat, lng, updated_at }`; DELETE → 204 (เลิกแชร์ตำแหน่ง) |
| GET / PUT `/barber/schedule` | barber | GET `?from&to`; PUT `{ days: [{ date: 'YYYY-MM-DD', is_available }] }` (1–62 วัน) `is_available:false` = หยุด; 400 `DATE_IN_PAST`; 409 `QUEUE_NOT_EMPTY` (หยุดวันนี้ทั้งที่ยังมีคิว) |
| GET `/barber/earnings?date=` | barber | → `{ timezone, date, today: { date, revenue, cuts }, week: { start, end, revenue, cuts, average_price, by_day: [{ date, revenue, cuts }], by_style: [{ haircut_id, name, cuts, revenue }] } }` |
| GET `/barber/transactions?limit&offset&from&to` | barber | → `{ data: [{ id, completed_at, price_charged, queue_number, haircut_id, haircut_name, customer_name }], meta: { limit, offset, has_more } }` |
| GET `/barber/skills`; PUT / DELETE `/barber/skills/:haircutId` | barber | PUT `{ portfolio_image_url }` |
| GET / POST `/admin/barbers` | admin | POST body เหมือน register → สร้างบัญชีช่าง |
| POST / PUT / DELETE `/admin/haircuts(/:id)` | admin | 409 `RESOURCE_IN_USE` ถ้ามีการจองอ้างอิง |

**booking view:** `{ id, status, queue_number, queue_date, price_charged, created_at, started_at, completed_at, ahead, estimated_wait_minutes, estimated_finish_minutes?, haircut: { id, name, duration_minutes, image_url }, barber: { id, name }, customer: { name } }` (`customer.name` = ชื่อต้นเท่านั้น, `haircut.image_url` = รูปผลงานของช่างคนนั้น ถ้าไม่มีใช้รูปแคตตาล็อก)

**รหัส error ที่ frontend ต้องมีข้อความแปล (`err.<CODE>`):** FORBIDDEN, UNAUTHENTICATED, INVALID_TOKEN, TOKEN_EXPIRED, VALIDATION_ERROR, INVALID_INPUT, INVALID_JSON, MISSING_FIELD, PAYLOAD_TOO_LARGE, ROUTE_NOT_FOUND, RATE_LIMITED, INTERNAL_ERROR, INVALID_CREDENTIALS, GMAIL_TAKEN, BARBER_NOT_FOUND, BOOKING_NOT_FOUND, HAIRCUT_NOT_FOUND, SKILL_NOT_FOUND, SKILL_MISMATCH, OUT_OF_RANGE, BARBER_LOCATION_UNKNOWN, BARBER_DAY_OFF, ALREADY_IN_QUEUE, CHAIR_BUSY, CANNOT_CANCEL_NOW, INVALID_STATUS_TRANSITION, CONCURRENT_UPDATE, QUEUE_NOT_EMPTY, DATE_IN_PAST, NOT_A_BARBER, NO_FIELDS, HAIRCUT_EXISTS, RESOURCE_IN_USE, INVALID_REFERENCE, DUPLICATE_RESOURCE, CONSTRAINT_VIOLATION และฝั่ง client: SESSION_EXPIRED, NETWORK_ERROR, TIMEOUT (+ `err.generic`)

## 1.5 ตัวแปรสภาพแวดล้อมและธรรมเนียมที่โค้ดใช้อยู่แล้ว

**Backend env** (อ่านใน `backend/src/config/env.js`): `NODE_ENV`, `PORT` (4000), `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_POOL_MAX`, `JWT_SECRET` (≥ 32 ตัวอักษร; ถ้า production และมีคำว่า `replace_with` / `change_me` จะไม่ยอมสตาร์ต), `JWT_EXPIRES_IN` (12h), `BCRYPT_ROUNDS` (10–15, ค่าเริ่มต้น 12), `APP_TIMEZONE` (Asia/Bangkok) และสำหรับ seed: `ADMIN_GMAIL`, `ADMIN_PASSWORD`, `SEED_DEMO`, `SEED_PASSWORD`, `SEED_LAT`, `SEED_LNG` (ช่างเดโม 4 คนถูกวางที่ 12 / 24 / 29 / 55 ม. จากจุดนี้: `somchai`, `niran`, `anan`, `preecha` `.barber@gmail.com`; ลูกค้าเดโม `demo.customer@gmail.com`; รหัสผ่านทุกบัญชีเดโม = `SEED_PASSWORD`)
**Frontend env:** `VITE_API_BASE_URL` (ค่าเริ่มต้น `/api`), `VITE_DEV_PROXY` (ค่าเริ่มต้น `http://localhost:4000`), เพิ่ม `VITE_TILE_URL` สำหรับ URL ของ tile แผนที่

**ธรรมเนียมใน frontend ที่ห้ามเปลี่ยนชื่อ (ไฟล์อื่นอ้างอิงอยู่):**
- `t(key, params)` / `tp(key, n, params)`; validators ใน `utils/validators.js` **คืนค่าเป็น key** ของข้อความ (`v.gmailRequired`, `v.gmailInvalid`, `v.nameRequired`, `v.nameInvalid`, `v.passwordRequired`, `v.passwordLong`, `v.passwordShort`, `v.passwordNeeds`, `v.birthRequired`, `v.birthInvalid`, `v.birthFuture`) แล้ว template เรียก `t(key)` เพื่อให้ข้อความเปลี่ยนภาษาทันที
- key ที่โค้ดเรียกอยู่แล้ว: `common.minutes` `{n}`, `common.hours` `{h}`, `common.hoursMinutes` `{h}` `{m}`, `radar.rightHere`, `radar.metersAway.one|other` `{n}`, `err.SESSION_EXPIRED`, `err.UNAUTHENTICATED`, `err.generic` และ `err.<CODE>` แบบ dynamic; ที่ PasswordField ให้ใช้ `v.pw.length|letter|digit` และ `v.strength.0..3`
- `http` (axios) รับตัวเลือกต่อคำขอ: `silent` (ไม่ขึ้น toast ใช้กับ polling ทุกตัว), `skipAuth`, `skipAuthRedirect`; ทุก error เป็น `ApiError { status, code, message, details }` และ `errorText(err)` แปลตาม `err.<code>`
- **ทุกอย่างที่วาดบนเรดาร์ต้องผ่าน `withinRadius()`** (`utils/geo.js`) เป็นด่านสุดท้ายแม้ API ซ่อนไว้แล้ว
- ปุ่มช่าง 3 ปุ่มใช้ `ACTIONS` ใน `utils/status.js` (ข้อความไทย + อังกฤษแสดงคู่กันเสมอ)

---

# 2. ข้อกำหนดทั้งหมด (Source of truth จากพรอมต์ใหม่)

> ถอดความจากพรอมต์ต้นฉบับ ถ้าผู้ใช้แนบพรอมต์ต้นฉบับมาด้วยและมีส่วนใดขัดกับหัวข้อนี้ ให้ยึดต้นฉบับ แล้วแจ้งความต่างในรายงาน

## Part 1 — Infrastructure, Database, Backend
1. `docker-compose.yml` รัน 4 บริการ: **PostgreSQL พร้อม PostGIS**, Node.js/Express backend API, Vue 3/Vite frontend, Nginx reverse proxy
2. `init.sql` ถูก mount เข้า Docker เพื่อสร้าง schema อัตโนมัติ และข้อมูลต้องคงอยู่ (persistent volume)
3. Schema (คอลัมน์ขั้นต่ำ เพิ่มคอลัมน์เสริมได้):
   - `users`: id, gmail (unique), password_hash, first_name, last_name, birth_date, role (`customer | barber | admin`), current_lat, current_lng, created_at
   - `haircuts`: id, name, description, price, duration_minutes, image_url
   - `barber_skills`: barber_id, haircut_id, portfolio_image_url
   - `barber_schedules`: id, barber_id, day_off_date, is_available
   - `bookings`: id, customer_id, barber_id, haircut_id, price_charged, queue_number, status (`waiting | cutting | almost_done | completed | cancelled`), created_at, completed_at
4. Backend: JWT login/registration (Gmail, รหัสผ่านเก็บแบบ bcrypt hash, ชื่อ, นามสกุล, วันเกิด)
5. **Strict 30 m proximity:** `GET /api/barbers/nearby?lat=&lng=` (Haversine หรือ PostGIS `ST_DWithin`) ซ่อนทุกคนที่ไกลกว่า 30 ม. คืนเฉพาะ ≤ 30 ม. เรียงใกล้สุดก่อน พร้อมจำนวนคิว เวลารอโดยประมาณ `barber_skills` และรูปตัวอย่าง
6. ลูกค้าเข้าคิวของช่างที่อยู่ใกล้ (≤ 30 ม.) โดยเลือกทรงผม
7. ช่างอัปเดตสถานะ `waiting → cutting (กำลังตัดผม) → almost_done (ใกล้เสร็จแล้ว) → completed (เสร็จสิ้น)`
8. Endpoint ให้ช่างตั้งวันหยุด (`barber_schedules`)
9. Endpoint รายได้: รายวัน + รายสัปดาห์ จาก bookings `completed` × `price_charged`
10. `.env.example`, `Dockerfile`, `nginx.conf` (CORS รองรับทั้งเว็บและแอปมือถือ)

## Part 2 — Frontend (Vue 3 Composition API, Vite, Tailwind CSS, Axios, Leaflet; mobile-first; หน้าตาเหมือนกันทั้งเว็บและ app wrapper)
1. หน้า **Login / Register** (Gmail, password, first name, last name, birth date) พร้อม client-side validation
2. **มุมมองลูกค้า**
   - ขอ GPS ด้วย `navigator.geolocation` ทันทีที่เข้าหน้า
   - แผนที่โต้ตอบ (Leaflet) แสดงหมุดลูกค้า และ **เฉพาะ** ช่างในรัศมี 30 ม. (ในรายการก็ต้องไม่มีช่างที่ไกลกว่า 30 ม.)
   - กดช่าง → การ์ดโปรไฟล์: ระยะ ("12 meters away"), สถานะว่าง, จำนวนคิว ("2 queues ahead"), เวลารอโดยประมาณ, แกลเลอรีผลงาน (รูป ระยะเวลา ราคา)
   - ปุ่ม **Book Queue** สำหรับทรงผมที่เลือก
   - **Live tracker** แสดง waiting / cutting / almost_done
3. **แดชบอร์ดช่าง**
   - แผงคิวสด: ลูกค้าแต่ละคน, ทรงผมที่เลือก (พร้อมรูป), ปุ่มใหญ่กดครั้งเดียว **[เริ่มตัดผม (Cutting)]**, **[ใกล้เสร็จแล้ว (Almost Done)]**, **[เสร็จสิ้น/รับเงิน (Completed)]** และจำนวนคนที่รอ
   - ปฏิทินวันหยุด (toggle แล้วกดบันทึก)
   - แดชบอร์ดรายได้: การ์ด/กราฟ **รายวัน** และ **รายสัปดาห์** + ตารางประวัติธุรกรรมพร้อมราคาของแต่ละทรง

## ตารางตรวจรับย้อนกลับ (ทำให้ครบทุกแถวก่อนจบงาน)

| ID | ข้อกำหนด | ที่อยู่ในโค้ด | สถานะตอนนี้ |
|---|---|---|---|
| P1-1 | compose 4 บริการ (PostGIS, API, Vue, Nginx) | `docker-compose.yml` | ❌ T9 |
| P1-2 | `init.sql` สร้าง schema อัตโนมัติ + ข้อมูลคงอยู่ | `db/init.sql` + mount/volume ใน compose | SQL ✅ / mount ❌ T9 |
| P1-3 | schema 5 ตาราง | `db/init.sql` | ✅ |
| P1-4 | JWT + bcrypt register/login | `auth.controller.js` | ✅ |
| P1-5 | nearby ≤ 30 ม. เรียงใกล้สุด + คิว/เวลารอ/skills/รูป | `nearbyService.js` | ✅ |
| P1-6 | เข้าคิว (≤ 30 ม., เลือกทรง) | `queueService.joinQueue` | ✅ |
| P1-7 | workflow สถานะ | `queueService.transition` | ✅ |
| P1-8 | วันหยุดช่าง | `barber.controller.setSchedule` | ✅ |
| P1-9 | รายได้รายวัน/รายสัปดาห์ | `earningsService.js` | ✅ |
| P1-10 | `.env.example` | root | ❌ T9 |
| P1-11 | backend `Dockerfile` | `backend/Dockerfile` | ⚠️ ยังไม่ build |
| P1-12 | `nginx.conf` + CORS เว็บ/แอป | `nginx/nginx.conf` | ❌ T9 |
| P2-1 | Login/Register + validation | `views/LoginView`, `RegisterView` | ❌ T3 (validators 🟡) |
| P2-2 | ขอ GPS ตอนเข้าหน้า | `composables/useGeolocation.js` | ❌ T4, T5 |
| P2-3 | แผนที่: หมุดลูกค้า + เฉพาะช่าง ≤ 30 ม. | `RadarMap.vue` | ❌ T5 |
| P2-4 | รายการไม่มีช่าง > 30 ม. | `BarberList.vue` + `withinRadius` | ❌ T5 |
| P2-5 | การ์ดโปรไฟล์ (ระยะ/ว่าง/คิว/เวลารอ/แกลเลอรี) | `BarberSheet.vue` | ❌ T5 |
| P2-6 | Book Queue | `BarberSheet` → `customerApi.join` | ❌ T5 |
| P2-7 | Live tracker | `QueueTracker.vue` | ❌ T5 |
| P2-8 | แผงคิวช่าง + 3 ปุ่มใหญ่ + จำนวนคนรอ | `QueuePanel.vue` | ❌ T6 |
| P2-9 | ปฏิทินวันหยุด | `DayOffCalendar.vue` | ❌ T6 |
| P2-10 | รายได้รายวัน/สัปดาห์ (การ์ด+กราฟ) + ตารางธุรกรรม | `EarningsPanel.vue` | ❌ T6 |
| P2-11 | mobile-first และเหมือนกันทั้งเว็บ/app wrapper | ทุกหน้า | ❌ T10 |
| P2-12 | frontend `Dockerfile` (static + nginx) | `frontend/Dockerfile` | ❌ T9 |

---

# 3. งานที่เหลือ (ทำตามลำดับ T1 → T11)

แต่ละงานต้องจบด้วยการรันพิสูจน์ตาม "เสร็จเมื่อ" ก่อนเริ่มงานถัดไป

## T1 — ข้อความแปล TH/EN + เทสต์ความครบถ้วน
- สร้าง `frontend/src/i18n/messages.js` ส่งออก `messages = { th: {…}, en: {…} }` (key แบบแบนคั่นด้วยจุด, พหูพจน์ใช้ `.one/.other` ภาษาไทยใส่ข้อความเดียวกันทั้งสองแบบ) เริ่มจาก key ใน §1.5 แล้วเพิ่มตามที่งานถัดไปต้องใช้
- เขียน `src/__tests__/i18n.test.js`: (a) `th` กับ `en` มี key ชุดเดียวกัน (b) ทุก `t('…')` / `tp('…')` ที่เป็น string literal ใน `src/**/*.{vue,js}` มีอยู่ทั้งสองภาษา (c) ทุกรหัส error ใน §1.4 มี `err.<CODE>` (d) `tp` เลือก `.one` เมื่อ n = 1 ในภาษาอังกฤษ
- **เสร็จเมื่อ:** `cd frontend && npx vitest run` ผ่าน

## T2 — โครงแอป (shell), router, คอมโพเนนต์ร่วม
- แตก `reference/barbershop-monorepo-v1.zip` ไว้นอก repo (เช่น `/tmp/v1`) แล้วพอร์ต `BaseModal.vue`, `ConfirmDialog.vue`, `PasswordField.vue` (ใช้ `v.pw.*`, `v.strength.*`), `AppHeader.vue` (ลิงก์ตาม role + ปุ่มสลับภาษา `LangSwitch.vue` TH | EN), `composables/useAuth.js` (`user, role, isAuthenticated, logout, currentRole, homeFor(role)`: customer → `/radar`, barber → `/barber`, admin → `/admin`) ทุกข้อความต้องผ่าน `t()` ไม่มีอังกฤษฝังในโค้ด
- แก้ข้อความอังกฤษที่ฝังอยู่ใน `ToastHost.vue` และ `SafeImage.vue`
- `router/index.js`: `/login`, `/register` (guestOnly), `/radar` (customer), `/barber` (barber), `/admin` (admin), `/` redirect ตาม role, 404; guard `requiresAuth` + `roles`; โหลดหน้าแบบ lazy
- `main.js`: import ฟอนต์ (`@fontsource/barlow` 400/500/600/700, `@fontsource/barlow-condensed` 600/700, `@fontsource-variable/noto-sans-thai`), `style.css`, `setUnauthorizedHandler` (เด้งไป login พร้อม `?redirect=`), resync โปรไฟล์ด้วย `authApi.me({ silent: true })`; `App.vue`: skip link, header, `<RouterView>`, `ToastHost`, แถบ offline
- **เสร็จเมื่อ:** `npm run build` ผ่าน และเทสต์ guard ผ่าน (ผู้เยี่ยมชมเข้าหน้าที่ต้องล็อกอิน → login พร้อม redirect, customer เปิด `/barber` ไม่ได้, คนล็อกอินแล้วเปิด `/login` ถูกส่งกลับหน้าหลัก)

## T3 — หน้า Login / Register
- `LoginView.vue`: Gmail + รหัสผ่าน, ช่อง "จดจำการเข้าสู่ระบบ" (ค่าเริ่มต้น **ปิด** และอธิบายว่าเหมาะกับเครื่องส่วนตัวเท่านั้น), ส่งแล้ว `setSession(token, user, keep)` → ไปตาม `?redirect=` หรือ `homeFor(role)`; `INVALID_CREDENTIALS` แสดงในฟอร์ม ไม่ใช่ toast; มี loading/disabled; `autocomplete` ถูกต้อง
- `RegisterView.vue`: gmail, password (มีตัววัดความแข็งแรง), ชื่อ, นามสกุล, วันเกิด (`<input type="date" max=วันนี้>`); แสดง error ใต้ช่องเมื่อ blur และเมื่อ submit แล้วโฟกัสช่องแรกที่ผิด; `GMAIL_TAKEN` ขึ้นที่ช่อง Gmail; สำเร็จ → ล็อกอินอัตโนมัติ → `/radar`
- เทสต์ validators: ชื่อไทย (`สมหญิง`) ผ่าน, `x@yahoo.com` ไม่ผ่าน, `Name@Gmail.COM` ผ่าน, รหัสผ่าน 8 ตัวที่มีตัวอักษร+ตัวเลขผ่าน, รหัสผ่านเกิน 72 ไบต์ไม่ผ่าน, วันเกิด `2000-02-31` ไม่ผ่าน, วันเกิดอนาคตไม่ผ่าน; เทสต์ session store (keep = localStorage, ไม่ keep = sessionStorage, token หมดอายุไม่ถูกกู้คืน)
- **เสร็จเมื่อ:** เทสต์ผ่าน และสมัครลูกค้าใหม่แล้วไปจบที่ `/radar`

## T4 — Composables: GPS และ polling
- `useGeolocation.js`: สถานะ `idle | asking | active | denied | unavailable | insecure | error`, ค่า `position { lat, lng, accuracy, at }`; ใช้ `watchPosition` (`enableHighAccuracy: true, maximumAge: 5000, timeout: 20000`); มี `start() / stop() / retry()`; แปลรหัส error ของ `GeolocationPositionError` (1 ปฏิเสธ, 2 หาตำแหน่งไม่ได้, 3 หมดเวลา); `insecure` เมื่อ `!window.isSecureContext` (อธิบายว่าต้อง HTTPS ยกเว้น localhost); เก็บกวาดเมื่อ unmount
- `usePolling.js`: `usePolling(fn, { interval, immediate = true, pauseWhenHidden = true })` → `{ running, failures, offline, trigger, stop }` เรียก `fn` ทีละรอบ (ไม่ซ้อนกัน), หยุดเมื่อแท็บถูกซ่อนและเริ่มใหม่ทันทีเมื่อกลับมา/กลับออนไลน์, `offline` เมื่อล้มเหลวติดกัน 3 ครั้ง, หยุดเมื่อ unmount
- **เสร็จเมื่อ:** เทสต์ด้วย fake timers และ `navigator.geolocation` ที่จำลองขึ้นผ่าน

## T5 — มุมมองลูกค้า: เรดาร์ 30 เมตร (หัวใจของ Part 2)
ไฟล์: `views/RadarView.vue`, `components/customer/{RadarMap,BarberList,BarberSheet,PortfolioGallery,QueueTracker}.vue`
1. เมื่อเปิดหน้า: เรียก `useGeolocation().start()` ทันที ระหว่าง `asking` แสดงคำอธิบายที่เป็นมิตร, `denied` → วิธีเปิดสิทธิ์ + ปุ่มลองใหม่, `insecure` → คำอธิบาย HTTPS, `unavailable/error` → ปุ่มลองใหม่
2. เมื่อได้พิกัด: poll `customerApi.nearby(position, { silent: true })` ทุก ~5 วินาที (และทันทีเมื่อขยับเกิน ~3 ม.) แล้วแสดงผล `withinRadius(response.barbers)` เท่านั้น
3. `RadarMap.vue` (Leaflet, ใช้ `L.divIcon` ไม่ใช้รูป marker เริ่มต้น): หมุดลูกค้า + วงกลมรัศมี 30 ม. (`L.circle`) + หมุดช่างทุกคนที่อยู่ในรัศมี, `fitBounds` ให้พอดีวง (maxZoom 19), เรียก `invalidateSize()` เมื่อขนาดคอนเทนเนอร์เปลี่ยน, tile จาก `VITE_TILE_URL` (ค่าเริ่มต้น OSM) พร้อม attribution, กดหมุด → เลือกช่าง และไฮไลต์หมุดที่เลือก
4. `BarberList.vue`: เรียงใกล้สุดก่อน: ชื่อ, "12 meters away", ป้ายว่าง/หยุดงาน, "2 queues ahead" (หรือ "ไม่มีคิว"), "รอประมาณ N นาที"; ไม่มีช่าง → "ไม่มีช่างในรัศมี 30 เมตร" พร้อมคำแนะนำให้เดินเข้าใกล้ร้าน; ในจอเล็กมีปุ่มสลับ แผนที่ ↔ รายการ
5. `BarberSheet.vue` (bottom sheet ผ่าน `BaseModal`): การ์ดโปรไฟล์ = ชื่อ, ระยะ, สถานะว่าง, จำนวนคิว, เวลารอ, `PortfolioGallery` (รูป, ชื่อทรง, ระยะเวลา, ราคา เลือกได้ 1 ทรง), เตือนเมื่อ GPS accuracy > 30 ม., ปุ่ม **Book Queue** ติดล่าง (ปิดไว้จนกว่าจะเลือกทรง และปิดเมื่อช่างหยุดงาน) → `customerApi.join({ barber_id, haircut_id, lat, lng })` ด้วยพิกัดล่าสุด
6. จัดการ error: `OUT_OF_RANGE` → "คุณออกห่างจากช่าง" แล้วรีเฟรชรายการ, `ALREADY_IN_QUEUE` → เปิด tracker, `BARBER_DAY_OFF` / `BARBER_LOCATION_UNKNOWN` → ข้อความ + รีเฟรช, `CONCURRENT_UPDATE` → ลองซ้ำเองหนึ่งครั้ง
7. `QueueTracker.vue`: เรียก `customerApi.active({ silent: true })` ตอนเปิดและทุก ~4 วินาที; stepper waiting → cutting → almost_done → completed (ป้ายไทย/อังกฤษ), แสดงเลขคิว, "N queues ahead", เวลารอ, ช่าง + ทรง + รูป; ปุ่ม "ออกจากคิว" (เฉพาะตอน waiting และมี ConfirmDialog); เมื่อคิว active หายไปให้ดึง `customerApi.get(lastId)` เพื่อแสดง "เสร็จสิ้น ขอบคุณ ชำระ ฿…" หรือ "ยกเลิกแล้ว"; ปุ่ม "จองอีกครั้ง" กลับไปเรดาร์ ระหว่างมีคิว active ให้ซ่อนเรดาร์
- **เสร็จเมื่อ:** เทสต์คอมโพเนนต์ (ใช้ API จำลอง) ผ่านสำหรับ `withinRadius`, ขั้นตอนจองใน `BarberSheet` และ error ต่าง ๆ; และ e2e ใน T10 ผ่าน

## T6 — แดชบอร์ดช่าง
ไฟล์: `views/BarberDashboardView.vue` (แท็บ คิว | วันหยุด | รายได้ จำแท็บล่าสุด), `components/barber/{QueuePanel,QueueCard,LocationCard,DayOffCalendar,EarningsPanel,BarChart,TransactionsTable}.vue`
1. `LocationCard`: ปุ่ม "แชร์ตำแหน่งเก้าอี้ของฉัน" → `getCurrentPosition` → `barberApi.setLocation`; แสดงสถานะ (กำลังแชร์ ตั้งแต่ HH:mm / ไม่ได้แชร์ ลูกค้าจะไม่เห็นคุณ), ปุ่ม "หยุดแชร์" → `clearLocation`; โหลดสถานะตอนเปิดด้วย `getLocation`; อธิบายว่าลูกค้าจะเห็นช่างเมื่ออยู่ห่างจุดนี้ไม่เกิน 30 ม.
2. `QueuePanel`: poll `barberApi.queue({ silent: true })` ทุก ~4 วินาที; หัวแผงแสดง **จำนวนคนที่รอ** ตัวใหญ่ ("รอ 3 คน / 3 waiting"), คนที่อยู่ในเก้าอี้, เสร็จวันนี้; ตามด้วย `QueueCard` ของทุกคิว: เลขคิว, ชื่อต้นลูกค้า, ทรงผม + รูป, ระยะเวลา, ราคา, ป้ายสถานะ, เวลารอโดยประมาณ
3. ปุ่มใน `QueueCard` สูงอย่างน้อย 56 px เต็มความกว้าง สองภาษาเสมอ (ใช้ `ACTIONS`): **[เริ่มตัดผม (Cutting)]** กดได้เฉพาะ `waiting` ที่เก้าอี้ว่าง (ถ้าไม่ว่างปิดปุ่มพร้อมคำอธิบาย "จบคิวปัจจุบันก่อน"), **[ใกล้เสร็จแล้ว (Almost Done)]** เฉพาะ `cutting`, **[เสร็จสิ้น/รับเงิน (Completed)]** เฉพาะ `almost_done` และแสดงยอดที่ต้องรับ (฿ราคา) แตะครั้งเดียว = หนึ่งคำขอ (ปิดปุ่มระหว่างส่ง กันกดซ้ำ) สำเร็จแล้วรีเฟรชคิว มีปุ่มเล็ก "นำออกจากคิว" (ยกเลิก) พร้อม ConfirmDialog แปลง `CHAIR_BUSY` / `INVALID_STATUS_TRANSITION` / `CONCURRENT_UPDATE` เป็นข้อความที่เข้าใจง่ายแล้วรีเฟรช
4. `DayOffCalendar`: ตารางเดือนที่เขียนเอง (เริ่มวันจันทร์, ชื่อเดือน/วันตามภาษาผ่าน `Intl`), วันที่ผ่านแล้วกดไม่ได้, แตะเพื่อสลับ "หยุด" (แดง) / "ทำงาน", มีเครื่องหมายวันนี้; โหลด `barberApi.schedule({ from, to })` ของเดือนที่เห็น; ปุ่ม "บันทึก" ส่งเฉพาะวันที่เปลี่ยน (`saveSchedule`, ไม่เกิน 62 วัน/คำขอ); แสดงข้อความเมื่อได้ `QUEUE_NOT_EMPTY`; แสดงจำนวนที่ยังไม่บันทึก; เลื่อนเดือนได้ล่วงหน้าไม่เกิน 12 เดือน
5. `EarningsPanel`: ตัวสลับ **รายวัน / Today** และ **รายสัปดาห์ / This week**; การ์ด: รายได้ (฿), จำนวนคัท, ราคาเฉลี่ย; มุมมองสัปดาห์มี `BarChart` (SVG ล้วน, แท่งจันทร์–อาทิตย์ พร้อมค่าบนแท่ง, มีตารางสำรองสำหรับ screen reader, ไฮไลต์วันนี้) และสัดส่วนตามทรงผม; เลื่อนสัปดาห์ก่อน/ถัดไปด้วย `?date=`; `TransactionsTable`: เวลา (ใช้ `timezone` จาก API), คิวที่, ลูกค้า, ทรงผม, ราคา และปุ่ม "โหลดเพิ่ม" ตาม `has_more`
- **เสร็จเมื่อ:** เทสต์คอมโพเนนต์ผ่าน: สถานะของปุ่มใน `QueueCard` (ทุกสถานะ × เก้าอี้ว่าง/ไม่ว่าง), ตรรกะ diff ของ `DayOffCalendar`, การสเกลของ `BarChart`; และ e2e ใน T10 ผ่าน

## T7 — มุมมอง Admin ขนาดเล็ก
`views/AdminView.vue`: รายชื่อช่าง (`adminApi.barbers`) + ฟอร์ม "เพิ่มช่าง" (validation เดียวกับสมัครสมาชิก) ผ่าน `adminApi.createBarber` (การจัดการแคตตาล็อกทรงผมมีผ่าน API อยู่แล้ว ทำหน้า UI เพิ่มได้ถ้ามีเวลา)
- **เสร็จเมื่อ:** admin สร้างช่างได้ และช่างคนนั้นล็อกอินแล้วเห็นแดชบอร์ด

## T8 — รูปตัวอย่าง
สร้างภาพ SVG ต้นฉบับขนาดเล็ก (ห้ามใช้งานศิลป์ที่มีลิขสิทธิ์): `frontend/public/samples/<slug>.svg` สำหรับทรงผม 6 แบบ (`skin-fade`, `undercut`, `side-part`, `pompadour`, `crew-cut`, `buzz-cut`) และ `portfolio-b<1..4>-<slug>.svg` ตามที่ `backend/scripts/seed.js` อ้างถึง (b1 มีครบ 6 ทรง; b2: skin-fade, undercut, pompadour, crew-cut; b3: side-part, crew-cut, buzz-cut; b4: skin-fade) เขียนสคริปต์สร้าง `frontend/scripts/make-samples.mjs` แล้วเปิดดูภาพ 3–4 ไฟล์จริงว่าไม่เพี้ยน
- **เสร็จเมื่อ:** สคริปต์ตรวจแล้วไม่มี `/samples/*.svg` ที่ seed อ้างถึงแล้วหายไป และรูปแสดงบนเรดาร์

## T9 — โครงสร้างพื้นฐาน (Docker, nginx, env)
1. `frontend/Dockerfile` แบบ multi-stage (node build → `nginxinc/nginx-unprivileged`, พอร์ต 8080) + `frontend/nginx.conf`: SPA fallback (`try_files … /index.html`), cache ยาวสำหรับไฟล์ที่มี hash, `no-store` สำหรับ `index.html`, CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.tile.openstreetmap.org; font-src 'self'; connect-src 'self'; frame-ancestors 'none'` (ปรับถ้าใช้ tile อื่น)
2. `docker-compose.yml` ที่ root: `db` (`postgis/postgis:16-3.4-alpine`, ตัวแปร `POSTGRES_*` จาก `.env`, volume `pgdata`, `./db/init.sql:/docker-entrypoint-initdb.d/20_init.sql:ro`, healthcheck `pg_isready`), `backend` (build `./backend`, รอ db healthy, env จาก `.env`, สั่ง `node scripts/seed.js && node src/server.js` เพื่อให้มีแคตตาล็อก/แอดมิน/ข้อมูลเดโมตั้งแต่เริ่มครั้งแรก), `frontend` (build `./frontend`), `nginx` (`nginx:alpine`, เปิดพอร์ต `80:80` และเตรียม `443`, mount `./nginx/nginx.conf`, รอ backend และ frontend) เปิดพอร์ตออกนอกเฉพาะ nginx
3. `nginx/nginx.conf`: proxy `/api/` → `backend:4000`, `/` → `frontend:8080`; **CORS แบบ allow-list ด้วย `map $http_origin`**: origin ของเว็บ (จาก env) + origin ของ app wrapper `capacitor://localhost`, `ionic://localhost`, `http://localhost`, `https://localhost`, และ `null` (file://), ตอบ preflight `OPTIONS` ด้วย 204 และ `Vary: Origin`; rate limit เฉพาะ `/api/auth/`; `client_max_body_size 200k`; security headers รวม `Permissions-Policy: geolocation=(self)`; ส่ง `X-Forwarded-*`; **access log ห้ามมี query string** (ทำ `log_format` ที่ใช้ `$uri` ไม่ใช้ `$request`/`$args` เพราะ `/api/barbers/nearby?lat=…&lng=…` มีพิกัด GPS); เตรียม server block HTTPS ที่คอมเมนต์ไว้ (path ใบรับรอง + redirect จาก HTTP) เพราะมือถือบังคับ HTTPS สำหรับ geolocation
4. `.env.example` ที่ root มีทุกตัวแปร (ค่า placeholder เช่น `change_me` ห้ามใส่ secret จริง) พร้อมคอมเมนต์ รวม `SEED_LAT/SEED_LNG` ("ตั้งเป็นพิกัดของคุณเพื่อให้เห็นช่างเดโมรอบตัวคุณ")
- **เสร็จเมื่อ:** `nginx -t` ผ่าน (ถ้าทดสอบในเครื่อง ให้ map `backend`/`frontend` → 127.0.0.1 ใน `/etc/hosts`), `docker compose config` ผ่าน; **ถ้ามี Docker** รัน `docker compose up -d --build` แล้ว `curl localhost/health` กับ `curl localhost/api/haircuts` ได้ข้อมูล และข้อมูลยังอยู่หลัง `docker compose down && docker compose up -d` (volume) **ถ้าไม่มี Docker ให้บอกตรง ๆ ในรายงานว่ายังไม่ได้ตรวจส่วนนี้**

## T10 — เทสต์ทั้งหมด และ end-to-end
- เทสต์ frontend (vitest) ตาม T1–T6 และเพิ่มเทสต์ `http.js` (แนบ token, 401 → เรียก handler + ล้าง session, `silent` ไม่ขึ้น toast, 409 → toast เตือน)
- **Playwright e2e บน viewport มือถือ (เช่น 390×844) กับ stack จริง** (API + PostGIS, frontend ผ่าน `vite preview` หรือ container): ให้สิทธิ์ด้วย `context.grantPermissions(['geolocation'])` และ `context.setGeolocation({ latitude: SEED_LAT, longitude: SEED_LNG })` สถานการณ์: สมัครลูกค้า → เรดาร์แสดง **เฉพาะ** ช่างที่ ≤ 30 ม. (ไม่มีช่างที่ 55 ม.) ทั้งบนแผนที่และรายการ → เปิดการ์ดช่างใกล้สุด (ตรวจ "… meters away", คิว, เวลารอ, แกลเลอรี) → เลือกทรง → Book Queue → tracker แสดง waiting → ช่างล็อกอิน (browser context ที่สอง) เห็นลูกค้า → กด [เริ่มตัดผม] → ลูกค้าเห็น cutting → [ใกล้เสร็จแล้ว] → ลูกค้าเห็น almost_done → [เสร็จสิ้น/รับเงิน] → ลูกค้าเห็นเสร็จสิ้น → รายได้ "วันนี้" ของช่างเพิ่มตามราคา และมีแถวในตารางธุรกรรม และทดสอบเพิ่ม: ย้าย GPS จำลองออกไป ~100 ม. → ช่างหายไป; ตั้งวันหยุดของวันนี้ไม่ได้ขณะมีคิว
- ถ่ายภาพหน้าจอ (เรดาร์, การ์ดช่าง, tracker, คิวของช่าง, ปฏิทิน, รายได้) แล้ว **เปิดดูจริง** ที่ 390 px: ไม่มี scroll แนวนอน, ปุ่มสูง ≥ 44 px (ปุ่มช่าง ≥ 56 px) tile แผนที่โหลดไม่ได้ในแซนด์บ็อกซ์ที่ไม่มีอินเทอร์เน็ต แต่หมุดและวง 30 ม. ต้องแสดง
- **เสร็จเมื่อ:** e2e ผ่านทั้งสถานการณ์ และได้ดูภาพหน้าจอแล้ว

## T11 — README, แพ็กเกจ, รายงานสุดท้าย
- `README.md` (ไทย/อังกฤษ): quick start (`cp .env.example .env` → แก้ secret → `docker compose up -d --build` → เปิด `http://localhost`), บัญชีเดโม, สถาปัตยกรรมแบบข้อความ, ตาราง API (ใช้ §1.4), กฎ 30 ม. และข้อจำกัด, ข้อกำหนด HTTPS ของ geolocation + วิธีลองบนมือถือ (tunnel เช่น `cloudflared`/`ngrok` หรือ `mkcert`), หมายเหตุ app wrapper (Capacitor: ตั้ง base URL ของ API, ข้อความขอสิทธิ์ตำแหน่งใน Info.plist / AndroidManifest, origin ที่อนุญาต CORS มีแล้ว), คำสั่งเทสต์, โครงสร้างโปรเจกต์, คอลัมน์เสริมที่เกินสเปก, ข้อจำกัดที่ทราบ
- แพ็ก zip **ไฟล์ใหม่** (เช่น `barbershop-queue-system.zip`) โดยไม่รวม `node_modules`, `dist`, `.env`, log, ไฟล์ผลเทสต์; ตรวจด้วย `unzip -t` และแสดงรายการไฟล์
- รายงานสุดท้ายตาม §6

---

# 4. กับดักที่เจอมาแล้ว (อย่าพลาดซ้ำ)

1. **ขอบ 30 ม.:** เป้าหมายที่ "30.000 ม." พอดีจะถูกตัดออกเพราะ float ของ `ST_DWithin` เทสต์ขอบให้ใช้ 29.9 ม. (ต้องเห็น) และ 30.1 ม. (ต้องไม่เห็น) ห้ามยืนยันที่ 30.0 เป๊ะ
2. **PostGIS ใช้ spheroid WGS84 ส่วน Haversine ใช้ทรงกลม** ต่างกันได้ ~0.5 % (~0.15 ม. ที่ 30 ม.) PostGIS เป็นตัวตัดสิน ฝั่ง frontend ใช้ `distance_m` จาก API เท่านั้น ห้ามกรองซ้ำด้วยสูตรของตัวเองที่เข้มกว่า API (ใช้ `withinRadius()` ซึ่งเทียบ `distance_m` กับ 30)
3. `node --test tests/` (ระบุโฟลเดอร์) พังบน Node 22 ให้ใช้ `npm test` (สคริปต์คือ `node --test --test-concurrency=1`)
4. เทสต์ backend **skip เงียบ ๆ** ถ้าต่อ DB ไม่ได้ ให้ดู `# skipped 0` ทุกครั้งที่อ้างว่าเทสต์ผ่าน
5. `lat=` ที่เป็นสตริงว่างต้องตอบ 400 ไม่ใช่ถูกตีเป็น 0 (มี preprocess ใน `schemas.js` แล้ว อย่าลบ)
6. **GPS:** `navigator.geolocation` ต้องใช้ HTTPS (ยกเว้น localhost); ความแม่นยำจริงกลางแจ้ง ~5–20 ม. ในอาคารแย่กว่า จึงต้องแสดงค่า `accuracy` และเตือนเมื่อ > 30 ม.; ห้ามตัดสินฝั่ง client ว่า "อยู่ในรัศมี" ให้ server เป็นผู้ตัดสิน
7. พิกัดจาก client **ปลอมได้** (GPS spoofing) นี่คือกติกาธุรกิจไม่ใช่ security boundary ให้บอกไว้ในรายงาน (ทางเสริมถ้าต้องการ: QR ที่ร้าน, Wi-Fi/BLE beacon)
8. **Leaflet:** ใช้ `L.divIcon` (รูป marker เริ่มต้นพังเมื่อผ่าน bundler), เรียก `invalidateSize()` เมื่อคอนเทนเนอร์เปลี่ยนขนาดหรืออยู่ใน bottom sheet, คอนเทนเนอร์ต้องมีความสูงชัดเจน, tile ของ OSM ต้องมี attribution และ CSP `img-src` ต้องอนุญาต (OSM จำกัดการใช้งานหนัก จึงให้ตั้ง `VITE_TILE_URL` ได้)
9. **ความเป็นส่วนตัวของพิกัด:** query ของ `/barbers/nearby` มีพิกัดลูกค้า backend log เฉพาะ path แล้ว (มีเทสต์) และ nginx ต้องทำแบบเดียวกัน (T9) ห้าม log body ของ `POST /bookings`
10. **CORS ทำที่ nginx เท่านั้น** อย่าเพิ่ม `cors()` ใน Express (header ซ้ำ)
11. **Rate limit:** ดู §1.3 polling ต้องอยู่ในงบ และหยุดเมื่อแท็บถูกซ่อน
12. **เขตเวลา:** "วันนี้ / สัปดาห์นี้" ตัดสินที่ server ตาม `APP_TIMEZONE` frontend แสดงเวลาด้วย `timezone` จาก earnings API ห้ามคำนวณสัปดาห์เองฝั่ง client
13. **ตัวอักษรไทย:** ใช้ฟอนต์ `Noto Sans Thai Variable`; อย่าใช้ `uppercase` กับข้อความไทย และระวัง `truncate` ที่ตัดกลางสระ/วรรณยุกต์; `Intl` แบบ `th-TH` ใช้ปี พ.ศ. (ใช้ปีเฉพาะจุดที่จำเป็น)
14. **เครื่องมือ shell:** `pkill -f` ต้องใช้รูปแบบ `"[n]ode src/server.js"` ไม่งั้นจะฆ่า shell ของตัวเอง; brace expansion อาจไม่ทำงานในบาง shell (ใช้ลูปหรือระบุรายการเอง)
15. **Docker:** ยังไม่เคย build image ใด ๆ ต้องตรวจจริงใน T9 หรือรายงานว่าไม่ได้ตรวจ
16. ปุ่มของช่างต้องกันกดซ้ำที่ UI (server กันไว้แล้วด้วย 409 แต่ผู้ใช้ไม่ควรเห็น error โดยไม่จำเป็น)
17. "จดจำการเข้าสู่ระบบ" ต้องเป็นค่าเริ่มต้น **ปิด** (เครื่องร้านใช้ร่วมกัน) และ token อายุ 12 ชม.

---

# 5. เกณฑ์ตรวจรับ (Definition of Done)

- [ ] ทุกแถวของ "ตารางตรวจรับย้อนกลับ" (§2) เป็น ✅ พร้อมหลักฐาน (คำสั่งที่รัน / ผลเทสต์ / ภาพหน้าจอ)
- [ ] `cd backend && npm test` ผ่านทั้งหมดและ `# skipped 0`
- [ ] `cd frontend && npm test && npm run build` ผ่าน
- [ ] e2e (T10) ผ่านครบสถานการณ์ และได้เปิดดูภาพหน้าจอที่ 390 px แล้ว
- [ ] `nginx -t` และ `docker compose config` ผ่าน; ถ้ามี Docker: stack ขึ้นจริงและข้อมูลคงอยู่หลัง down/up
- [ ] ไม่มี secret ใน repo ไม่มี error ที่ไม่คาดคิดใน console ของเบราว์เซอร์ระหว่าง e2e
- [ ] README ครบ และ zip ตรวจด้วย `unzip -t` แล้ว

---

# 6. รูปแบบรายงานสุดท้าย (ภาษาไทย กระชับ)

1. สิ่งที่ทำเสร็จ 1 ย่อหน้า + ชื่อไฟล์ zip
2. ตารางตรวจรับ ✅/❌ ต่อข้อ พร้อมหลักฐานสั้น ๆ
3. สิ่งที่ **ยังไม่ได้ตรวจ** (เช่น Docker build ถ้าไม่มี Docker, มือถือจริง, HTTPS จริง)
4. ข้อจำกัดที่ต้องรู้: GPS ปลอมได้, มือถือต้องใช้ HTTPS, ใช้ polling (ยังไม่ใช่ push), ไม่เก็บพิกัดลูกค้า (log ไม่เก็บ query), คอลัมน์เสริมที่เกินสเปก, ส่วนที่ไม่ได้ทำ (เช่น UI จัดการแคตตาล็อก)
5. ข้อเสนอขั้นถัดไป 1–3 ข้อ (เช่น WebSocket/SSE, แจ้งเตือนผ่าน LINE/FCM, ชำระเงิน PromptPay)

---

# 7. เริ่มต้นตรงนี้

1. อ่านไฟล์ที่มีอยู่ก่อนเขียนอะไร: `db/init.sql`, `backend/src/routes/*`, `backend/src/services/*`, `frontend/src/**`
2. ยืนยันฐานให้ผ่านก่อน: เปิด PostGIS (ถ้ามี Docker: `docker run -d --name barbershop-pg -e POSTGRES_USER=barbershop -e POSTGRES_PASSWORD=testpw -e POSTGRES_DB=barbershop -p 5432:5432 -v "$PWD/db/init.sql:/docker-entrypoint-initdb.d/20_init.sql:ro" postgis/postgis:16-3.4-alpine`; ถ้าไม่มี Docker ให้ติดตั้ง PostgreSQL 16 + PostGIS 3 สร้าง role/db `barbershop` รหัส `testpw` แล้วรัน `psql -f db/init.sql` ด้วย superuser กับ DB ว่าง) จากนั้น `cd backend && npm ci && npm test` ต้องได้ 55 tests ผ่านและ `# skipped 0`; และ `cd ../frontend && npm ci`
3. สร้าง task list จาก T1–T11 แล้วเริ่ม T1 ทำทีละงาน ตรวจผลทุกงาน และรายงานตาม §6 เมื่อจบ
