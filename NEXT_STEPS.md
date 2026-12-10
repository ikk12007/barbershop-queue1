# หลังได้ zip ทำอะไรต่อ

## ใน zip มีอะไร
| ไฟล์ / โฟลเดอร์ | คืออะไร |
|---|---|
| `PROMPT_CONTINUE.md` | **พรอมต์ที่ส่งให้ AI ทำงานต่อ** (รวมสถานะงาน + ข้อกำหนดใหม่ทั้งหมด + งานที่เหลือ T1–T11 + เกณฑ์ตรวจรับ) |
| `db/init.sql` | schema PostgreSQL + PostGIS (เสร็จ) |
| `backend/` | Express API เสร็จ **ผ่านเทสต์ 55 ข้อกับ PostGIS จริง** |
| `frontend/` | ร่างบางส่วน (ตั้งค่าโปรเจกต์, i18n, API client, session, validators, สไตล์) **ยัง build ไม่ผ่านจนกว่าจะทำ T1** |
| `reference/barbershop-monorepo-v1.zip` | โปรเจกต์รุ่นแรก (จองตามช่วงเวลา) ใช้ดูโค้ด UI ที่นำมาใช้ซ้ำได้ ไม่ใช่ฐานของงานนี้ |

ยังไม่มี: หน้า UI ทั้งหมด (login, เรดาร์ 30 ม., แดชบอร์ดช่าง), `docker-compose.yml`, `nginx/nginx.conf`, `.env.example`, รูปตัวอย่าง, README

## ขั้นตอน

**1. แตกไฟล์**
```bash
unzip barbershop-queue-wip.zip
cd barbershop-queue
```

**2. (แนะนำ) ยืนยันว่า backend ทำงานในเครื่องคุณ** ต้องมี Node 20+ (แนะนำ 22) และ Docker
```bash
docker run -d --name barbershop-pg \
  -e POSTGRES_USER=barbershop -e POSTGRES_PASSWORD=testpw -e POSTGRES_DB=barbershop \
  -p 5432:5432 -v "$PWD/db/init.sql:/docker-entrypoint-initdb.d/20_init.sql:ro" \
  postgis/postgis:16-3.4-alpine
cd backend && npm ci && npm test      # ต้องได้ 55 pass และ "# skipped 0"
```
ถ้า `skipped` ไม่ใช่ 0 แปลว่าต่อฐานข้อมูลไม่ได้ (เทสต์จะข้ามเงียบ ๆ) ให้รอให้ DB พร้อมแล้วรันใหม่

**3. ส่งพรอมต์ให้ AI**
เปิดโฟลเดอร์ `barbershop-queue/` ด้วย Claude Code (หรือ AI ที่แก้ไฟล์และรันคำสั่งได้) แล้ววางข้อความใน `PROMPT_CONTINUE.md` ตั้งแต่บรรทัด `=== เริ่มพรอมต์ ===` จนจบไฟล์เป็นข้อความแรก

**4. ระหว่างที่ AI ทำงาน**
- ให้ทำทีละงาน T1 → T11 และขอให้แสดงผลคำสั่งตรวจ ("เสร็จเมื่อ…") ของแต่ละงานก่อนไปต่อ
- ถ้าชนขีดจำกัด output ให้พิมพ์ "ทำต่อจากงานที่ค้าง ห้ามทำซ้ำงานที่เสร็จแล้ว"
- งานที่ควรดูด้วยตาตัวเอง: ภาพหน้าจอเรดาร์/การ์ดช่าง/แดชบอร์ดช่างที่ 390 px (T10)

**5. เมื่อ AI รายงานว่าเสร็จ — รันระบบเอง**
```bash
cp .env.example .env     # แก้ DB_PASSWORD, JWT_SECRET (openssl rand -hex 48), ADMIN_*, SEED_PASSWORD
                         # ตั้ง SEED_LAT / SEED_LNG เป็นพิกัดของคุณ เพื่อให้ช่างเดโมอยู่รอบตัวคุณ 12 / 24 / 29 / 55 ม.
docker compose up -d --build
# เปิด http://localhost
```
บัญชีเดโมที่ seed สร้างให้ (รหัสผ่าน = `SEED_PASSWORD`): `somchai.barber@gmail.com`, `niran.barber@gmail.com`, `anan.barber@gmail.com`, `preecha.barber@gmail.com` (อยู่ที่ 55 ม. จึงต้องไม่โผล่บนเรดาร์ของลูกค้า) และ `demo.customer@gmail.com`

**6. ทดสอบบนมือถือจริง** — เบราว์เซอร์บนมือถือให้ใช้ GPS เฉพาะ **HTTPS** (ยกเว้น localhost) จึงต้องเปิดผ่านอุโมงค์ HTTPS เช่น `cloudflared tunnel --url http://localhost` หรือ `ngrok http 80` หรือใช้ใบรับรองจาก `mkcert` แล้วลองเดินเข้า/ออกรัศมี 30 ม.

**7. ก่อนใช้งานจริง**
- เปลี่ยน `JWT_SECRET`, รหัสผ่านฐานข้อมูลและรหัสผ่านแอดมิน; ตั้ง `SEED_DEMO=false`
- เปิด HTTPS จริงที่ nginx และสำรองข้อมูล volume `pgdata` สม่ำเสมอ
- รู้ข้อจำกัด: พิกัดจากอุปกรณ์ปลอมได้ (กติกา 30 ม. เป็นกติกาธุรกิจ ไม่ใช่ระบบความปลอดภัย), ใช้ polling ไม่ใช่ push, ควรมีประกาศความเป็นส่วนตัวเรื่องตำแหน่ง

## ถ้าไม่อยากใช้ AI ทำต่อ
ทำเองได้ตามลำดับใน `PROMPT_CONTINUE.md` §3 โดยดูตารางตรวจรับใน §2 เป็นรายการเช็ก และ API ที่มีอยู่แล้วใน §1.4
