# UniGO!

แพลตฟอร์มชุมชนมหาวิทยาลัย ใช้ HTML/CSS/JavaScript, Node.js, Express, MariaDB, mysql2 และ Socket.IO

## หาไฟล์และอ่านโค้ด

ดู [คู่มือโครงสร้างไฟล์และกลุ่มฟังก์ชัน](docs/SOURCE_GUIDE.md) สำหรับไฟล์หลักของแต่ละหน้า ไฟล์ร่วม ลำดับการเชื่อม API และตำแหน่งโค้ดฝั่งหลังบ้าน

## ส่งต่องานดีไซน์ Frontend

ดู [DESIGN_HANDOFF.md](DESIGN_HANDOFF.md) สำหรับธีม เลย์เอาต์ พฤติกรรม UI ที่ตกลงกับแจน จุดแก้ไฟล์ และข้อควรระวังเมื่อย้ายไปให้อีกเอเจนต์ทำต่อ (อัปเดต 7 ธันวาคม 2026) เอกสารนี้รวมการปรับหน้าเข้าสู่ระบบ/สมัครสมาชิก โปรไฟล์ โพสต์ สื่อ รายการบันทึก และหน้าต่างตั้งค่า โดยให้คงการเชื่อม API ตามโค้ดปัจจุบันไว้

## เริ่มใช้งานบน Windows/XAMPP

### ติดตั้งครั้งแรก

1. Clone repository และเริ่ม MariaDB จาก XAMPP Control Panel
2. สร้างฐานข้อมูล `unigo_db` ใน phpMyAdmin ด้วย `utf8mb4` collation ระบบไม่สร้างฐานข้อมูลให้
3. สร้างบัญชี `unigo_app` สำหรับ runtime และ `unigo_migrator` สำหรับ DDL ด้วยตนเอง ให้สิทธิ์เฉพาะฐาน `unigo_db` ตามรายการด้านล่าง
4. คัดลอก `backend/.env.app.example` เป็น `backend/.env.app` แล้วใส่รหัสผ่านจริงในเครื่องเท่านั้น:

```powershell
Copy-Item backend/.env.app.example backend/.env.app
```
5. สร้าง session secret ด้วย `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"` แล้วใส่ผลลัพธ์ใน `SESSION_SECRET` (อย่างน้อย 32 bytes)
6. ติดตั้งและเริ่มระบบ:

```powershell
Set-Location 'D:\Projects\WebPro\Kin\UniGO\backend'
npm ci
npm run api:dev
```

ก่อนเริ่มติดตั้งครั้งแรก ตั้ง `UNIGO_AUTO_INIT_EMPTY_DB=1` ใน `backend/.env.app` เฉพาะเมื่อฐาน `unigo_db` ที่สร้างด้วยตนเองยังว่างและพร้อมติดตั้ง ระบบตรวจชื่อ DB, ผู้ใช้ runtime และตัวตน MariaDB ก่อน หากว่างจริงจะเรียก migration ด้วย `unigo_migrator`, ใส่ seed มหาวิทยาลัย/ข้อสอบที่อนุมัติ และตรวจ 26 ตาราง, 26 PK, 30 FK, migration 001–026 และ checksums ก่อนเริ่ม backend ซึ่งใช้ `unigo_app` ต่อไป หลังติดตั้งสำเร็จให้เปลี่ยนค่าเป็น `0` สำหรับการเริ่มครั้งถัดไป หากมี schema ครบระบบตรวจและเริ่มโดยไม่แก้ข้อมูลหรือใส่ seed ซ้ำ หากเป็น partial/incompatible schema ระบบหยุดและไม่ reset หรือซ่อมให้อัตโนมัติ

### เปิดใช้งานครั้งถัดไป

เริ่ม MariaDB แล้วรันจากโฟลเดอร์ `backend`:

```powershell
npm run api:dev
```

ระบบตรวจ DB, migration history, checksums, capabilities และ session store ก่อนเปิด HTTP server จากนั้น development จะเปิด default browser ไปยัง `http://<APP_HOST>:<APP_PORT>/frontend/index.html` (ค่าปริยาย `127.0.0.1:3000`) หากเปิด browser ไม่ได้ terminal จะแสดง URL สำหรับเปิดเอง ไม่มีการ hardcode port ใน URL

## MariaDB compatibility

ตัวตรวจไม่ปฏิเสธ MariaDB เพียงเพราะเลขรุ่น แต่ยืนยันว่า server เป็น MariaDB, ตรวจ target/account, schema และ capabilities; การติดตั้งว่างจะลอง migrations ตามลำดับและแสดงชื่อ migration กับ SQL error ที่ล้มเหลว รุ่นที่ไม่มี runtime verification จะแสดงคำเตือน ไม่ถือว่าได้รับการรับรองจากการผ่าน static checks อย่างเดียว

ยืนยัน runtime แล้วบน MariaDB **10.4.32** บนเครื่อง Windows เครื่องที่สอง: 26 ตาราง, 26 PK, 30 FK, 26 migration records, catalog 15 มหาวิทยาลัย/15 ข้อสอบ และ Database, Session Store, REST API, Socket.IO, HTTP Server พร้อมใช้งาน ผู้ใช้และ Admin เดิม login ได้ มี runtime evidence ก่อนหน้านี้บน **10.11.16** ด้วย ส่วน **10.6.x และ 11.x ยัง NOT TESTED** จึงไม่รับประกัน MariaDB ทุกรุ่น และการผ่านการตรวจบนสองรุ่นนี้ไม่ได้ยืนยันทุก patch/version; automatic SQL backup restore ก็ยังไม่ runtime-tested หาก migration หรือ capability check ล้มเหลว ให้หยุด ตรวจชื่อ migration และ error รวมถึงสถานะ DDL ที่อาจเปลี่ยนบางส่วน แล้วทำ recovery rehearsal บนฐานแยกก่อน retry ห้ามลบ tracker หรือแก้ checksum เพื่อข้ามการตรวจ

Git รักษา migration bytes ข้ามระบบปฏิบัติการด้วย `.gitattributes`: migration 001–024 ใช้ CRLF; 025–026 ใช้ LF ตาม checksum ที่โครงการกำหนด ห้าม editor หรือ formatter เปลี่ยน line endings ของ migrations

## บัญชีและสิทธิ์ฐานข้อมูล

- `unigo_app`: runtime DML เท่าที่แอปใช้ (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) บน `unigo_db` เท่านั้น ไม่ใช้ทำ DDL
- `unigo_migrator`: ใช้เฉพาะตอน initialize ฐานว่าง; ให้สิทธิ์ระดับฐานข้อมูลที่จำเป็นต่อ `CREATE`, `ALTER`, `INDEX`, `REFERENCES`, `SELECT`, `INSERT` บน `unigo_db` เท่านั้น ไม่ใช้ global grants และห้ามใช้ `root`
- `unigo_restore` (optional): ให้สิทธิ์เฉพาะ target ว่างสำหรับ DDL/import และ `DELETE` ในการล้าง session ที่ import มา
- สร้างฐานข้อมูล ผู้ใช้ และ grants ด้วยผู้ดูแล MariaDB เอง ไม่มี startup command ใดสร้างสิ่งเหล่านี้

อย่าเก็บรหัสผ่านหรือ session secret ใน Git, command history, log หรือ issue. ไฟล์ `.env.app` เป็น local-only.

## คืนค่าจาก SQL backup ภายนอก

เก็บ SQL export ไว้นอก repository สร้าง target database เปล่าด้วยตนเอง และกำหนด `RESTORE_DB_HOST`, `RESTORE_DB_PORT`, `RESTORE_DB_USER`, `RESTORE_DB_PASSWORD`, `RESTORE_DB_NAME` ใน `backend/.env.app` ให้ตรงกับ `APP_DB_NAME` จากนั้นสั่ง restore โดยชัดแจ้ง:

```powershell
Set-Location 'D:\Projects\WebPro\Kin\UniGO\backend'
npm run db:restore -- 'D:\Backups\UniGO full backup.sql'
```

Restore ไม่ทำงานระหว่าง startup; ตรวจ target ว่าง, SQL allowlist และยืนยันชื่อฐานข้อมูลก่อน import จากนั้นตรวจ schema/history/checksums/capabilities และล้าง imported sessions เครื่องมือนี้ยังไม่มีผล runtime ยืนยันการ restore หาก export ใช้รูปแบบที่เครื่องมือปฏิเสธ ให้หยุดตรวจ SQL หรือใช้ phpMyAdmin Import ด้วยตนเองกับฐานข้อมูลเปล่าที่ระบุชัดเจน ห้าม import ทับฐานที่มีข้อมูล ก่อนอนุญาต login ให้ล้าง `sessions` ที่นำเข้ามา และรัน `npm run db:check` เพื่อตรวจ migration history/checksums/schema การนำเข้าอาจหยุดหลัง DDL บางส่วนหาก SQL ใช้ syntax ที่ server ไม่รองรับ สำรองและคืนค่าไฟล์ใน `backend/uploads/` (เช่น avatars, posts, profile-covers และ portfolio) แยกจาก SQL โดยรักษาโครงสร้าง storage เดิม

### ตรวจสอบ/กู้คืน Migration 026

Migration 026 เพิ่ม `portfolios.university_id`, `faculty_id`, `cover_image_key` และ `profiles.cover_url`; CHECK `chk_portfolio_faculty_requires_university` ป้องกันการระบุ faculty โดยไม่มี university ระบบตรวจ metadata ของ CHECK, indexes, foreign keys และ migration checksum ก่อนรายงาน schema พร้อมใช้งาน ตรวจจาก phpMyAdmin ได้ด้วย:

```sql
SELECT tc.CONSTRAINT_NAME, cc.CHECK_CLAUSE
FROM information_schema.TABLE_CONSTRAINTS AS tc
JOIN information_schema.CHECK_CONSTRAINTS AS cc
  ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
 AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
WHERE tc.CONSTRAINT_SCHEMA = DATABASE()
  AND tc.TABLE_NAME = 'portfolios'
  AND tc.CONSTRAINT_NAME = 'chk_portfolio_faculty_requires_university';
```

เมื่อ migration หยุดกลางทาง ให้หยุดแอปและสำรองฐานก่อน ตรวจสถานะทั้งสาม DDL operations ตามลำดับด้วย migration recovery runner/metadata checks หากเป็น prefix ที่ตรง definition ทุกประการ runner จึงดำเนินต่อได้; หาก conflicting/out-of-order ให้หยุดและตรวจด้วย DBA ห้ามรัน DDL ซ้ำเอง, ลบ migration history หรือปิด foreign-key checks

## คำสั่งที่ใช้บ่อย

จาก `backend`:

- `npm run api:dev` — ตรวจ/initialize ตาม opt-in แล้วเริ่ม backend
- `npm run db:initialize` — ตรวจ schema หรือ initialize ฐานว่างเมื่อ opt-in และ migration credentials พร้อม
- `npm run db:check` — ตรวจฐานข้อมูล
- `npm run db:migrate` — เรียก migration runner ที่มี target/mode safeguards
- `npm run db:restore -- "<path-to-sql>"` — restore แบบ explicit ไปยังฐานเปล่า
- `npm run test:startup-tools` — unit tests แบบ offline สำหรับ startup, migration policy และ restore parser

## โครงสร้างโครงการ

```text
frontend/                       HTML pages, CSS และ browser JavaScript
  assets/css/                   shared และ page-specific styles
  assets/js/                    shared clients และ feature modules
backend/src/                    Express app, config, routes, controllers,
                                services, models, middleware, validators, sockets
backend/scripts/                startup, database initialization, migrations,
                                restore และ test runners
database/migrations-mariadb/    migrations ตามลำดับสำหรับ MariaDB
database/seeds/                 approved university/exam catalog
docs/                           API contract และ schema documentation
tests/                          regression tests
```

แยก HTML/CSS/JavaScript และ backend responsibilities ตามโฟลเดอร์เดิม รักษา URL, API contracts, selectors, script order, security checks และ migration checksums เมื่อทำงานต่อ

## เตรียม Admin

ลงทะเบียนบัญชีตามปกติ จากนั้นให้ผู้ดูแลที่ได้รับอนุญาตกำหนด role Admin ผ่านกระบวนการ DBA ที่ตรวจสอบได้ ห้ามเชื่อ role จาก LocalStorage หรือยกระดับบัญชีอัตโนมัติ

## ทำงานร่วมกัน

สร้าง feature branch จาก branch integration ที่ทีมตกลง แก้เฉพาะไฟล์ที่เกี่ยวข้อง รัน checks ที่ตรงกับงาน และตรวจ `git diff --check` ก่อน review ใช้ `git add` ระบุ path ที่ตรวจแล้ว ห้าม stage ไฟล์ environment, backup, uploads หรือข้อมูลผู้ใช้

## Troubleshooting

- เชื่อม DB ไม่ได้: ตรวจ MariaDB service/port, `APP_DB_*` และ grants ของ `unigo_app`
- ฐานว่างแต่ไม่เริ่ม migration: ตรวจ `UNIGO_AUTO_INIT_EMPTY_DB=1`, `NODE_ENV=development` และ `MIGRATION_DB_*` ของ `unigo_migrator`
- Migration SQL ล้มเหลว: บันทึกชื่อ migration/error, หยุดตรวจ schema เพราะ MariaDB DDL อาจทำงานไปบางส่วน สำรองและทำ recovery rehearsal แยกก่อน retry
- Partial schema หรือ checksum mismatch: startup จะหยุด ห้ามลบข้อมูลหรือแก้ checksum เพื่อข้ามการตรวจ
- `SESSION_SECRET` ขาด/สั้น: กำหนด secret เฉพาะเครื่องอย่างน้อย 32 bytes
- Browser ไม่เปิด: ใช้ URL ที่พิมพ์ใน terminal; server ยังคงทำงานตามปกติ
