# UniGO!

แพลตฟอร์มชุมชนมหาวิทยาลัย ใช้ HTML/CSS/JavaScript, Node.js, Express, MariaDB, mysql2 และ Socket.IO

## เครื่องมือที่ต้องมี

- Node.js รุ่น LTS ที่รองรับ dependencies ใน `backend/package.json`
- MariaDB 10.11.x สำหรับ migrations/restore (baseline ที่ทดสอบคือ 10.11.16; patch ที่ใหม่กว่าผ่าน schema capability checks ก่อน)
- Git

## ตั้งค่าฐานข้อมูลครั้งแรก

1. เปิด MariaDB และสร้างฐานข้อมูล `unigo_db` ด้วย phpMyAdmin เอง ระบบไม่สร้างฐานข้อมูล บัญชี หรือ grants ให้
2. สร้างบัญชี runtime `unigo_app` ให้มีเฉพาะสิทธิ์ DML ที่แอปต้องใช้ และตั้งค่าใน `backend/.env.app` ตามชื่อ `APP_DB_HOST`, `APP_DB_PORT`, `APP_DB_USER`, `APP_DB_PASSWORD`, `APP_DB_NAME`, `APP_PORT` และ `SESSION_SECRET` ใช้ secret ของตนเองซึ่งยาวอย่างน้อย 32 bytes
3. สำหรับการติดตั้ง schema ใหม่เท่านั้น ให้ DBA สร้างบัญชี migration แยกชื่อ `unigo_migrator` และกำหนด `MIGRATION_DB_HOST`, `MIGRATION_DB_PORT`, `MIGRATION_DB_USER`, `MIGRATION_DB_PASSWORD`, `MIGRATION_DB_NAME=unigo_db`, `UNIGO_AUTO_INIT_EMPTY_DB=1`, `UNIGO_FRESH_INSTALL_CONFIRM=unigo_db` และ `UNIGO_MAIN_FRESH_INSTALL_VERIFIED=1` ในไฟล์ environment เฉพาะเครื่อง ห้ามใช้ `unigo_app` หรือ root ทำ DDL ตั้ง `UNIGO_MAIN_FRESH_INSTALL_VERIFIED=1` หลัง fresh-install rehearsal บน `unigo_account_test` ผ่านครบเท่านั้น
4. ติดตั้ง dependencies จาก `backend` ด้วย `npm install` (ครั้งแรกเท่านั้น)

### Windows / XAMPP quick start

เริ่ม MariaDB จาก XAMPP Control Panel แล้วตรวจรุ่น client (แก้ XAMPP path หากติดตั้งไว้ที่อื่น):

```powershell
$xamppRoot = 'C:\xampp'
& (Join-Path $xamppRoot 'mysql\bin\mysql.exe') --version
Set-Location 'D:\Projects\WebPro\Kin\UniGO\backend'
npm install
npm run db:initialize
npm run api:dev
```

ก่อน initialize ผู้พัฒนาต้องสร้าง `unigo_db`, runtime account และ migration account/grants ด้วยตนเอง และกำหนด environment variables ด้านล่างใน `backend/.env.app` โดยห้ามใส่ secret ใน command history หรือ Git.

สิทธิ์ migration ควรจำกัดที่ฐานข้อมูล `unigo_db` และเฉพาะ `CREATE`, `ALTER`, `INDEX`, `REFERENCES`, `SELECT` และ `INSERT` ที่ migration/tracker ต้องใช้ ไม่ใช้ global grants หลังติดตั้งเสร็จ runtime ไม่ใช้บัญชี migration บัญชี `unigo_app` ใช้เฉพาะสิทธิ์ DML ของแอป

## เริ่มระบบ

```powershell
cd backend
npm run api:dev
```

`api:dev` ตรวจตัวตน MariaDB, schema, checksums และ migration history ก่อนเริ่ม server หากฐานข้อมูลว่างจริง ใช้เฉพาะ MariaDB 10.11.16 ที่ runtime-tested และตั้งค่า migration authorization ข้างต้นหลัง isolated rehearsal ระบบจะใช้บัญชี migration ทำ migrations 001–026 แล้วใส่ catalog seeds ที่อนุมัติและตรวจ checksum ไฟล์ seed หาก schema มีอยู่แล้ว ระบบตรวจความครบถ้วนและไม่สร้างตารางหรือใส่ seeds ซ้ำ หากฐานข้อมูลหาย บางส่วน หรือ checksums ไม่ตรง ระบบหยุดพร้อมคำแนะนำตรวจสอบ โดยไม่สร้าง database/user/grants และไม่พยายามซ่อม schema ที่ไม่สมบูรณ์

นโยบายเวอร์ชัน: release series 10.11 อนุญาต migrations/restore ตั้งแต่ baseline 10.11.16 ขึ้นไป เพื่อรองรับ patch update ภายใน series ที่ผ่าน startup capability checks; regression runtime ที่ยืนยันในโครงการคือ 10.11.16. MariaDB 10.4.32 เป็น read-only schema candidate เท่านั้น และยัง **NOT TESTED** สำหรับ runtime/migration; ฐานข้อมูลว่างบนรุ่นนี้จะหยุดก่อน DDL. รุ่นอื่นหรือ patch ก่อน 10.11.16 จะถูกปฏิเสธจนกว่าจะทดสอบและเพิ่มใน compatibility policy โดยตรง ห้ามตั้ง authorization flag เพื่อข้ามเวอร์ชัน

เมื่อ DB, schema, migration history, session store และ HTTP server พร้อม ระบบแสดงสถานะและเปิด default browser ใน development ที่ `http://127.0.0.1:<APP_PORT>/frontend/index.html` หนึ่งครั้ง หากเปิด browser ไม่สำเร็จ ให้เปิด URL ที่พิมพ์ใน terminal เอง การเริ่มระบบปกติไม่ import backup

คำสั่งที่เกี่ยวข้อง (ทั้งหมดต้องเรียกจาก `backend`):

- `npm run db:initialize` — ตรวจ schema หรือ initialize ฐานข้อมูลว่างตาม authorization ที่กำหนด (สำหรับ rehearsal ใช้ `UNIGO_ISOLATED_TEST=1`, `NODE_ENV=test`, `UNIGO_INITIALIZE_ISOLATED_TEST=1`, `APP_DB_NAME=unigo_account_test`, `APP_DB_USER=unigo_media_test` และ migration vars ที่ชี้ฐานข้อมูลเดียวกัน)
- `npm run db:setup` — alias สำหรับ `db:initialize` (ไม่สร้างฐานข้อมูล)
- `npm run db:check` — ตรวจการเชื่อมต่อและ schema
- `npm run db:migrate` — เรียก migration runner เดิม โดยยังใช้ target/mode safeguards ของ runner
- `npm run db:restore -- "C:\path with spaces\backup.sql"` — เรียก restore แบบยืนยันปลายทาง
- `npm run api:dev` — ตรวจ/เตรียมฐานข้อมูลแล้วเริ่ม API server
- `npm run test:startup-tools` — ทดสอบ offline checks ของ startup, parser และ migration recovery helpers

การสร้างฐานข้อมูลทำโดยผู้พัฒนาผ่าน phpMyAdmin ตามขั้นตอนนี้เท่านั้น `db:create` ยังคงอยู่เพื่อ compatibility ของผู้พัฒนาที่เรียกคำสั่งเดิมโดยตรง แต่ไม่ถูกเรียกจาก startup หรือ `db:setup`

## คืนค่าจาก SQL backup ภายนอก

เก็บไฟล์ backup ไว้นอก repository แล้วสร้างฐานข้อมูลปลายทางด้วยตนเองให้ว่าง ตั้งค่า `RESTORE_DB_HOST`, `RESTORE_DB_PORT`, `RESTORE_DB_USER`, `RESTORE_DB_PASSWORD` และ `RESTORE_DB_NAME` ใน `backend/.env.app` ให้ตรงกับ `APP_DB_NAME` โดยใช้บัญชี restore ที่ได้รับสิทธิ์เฉพาะฐานข้อมูลนั้น จากนั้นรัน:

```powershell
cd backend
npm run db:restore -- "D:\Backups\UniGO full backup.sql"
```

ตรวจ SQL source, target, account, MariaDB 10.11.x ที่อนุญาต และยืนยันด้วยการพิมพ์ `RESTORE <ชื่อฐานข้อมูล>` ก่อน import เท่านั้น คำสั่งปฏิเสธ target ที่ไม่ว่าง, database switching, privilege/server-level statements และ destructive DROP/TRUNCATE หลังนำเข้าจะตรวจ 26 tables, 26 PK, 30 FK, 26 migration checksums, required schema capabilities และลบแถวในตาราง `sessions` ที่ import มา หากไฟล์มี stored routines/custom `DELIMITER` ให้หยุดและตรวจด้วย DBA tool ที่รองรับก่อน (ห้ามนำเข้าต่อแบบข้ามการตรวจ)

Schema migrations และการ restore backup เป็นทางเลือกคนละแบบ: ใช้เพียงวิธีเดียวกับฐานข้อมูลว่างหนึ่งฐาน ห้าม restore backup ลงฐานข้อมูลที่มีข้อมูลอยู่แล้ว

### Fresh-install rehearsal บนฐานข้อมูลแยก (PowerShell 5.1)

สร้าง `unigo_account_test` และบัญชี `unigo_migrator`/`unigo_media_test` ด้วยผู้ดูแล MariaDB เองก่อน ห้ามให้ runner สร้าง database, user หรือ grants จากนั้นรันจาก `backend` โดยป้อนรหัสผ่านแบบ secure prompt; ขั้นตอนนี้จะเปลี่ยนเฉพาะ `unigo_account_test`:

```powershell
$names = @('UNIGO_ISOLATED_TEST','UNIGO_INITIALIZE_ISOLATED_TEST','NODE_ENV','APP_DB_HOST','APP_DB_PORT','APP_DB_USER','APP_DB_PASSWORD','APP_DB_NAME','MIGRATION_DB_HOST','MIGRATION_DB_PORT','MIGRATION_DB_USER','MIGRATION_DB_PASSWORD','MIGRATION_DB_NAME')
$saved = @{}
foreach ($name in $names) { $saved[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
function Set-SecureProcessEnvironment($name, $prompt) {
  $secure = Read-Host $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { [Environment]::SetEnvironmentVariable($name,[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr),'Process') }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
}
try {
  $env:UNIGO_ISOLATED_TEST='1'; $env:UNIGO_INITIALIZE_ISOLATED_TEST='1'; $env:NODE_ENV='test'
  $env:APP_DB_HOST='127.0.0.1'; $env:APP_DB_PORT='3306'; $env:APP_DB_USER='unigo_media_test'; $env:APP_DB_NAME='unigo_account_test'
  $env:MIGRATION_DB_HOST='127.0.0.1'; $env:MIGRATION_DB_PORT='3306'; $env:MIGRATION_DB_USER='unigo_migrator'; $env:MIGRATION_DB_NAME='unigo_account_test'
  Set-SecureProcessEnvironment 'APP_DB_PASSWORD' 'Isolated runtime account password'
  Set-SecureProcessEnvironment 'MIGRATION_DB_PASSWORD' 'Isolated migration account password'
  npm run db:initialize
  if ($LASTEXITCODE -ne 0) { throw 'Initial isolated setup failed; inspect the database before retrying.' }
  npm run db:initialize
  if ($LASTEXITCODE -ne 0) { throw 'Repeated isolated verification failed.' }
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$saved[$name],'Process') }
}
```

Both runs must report 26 tables, 26 PK, 30 FK and 26 verified migrations; the first run reports catalog seed import, and the repeat must report the same catalog counts without importing seeds again. Do not set `UNIGO_MAIN_FRESH_INSTALL_VERIFIED=1` unless this isolated rehearsal passes and its output is reviewed.

## ไฟล์อัปโหลดและ Admin

SQL ไม่รวมไฟล์รูป/สื่อ ให้สำรองและคืนค่าโฟลเดอร์ uploads/media ที่กำหนดใน backend services จาก backup ที่เชื่อถือได้ รักษาโครงสร้างไฟล์และสิทธิ์ระบบ ห้ามใส่ไฟล์ส่วนตัวลง Git

สร้างบัญชีผ่าน Register แล้วให้ผู้ดูแลระบบที่ได้รับอนุญาตกำหนด role Admin ผ่านกระบวนการ DBA ที่ตรวจสอบตัวตนได้ ไม่มีการสร้างหรือยกระดับ Admin อัตโนมัติ ห้ามใช้ role จาก LocalStorage เป็นหลักฐานสิทธิ์

## โครงสร้างโค้ด

```text
frontend/                  HTML pages and static assets
  assets/css/              Shared and page-specific styles
  assets/js/               Shared client, feature adapters and page behavior
backend/src/
  app.js                   Express routes and static hosting
  server.js                HTTP and Socket.IO server lifecycle
  config/                  Database and session configuration
  routes/ controllers/      HTTP routing and request handling
  services/ models/         Business logic and data access
  middleware/ validators/   Authorization and input validation
  sockets/                  Socket.IO handlers
backend/scripts/            Startup, migration, restore and test tools
database/migrations-mariadb/ Ordered MariaDB migrations
database/seeds/             Approved initial university/exam catalog data
docs/                       API contract and schema notes
tests/                      Frontend and focused regression tests
```

แยก HTML, CSS, JavaScript และ backend concerns ตามโฟลเดอร์ข้างต้น คง API contracts, shared authentication/profile helpers, Socket.IO security และ migration checksums เมื่อเพิ่มงานใหม่

## ทำงานร่วมกัน

เริ่ม feature branch จาก branch integration ล่าสุด ตั้งชื่อ branch ให้สื่อความหมาย ทำการเปลี่ยนแปลงเฉพาะส่วน ทดสอบและตรวจ `git diff --check` ก่อนเปิด review ห้ามใช้ `git add .` เมื่อต้องการ commit ให้ stage เฉพาะไฟล์ที่ตรวจแล้ว

## Troubleshooting

- `SESSION_SECRET` ขาดหรือสั้นเกินไป: กำหนด secret เฉพาะเครื่องที่ยาวอย่างน้อย 32 bytes ใน `backend/.env.app`; ห้ามส่ง secret ผ่าน Git หรือ log
- เชื่อม MariaDB ไม่ได้: ตรวจ service/port, `APP_DB_*`, ชื่อ database และ grants ของ `unigo_app`; startup ไม่สร้าง DB หรือบัญชีแทน
- ฐานข้อมูลมี schema บางส่วนหรือ checksum mismatch: หยุดก่อน ห้ามลบ tracker/แก้ checksum/รัน migration ซ้ำแบบเดาสุ่ม สำรองฐานข้อมูลและทำ rehearsal กับสำเนาแยก จากนั้นตรวจ error ของ migration และแก้ด้วยแผน recovery ที่ผ่าน review
- Migration account ไม่ถูกกำหนด: ฐานข้อมูลว่างจะไม่ initialize อัตโนมัติจนกว่าจะสร้างบัญชีแยกและระบุ authorization ชัดเจน
- browser ไม่เปิด: ใช้ URL ที่ server พิมพ์ใน terminal; browser launch failure ไม่หยุด backend
- restore ล้มเหลว: เป้าหมายอาจมี partial DDL เพราะ MariaDB DDL ไม่ rollback ทั้งหมด ให้หยุดและตรวจฐานข้อมูลปลายทาง ห้ามเริ่มใหม่บน schema ที่ไม่ว่าง

รายละเอียด API และ schema ดูที่ `docs/api-contract.md` และ `docs/database-schema.md`.
