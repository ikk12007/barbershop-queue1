# คู่มือขึ้นเซิร์ฟเวอร์จริง (Production Deployment Guide)

> **สำคัญมากสำหรับระบบนี้:** เบราว์เซอร์บนมือถือ (iOS Safari / Android Chrome) **บังคับต้องเป็น `https://`** เท่านั้นจึงจะอนุญาตให้เปิด GPS (`navigator.geolocation`) และส่งแจ้งเตือนได้

---

## วิธีที่ 1: ขึ้น VPS จริงพร้อมโดเมนส่วนตัว + HTTPS ฟรีอัตโนมัติ (แนะนำที่สุด)

เหมาะสำหรับเช่า VPS (DigitalOcean, Vultr, Linode, AWS Lightsail, Hetzner หรือ VPS ในไทย) ที่ติดตั้ง Docker แล้ว และมีโดเมนของตัวเอง เช่น `barber.yourdomain.com`

### ขั้นตอน
1. **ชี้ DNS โดเมน** ไปที่ IP ของเซิร์ฟเวอร์ (สร้าง `A Record` เช่น `barber` → `IP เครื่อง VPS`)
2. **อัปโหลดโค้ดหรือ `git clone`** ขึ้นไปบน VPS แล้วเข้าไปในโฟลเดอร์โปรเจกต์
3. **ตั้งค่าไฟล์ `.env`** (คัดลอกจาก `.env.example`):
   ```bash
   cp .env.example .env
   nano .env
   ```
   กำหนดค่าสำคัญให้ครบ:
   - `DOMAIN=barber.yourdomain.com` (ใส่โดเมนจริงของคุณ)
   - `POSTGRES_PASSWORD=` (ตั้งรหัสผ่านฐานข้อมูลใหม่ให้ปลอดภัย)
   - `JWT_SECRET=` (สุ่มข้อความยาว 32+ ตัวอักษร เช่น `openssl rand -hex 32`)
   - `ADMIN_GMAIL=` และ `ADMIN_PASSWORD=` (บัญชีแอดมินจริง)
   - `SEED_DEMO=false` (ถ้าเปิดใช้งานจริงไม่ต้องการข้อมูลช่างตัวอย่าง)
4. **สั่งรันด้วย `docker-compose.prod.yml`** (มี Caddy ออกใบรับรอง SSL/HTTPS ฟรีจาก Let's Encrypt ให้อัตโนมัติ):
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
5. **เปิดใช้งานจริงได้เลย** ที่ `https://barber.yourdomain.com` (รองรับ `/barber`, `/radar`, `/admin` พร้อม GPS บนมือถือ 100%)

---

## วิธีที่ 2: ขึ้น Cloud ฟรี/ไม่ต้องดูแลเซิร์ฟเวอร์เอง (Render + Neon/Supabase PostGIS)

1. Push โค้ดขึ้น **GitHub** (อย่าลืมเช็คว่า `.env` ไม่ได้ถูก push ขึ้นไป)
2. สร้างฐานข้อมูล PostgreSQL ที่รองรับ **PostGIS** ฟรี (เช่น [Neon.tech](https://neon.tech) หรือ [Supabase](https://supabase.com)) แล้วรันไฟล์ `db/init.sql` ใน SQL Editor ของฐานข้อมูล 1 ครั้ง และก๊อป `DATABASE_URL` เก็บไว้
3. เข้า [Render.com](https://render.com) → **New → Blueprint** → เลือก Repo ของคุณ (ระบบจะอ่านไฟล์ `render.yaml` อัตโนมัติ)
4. ใส่ Environment Variables:
   - บน `barbershop-queue-api`: ใส่ `DATABASE_URL`, `DB_SSL=true`, `ADMIN_GMAIL`, `ADMIN_PASSWORD`, และ `CORS_ORIGIN=https://<ชื่อเว็บfrontendของคุณ>.onrender.com`
   - บน `barbershop-queue-web`: ใส่ `VITE_API_BASE_URL=https://<ชื่อapiของคุณ>.onrender.com/api`
5. กด Deploy จะได้ลิงก์ `https://...onrender.com` ใช้งานจริงทันที!

---

## วิธีที่ 3: เปิดเว็บจริงผ่าน HTTPS ฟรีใน 30 วินาที (Cloudflare Tunnel จากเครื่องตัวเอง)

เหมาะสำหรับทดสอบให้ลูกค้า/เพื่อนเปิดจากมือถือข้างนอกได้ทันทีโดยยังไม่ต้องซื้อโดเมนหรือ VPS:

1. รันโปรเจกต์บนเครื่องด้วย Docker ตามปกติ:
   ```powershell
   docker compose up -d --build
   ```
2. ติดตั้ง/รัน Cloudflare Tunnel (ฟรี):
   ```powershell
   winget install Cloudflare.cloudflared
   cloudflared tunnel --url http://localhost:80
   ```
3. จะได้ลิงก์ `https://xxxx.trycloudflare.com` นำไปเปิดบนมือถือได้ทันที (เปิด `/barber`, `/radar`, `/admin` และใช้ GPS ได้เต็มรูปแบบ)
