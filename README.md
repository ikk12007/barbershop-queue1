# Barbershop Management & Queue Booking System (GPS 30 m)

ระบบจัดการร้านตัดผมและจองคิวแบบเรียลไทม์สำหรับเว็บและ Mobile Web / App Wrapper (Capacitor / Ionic / WebView) ที่แสดง **เฉพาะช่างตัดผมในรัศมีไม่เกิน 30 เมตร** จากพิกัด GPS ของลูกค้า รองรับภาษาไทย/อังกฤษ (TH/EN)

A mobile-first, bilingual (TH/EN) barbershop management and live queue booking system powered by PostgreSQL + PostGIS, Express, Vue 3, Leaflet, and Nginx.

---

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# 1. Edit .env: set strong POSTGRES_PASSWORD, JWT_SECRET (>= 32 chars, no "change_me"/"replace_with"),
#    ADMIN_PASSWORD, and SEED_PASSWORD.
# 2. Set SEED_LAT / SEED_LNG to your current GPS coordinates so the 3 nearby demo barbers appear around you.
docker compose up -d --build
# Open http://localhost:3000
# Live Shop Queue TV Display Board: http://localhost:3000/display
```

Health check & API check:
```bash
curl http://localhost:3000/health
curl http://localhost:3000/api/haircuts
curl http://localhost:3000/api/queue-board
```

---

## บัญชีเดโม / Demo Accounts (`SEED_DEMO=true`)

รหัสผ่านทุกบัญชีเดโมตั้งจาก `SEED_PASSWORD` ใน `.env` (แอดมินใช้ `ADMIN_GMAIL` / `ADMIN_PASSWORD`):

| Role | Gmail | ตำแหน่งจาก `SEED_LAT/SEED_LNG` |
|---|---|---|
| Customer | `demo.customer@gmail.com` | — |
| Barber | `somchai.barber@gmail.com` | ~12 m (อยู่ในรัศมี 30 ม.) |
| Barber | `niran.barber@gmail.com` | ~24 m (อยู่ในรัศมี 30 ม.) |
| Barber | `anan.barber@gmail.com` | ~29 m (อยู่ในรัศมี 30 ม.) |
| Barber | `preecha.barber@gmail.com` | ~55 m (**ถูกซ่อน** นอกรัศมี 30 ม.) |
| Admin | `ADMIN_GMAIL` (ค่าเริ่มต้น `admin.shop@gmail.com`) | — |

---

## สถาปัตยกรรม / Architecture

```text
Browser / Capacitor WebView
        │  HTTP (:3000 -> nginx :80)
        ▼
  [ nginx ]  (CORS allow-list for localhost:3000, gzip, auth rate-limit, no-query access log)
    ├── /api/*  ──▶ [ backend:4000 ] (Express + JWT + Zod + PostGIS ST_DWithin 30 m)
    │                      │
    │                      ▼
    │               [ db:5432 ] (postgis/postgis:16-3.4-alpine, volume: pgdata)
    └── /*      ──▶ [ frontend:8080 ] (Vue 3 + Vite + Tailwind + Leaflet, unprivileged nginx)
```

---

## ตาราง API (Prefix: `/api`)

| Method & Path | Role | รายละเอียด |
|---|---|---|
| `POST /auth/register` | public | สมัครสมาชิก (`gmail, password, first_name, last_name, birth_date`) สร้างเป็น `customer` เสมอ |
| `POST /auth/login` | public | เข้าสู่ระบบด้วย Gmail + รหัสผ่าน คืน `{ user, token }` |
| `GET /auth/me` | auth | ดึงข้อมูลผู้ใช้ปัจจุบัน |
| `GET /haircuts` | public | แคตตาล็อกทรงผม |
| `GET /queue-board` | public | ข้อมูลจอแสดงคิวหน้าร้านเรียลไทม์ (TV Display Board `/display`) |
| `GET /barbers/nearby?lat=&lng=` | auth | คืน **เฉพาะ** ช่างที่อยู่ในรัศมี เรียงใกล้สุดก่อน พร้อมคิว เวลารอ และผลงาน |
| `POST /bookings` | customer | เข้าคิว (`barber_id, haircut_id, lat, lng, note?`) รองรับโน้ตถึงช่างสูงสุด 200 ตัวอักษร |
| `GET /bookings/active` | customer | คิวที่ยังไม่จบของวันนี้ (หรือ `null`) |
| `GET /bookings/:id` | owner/barber/admin | ดูรายละเอียดคิว |
| `POST /bookings/:id/cancel` | customer | ยกเลิกคิว (ได้เฉพาะตอน `waiting`) |
| `GET /barber/queue` | barber | คิววันนี้ของช่าง (คนในเก้าอี้ก่อน แล้วเรียงตามเลขคิว) |
| `PATCH /barber/bookings/:id/status` | barber | เปลี่ยนสถานะ `cutting \| almost_done \| completed \| cancelled` |
| `GET / PUT / DELETE /barber/location` | barber | ดู/ตั้ง/หยุดแชร์ตำแหน่งเก้าอี้ตัดผม |
| `GET / PUT /barber/schedule` | barber | ดู/ตั้งวันหยุด (`days: [{ date, is_available }]`) |
| `GET /barber/earnings?date=` | barber | รายได้รายวันและรายสัปดาห์ (จันทร์–อาทิตย์ ตาม `APP_TIMEZONE`) |
| `GET /barber/transactions` | barber | ประวัติธุรกรรม (`limit, offset, from, to`) |
| `GET / PUT / DELETE /barber/skills` | barber | จัดการทรงผมและรูปผลงานของช่าง |
| `GET / POST /admin/barbers` | admin | ดูรายชื่อและสร้างบัญชีช่าง |
| `POST / PUT / DELETE /admin/haircuts` | admin | จัดการแคตตาล็อกทรงผม |

---

## กฎรัศมี 30 เมตร & ข้อกำหนด HTTPS สำหรับมือถือ

- **30 ม. เป็นค่าคงที่ในโค้ด** (`PROXIMITY_RADIUS_M = 30`) บังคับด้วย PostGIS `ST_DWithin` บน `geography` ทั้งตอนค้นหาและตอนจอง และกรองซ้ำด่านสุดท้ายฝั่งหน้าจอด้วย `withinRadius()`
- **ต้องใช้ HTTPS บนมือถือจริง:** เบราว์เซอร์มือถือบล็อก `navigator.geolocation` บน HTTP (ยกเว้น `localhost`)
  - ทดสอบเร็วด้วย tunnel: `cloudflared tunnel --url http://localhost:80` หรือ `ngrok http 80`
  - หรือเปิด HTTPS block ใน `nginx/nginx.conf` พร้อมใบรับรอง (เช่น `mkcert` หรือ Let's Encrypt)
- **App Wrapper (Capacitor / Ionic):**
  - ตั้ง `VITE_API_BASE_URL` เป็นโดเมน HTTPS ของ API ตอน build
  - ใส่ข้อความขอสิทธิ์ตำแหน่งใน `Info.plist` (`NSLocationWhenInUseUsageDescription`) และ `AndroidManifest.xml` (`ACCESS_FINE_LOCATION`)
  - `nginx/nginx.conf` อนุญาต CORS สำหรับ `capacitor://localhost`, `ionic://localhost`, `http://localhost`, `https://localhost`, `null` ไว้แล้ว

---

## คำสั่งทดสอบ / Running Tests

```bash
# 1. Backend tests (ต้องมี PostgreSQL 16 + PostGIS 3.4 รันอยู่และรัน db/init.sql แล้ว)
cd backend && npm ci && npm test
# ตรวจสอบว่าได้ 55 pass และ # skipped 0

# 2. Frontend unit/component tests + production build
cd frontend && npm ci && npm test && npm run build

# 3. Validate nginx & docker compose
docker compose config
# (ทดสอบ nginx.conf ผ่าน container: docker run --rm -v "$PWD/nginx/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.27-alpine nginx -t)

# 4. Playwright mobile e2e (เมื่อ stack รันอยู่ที่ http://localhost:3000)
BASE_URL=http://localhost:3000 SEED_PASSWORD=ChangeMeDemo1 npx playwright test frontend/e2e/barbershop.spec.js
```

---

## โครงสร้างโปรเจกต์ / Project Structure

```text
barbershop-queue/
├── .env.example
├── docker-compose.yml
├── db/init.sql
├── nginx/nginx.conf
├── backend/
│   ├── Dockerfile
│   ├── scripts/seed.js
│   ├── src/{config,controllers,middleware,routes,services,utils,validators}/
│   └── tests/
└── frontend/
    ├── Dockerfile
    ├── nginx.conf
    ├── scripts/make-samples.mjs
    ├── public/samples/          # 6 haircut SVGs + 14 barber portfolio SVGs
    ├── e2e/barbershop.spec.js
    └── src/
        ├── api/                 # http.js + auth/customer/barber/admin clients
        ├── components/{customer,barber}/
        ├── composables/         # useAuth, useGeolocation, usePolling, useToast
        ├── i18n/                # index.js + messages.js (TH/EN)
        ├── router/
        ├── stores/
        ├── utils/
        ├── views/               # Login, Register, Radar, BarberDashboard, Admin, NotFound
        └── __tests__/
```

---

## คอลัมน์เสริมและข้อจำกัดที่ควรรู้ / Extra Columns & Known Limitations

- **คอลัมน์เสริมใน `db/init.sql` (เกินสเปกขั้นต่ำ):** `users.location_updated_at`, `bookings.queue_date`, `bookings.started_at`, `haircuts.created_at` เพื่อรองรับคิวรายวัน เวลาที่เริ่มตัด และสถานะการแชร์ตำแหน่ง
- **GPS ปลอมได้ (GPS Spoofing):** พิกัดจากฝั่งอุปกรณ์สามารถถูกจำลองได้ กติกา 30 ม. จึงเป็นกติกาธุรกิจ ไม่ใช่ security boundary (หากต้องการยืนยันตัวตนหน้าร้านจริง แนะนำเพิ่ม QR code รายวันที่หน้าร้านหรือ Wi-Fi/BLE beacon)
- **Polling:** ระบบใช้ polling แบบประหยัด (nearby ~5 วิ, tracker/queue ~4 วิ, หยุดเมื่อซ่อนแท็บ) ยังไม่ใช่ WebSocket/Push notification
- **ความเป็นส่วนตัวของพิกัด:** ไม่บันทึกพิกัดลูกค้าลงฐานข้อมูล และทั้ง backend + nginx log เก็บเฉพาะ path (ไม่เก็บ query string `?lat=&lng=`)
- **UI จัดการแคตตาล็อกทรงผมของแอดมิน:** มี API พร้อมแล้ว (`/api/admin/haircuts`) แต่หน้า Admin UI ปัจจุบันโฟกัสที่การดูและสร้างบัญชีช่าง
