# 🎙️ สคริปต์พูดพรีเซ็น & คู่มือตอบคำถามอาจารย์ (ส่วนงานของบอล — UniGO!)

> **ผู้พรีเซ็น:** บอล (ปฐณวรรณ จารุนงคราญ) — Backend Developer  
> **เวลาพรีเซ็นแนะนำ:** ประมาณ 8–12 นาที (18 สไลด์ — เฉลี่ย ~30–40 วินาที/สไลด์)  
> **ไฟล์สไลด์ทั้งหมดอยู่ในโฟลเดอร์ `E:\UniGO\presentation\`:**
> - `UniGO_Ball_Presentation.html` — เปิดในเบราว์เซอร์ (กด `F` เต็มจอ, `N` เปิดสคริปต์พูดสด, `G` ดูสารบัญ, `←/→` เปลี่ยนหน้า)
> - `UniGO_Ball_Presentation.pptx` — ไฟล์ Microsoft PowerPoint อัตราส่วน 16:9 ความละเอียดสูง (สี/ฟอนต์/แผนภาพไม่เพี้ยนบนทุกเครื่อง พร้อม Speaker Notes แก้ไขได้ในช่อง Notes ของทุกสไลด์)
> - `UniGO_Ball_Presentation.pdf` — ไฟล์ PDF อัตราส่วน 16:9 ครบ 18 หน้า พร้อมส่งหรือเปิดพรีเซ็นได้ทุกเครื่อง

---

## 📋 สคริปต์พูดทีละสไลด์ (Slide-by-Slide Script)

### สไลด์ 1 — หน้าปก (Cover)
> สวัสดีอาจารย์และเพื่อน ๆ ครับ ผม **บอล ปฐณวรรณ จารุนงคราญ** รับผิดชอบตำแหน่ง Backend Developer ในโปรเจกต์ **UniGO! Community Platform** บน Branch `feature/university-api-ball` ครับ  
> วันนี้ผมจะมานำเสนออย่างละเอียดครบ 3 ประเด็นคือ **1) ผมทำอะไรบ้าง 2) ข้างในโค้ดแต่ละไฟล์มีโครงสร้างและกลไกอย่างไร และ 3) โค้ดทุกส่วนเชื่อมต่อไปที่ฐานข้อมูลและโค้ดของเพื่อนในทีม (คิน พีค แจน) ตรงไหนบ้าง** ครับ  
> ภาพรวมตัวเลขที่ผมพัฒนาคือ **ฐานข้อมูล 9 ตาราง, REST API 8 เส้น, Socket.IO 4 Events, Automated Test ผ่าน 17/17 เคส และไฟล์งานรวม 34 ไฟล์** ครับ

### สไลด์ 2 — ภาพรวมสิ่งที่พัฒนาทั้งหมด (Scope & Deliverables)
> ขอบเขตงานของผมแบ่งเป็น 4 ระบบหลักครับ:
> 1. **University Explorer**: ค้นหามหาวิทยาลัย คณะ สาขา และรอบรับสมัคร TCAS 1–4 โดยลงข้อมูลจริง 15 มหาวิทยาลัย 22 คณะ 34 สาขา และเจาะลึก **มจธ. 6 คณะ 17 สาขา**
> 2. **Exam Library**: คลังข้อสอบ 5 หมวด (TGAT, TPAT, A-Level, IELTS, SAT) 15 ชุด พร้อมลิงก์แนวข้อสอบจริงจาก ทปอ. (myTCAS Blueprint), IELTS.org และ College Board
> 3. **Live Chat**: ระบบแชตเรียลไทม์ทั้ง 1-ต่อ-1 และกลุ่ม ทำงานร่วมกันระหว่าง REST API กับ Socket.IO ที่แชร์ Session และเช็กสิทธิ์สมาชิกจาก DB ทุกครั้ง
> 4. **TCAS Real-time Countdown + QA & Docs**: หน้านับถอยหลังวันสอบ ทปอ. ครบ 6 หน่วย (ปีถึงวินาที), Automated Tests 17 เคส และเอกสารส่งต่อทีมครับ  
> ด้านล่างคือ Timeline การพัฒนา 3 เวอร์ชันจนถึงขั้นตอนที่รวมเข้า Branch `main` ของทีมครับ

### สไลด์ 3 — โครงสร้างไฟล์ทั้งหมด (Core Production vs Local Demo)
> ผมแยกโครงสร้างไฟล์ออกเป็น 2 กลุ่มชัดเจนเพื่อไม่ให้ชนหรือเขียนทับไฟล์โครงหลัก (`app.js`, `server.js`) ของคินตอน Merge ครับ:
> - **กลุ่ม A (ฝั่งซ้าย — 20 ไฟล์งานจริง)**: อยู่ใน `backend/src/` แบ่งเป็น `routes`, `controllers`, `models` อย่างละ 3 ไฟล์ และ `sockets/chat.socket.js` 1 ไฟล์ ตามด้วย `backend/tests/` 3 ไฟล์, `database/migrations/` 2 ไฟล์ (`004`, `006`), `database/seeds/` 2 ไฟล์, `erd.md` และ `docs/` 2 ไฟล์
> - **กลุ่ม B (ฝั่งขวา — เครื่องมือรันทดสอบ & Demo UI)**: มีสคริปต์ตั้งค่า DB (`setup-local-db.js`, `run-sql.js`, `test-db.js`), เซิร์ฟเวอร์ทดสอบ `dev-server.js`, หน้าเว็บ Demo 5 หน้า และตาราง `users` จำลองใน `local_tmp` ที่อยู่ใน `.gitignore` ครับ
> - จุดสำคัญคือทุก Model และ `chat.routes.js` เขียนแบบ **Plug-and-Play** (`try/catch require`) พอนำไปวางใน Repo หลักของคินจะสลับไปใช้ `config/db` และ `requireAuth` ของทีมได้ทันทีครับ

### สไลด์ 4 — สถาปัตยกรรมระบบ 3 ชั้น (Layered Architecture)
> สไลด์นี้แสดงสถาปัตยกรรม End-to-End ครับ Request จากฝั่ง Client (ทั้งหน้าเว็บจริงของพีค/แจน และหน้า Demo ของผม) จะเข้ามา 2 ทางคือ HTTP REST ไปที่ Express และ WebSocket ไปที่ Socket.IO โดยทั้งคู่ **แชร์ Express Session Middleware ตัวเดียวกัน** ครับ  
> ฝั่ง REST แบ่งหน้าที่ 3 ชั้นเด็ดขาด: **Routes** กำหนด URL + แปะ `requireAuth` → **Controllers** ตรวจ Input, จำกัดเพดาน pagination และจัดรูปแบบ Response `{ success, data / error }` → **Models** รวม SQL Parameterized Query (`?`) ทั้งหมดไว้ที่เดียวแล้วส่งเข้า MySQL Connection Pool ครับ

### สไลด์ 5 — แผนภาพ ERD ทั้ง 9 ตาราง
> ฐานข้อมูลทั้งหมดใช้ Engine `InnoDB` และ `utf8mb4_unicode_ci` รองรับภาษาไทยกับอีโมจิเต็มรูปแบบครับ แบ่งเป็น 3 กลุ่ม:
> - **University Explorer (4 ตาราง)**: ต่อกันเป็นลำดับชั้น `universities → faculties → programs → admission_details` (1-to-Many ทั้งหมด, `ON DELETE CASCADE`)
> - **Exam Library (2 ตาราง)**: `exam_categories` (`slug` UNIQUE) → `exams` ใช้ `ON DELETE RESTRICT` กันการลบหมวดที่ยังมีข้อสอบอ้างอิงอยู่
> - **Live Chat (3 ตาราง)**: ผูก Foreign Key กับตาราง `users(id)` ของคิน โดย `chat_rooms` มี `direct_key` (`UNIQUE`) กันห้อง 1-ต่อ-1 ซ้ำ, `chat_participants` มี `UNIQUE(room_id, user_id)` กันเข้าห้องซ้ำ และ `chat_messages` ใช้ `BIGINT UNSIGNED` พร้อม Composite Index `(room_id, created_at)` เพื่อโหลดประวัติแชตได้เร็วครับ

### สไลด์ 6 — Migration, Seed Data & สคริปต์ DB อัตโนมัติ
> ไฟล์ Seed ออกแบบให้ **Idempotent** รันซ้ำได้ปลอดภัยครับ `universities.sql` ใช้ `INSERT IGNORE` ส่วน `exams.sql` ใช้ `ON DUPLICATE KEY UPDATE` เพื่ออัปเดตลิงก์ข้อสอบจริงได้เสมอ  
> ข้อมูล มจธ. (`id = 6`) ลงละเอียดครบ 6 คณะ 17 สาขา ทั้ง SIT, วิศวะ, วิทย์, ครุศาสตร์ฯ, SoA+D และ FIBO  
> ด้านขวาคือสคริปต์ Node.js 3 ตัว (`db:setup`, `db:seed:ball`, `db:test`) ที่ช่วยสร้างบัญชี `unigo_user` แยกจาก `root`, ยิง SQL ตามลำดับ dependency และสร้างห้องแชตตัวอย่าง บอล↔พีค ให้อัตโนมัติครับ

### สไลด์ 7 — เจาะลึกระบบที่ 1: University Explorer (Routes & Controller)
> ระบบแรกคือ University Explorer มี 3 เส้นคือ `GET /universities`, `GET /universities/:id` และ `GET /universities/:id/programs` ครับ  
> ใน `university.controller.js` มีตัวช่วย `parsePositiveInt()` เช็ก `:id` ด้วย Regex `/^\d+$/`, ใช้ `ALLOWED_TYPES` Set ตรวจค่า `type` 5 ประเภท, ตัดความยาวคำค้นหา `q` ไม่เกิน 100 ตัวอักษร และล็อกเพดาน `MAX_LIMIT = 50` เพื่อป้องกันคนยิงขอข้อมูลปริมาณมหาศาลในครั้งเดียวครับ

### สไลด์ 8 — เจาะลึกระบบที่ 1: University Model (Dynamic SQL & แก้ปัญหา N+1 Query)
> ไฮไลต์ใน `university.model.js` มี 2 จุดครับ:
> 1. ใน `findUniversities()` ใช้ `LEFT JOIN` พร้อม `COUNT(DISTINCT f.id)` และ `COUNT(DISTINCT p.id)` คำนวณจำนวนคณะและสาขาจริงจาก DB แบบเรียลไทม์ ไม่ hardcode
> 2. ใน `findUniversityPrograms()` ผมแก้ปัญหา **N+1 Query** ด้วยเทคนิค **3-Query Batch Loading** คือยิง SQL แค่ 3 ครั้งคงที่ (`faculties` → `programs WHERE faculty_id IN (...)` → `admission_details WHERE program_id IN (...)`) แล้วใช้ `Map` ใน JavaScript ประกอบร่างเป็น Tree ซ้อน 3 ชั้น `คณะ → สาขา → รอบ TCAS` ด้วยเวลา $O(N)$ ครับ

### สไลด์ 9 — เจาะลึกระบบที่ 2: Exam Library
> ระบบที่สองคือ Exam Library มี 2 เส้นคือ `GET /exams` และ `GET /exams/:id` ครับ  
> จุดเด่นใน `exam.controller.js` คือใช้ **`Promise.all`** ดึง `findAllCategories()` กับ `findExams()` พร้อมกันในครั้งเดียว ลดเวลาตอบสนองและส่งหมวดหมู่ทั้ง 5 หมวดกลับไปให้ Frontend สร้างแท็บกรองได้ทันที  
> ส่วนใน `exam.model.js` รองรับทั้งการส่ง `category` เป็น `slug` เช่น `a-level` หรือส่งเป็นตัวเลข `category_id` ก็ได้ พร้อม `INNER JOIN` และค้นหาได้ทั้งจาก `title`, `subject` และ `summary` ครับ

### สไลด์ 10 — เจาะลึกระบบที่ 3: Live Chat REST API
> ระบบที่สามคือ Live Chat ฝั่ง REST API ครับ ทุกเส้นล็อกด้วย `router.use(requireAuth)` มี 3 Endpoints: ดึงรายการห้อง, สร้าง/เปิดห้อง และโหลดประวัติข้อความ  
> เทคนิคสำคัญใน `chat.model.js` คือ:
> - **กันห้อง 1-ต่อ-1 ซ้ำ (Anti-Duplicate)**: คำนวณ `direct_key = minId:maxId` เช่น `"1:2"` แล้วห่อการสร้างห้อง+เพิ่มสมาชิกด้วย **MySQL Transaction** พร้อมดัก `ER_DUP_ENTRY` กรณี 2 ฝั่งกดสร้างห้องพร้อมกัน (Race Condition) จะคืนห้องเดิม `200 (created: false)` ไม่พังครับ
> - **ดึงข้อความล่าสุดของทุกห้องใน 1 Query** ด้วย Subquery `MAX(id)`
> - **ตรวจสิทธิ์สมาชิก (`isRoomParticipant`)** ก่อนคืนประวัติข้อความเสมอ ถ้าไม่ใช่สมาชิกคืน `403 FORBIDDEN` และเรียง `ORDER BY m.id DESC LIMIT ?` แล้ว `.reverse()` ให้แสดงจากเก่าไปใหม่ครับ

### สไลด์ 11 — เจาะลึกระบบที่ 3: Live Chat Real-time (Socket.IO)
> ฝั่ง Real-time ใน `chat.socket.js` เราแชร์ Session Middleware เดียวกับ Express ผ่าน `io.engine.use(sessionMiddleware)` ครับ  
> ดูตามแผนภาพ Sequence ด้านบนได้เลยครับ:
> 1. ตอน `connection` อ่าน `socket.request.session.userId` จากฝั่ง Server ถ้าไม่มีส่ง `chat:error (UNAUTHORIZED)` แล้วตัดการเชื่อมต่อทันที
> 2. ตอน `chat:join` ตรวจ DB `isRoomParticipant` ก่อนอนุญาตให้ `socket.join("room:<id>")`
> 3. ตอน `chat:send` ตรวจความยาว 1–2,000 ตัวอักษร และ **ตรวจสิทธิ์สมาชิกซ้ำใน DB ทุกครั้ง** → บันทึกลง `chat_messages` + อัปเดต `chat_rooms.updated_at` → แล้วค่อย `io.to("room:<id>").emit("chat:message", savedMessage)` กระจายเฉพาะสมาชิกในห้องนั้นครับ

### สไลด์ 12 — มาตรฐานความปลอดภัย & Error Contract
> สรุป 6 มาตรฐานความปลอดภัยที่ฝังอยู่ในโค้ดทุกชั้นครับ:
> 1. **SQL Injection**: Parameterized Query (`?`) 100% ทุกคำสั่ง
> 2. **Server-Side Identity**: อ่าน `userId` จาก Session ฝั่ง Server เท่านั้น ไม่เชื่อค่าจาก Client
> 3. **IDOR Protection**: เช็ก `isRoomParticipant` จาก DB ทุกครั้งทั้ง REST และ Socket
> 4. **Input Validation & Caps**: ตรวจชนิดข้อมูล, Whitelist และเพดาน `limit` / ความยาวข้อความ
> 5. **Least-Privilege DB**: แยกบัญชี `unigo_user` สิทธิ์เฉพาะ `unigo.*` และ `.env` อยู่ใน `.gitignore`
> 6. **Error Contract มาตรฐาน**: `400`, `401`, `403`, `404`, `500` รูปแบบ JSON เดียวกันทั้งระบบครับ

### สไลด์ 13 — TCAS Exam Countdown & หน้า Demo UI ทั้ง 5 หน้า
> นอกจาก API ผมยังสร้าง `dev-server.js` และหน้า Demo UI 5 หน้าสำหรับทดสอบจริงและส่งต่อทีมครับ:
> - `universities.html` (Ver 2): ยกเครื่องจากหน้าเฉพาะ มจธ. เป็นระบบกลางดึงทุกมหาวิทยาลัยแบบไดนามิก มี Live Autocomplete รองรับคีย์บอร์ด `↑ ↓ Enter Esc` และ Debounce Search
> - `countdown.html` (Ver 3): เขียนอัลกอริทึม `computeExactCountdown()` คำนวณตามปฏิทินจริงครบ **6 หน่วย (ปี เดือน วัน ชั่วโมง นาที วินาที)** อ้างอิงกำหนดการ ทปอ. เดินสดทุก `250ms` และฝังแถบย่อไว้ใน `exams.html`
> - `chat.html`: สไตล์ IG Direct พร้อมกล่อง **🧪 ตัวเทสคุย 2 ฝั่งในหน้าเดียว** ผ่าน `/api/local-demo/simulate-reply` ที่บันทึก MySQL และยิง Socket.IO จริงครับ

### สไลด์ 14 — จุดเชื่อมต่อที่ 1: เชื่อมเข้า Backend หลักของ "คิน" (`main`)
> สไลด์นี้แสดงการเชื่อมจริงระหว่าง Branch ของผมกับระบบหลักบน `main` ของคินครบทั้ง 5 จุดครับ:
> 1. **DB Pool**: เปลี่ยนจาก fallback มาใช้ `config/database.js` ของคิน
> 2. **Routes**: `app.js` mount ทั้ง `/api/v1/universities`, `/api/v1/exams`, `/api/v1/chat`
> 3. **Auth & CSRF**: `chat.routes.js` เชื่อม `requireAuth` + `requirePostCsrf` ของคิน
> 4. **Socket.IO**: `server.js` ใช้ `io.engine.use(sessionMiddleware)` + `registerChatSocket(io)`
> 5. **Users & Profiles**: ตารางแชตผูก FK ไปยัง `users.id` (`BIGINT UNSIGNED`) และ `LEFT JOIN profiles` ดึง `display_name` กับ `avatar_url` ครับ

### สไลด์ 15 — จุดเชื่อมต่อที่ 2: เชื่อมกับ Frontend ของ "พีค" & "แจน"
> ฝั่ง Frontend บน `main` เชื่อมเข้ามาเรียก API ของผมครบทุกหน้าครับ:
> - **พีค**: `frontend/university.html` → `university-api.js` เรียกทั้ง 3 เส้นของ University API
> - **แจน (Exam)**: `frontend/Exam Library.html` → `exam-service.js` เรียกทั้ง 2 เส้นของ Exam API คู่กับ `exam-countdown.js`
> - **แจน (Chat)**: `frontend/Live Chat.html` → `chat-backend-api.js` เรียก Chat REST API (แนบ `credentials: 'include'`) และเชื่อม Socket.IO (`withCredentials: true`) รวมถึงเชื่อมข้ามโมดูลไปเรียก `/api/v1/users/search` ของคินเพื่อค้นหาเพื่อนแล้วส่ง `targetUserId` มาสร้างห้องกับ API ของผมครับ

### สไลด์ 16 — Trace เส้นทางข้อมูล End-to-End ครบ 4 Flow
> สไลด์นี้สรุปภาพจำการไหลของข้อมูลจริงครบ 4 เส้นทางตั้งแต่คลิกบนหน้าเว็บ → Route → Controller/Socket → Model → ตาราง MySQL → และส่งกลับหน้าจอ เพื่อให้เห็นชัดว่าทุกไฟล์ทำงานประสานกันอย่างไรครับ

### สไลด์ 17 — การทดสอบอัตโนมัติ (Automated Tests — 17/17 Passed)
> ผมเขียนชุดทดสอบอัตโนมัติด้วย `node:test` ในตัว Node.js ครบ 3 ไฟล์ รันผ่าน **17/17 เคส**:
> - `university.test.js` (7 เคส): เทสต์ pagination, limit cap 50, search/filter, 400/404, ข้อมูล มจธ. และกรองสาขาหุ่นยนต์ FIBO
> - `exam.test.js` (4 เคส): เทสต์หมวดหมู่, filter `a-level`, ค้นหา `TPAT3`, limit cap และ 400/404
> - `chat.test.js` (6 เคส): เทสต์ 401 ไม่ล็อกอิน, กันสร้างห้อง 1-ต่อ-1 ซ้ำ, ดักแชตตัวเอง/ผี, บล็อกคนนอก 403 และทดสอบ **Socket.IO 5 ขั้นตอนกับ DB จริง** พร้อมลบข้อมูลเทสต์ทิ้งอัตโนมัติใน `after()` ครับ

### สไลด์ 18 — สรุป & Quick Start สาธิตระบบ
> สรุปงานส่วนของผมคือระบบที่ครบทั้งโครงสร้าง 3 ชั้นที่สะอาด, ข้อมูลจริง, Real-time ที่ปลอดภัย, เอกสารส่งต่อครบ และผ่าน Automated Tests 17/17 เคส พร้อมรันสาธิตได้ทันทีด้วยคำสั่ง Quick Start 5 ขั้นตอนทางด้านขวาครับ ขอบคุณครับ มีคำถามเพิ่มเติมสอบถามได้เลยครับ

---

## ❓ คำถามที่อาจารย์มักถาม & แนวทางตอบ (Q&A Cheat Sheet)

1. **ถาม: ทำไมต้องใช้ `direct_key` รูปแบบ `"minId:maxId"` ใน `chat_rooms`?**
   - **ตอบ:** เพื่อป้องกันการสร้างห้องแชต 1-ต่อ-1 ซ้ำครับ ไม่ว่า User 1 ทัก User 2 หรือ User 2 ทัก User 1 จะได้คีย์ `"1:2"` เหมือนกันเสมอ และผมตั้ง `UNIQUE KEY` ที่ระดับ Database + ห่อด้วย Transaction + ดัก `ER_DUP_ENTRY` เผื่อกรณี 2 คนกดทักพร้อมกันเสี้ยววินาทีเดียวกันครับ

2. **ถาม: ระบบแชตป้องกันคนนอกแอบอ่านหรือแอบส่งข้อความเข้าห้องคนอื่นได้อย่างไร?**
   - **ตอบ:** เราป้องกัน 2 ชั้นครับ ชั้นแรกยืนยันตัวตนจาก Express Session ฝั่ง Server เท่านั้น (`req.session.userId` / `socket.request.session.userId`) ไม่เชื่อ ID ที่ Client ส่งมา ชั้นที่สองทุกครั้งที่เรียก `GET /messages`, `chat:join` หรือ `chat:send` จะคิวรี `chatModel.isRoomParticipant(roomId, userId)` เช็กกับตาราง `chat_participants` ใน MySQL ทุกครั้ง ถ้าไม่ใช่สมาชิกจะปฏิเสธด้วย `403 FORBIDDEN` ทันทีครับ

3. **ถาม: ทำไมใน `findUniversityPrograms()` ถึงไม่ใช้ `JOIN` ทีเดียว หรือไม่วนลูป `for` ยิง SQL ทีละคณะ?**
   - **ตอบ:** ถ้าวนลูป `for` ยิงทีละคณะจะเกิดปัญหา **N+1 Query** ทำให้ DB ช้าเมื่อมีคณะ/สาขาเยอะ ส่วนถ้า `JOIN` 4 ตารางในครั้งเดียวแถวข้อมูลจะคูณกันซ้ำซ้อน (Cartesian explosion) และต้องมา dedupe เอง การยิง Batch Query คงที่ 3 ครั้งด้วย `WHERE IN (...)` แล้วจัดกลุ่มด้วย JavaScript `Map` จึงทั้งเร็ว อ่านง่าย และได้โครงสร้าง JSON ซ้อน 3 ชั้นที่สะอาดครับ

4. **ถาม: โค้ดของบอลแยกพัฒนาคนละเครื่องกับคิน พีค แจน แล้วเอามารวมกันไม่ชนเหรอ?**
   - **ตอบ:** ผมออกแบบให้แยกไฟล์งานจริง 20 ไฟล์ออกจากไฟล์ทดสอบใน `local-demo/` ชัดเจน ไม่ไปแก้ `app.js` หรือ `server.js` ของคิน และในทุก Model กับ `chat.routes.js` ใช้ `try/catch require` เพื่อสลับมาใช้ DB Pool และ `requireAuth` ของคินได้ทันที พร้อมเขียน `HANDOFF_BALL.md` และ `api-contract.md` ตกลงรูปแบบ JSON และ Socket Events ล่วงหน้า ทำให้ตอนรวมเข้า `main` เชื่อมต่อกับหน้าเว็บของพีคและแจนได้ราบรื่นครับ

5. **ถาม: ตอนทดสอบระบบแชตบนเครื่องเดียว ไม่มีระบบ Login ของคิน บอลทดสอบคุย 2 ฝั่งยังไง?**
   - **ตอบ:** ผมสร้าง `database/local_tmp/000_temp_users.sql` (อยู่ใน `.gitignore`) และ Endpoint เฉพาะโหมดทดสอบ `/api/local-demo/session` กับ `/api/local-demo/simulate-reply` ใน `dev-server.js` เพื่อให้สลับบัญชีผู้ใช้และจำลองอีกฝั่งพิมพ์ตอบกลับมาในหน้า `chat.html` เดียวกันได้ โดยข้อความยังคงบันทึกเข้า MySQL จริงและส่งผ่าน Socket.IO จริง ส่วนตอนขึ้นระบบรวมก็ตัดส่วน `/api/local-demo/*` ออกทั้งหมดครับ
