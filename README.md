# 🎓 UniGO! — สรุปบันทึกการทำงานทั้งหมด (ส่วนของบอล)

> **ผู้จัดทำ:** บอล (ปฐณวรรณ จารุนงคราญ) — Backend Developer  
> **Branch ที่พัฒนา:** `feature/university-api-ball`  
> **ขอบเขตงานที่รับผิดชอบ:** **University Explorer**, **Exam Library**, **Live Chat (REST + Socket.IO Real-time)**, **TCAS Exam Countdown (Real-time)**, ออกแบบฐานข้อมูล 9 ตาราง, ชุดทดสอบอัตโนมัติ 17 เคส, เอกสารสเปก และหน้า Demo UI สำหรับทดสอบ/ส่งต่อทีม  
> **วัตถุประสงค์ของเอกสารนี้:** บันทึกรายละเอียดทุกอย่างที่บอลได้ออกแบบ พัฒนา และทดสอบเสร็จเรียบร้อยแล้ว เพื่อใช้อ้างอิงและตรวจสอบขอบเขตงานของตนเองก่อนดึงโค้ดจาก Git ของเพื่อนทีมงานมาควบรวมเป็นโปรเจกต์เดียว

---

## 📌 1. ภาพรวมสิ่งที่ทำเสร็จแล้วทั้งหมด

1. **จัดระเบียบโครงสร้างโค้ดเข้าสู่มาตรฐานทีม:**
   - ย้ายและจัดเรียงไฟล์ทั้งหมดจากโฟลเดอร์ทำงานเดิม (`ProjectWebPro_Ball`) เข้าสู่โครงสร้างมาตรฐานของ Repo (`backend/`, `database/`, `docs/`, `HANDOFF_BALL.md`) โดยไม่เขียนทับไฟล์โครงหลักของทีม (`app.js`, `server.js`, `.env.example`, `schema.sql`, `seed.sql`, `frontend/`)
2. **ออกแบบและสร้างฐานข้อมูล MySQL / MariaDB ครบ 9 ตาราง:**
   - ใช้ `InnoDB`, `utf8mb4` / `utf8mb4_unicode_ci` รองรับภาษาไทยและอีโมจิเต็มรูปแบบ
   - เขียนไฟล์ Migration (`004_universities_exams.sql`, `006_chat.sql`), แผนภาพ ERD (`database/erd.md`), เอกสาร Schema (`docs/database-schema.md`) และไฟล์ Seed ข้อมูลจริง
3. **พัฒนา Backend REST API (`/api/v1`) แยกชั้นชัดเจน `routes → controllers → models`:**
   - **University Explorer API** (3 Endpoints)
   - **Exam Library API** (2 Endpoints)
   - **Live Chat REST API** (3 Endpoints)
   - ใช้ **Parameterized Query (`?`)** ทุกคำสั่ง SQL ป้องกัน SQL Injection, ตรวจสอบ input ครบทุกจุด, จำกัด `limit` สูงสุด และตอบกลับด้วยรูปแบบ JSON มาตรฐาน `{ success, data / error }`
4. **พัฒนาระบบแชตเรียลไทม์ด้วย Socket.IO (`chat.socket.js`):**
   - แชร์ `express-session` เดียวกับ REST API เพื่อยืนยันตัวตนฝั่ง Server (`socket.request.session.userId`)
   - ตรวจสิทธิ์สมาชิกห้องแชตจากฐานข้อมูลทุกครั้งก่อน `chat:join` และ `chat:send`
5. **เขียนชุดทดสอบอัตโนมัติครบทั้ง 3 ระบบ (`node:test`) — ผ่าน 17/17 เคส:**
   - `university.test.js` (7 เคส), `exam.test.js` (4 เคส), `chat.test.js` (6 เคส ทั้ง REST API และ Socket.IO)
6. **สร้างหน้าเว็บ Demo UI พร้อมเซิร์ฟเวอร์ทดสอบ (`backend/local-demo/`) ครบทุกฟีเจอร์:**
   - หน้าค้นหามหาวิทยาลัย คณะ และสาขาแบบไดนามิก (`universities.html`) รองรับการเพิ่มข้อมูลในอนาคต
   - หน้าคลังแนวข้อสอบสไตล์ MyTCAS Blueprint (`exams.html`) พร้อมแถบนับถอยหลังวันสอบ Real-time
   - หน้านับถอยหลังวันสอบ TCAS แบบ Real-time ครบ 6 หน่วย (`countdown.html`) อ้างอิงกำหนดการ ทปอ. (myTCAS)
   - หน้าห้องแชตเรียลไทม์สไตล์ IG Direct (`chat.html`) พร้อมตัวเทสจำลองคุย 2 ฝั่งในหน้าเดียว
7. **จัดทำเอกสารส่งต่องานและสเปกครบชุด:**
   - `docs/api-contract.md`, `docs/database-schema.md`, `database/erd.md` และ `HANDOFF_BALL.md`

---

## 🧩 2. รายละเอียดแต่ละระบบที่พัฒนา

### 2.1 ระบบ University Explorer (ค้นหามหาวิทยาลัย คณะ สาขา และรอบ TCAS)
- **Backend API:**
  - `GET /api/v1/universities` — ดึงรายชื่อมหาวิทยาลัยพร้อมค้นหา (`q`), กรองประเภท (`type`: `public`, `autonomous`, `private`, `rajabhat`, `rajamangala`), กรองจังหวัด (`province`) และแบ่งหน้า (`page`, `limit` สูงสุด 50) พร้อมนับ `faculty_count`, `program_count`
  - `GET /api/v1/universities/:id` — ดึงรายละเอียดมหาวิทยาลัย 1 แห่ง พร้อมจำนวนคณะและสาขา
  - `GET /api/v1/universities/:id/programs` — ดึงโครงสร้างซ้อนกันแบบ `คณะ → สาขาวิชา → รอบรับสมัคร TCAS 1–4` รองรับตัวกรอง `faculty_id` และคำค้นหาสาขา `q`
- **ข้อมูล Seed (`database/seeds/universities.sql`):**
  - มหาวิทยาลัยไทย 15 แห่ง (ครอบคลุมหลายประเภทและภูมิภาค)
  - คณะ 22 คณะ และสาขาวิชาพร้อมรายละเอียดค่าเทอม ระยะเวลาเรียน ประเภทหลักสูตร และรอบรับสมัคร TCAS 1–4 (ลงรายละเอียด มจธ. 6 คณะ 17 สาขา + คณะ/สาขาตัวอย่างของมหาวิทยาลัยอื่นครบ)
- **หน้า Demo (`backend/local-demo/public/universities.html`):**
  - ปรับจากหน้าเฉพาะ มจธ. (`kmutt.html`) เดิม เป็นระบบกลางรองรับทุกมหาวิทยาลัยแบบไดนามิก 100% (และทำ redirect `/kmutt.html` → `/universities.html` ใน `dev-server.js`)
  - **รวม UX ครบ 3 รูปแบบในหน้าเดียว:**
    1. ช่องเสิร์ชหลักด้านบนสไตล์ MyTCAS พร้อม **Live Autocomplete** (รองรับคีย์บอร์ด `↑` `↓` `Enter` `Esc` และปุ่มล้างคำค้น)
    2. **หน้าเดียวจบ:** เลือกมหาวิทยาลัยแล้วแสดงคณะ/สาขา/รอบ TCAS ทันที และพิมพ์สลับไปมหาวิทยาลัยอื่นจากช่องเสิร์ชด้านบนได้เลย พร้อม Live Search ชื่อสาขาและแท็บเลือกคณะ
    3. **หน้ารวมการ์ดมหาวิทยาลัย:** พิมพ์ค้นหา/กรองจังหวัด/เลือกประเภทแล้วกรองการ์ดทันที (Live Search) พร้อม **ซ่อนตัวเลขจำนวนคณะ/สาขาที่ hardcode ออกทั้งหมด** เพื่อรองรับการเพิ่มมหาวิทยาลัย คณะ และสาขาใหม่ในอนาคต

### 2.2 ระบบ Exam Library (คลังข้อสอบและแนวข้อสอบ TCAS / สากล)
- **Backend API:**
  - `GET /api/v1/exams` — ดึงรายการหมวดหมู่ทั้งหมด (`categories`) + รายการชุดข้อสอบ (`items`) + `pagination` รองรับกรองด้วย `category` (slug) และค้นหา `q` (limit สูงสุด 50)
  - `GET /api/v1/exams/:id` — ดึงรายละเอียดชุดข้อสอบ 1 ชุด (เวลาสอบ จำนวนข้อ ระดับความยาก สรุปเนื้อหา และลิงก์ `file_url` / `answer_key_url`)
- **ข้อมูล Seed (`database/seeds/exams.sql`):**
  - 5 หมวดหมู่หลัก: `tgat`, `tpat`, `a-level`, `ielts`, `sat`
  - 15 ชุดข้อสอบพร้อม **ลิงก์แนวข้อสอบจริง** จาก **MyTCAS Blueprint (ทปอ.)**, **IELTS.org** และ **College Board / Khan Academy Digital SAT** (ใช้ `ON DUPLICATE KEY UPDATE` รันซ้ำได้ปลอดภัย)
- **หน้า Demo (`backend/local-demo/public/exams.html`):**
  - แสดงการ์ดข้อสอบ แท็บเลือกหมวดหมู่ ช่องค้นหา แบ่งหน้า Modal รายละเอียด และลิงก์เปิดแนวข้อสอบจริง
  - เพิ่ม **แถบนับถอยหลังวันสอบ TCAS แบบ Real-time** บนส่วน Hero ให้สลับดูวันสอบ `TGAT / TPAT`, `TPAT1 กสพท`, `A-Level` และกดลิงก์ไปหน้าเต็มได้ทันที

### 2.3 ระบบ Live Chat (REST API + Socket.IO Real-time)
- **Backend REST API (ทุกเส้นทางต้องล็อกอินผ่าน `requireAuth`):**
  - `GET /api/v1/chat/rooms` — รายการห้องแชตทั้งหมดของผู้ใช้ที่ล็อกอิน พร้อมรายชื่อสมาชิกและข้อความล่าสุด (`last_message`)
  - `POST /api/v1/chat/rooms` — สร้าง/เปิดห้องแชต:
    - ห้อง 1-ต่อ-1 (`roomType: "direct"`, `targetUserId`): ใช้คีย์ `direct_key` (`minId:maxId`) ป้องกันสร้างห้องซ้ำ — ถ้ามีอยู่แล้วคืนห้องเดิม (`200`, `created: false`), ถ้าสร้างใหม่คืน `201` (`created: true`), ดักการแชตกับตัวเอง (`400`) และผู้ใช้ไม่มีตัวตน (`404`)
    - ห้องกลุ่ม (`roomType: "group"`, `name`, `participantIds`): ตรวจชื่อห้อง 1–150 ตัวอักษร และตรวจตัวตนสมาชิกทุกคนในฐานข้อมูลก่อนสร้างใน Transaction
  - `GET /api/v1/chat/rooms/:id/messages` — โหลดประวัติข้อความแบบแบ่งหน้า (`page`, `limit` สูงสุด 100) พร้อมตรวจสิทธิ์สมาชิกห้องจากฐานข้อมูล (บล็อกคนนอกด้วย `403 FORBIDDEN`)
- **Real-time Socket.IO (`backend/src/sockets/chat.socket.js`):**
  - แชร์ Express Session ผ่าน `io.engine.use(sessionMiddleware)` อ่าน `socket.request.session.userId` (ถ้าไม่ได้ล็อกอิน ส่ง `chat:error` `UNAUTHORIZED` แล้วตัดการเชื่อมต่อทันที)
  - Client → Server: `chat:join` (`{ roomId }`), `chat:send` (`{ roomId, content }` ความยาว 1–2,000 ตัวอักษร)
  - Server → Client: `chat:message` (บันทึก MySQL จริงก่อนแล้ว broadcast เฉพาะห้อง `room:<id>`), `chat:error` (`{ code, message }`)
- **หน้า Demo (`backend/local-demo/public/chat.html`):**
  - UI ห้องแชตสไตล์ IG Direct สร้างห้อง 1-ต่อ-1 และห้องกลุ่มได้จริง
  - มีกล่อง **`🧪 ตัวเทสคุย 2 ฝั่ง`** และ Dropdown สลับผู้ใช้ผ่าน `/api/local-demo/*` เพื่อทดลองส่ง-รับข้อความ Real-time ผ่าน Socket.IO + MySQL ได้ในหน้าเดียว

### 2.4 ระบบ TCAS Exam Countdown (นับถอยหลังวันสอบ Real-time)
- **ไฟล์:** `backend/local-demo/public/countdown.html` (และแถบนับถอยหลังย่อใน `exams.html` + เชื่อมเมนูทุกหน้า)
- **ความสามารถ:**
  - คำนวณเวลาที่เหลือตามปฏิทินจริงครบ **6 หน่วย: ปี (Years) • เดือน (Months) • วัน (Days) • ชั่วโมง (Hours) • นาที (Minutes) • วินาที (Seconds)** เดินสดต่อเนื่องทุก `250ms` พร้อมนาฬิกาเวลาปัจจุบันและจำนวนวันรวม
  - อ้างอิงกำหนดการวันและเวลาเข้าห้องสอบจริงจากปฏิทิน ทปอ. (`www.mytcas.com`, เวลาประเทศไทย GMT+7):
    - **TGAT / TPAT 2–5:** 30 ม.ค. – 1 ก.พ. 2570 (แยกรายวิชา `TPAT3`, `TGAT 91–93`, `TPAT5`, `TPAT2`, `TPAT4`)
    - **TPAT1 วิชาเฉพาะ กสพท:** 13 ก.พ. 2570 (08:30 น.)
    - **A-Level รายวิชา:** 13 – 15 มี.ค. 2570 (ชีววิทยา, ฟิสิกส์, ภาษาไทย, สังคมศึกษา, คณิต 1, ภาษาอังกฤษ, เคมี, คณิต 2)
    - **TCAS รอบ 3 Admission:** 6 พ.ค. 2570 (09:00 น.)
    - **รอบเตรียมสอบรุ่นถัดไป (+1 ปี):** สำหรับน้อง ม.4–ม.5 ดูการนับถอยหลังระยะยาวที่มีหน่วยปี
  - มีการ์ดรายวิชาและตารางปฏิทินด้านล่างที่เดินเวลาสดพร้อมกันทั้งหมด คลิกวิชาใดก็ได้เพื่อขึ้นจอนับถอยหลังหลักด้านบนทันที

---

## 🗄️ 3. ฐานข้อมูลที่บอลออกแบบและสร้าง (9 ตาราง)

| ไฟล์ Migration | ชื่อตาราง | หน้าที่และความสัมพันธ์ (PK / FK / Constraints) |
|---|---|---|
| `004_universities_exams.sql` | `universities` | ข้อมูลมหาวิทยาลัย (ชื่อไทย/อังกฤษ/ชื่อย่อ, ประเภท, จังหวัด, ภูมิภาค, ลิงก์) • Index `type`, `province`, `name_th` |
| `004_universities_exams.sql` | `faculties` | ข้อมูลคณะ • `university_id` → FK `universities(id)` (`CASCADE`) |
| `004_universities_exams.sql` | `programs` | ข้อมูลสาขา/หลักสูตร (ระดับปริญญา, ภาคปกติ/พิเศษ/นานาชาติ, ค่าเทอม, ระยะเวลาเรียน) • `faculty_id` → FK `faculties(id)` |
| `004_universities_exams.sql` | `admission_details` | รอบรับสมัคร TCAS 1–4, ปีการศึกษา, จำนวนรับ, GPAX ขั้นต่ำ, วิชาสอบ, ลิงก์ประกาศ • `program_id` → FK `programs(id)` |
| `004_universities_exams.sql` | `exam_categories` | หมวดหมู่ข้อสอบ (`slug` UNIQUE: `tgat`, `tpat`, `a-level`, `ielts`, `sat`) |
| `004_universities_exams.sql` | `exams` | รายการชุดข้อสอบ (ชื่อ, วิชา, ปี, ความยาก, เวลา, จำนวนข้อ, `file_url`, `answer_key_url`) • `category_id` → FK `exam_categories(id)` |
| `006_chat.sql` | `chat_rooms` | ห้องสนทนา `direct` / `group` • `direct_key` (`UNIQUE`), `created_by` → FK `users(id)` |
| `006_chat.sql` | `chat_participants` | สมาชิกในห้องแชต • `UNIQUE(room_id, user_id)` • FK `chat_rooms(id)` & `users(id)` |
| `006_chat.sql` | `chat_messages` | ประวัติข้อความในห้องแชต (`id BIGINT UNSIGNED`) • Index `(room_id, created_at)` • FK `chat_rooms(id)` & `users(id)` |

---

## ✅ 4. ชุดทดสอบอัตโนมัติ (Automated Tests — 17 เคส)

ใช้ `node:test` + `node:assert/strict` ในตัว Node.js รันผ่านครบทั้ง 3 ไฟล์ด้วย `npm --prefix backend test`:

1. **`backend/tests/university.test.js` (7 เคส):**
   - ดึงรายชื่อมหาวิทยาลัยพร้อม pagination มาตรฐาน
   - จำกัด `limit` สูงสุดไม่เกิน 50
   - ค้นหาด้วย `q` และกรองด้วย `type` / `province`
   - ดัก `400 INVALID_INPUT` เมื่อ `type` หรือ `page` ผิดรูปแบบ
   - ดึงรายละเอียดมหาวิทยาลัย (`GET /api/v1/universities/6`) พร้อม `faculty_count`, `program_count`
   - ดัก `400` เมื่อ `id` ไม่ใช่ตัวเลข และ `404` เมื่อไม่พบข้อมูล
   - ดึงคณะ สาขา และรอบ TCAS (`/programs`) พร้อมกรองด้วย `faculty_id` และ `q`
2. **`backend/tests/exam.test.js` (4 เคส):**
   - ดึงหมวดหมู่ ข้อสอบ และ pagination
   - กรองด้วย `category` slug และค้นหาด้วย `q`
   - จำกัด `limit` ไม่เกิน 50 และดัก `page` ผิดรูปแบบ
   - ดึงรายละเอียดข้อสอบรายชุด (`/:id`) และดัก `400` / `404`
3. **`backend/tests/chat.test.js` (6 เคส):**
   - คืน `401 UNAUTHORIZED` เมื่อยังไม่ได้ล็อกอิน
   - `POST /chat/rooms` คืนห้อง 1-ต่อ-1 เดิม (`created: false`) ไม่สร้างซ้ำ
   - ดักการแชตกับตัวเอง (`400`) และผู้ใช้ไม่มีตัวตน (`404`)
   - ดึงรายการห้องแชตของผู้ใช้ที่ล็อกอินอยู่
   - `GET /chat/rooms/:id/messages` อนุญาตเฉพาะสมาชิก (`200`) และบล็อกคนนอก (`403 FORBIDDEN`)
   - ทดสอบ Socket.IO (`chat.socket.js`): ตัดการเชื่อมต่อเมื่อไม่มี Session, บล็อกคนนอกห้อง, และส่ง-รับข้อความจริงสำหรับสมาชิก (พร้อม cleanup ข้อมูลเทสต์)

---

## 📂 5. รายการไฟล์ทั้งหมดที่บอลสร้างและดูแล

### กลุ่ม A: ไฟล์งานจริง (Core Backend, Database, Tests, Docs)
```text
backend/
├── src/
│   ├── routes/
│   │   ├── university.routes.js       # เส้นทาง /api/v1/universities
│   │   ├── exam.routes.js             # เส้นทาง /api/v1/exams
│   │   └── chat.routes.js             # เส้นทาง /api/v1/chat (รองรับ requireAuth ของทีม)
│   ├── controllers/
│   │   ├── university.controller.js   # Validate + Response ส่วนมหาวิทยาลัย
│   │   ├── exam.controller.js         # Validate + Response ส่วนข้อสอบ
│   │   └── chat.controller.js         # Validate + ตรวจสิทธิ์สมาชิก + จัดการห้องแชต
│   ├── models/
│   │   ├── university.model.js        # SQL ตาราง universities/faculties/programs/admission_details
│   │   ├── exam.model.js              # SQL ตาราง exam_categories/exams
│   │   └── chat.model.js              # SQL ตาราง chat_rooms/chat_participants/chat_messages
│   └── sockets/
│       └── chat.socket.js             # Socket.IO Real-time handler (chat:join, chat:send, chat:message)
└── tests/
    ├── university.test.js             # เทสต์ University API (7 เคส)
    ├── exam.test.js                   # เทสต์ Exam API (4 เคส)
    └── chat.test.js                   # เทสต์ Chat REST + Socket.IO (6 เคส)

database/
├── migrations/
│   ├── 004_universities_exams.sql     # สร้าง 6 ตาราง (University + Exam)
│   └── 006_chat.sql                   # สร้าง 3 ตาราง (Chat)
├── seeds/
│   ├── universities.sql               # Seed มหาวิทยาลัย 15 แห่ง + คณะ + สาขา + TCAS
│   └── exams.sql                      # Seed ข้อสอบ 5 หมวด 15 ชุด (ลิงก์จริง)
└── erd.md                             # แผนภาพ ERD (Mermaid)

docs/
├── api-contract.md                    # สเปก REST API + Socket Events + Error Codes
└── database-schema.md                 # รายละเอียดทุกตาราง ทุกคอลัมน์ PK/FK/Index
```

### กลุ่ม B: ไฟล์ Demo UI, สคริปต์รันเฉพาะเครื่อง และเอกสารส่งต่อ
```text
README.md                              # เอกสารสรุปการทำงานทั้งหมดส่วนของบอล (ไฟล์นี้)
HANDOFF_BALL.md                        # คู่มือส่งต่องานละเอียดสำหรับคิน พีค แจน

backend/
├── package.json                       # Dependencies & npm scripts สำหรับรัน/เทสส่วนของบอล
├── package-lock.json
├── .env                               # (ถูก .gitignore) ค่าเชื่อมต่อ DB เฉพาะเครื่อง
├── scripts/
│   ├── setup-local-db.js              # สร้าง DB unigo + user unigo_user ใน XAMPP
│   ├── test-db.js                     # ทดสอบเชื่อมต่อ MySQL Connection Pool
│   └── run-sql.js                     # ยิง Migration + Seed ทั้งหมดเข้า DB อัตโนมัติ
└── local-demo/
    ├── dev-server.js                  # Express + Session + Socket.IO ชั่วคราวสำหรับทดสอบ
    └── public/
        ├── index.html                 # หน้าหลักรวมลิงก์ทุกฟีเจอร์
        ├── universities.html          # หน้าค้นหามหาวิทยาลัย คณะ และสาขาแบบไดนามิก
        ├── exams.html                 # หน้าคลังแนวข้อสอบ + แถบนับถอยหลัง TCAS
        ├── countdown.html             # หน้านับถอยหลังวันสอบ TCAS Real-time (6 หน่วย)
        └── chat.html                  # หน้าห้องแชตสไตล์ IG Direct + ตัวเทสคุย 2 ฝั่ง

database/
└── local_tmp/
    └── 000_temp_users.sql             # ตาราง users จำลองเฉพาะเครื่องบอล (ไม่ใช้บน DB หลัก)
```

---

## 🕒 6. ประวัติการพัฒนา (Changelog ส่วนของบอล)

- **Ver 1 (18 พ.ย. 2569 — commit `4bea417`):**
  - จัดเรียงไฟล์ทั้งหมดจาก `ProjectWebPro_Ball/` เข้าสู่โครงสร้างมาตรฐานทีม (`backend/`, `database/`, `docs/`, `HANDOFF_BALL.md`)
  - ส่งมอบระบบครบทั้ง 3 ส่วน (University Explorer, Exam Library, Live Chat REST + Socket.IO), Database 9 ตาราง, Seed ข้อมูลจริง, Automated Tests 17/17 เคส และ Demo UI
- **Ver 2 (18 พ.ย. 2569 — commit `2fc1313`):**
  - ยกเครื่องหน้าค้นหามหาวิทยาลัย (`universities.html`) ไม่ผูกติดกับ มจธ. อีกต่อไป (ลบ `kmutt.html` และทำ redirect รองรับลิงก์เก่า)
  - รวม UX ครบ 3 แบบ: ช่องเสิร์ชหลักพร้อม Live Autocomplete, ดูและสลับมหาวิทยาลัยได้ในหน้าเดียวจบ, การ์ดรวมพร้อม Live Search และซ่อนตัวเลขจำนวนที่ hardcode ออกทั้งหมดเพื่อรองรับการเพิ่มข้อมูลในอนาคต
- **Ver 3 (25 พ.ย. 2569 — commit `3fcc5ff`):**
  - เพิ่มหน้านับถอยหลังวันสอบ TCAS แบบ Real-time (`countdown.html`) อ้างอิงกำหนดการ ทปอ. (myTCAS) แสดงครบ 6 หน่วย `ปี / เดือน / วัน / ชั่วโมง / นาที / วินาที` แยกรายวิชา TGAT, TPAT 1–5, A-Level และรอบ TCAS
  - เพิ่มแถบนับถอยหลัง Real-time ในหน้า `exams.html` และเชื่อมเมนูนำทางครบทุกหน้า

---

## 🔗 7. จุดเชื่อมต่อและข้อควรทราบเมื่อดึง Git รวมกับระบบของเพื่อน

เมื่อดึงโค้ดจาก branch รวมของทีม (เช่น `main` หรือ `integration/final-unigo`) ซึ่งมีระบบอื่นของเพื่อน (Auth, Profile, Social Feed, Portfolio, Admin ฯลฯ) รวมอยู่ด้วย ให้เช็กจุดเชื่อมเหล่านี้:

1. **Database Connection (`backend/src/models/*.model.js`):**
   - ทุก Model ของบอลเขียน `try { pool = require('../config/db'); }` ไว้แล้ว เพื่อให้สลับไปใช้ Connection Pool กลางของทีมอัตโนมัติ
2. **ตาราง `users` และชนิด Foreign Key (`006_chat.sql`):**
   - ในส่วนของบอล `chat_rooms.created_by`, `chat_participants.user_id`, `chat_messages.sender_id` ตั้งเป็น `INT UNSIGNED` — ในระบบหลักของคิน `users.id` เป็น `BIGINT UNSIGNED` และใช้ MariaDB migration ชุด `001`–`026` (ต้องใช้ชนิดคอลัมน์ให้ตรงกันเมื่อรวม migration)
   - ใน `chat.model.js` อ้างคอลัมน์ `id`, `username`, `display_name` จาก `users` (หากระบบหลักแยก `display_name` ไว้ใน `profiles` ให้ join ตาม schema หลัก)
3. **Authentication & Session (`chat.routes.js`, `chat.controller.js`, `chat.socket.js`):**
   - REST API อ่าน `req.session.userId` (รองรับ `req.user.id` สำรอง) และรองรับ middleware `../middleware/requireAuth` ของทีม
   - Socket.IO อ่าน `socket.request.session.userId` โดยแชร์ session middleware เดียวกับ Express (`io.engine.use(sessionMiddleware)`)
4. **ไฟล์ที่อาจชนกันตอน Merge/Pull กับ `main`:**
   - `README.md`, `backend/package.json`, `docs/api-contract.md`, `docs/database-schema.md` มีเวอร์ชันรวมของทีมอยู่บน `main` ด้วย — แนะนำให้เก็บไฟล์นี้ไว้ใน branch `feature/university-api-ball` หรือสำรองไว้ก่อนดึง `main` เพื่อให้บันทึกงานส่วนของบอลไม่หายครับ
   - หน้านับถอยหลังวันสอบ (`countdown.html`) และแถบนับถอยหลังใน `exams.html` อยู่ใน commit `3fcc5ff` บน branch ของบอล (ใช้เทียบกับ `frontend/assets/js/exam/exam-countdown.js` บน `main` ได้)

---

## 🚀 8. วิธีรันและทดสอบส่วนงานของบอล (Quick Start)

รันจากโฟลเดอร์หลักของโปรเจกต์ (`E:\UniGO`):

1. เปิด **XAMPP Control Panel** → กด **Start** ที่ **MySQL / MariaDB** ให้ขึ้นสีเขียว (Port `3306`)
2. ติดตั้งแพ็กเกจ (ถ้ายังไม่ได้ลง):
   ```powershell
   npm --prefix backend install
   ```
3. ตั้งค่าไฟล์ `backend/.env` (คัดลอกแม่แบบจาก `backend/.env.example`)
4. สร้างฐานข้อมูลและยิง Migration + Seed ส่วนของบอล:
   ```powershell
   npm --prefix backend run db:setup
   npm --prefix backend run db:seed:ball
   ```
5. ทดสอบเชื่อมฐานข้อมูลและรันชุดทดสอบอัตโนมัติ (17 เคส):
   ```powershell
   npm --prefix backend run db:test
   npm --prefix backend test
   ```
6. เปิดเซิร์ฟเวอร์ Demo UI เพื่อดูหน้าเว็บทั้งหมด:
   ```powershell
   npm --prefix backend run dev:demo
   ```
   เปิดเบราว์เซอร์ที่:
   - หน้าหลักรวมทุกระบบ: `http://localhost:3000/`
   - ค้นหามหาวิทยาลัย คณะ และสาขา: `http://localhost:3000/universities.html`
   - คลังแนวข้อสอบ + นับถอยหลังย่อ: `http://localhost:3000/exams.html`
   - นับถอยหลังวันสอบ TCAS (Real-time เต็มหน้า): `http://localhost:3000/countdown.html`
   - ห้องแชตเรียลไทม์ (IG Style): `http://localhost:3000/chat.html`

> ดูคู่มือส่งต่อฉบับละเอียดสำหรับเพื่อนแต่ละคน (คิน / พีค / แจน) เพิ่มเติมได้ที่ [`HANDOFF_BALL.md`](./HANDOFF_BALL.md)

