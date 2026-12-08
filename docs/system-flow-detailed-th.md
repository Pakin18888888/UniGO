# คู่มือไล่การทำงาน UniGO แบบระบุไฟล์และบรรทัด

> เอกสารเดิมที่เก็บไว้เป็นข้อมูลประกอบ สำหรับบทพูดพร้อมลำดับเปิดโค้ดและเลขบรรทัดที่ตรวจใหม่ ให้ใช้ [UNIGO_PRESENTATION_GUIDE_TH.md](UNIGO_PRESENTATION_GUIDE_TH.md) ซึ่งเป็นฉบับรวมหลัก

คู่มือนี้อธิบายจากโค้ดปัจจุบันว่าแต่ละหน้าผูกกับ JavaScript ไฟล์ใด ฟังก์ชันใดส่ง request ไป Backend, Backend route/controller/service ใดรับต่อ และส่งผลกลับอย่างไร เลขบรรทัดเป็นจุดเริ่มของฟังก์ชันหรือบล็อกสำคัญ ให้เปิดไฟล์แล้วดูต่อในฟังก์ชันเดียวกัน

> หมายเหตุ: หมายเลขบรรทัดอาจขยับเมื่อมีการแก้โค้ดภายหลัง

## อ่านหน้านี้ก่อน: อธิบายแบบคนเพิ่งเริ่มเขียนเว็บ

ให้นึกว่าระบบนี้เป็นร้านอาหาร:

- **HTML** คือหน้าร้านและปุ่มที่ลูกค้ามองเห็น
- **Frontend JavaScript** คือพนักงานรับออเดอร์ อ่านช่องที่กรอก แล้วส่งใบสั่งงาน
- **API** คือช่องทางส่งใบสั่งจาก browser ไป server
- **Route** คือพนักงานคัดแยกใบสั่งว่าเป็นงานประเภทไหน
- **Controller** คือคนรับใบสั่ง อ่านว่าขออะไร แล้วเลือกว่าให้ใครทำ
- **Service** คือคนทำงานตามกฎของระบบ เช่น ตรวจสิทธิ์หรือจัดการข้อมูล
- **MariaDB** คือสมุด/คลังที่เก็บข้อมูลถาวร
- **Response** คือใบแจ้งผลส่งกลับมาที่หน้าเว็บ

ดังนั้นตอนกดปุ่ม หน้าเว็บไม่ได้ไปเขียนฐานข้อมูลเอง ลำดับคือ **หน้าเว็บส่งคำขอ → server ตรวจและทำงาน → server ตอบผล → หน้าเว็บแสดงผล**

### แปลศัพท์ที่เจอบ่อย

- `function` คือชุดคำสั่งที่ตั้งชื่อไว้ เรียกใช้เมื่อถึงเวลา เช่น `login()` คือชุดคำสั่งเข้าสู่ระบบ
- `event listener` คือการบอกว่า “ถ้ามีคนกด/ส่งฟอร์ม ให้เรียกฟังก์ชันนี้” เช่น `form.addEventListener('submit', ...)`
- `request` คือคำขอที่ browser ส่งไปถาม/สั่ง server
- `response` คือคำตอบจาก server
- `GET` ใช้ขออ่านข้อมูล; `POST` มักใช้สร้าง; `PATCH` แก้บางส่วน; `PUT` ใช้บันทึก/แทนค่าตาม endpoint; `DELETE` ลบหรือสั่งนำออก
- `JSON` คือข้อมูลเป็นคู่ชื่อกับค่า เช่น `{ "identifier": "jan", "password": "..." }`
- `FormData` คือซองสำหรับส่งไฟล์พร้อมข้อมูลข้อความ เช่น รูปภาพพร้อม caption
- `session` คือหลักฐานที่ server เก็บว่าผู้ใช้นี้ล็อกอินแล้ว browser ส่ง cookie กลับมาทุกครั้ง
- `middleware` คือด่านตรวจที่ทำก่อนเข้า function ปลายทาง เช่น เช็กว่าล็อกอินไหม หรือเป็นเจ้าของข้อมูลไหม
- `await` หมายถึง “หยุดรอตรงนี้จนคำขอเสร็จ แล้วค่อยทำบรรทัดถัดไป”
- `return` คือส่งผลออกจากฟังก์ชัน; `throw` คือแจ้งว่าเกิดปัญหาและกระโดดไปส่วน `catch`

### ตัวอย่าง request และ response จริงแบบย่อ

เวลาล็อกอิน browser ส่งประมาณนี้ (ส่งผ่าน HTTPS/HTTP ไปยัง server ไม่ได้ส่งไป MariaDB โดยตรง):

```http
POST /api/v1/auth/login
Content-Type: application/json

{"identifier":"ชื่อผู้ใช้หรืออีเมล","password":"รหัสผ่าน","rememberMe":false}
```

server ตอบ JSON ประมาณนี้ และตั้ง session cookie แยกใน response header:

```json
{"success":true,"message":"เข้าสู่ระบบสำเร็จ","data":{"user":{"id":"123","username":"jan","email":"jan@example.com","role":"user"}}}
```

เวลาขอโพสต์ browser ส่ง `POST /api/v1/posts` แต่ body เป็น `FormData` แทน JSON:

```text
content = "ข้อความโพสต์"
images = ไฟล์ภาพที่เลือก (ส่งซ้ำได้หลายไฟล์)
```

เมื่อสำเร็จ API ส่ง `{ success: true, data: { post: ... } }` กลับมา หน้าเว็บเอา `post` ไปทำการ์ดแสดงผล

## เส้นทางที่ดูทีละบรรทัด: ล็อกอิน

อ้างอิง [หน้า login](../frontend/assets/js/auth/login.js), [auth service](../frontend/assets/js/auth-service.js), [auth route](../backend/src/routes/auth.routes.js), [auth controller](../backend/src/controllers/auth.controller.js) และ [auth service ฝั่ง server](../backend/src/services/auth.service.js)

1. `login.js` บรรทัด 6–13 หา form, ช่องชื่อ/อีเมล, ช่องรหัสผ่าน และปุ่มจาก HTML ด้วย `querySelector` นี่คือการเอาตัวแทนของช่องกรอกมาเก็บไว้ในตัวแปร
2. บรรทัด 58 ผูก event `submit` กับ form แปลว่าเมื่อผู้ใช้กดปุ่มเข้าสู่ระบบหรือ Enter ให้เริ่ม function ด้านใน
3. บรรทัด 59 `preventDefault()` หยุดการ reload หน้าแบบฟอร์ม HTML เก่า เพื่อให้ JavaScript เป็นคนส่งข้อมูลเอง
4. บรรทัด 60–61 อ่านค่า input: `identifier.value` และ `password.value`; บรรทัด 68–78 ถ้าช่องว่างให้แสดง error แล้ว `return` จบการทำงานตรงนั้น ไม่ส่ง request
5. บรรทัด 82–84 ปิดปุ่มชั่วคราวและเปลี่ยนข้อความเป็น “กำลังเข้าสู่ระบบ…” เพื่อกันกดซ้ำ
6. บรรทัด 87–91 เรียก `window.UniGoAuth.login(...)` พร้อม object 3 ค่า: `identifier`, `password`, `rememberMe`
7. `auth-service.js` ฟังก์ชัน `login` (เริ่มบรรทัด 393) เรียก `api.request('/api/v1/auth/login', ...)` โดยกำหนด method `POST` และ JSON body
8. `api-client.js:57` รับ path/options แล้วสร้าง `fetch`; เพราะ method เป็น POST จะเติม `X-UniGO-CSRF: 1`; cookie session ปัจจุบันถูกส่งตาม `credentials: 'same-origin'`
9. `app.js:88` ส่งคำขอ path `/api/v1/auth/...` ให้ `auth.routes.js`; route `POST /login` อยู่บรรทัด 24 แล้วเรียก `auth.controller.js:97 login`
10. Controller อ่าน `req.body.identifier`, `password`, `rememberMe`; ปฏิเสธถ้าชนิดข้อมูลไม่ถูกหรือมี field แปลก (ประมาณบรรทัด 99–122)
11. Controller เรียก `auth.service.js:71 loginUser(identifier,password)`; service ค้นบัญชีและตรวจ password hash ด้วย bcrypt (ดู `auth.service.js`); ผลคือได้ user หรือไม่พบ user
12. ถ้ารหัสผิด Controller ตอบ HTTP 401 และ JSON `success:false`; ถ้าถูก Controller สร้าง session ID ใหม่, ใส่ `userId`/`sessionVersion` ใน session แล้วบันทึก session ลง store (ส่วน regenerate/save ใน `auth.controller.js` ภายใน `login`)
13. Controller ตอบ JSON ข้อมูลผู้ใช้ที่ปลอดภัย เช่น id/username/email/role ไม่ส่ง password กลับ
14. `api-client.js` อ่าน JSON; ถ้า HTTP 401 จะ throw `ApiError`; ถ้าสำเร็จคืน payload ให้ `auth-service.login`
15. `auth-service.login` ยังเรียก `/api/v1/auth/me` และ `/api/v1/profiles/me` เพื่อยืนยันว่าคุกกี้ที่ browser ได้รับใช้กับบัญชีเดียวกันจริง (ป้องกันเอาข้อมูลเก่าหรือผิดบัญชีมาใช้)
16. `login.js` เมื่อได้ account แล้วล้างช่องรหัสผ่านและเรียก `getDestination(account)` บรรทัด 29; บัญชี admin ไป `admin.html`, คนยังไม่ทำ onboarding ไป `onboarding.html`, คนทั่วไปไปหน้า community
17. ถ้าขั้นไหน error จะเข้าบล็อก `catch` บรรทัด 97–112 แล้วแปลง 401/429/500 เป็นข้อความบนหน้า; `finally` บรรทัด 113–116 เปิดปุ่มกลับ

**สรุปสิ่งที่เดินทาง:** ช่องกรอก → `identifier/password/rememberMe` เป็น JSON → API → server ตรวจ user/password → server สร้าง session และส่ง cookie + JSON user กลับ → browser ตรวจ `/me` และ profile → เปลี่ยนหน้า

## เส้นทางที่ดูทีละบรรทัด: โหลดฟีดและโพสต์ข้อความ

อ้างอิง [posts.js](../frontend/assets/js/feed/posts.js), [social-api.js](../frontend/assets/js/social-api.js), [post route](../backend/src/routes/post.routes.js), [post controller](../backend/src/controllers/post.controller.js), [post service](../backend/src/services/post.service.js)

### ตอนเปิดหน้าและโหลดฟีด

1. `feed/posts.js:70 loadFeed(reset)` เริ่มโหลด; ถ้า `reset` จะล้างการ์ดเก่า ตั้ง cursor ว่าง และแสดง “กำลังโหลดโพสต์…”
2. บรรทัดประมาณ 95 เรียก `UniGoSocialApi.listPosts({ ...feedFilters, limit: 20, cursor: feedCursor })`
3. `social-api.js:95 listPosts` เปลี่ยน filter เป็น query string เช่น `/api/v1/posts?limit=20&cursor=...`
4. `post.routes.js:108` รับ `GET /`; `optionalAuth` แปลว่าอ่านได้โดยไม่ล็อกอิน แต่ถ้าล็อกอิน server จะรู้ผู้ชมเพื่อคำนวณสถานะ like/follow
5. `post.controller.js:203 getList` อ่าน query และ user ปัจจุบัน จากนั้นเรียก `post.service.js:527 getFeed`
6. Service อ่านโพสต์ที่มองเห็นได้จากฐานข้อมูลและประกอบข้อมูลที่ UI ต้องใช้ เช่น ผู้เขียน รูป จำนวน comment/like และ cursor หน้าถัดไป
7. Controller ส่ง JSON กลับ; `social-api.listPosts` ตรวจ/normalize รูปแบบ; `loadFeed` วน `result.posts` สร้างการ์ดด้วย `createPost(post)` แล้ว append ลง `#posts`
8. ถ้ายังมีหน้าถัดไป API ส่ง `nextCursor`/`hasMore`; ปุ่ม “โหลดโพสต์เพิ่มเติม” เรียก `loadFeed(false)` เพื่อขอหน้าถัดไปโดยไม่ล้างของเดิม

### ตอนกดส่งโพสต์ที่มีข้อความและรูป

1. HTML มีปุ่ม `#submit-post`; `feed/posts.js:234` ผูก click handler ให้ปุ่มนี้
2. Handler อ่าน textarea และไฟล์ที่เลือก ตรวจว่ามีข้อความหรือรูปอย่างน้อยหนึ่งอย่าง ถ้าไม่มีก็แสดง error แล้วไม่ส่ง
3. Handler เรียก `social-api.js:126 createPost({text, images})`
4. `createPost` สร้าง `new FormData()`; ใส่ข้อความใน key `content`; วนรูปแล้วใส่แต่ละไฟล์ใน key `images` (ดู `fileFromImage` บรรทัด 115 สำหรับแปลง preview data URL ให้เป็น File)
5. เรียก `api.request('/api/v1/posts', {method:'POST', body:form})`; API client เห็น FormData จึงไม่แปลงเป็น JSON และไม่ตั้ง Content-Type เอง
6. `post.routes.js:142–150` ทำด่านตามลำดับ: ต้อง login → ต้องผ่าน CSRF → จำกัดความถี่ → ตรวจ/รับไฟล์ด้วย `uploadPostImages` → เรียก `post.controller.create`
7. `post.controller.js:33 create` รับ body ที่แยกจาก FormData เป็น `req.body` และไฟล์เป็น `req.files`; validator ตรวจข้อความ/ไฟล์ก่อนทำต่อ
8. Controller เรียก `post.service.js:62 createPost(req.authUser.id, validation.data, files)` โดย user ID มาจาก session ที่ server ตรวจ ไม่ได้เชื่อ ID จากแบบฟอร์ม
9. Service บันทึกโพสต์และข้อมูล media ใน MariaDB และจัดเก็บไฟล์ผ่าน `post-image-storage.js`; ถ้าล้มเหลวมีขั้น cleanup เพื่อลบไฟล์ที่สร้างค้าง
10. Controller ตอบ status 201 พร้อม `{success:true, data:{post}}`; ฝั่ง API client คืน object ให้ `createPost`
11. หน้าเว็บปิด composer ล้าง draft แล้วเพิ่มโพสต์ใหม่/โหลด feed ใหม่; ถ้ามี error แสดงข้อความและเปิดให้ลองใหม่

**สรุปสิ่งที่เดินทาง:** textarea + ไฟล์ → FormData (`content`, `images`) → route ตรวจ login/CSRF/ไฟล์ → controller ตรวจข้อมูล → service บันทึกฐานข้อมูลและไฟล์ → response มี post → JavaScript สร้างการ์ดให้เห็น

## Portfolio อธิบายแบบลำดับงาน ไม่ข้ามขั้น

Portfolio เป็นตัวอย่างที่สำคัญ เพราะปุ่มบันทึกหนึ่งครั้งไม่ได้แปลว่ามี HTTP request เดียว

1. ใน `Portfolio.html` โหลด `portfolio-upload.js` และ `portfolio-storage.js`
2. `portfolio-upload.js:423` รับ submit, อ่านชื่อ/สรุป/มหาวิทยาลัย/คณะ/รูป; ตรวจว่าชื่อมีค่าและมีรูปอย่างน้อย 1 รูป; ปิดฟอร์มระหว่างส่งเพื่อกันกดซ้ำ
3. สร้าง object `portfolio` เช่น `{caption, summary, visibility, universityId, facultyId, coverFile, images}` แล้วเรียก `UniGoPortfolio.save(portfolio)` (ตัว export มาจาก `portfolio-storage.js`)
4. `portfolio-storage.js:208 save` ตรวจว่ามี user ที่ยืนยันแล้ว และเตรียม JSON body สำหรับข้อมูลหลัก `{title, summary, visibility, universityId, facultyId}`
5. ส่ง `GET /api/v1/portfolios/me` ก่อน ถ้าได้ข้อมูลแปลว่ามีพอร์ตแล้ว; ถ้า 404 จะ `POST /api/v1/portfolios` เพื่อสร้าง; ถ้าข้อมูลเปลี่ยนจะ `PATCH /api/v1/portfolios/me`
6. โหลด items เก่าด้วย `GET /api/v1/portfolios/me/items` เพื่อจับคู่รูปเดิมกับรูปใหม่ ไม่สร้างรายการซ้ำ
7. รูปหน้าปกส่งแยกด้วย `PUT /api/v1/portfolios/me/cover` และ FormData key `image`
8. รูปผลงานหนึ่งรูปผูกกับ item หนึ่งชิ้น: สร้าง item ด้วย JSON `POST /api/v1/portfolios/me/items` (เช่น `{itemType:'project', title, description:null}`) แล้วอัปโหลดไฟล์ด้วย `PUT /api/v1/portfolios/me/items/:id/image` เป็น FormData
9. ถ้าแก้ชื่อ item ใช้ PATCH; ถ้านำ item ออกใช้ DELETE; ลำดับรูป/รายการส่งเป็น JSON `{itemIds:["id1","id2"]}` ไป `PUT /api/v1/portfolios/me/items/order`
10. Backend route อยู่ `portfolio.routes.js:51–69`; ทุก write ตรวจ session+CSRF+rate limit; upload route ยังผ่าน `uploadPortfolioImage`
11. `portfolio.controller.js` รับ request และเรียก `portfolio.service.js`; service ตรวจเจ้าของ, ใช้ transaction/lock และจัดการฐานข้อมูลกับไฟล์
12. เมื่อครบทุก request `save` โหลด portfolio/items ใหม่อีกครั้งเพื่อยืนยัน; ส่ง object ล่าสุดกลับให้ UI ปิดฟอร์มและ render การ์ดใหม่

หากขั้นที่ 8 ล้มเหลว ขั้น 5–7 อาจสำเร็จไปแล้ว จึงเห็นได้ว่าระบบเก็บรายการขั้นที่สำเร็จไว้ใน `requestStep` เพื่อบอกว่าเกิดปัญหาตรงไหนและลดโอกาสสร้างซ้ำเมื่อ retry

## Chat อธิบายแยก “ขอข้อมูล” กับ “ส่งทันที”

- เปิดหน้า/โหลดรายชื่อห้อง/โหลดประวัติ ใช้ HTTP เหมือนฟีเจอร์อื่น: `chat-backend-api.js:101 fetchRoomList` เรียก `GET /api/v1/chat/rooms`; `:155 getMessagesPage` เรียก `GET /api/v1/chat/rooms/:id/messages?page=...&limit=...`
- การส่งข้อความไม่ใช้ REST request ทีละครั้ง แต่ส่ง event ไป Socket ที่เปิดค้างไว้ เพื่อให้คุยโต้ตอบได้ทันที: `chat-backend-api.js:289 sendMessage`
- ข้อมูลที่ส่งเป็น object `{roomId, content}` และ callback ที่แนบไปคือช่องให้ server ตอบรับ/ปฏิเสธ
- `chat.socket.js:205` รับ event; เช็ก session, รูปแบบ room/message, ความยาวไม่เกินที่กำหนด และเช็กว่า user เป็นสมาชิกห้อง
- ถ้าผ่าน `chatModel.createMessage(id, userId, content)` บันทึกใน MariaDB ก่อน จากนั้นส่ง ack `{success:true,data:message}` กลับคนส่ง และ broadcast `chat:message` ให้สมาชิกห้องอื่น
- ดังนั้น “ack สำเร็จ” หมายถึง server ยืนยันว่าบันทึกแล้ว ส่วน event `chat:message` คือการแจ้งข้อความใหม่ให้จอของสมาชิกอัปเดต

## วิธีอ่านโค้ดให้รู้ว่า “ส่งอะไร” แบบไม่เดา

1. หา event handler เช่น `addEventListener('click'...)` หรือ `addEventListener('submit'...)` — นี่คือจุดที่เริ่มทำงานเมื่อผู้ใช้ทำอะไร
2. ดูบรรทัดที่เรียก API เช่น `api.request('/api/v1/...', {method, json/body})` — path คือปลายทาง, method คือชนิดงาน, `json` หรือ `body` คือข้อมูลที่ส่ง
3. ถ้า `json: {...}` ให้เขียนคู่ key/value ออกมาได้เลย; ถ้า `body: form` ให้ค้นก่อนหน้าว่า `form.append('ชื่อช่อง', ค่า)` อะไรบ้าง
4. ค้น path เดียวกันใน `backend/src/app.js` เพื่อรู้ว่า router ถูกติดตั้งตรงไหน แล้วค้น suffix ในไฟล์ `routes/*.routes.js`
5. ตามชื่อ controller จาก route แล้วดูฟังก์ชันเดียวกันว่าหยิบข้อมูลจาก `req.body`, `req.params`, `req.query`, `req.authUser` หรือ `req.files`
6. ดูบรรทัดที่เรียก service เพื่อรู้ว่ากฎการทำงานอยู่ไหน; ดู service ต่อเพื่อรู้ว่าเขียนตารางอะไรหรือบันทึกไฟล์ตรงไหน
7. กลับมาที่ frontend ดูหลัง `await` ว่าตรวจ `payload.data...` อย่างไร และวาด UI หรือแสดง error อย่างไร

## 1. ลำดับการทำงานกลางของทั้งระบบ

### 1.1 เปิดหน้าเว็บและโหลดสคริปต์

- `backend/src/app.js:57` ให้ Express เสิร์ฟไฟล์เว็บจาก `/frontend` เช่น `http://localhost:3000/frontend/index.html`
- `frontend/index.html` โหลดสคริปต์ตามลำดับที่ประกาศใน HTML ตัวอย่างเช่น `user-preferences.js`, `profile-store.js`, `api-client.js`, `auth-service.js`, `login.js` (ดูรายการ script tag ในไฟล์หน้านั้น)
- สคริปต์ที่ใช้ `defer` จะดาวน์โหลดระหว่าง parse HTML แต่รันตามลำดับหลัง HTML ถูก parse แล้ว ลำดับสำคัญเพราะ `auth-service.js` ต้องพบ `UniGoApi` ก่อน
- JavaScript ของหน้าเลือก element ด้วย `document.querySelector(...)` แล้วผูก event เช่น submit/click/change เมื่อผู้ใช้ทำรายการจึงเรียก service/API

### 1.2 ตัวกลางส่ง HTTP

ไฟล์ [`api-client.js`](../frontend/assets/js/api-client.js):

- `validatePath(path)` บรรทัด 32 ตรวจว่า path เป็น same-origin และขึ้นต้น `/api/v1` เพื่อไม่ให้ส่ง API ไปโดเมนอื่น
- `isFormData(value)` บรรทัด 45 แยกกรณีอัปโหลดไฟล์ออกจาก JSON
- `isPlainObject(value)` บรรทัด 50 ตรวจ object ที่ควร serialize เป็น JSON
- `request(path, options)` บรรทัด 57 เป็นตัวส่ง request กลาง: ตั้ง `Accept`, `credentials: 'same-origin'`, `cache: 'no-store'`; method ที่แก้ข้อมูลจะเติม `X-UniGO-CSRF: 1`; ถ้าเป็น JSON จะ `JSON.stringify`; ถ้าเป็น FormData จะไม่กำหนด Content-Type เองเพื่อให้ browser เติม boundary
- หลัง `fetch(...)` ตัวเดียวกันอ่าน response เป็น JSON ถ้า status ไม่ผ่านหรือ `success:false` จะโยน `ApiError` พร้อม status/payload ให้หน้าฟีเจอร์แสดง

เส้นทางของข้อมูลแบบปกติ:

```text
HTML element → event handler ใน feature JS → UniGoApi.request
→ Express middleware/session → route → controller → service → MariaDB
← JSON response ← controller ← service result ← query result
← feature JS render/เปลี่ยนสถานะหน้า
```

### 1.3 ฝั่ง Backend ต่อฐานข้อมูลและ session

- [`app.js`](../backend/src/app.js) บรรทัด 57–67 เสิร์ฟหน้าเว็บและ parse JSON/urlencoded request
- บรรทัด 82 ติดตั้ง `sessionMiddleware` ก่อน API ที่ต้องใช้บัญชี และบรรทัด 88–109 ผูก URL กลุ่ม `/api/v1/...` กับ routers
- [`config/session.js`](../backend/src/config/session.js) สร้าง Express session ที่เก็บใน MariaDB table `sessions`; cookie เป็น HttpOnly และ session middleware อ่าน cookie เพื่อกำหนด `req.session`
- [`config/database.js`](../backend/src/config/database.js) สร้าง mysql2 connection pool จาก environment และกำหนด connection timezone เป็น UTC
- `require-auth.js` ตรวจว่ามี session ที่ยังใช้ได้และแนบบัญชีปัจจุบันใน request; `require-admin.js` ตรวจสิทธิ์ admin ฝั่ง server
- [`middleware/post-csrf.js`](../backend/src/middleware/post-csrf.js) ตรวจ header `X-UniGO-CSRF: 1` และ Origin ของคำขอที่เปลี่ยนข้อมูล

ชั้นต่าง ๆ แบ่งงานดังนี้: **Route** จับ URL/เรียง middleware → **Controller** อ่าน params/body และกำหนด HTTP response → **Service** ใช้กฎธุรกิจและ transaction → **Model/query** อ่านหรือเขียนฐานข้อมูล

## 2. สมัครสมาชิกและเข้าสู่ระบบ

### ไฟล์หน้าเว็บ

- `frontend/index.html` โหลด `assets/js/auth/login.js`
- `frontend/register.html` โหลด `assets/js/auth/register.js`
- `frontend/assets/js/auth/login.js:15` มีฟังก์ชัน UI สำหรับแสดง error/status และ `getDestination(account)` บรรทัด 29 เลือกหน้าปลายทางหลังล็อกอิน
- event submit ของฟอร์มล็อกอินอยู่บรรทัด 58 เรียก `UniGoAuth.login(...)` (หรือ service ที่ประกาศใน auth service) แล้วเปลี่ยนหน้าเมื่อสำเร็จ
- `frontend/assets/js/auth/register.js:127` ตรวจ field, บรรทัด 142 จัดการ input และ `handleRegisterSubmit(event)` บรรทัด 165 ตรวจฟอร์ม/ส่งข้อมูล
- [`auth-service.js`](../frontend/assets/js/auth-service.js) `login(...)` บรรทัด 393, `register(fields)` บรรทัด 441, `getCurrentUser()` บรรทัด 130, `getProfileForUser(user)` บรรทัด 164, `logout()` บรรทัด 474

### สมัครสมาชิก: request ไปจนถึงฐานข้อมูล

1. `register.js` อ่านค่าจากฟอร์มและตรวจความครบถ้วน/เงื่อนไขเบื้องต้นใน browser
2. `auth-service.js:441` สร้างข้อมูลสมัครและเรียก `POST /api/v1/auth/register` ผ่าน `UniGoApi.request`
3. `app.js:88` ส่ง `/api/v1/auth` เข้า router; [`auth.routes.js`](../backend/src/routes/auth.routes.js) บรรทัด 23 ผูก `POST /register` กับ controller `register`
4. [`auth.controller.js`](../backend/src/controllers/auth.controller.js) ฟังก์ชัน `register(req,res)` บรรทัด 32 อ่าน body เรียก service และแปลงผล/ข้อผิดพลาดเป็น HTTP response
5. [`auth.service.js`](../backend/src/services/auth.service.js) `registerUser(data)` บรรทัด 15 ทำกฎการสมัครและบันทึกบัญชีใน DB; password ถูกจัดการฝั่ง backend ไม่ส่ง hash กลับ
6. response กลับเป็น JSON แล้ว `api-client.js` คืน payload ให้หน้าเว็บแสดงผลหรือพาไปขั้นถัดไป

### เข้าสู่ระบบและยืนยัน session

1. `login.js` event submit บรรทัด 58 เรียก `auth-service.js:393 login({identifier,password,rememberMe})`
2. `auth-service.js` ส่ง `POST /api/v1/auth/login` พร้อม JSON
3. `auth.routes.js:24` ส่งต่อไป `auth.controller.js:97 login`; controller เรียก `auth.service.js:71 loginUser`
4. ถ้าถูกต้อง controller สร้าง session ผ่าน `req.session`; `config/session.js` เก็บ session ฝั่ง server แล้ว browser เก็บ cookie `unigo.sid`
5. Frontend ไม่ถือข้อมูล login response เป็นหลักฐานเพียงอย่างเดียว: `auth-service.js:393` เรียก `/api/v1/auth/me` ผ่าน `getCurrentUser()` แล้วตรวจว่า ID ตรงกับผล login จากนั้นโหลด `/api/v1/profiles/me`
6. `auth.routes.js:26` กำหนด `GET /me` ต้องผ่าน `requireAuth`; `auth.controller.js:253 me` คืนข้อมูลผู้ใช้ที่ยืนยันแล้ว
7. ผลโปรไฟล์ถูกเก็บใน state/cache ฝั่งหน้าเว็บผ่าน `cacheVerifiedProfile(...)` บรรทัด 80 และประกาศ event `unigo-account-state-change` เพื่อให้ navigation/ส่วนอื่นอัปเดต

## 3. โปรไฟล์และ onboarding

### ไฟล์และฟังก์ชัน Frontend

- หน้า `frontend/onboarding.html` โหลด `assets/js/auth/onboarding.js`; หน้า `frontend/profile.html` โหลด `assets/js/profile/profile.js` และ `assets/js/profile/edit-profile.js`
- [`auth-service.js`](../frontend/assets/js/auth-service.js): `getMyProfile()` บรรทัด 190, `updateMyProfile(fields)` บรรทัด 197, `completeOnboarding(fields)` บรรทัด 250, `uploadAvatar(file)` บรรทัด 264, `deleteAvatar()` บรรทัด 281, `uploadProfileCover(file)` บรรทัด 291, `deleteProfileCover()` บรรทัด 305, `getPublicProfile(userId)` บรรทัด 313
- `auth/onboarding.js`: `handleConfirmSubmit(event)` บรรทัด 618 คือการยืนยันขั้นสุดท้าย; `handleEducationSubmit` บรรทัด 703, `handleIntroSubmit` บรรทัด 711, `initializeOnboarding` บรรทัด 752 จัดเตรียมหน้าและ state; รูปโปรไฟล์เปลี่ยนที่ `handleProfilePhotoChange` บรรทัด 553
- `profile/profile.js` เป็นตัวโหลด/แสดงโปรไฟล์ โพสต์ รายการติดตาม และส่วน portfolio; การ submit แก้โปรไฟล์อยู่ใกล้บรรทัด 930 (ดู handler `editForm`)

### เส้นทางอ่าน/แก้โปรไฟล์

1. ตอนเริ่มหน้า `auth-service.getCurrentAccount()` โหลด session จาก `/api/v1/auth/me` และโปรไฟล์จาก `/api/v1/profiles/me`
2. อ่านโปรไฟล์: `profile.routes.js:30` → `profile.controller.js:33 getMe` → `profile.service.js:24 getMyProfile` → MariaDB
3. แก้โปรไฟล์: `auth-service.js:197 updateMyProfile` ส่ง `PATCH /api/v1/profiles/me` เป็น JSON
4. `profile.routes.js:32` บังคับ `requireAuth` และ CSRF → `profile.controller.js:68 updateMe` → `profile.service.js:71 updateMyProfile`
5. Backend ส่ง profile ล่าสุดกลับ; frontend ปรับ state และ dispatch event เพื่อให้ avatar, navigation และหน้า profile สอดคล้องกัน

Onboarding ใช้ `PUT /api/v1/profiles/me/onboarding` (route `profile.routes.js:35–41`) → `profile.controller.js:157 onboarding` → `profile.service.js:131 completeOnboarding`

### รูป avatar/cover

`auth-service.js` สร้าง `FormData` ใส่ไฟล์ แล้วส่งไป `POST /api/v1/profiles/me/avatar` หรือ `POST /api/v1/profiles/me/cover`; route ตรวจ login+CSRF และ upload middleware ก่อน controller บันทึกไฟล์ผ่าน `avatar.service.js` หรือ `profile-cover.service.js` จากนั้น URL ที่ส่งกลับใช้แสดงภาพผ่าน static `/uploads/...` การลบใช้ `DELETE` route คู่กัน

## 4. Social Feed: โหลด/สร้าง/แก้โพสต์, like, comment, follow, report

### ไฟล์หลัก

- หน้า `frontend/Social Community.html` โหลด `feed/posts.js`, `feed/feed-actions.js`, `feed/post-detail.js`, `feed/post-share.js`, `feed/post-report.js`, `feed/post-manage.js` พร้อม `social-api.js`
- หน้า `frontend/Search.html` ใช้ชุด feed เดียวกัน และ `search/search-page.js`
- [`social-api.js`](../frontend/assets/js/social-api.js): `listPosts` บรรทัด 95, `getPost` 109, `createPost` 126, `updatePost` 142, `savePost` 205, `removePost` 210, `setLike` 215, `listComments` 221, `createComment` 235, `updateComment` 241, `removeComment` 247, `searchUsers` 252, `searchHashtags` 260, `setFollow` 274, `reportPost` 293, `listMyReports` 301
- [`feed/posts.js`](../frontend/assets/js/feed/posts.js): `loadFeed(reset)` บรรทัด 70 โหลด/ต่อหน้า; `openComposer()` บรรทัด 136 และ `closeComposer()` 145; `renderAttachments()` 176; การเลือกไฟล์เริ่มแถว 200; submit โพสต์ handler บรรทัด 234

### โหลด feed

1. หน้าเริ่มต้นเรียก `loadFeed(true)`; ฟังก์ชันนี้ประกอบ filter/cursor แล้วเรียก `UniGoSocialApi.listPosts(...)`
2. `social-api.js:95` สร้าง query string และเรียก `GET /api/v1/posts`
3. `app.js:135` mount router; `post.routes.js:108–113` ตั้ง GET `/` พร้อม `optionalAuth`
4. `post.controller.js:203 getList` อ่าน query/viewer แล้วเรียก `post.service.js:527 getFeed`
5. service query โพสต์ที่มองเห็นได้ พร้อมข้อมูลผู้เขียน สื่อ ยอด like/comment และสถานะผู้ชม แล้ว controller ตอบ `data.posts` และข้อมูล pagination
6. `loadFeed` วาด cards ลง `#posts`; ปุ่มโหลดเพิ่มเรียก `loadFeed(false)` ที่ `feed/posts.js:122`

### สร้างโพสต์พร้อมรูป

1. `feed/posts.js:234` ตรวจว่ามีข้อความหรือรูป เลือกข้อมูลใน `selectedImages`
2. `social-api.js:126 createPost` สร้าง `FormData` ใส่เนื้อหาและ media; `fileFromImage` บรรทัด 115 แปลงภาพจาก URL/blob หากจำเป็น
3. ส่ง `POST /api/v1/posts`; `post.routes.js:142–150` เรียง middleware `requireAuth` → `requirePostCsrf` → rate limit → `uploadPostImages` → controller `create`
4. `post.controller.js:33 create` รับ `req.body` และ `req.files`; `post.service.js:62 createPost` ตรวจ/บันทึกโพสต์และสื่อ จัดการไฟล์ใน `post-image-storage.js`
5. response มี post ที่สร้าง; frontend แทรก/โหลด feed ใหม่แล้วปิด composer และล้าง draft

### Like, comment, follow, report และลบ/แก้ไข

- Like: `social-api.js:215 setLike` → `PUT` หรือ `DELETE /api/v1/posts/:id/like` → `post.routes.js:186/195` → `post.controller.js:467 changeLike` → `post.service.js:956 setPostLike`
- Comment: `social-api.js:235/241/247` → `POST /api/v1/posts/:id/comments` หรือ `PATCH/DELETE /api/v1/comments/:commentId` → `comment.routes.js` → `comment.controller.js` → `comment.service.js:196/250/294`
- Follow: `social-api.js:274 setFollow` → `PUT/DELETE /api/v1/users/:id/follow` → `follow.controller.js:37 mutate` → `follow.service.js:100/110`
- Report post: `social-api.js:293 reportPost` → `POST /api/v1/posts/:id/reports` → `report.controller.js:13` → `report.service.js:14`
- แก้/ลบโพสต์: `social-api.js:142/210` → `PATCH/DELETE /api/v1/posts/:id` → `post.controller.js:244/312` → `post.service.js:1070/1161`

ทุก mutation ตรวจ session+CSRF ที่ route; service ตรวจเจ้าของและสถานะ record ก่อนเขียนฐานข้อมูล

## 5. Search, hashtags, recommendations และ community discovery

- UI ค้นหาทั่วเว็บอยู่ `global-search.js`; trending tags เรียก `GET /api/v1/hashtags/trending`
- `social-api.js:252 searchUsers` เรียก `/api/v1/users/search`; `user.routes.js` ส่งเข้า `user-search.controller.js:9` → `user-search.service.js:8`
- `social-api.js:260 searchHashtags` และ `:268 getHashtag` เรียก `/api/v1/hashtags` และ `/api/v1/hashtags/:name`; controller คือ `hashtag.controller.js:15/43/74` และ service คือ `hashtag.service.js:8/41/61`
- `community-recommendations.js` ใช้ recommendation endpoint; `user.routes.js` มี `GET /recommendations` ซึ่งต้องล็อกอิน → `user-search.controller.js:22` → `user-recommendation.service.js:7`
- `following.js` และ `social-api.js:280/286` อ่าน follow summary/list; backend `follow.controller.js:90/141` → `follow.service.js:120/205`

## 6. Portfolio

### Frontend functions

- หน้า `frontend/Portfolio.html` โหลด `portfolio/portfolio-upload.js`, `portfolio-feed.js`, `portfolio-card.js`, `portfolio-viewer.js`, `portfolio-manage.js` และ `portfolio-storage.js`
- [`portfolio-upload.js`](../frontend/assets/js/portfolio/portfolio-upload.js): ตรวจไฟล์ `isValidImage` บรรทัด 149, เพิ่มไฟล์ `addPortfolioImages` 220, เตรียมแก้ไข `editPortfolio` 289, event เปิดฟอร์มบรรทัด 392, submit บรรทัด 423
- [`portfolio-storage.js`](../frontend/assets/js/portfolio-storage.js): `getMineRecord` 64, `getMyItems` 69, `getMine` 74, `getPublic` 89, `listPublic` 103, `requestStep` 155, `sendImage` 201, `save(card)` 208, `remove` 325, `restore` 327, CRUD item เริ่ม 329, reorder 337
- `portfolio-feed.js` อ่าน ranking และโหลด/กรองรายการ; `portfolio-card.js` สร้าง card; `portfolio-viewer.js` เปิดรายละเอียด/เลื่อนรูป; `portfolio-likes.js` และ `portfolio-engagement.js` จัดการการมีส่วนร่วม

### บันทึก Portfolio ทำหลาย request ตามลำดับ

1. `portfolio-upload.js:423` รับ submit, ตรวจ title/university/faculty/files และสร้าง object card
2. `portfolio-storage.js:208 save` เริ่ม transaction-like workflow ฝั่ง browser: โหลด Portfolio เดิม, สร้างหรือ PATCH ข้อมูลหลัก, โหลด items เดิม
3. ถ้ามี cover จะส่งไฟล์ไป `PUT /api/v1/portfolios/me/cover`; ถ้าถอด cover ส่ง DELETE
4. วน items: เพิ่ม item ด้วย `POST /api/v1/portfolios/me/items`; เปลี่ยนชื่อด้วย PATCH; ส่งภาพด้วย `sendImage` (`PUT /api/v1/portfolios/me/items/:itemId/image`); ลบ item ที่เอาออก
5. ส่งลำดับด้วย `PUT /api/v1/portfolios/me/items/order`
6. โหลด portfolio/items กลับเพื่อตรวจยืนยัน แล้ว emit event ให้ feed render ใหม่; ถ้าขั้นใดล้มเหลว `requestStep` จะแนบชื่อ operation/path ใน error เพื่อแจ้งจุดที่ขัดข้อง

### Backend Portfolio

- [`portfolio.routes.js`](../backend/src/routes/portfolio.routes.js) บรรทัด 47–49 รวม middleware สำหรับ main/item/image writes; บรรทัด 51–69 ประกาศ endpoints
- [`portfolio.controller.js`](../backend/src/controllers/portfolio.controller.js): `call` 70 เป็นตัวช่วยเรียก service/จัด response; `getMine` 81, `listPublic` 86, `create` 124, `update` 132, `remove` 140, `restore` 145; CRUD items 150–194; images/cover 197–224
- [`portfolio.service.js`](../backend/src/services/portfolio.service.js): อ่านของฉัน 245, อ่าน public 267/292, create/update/delete/restore portfolio 373/409/438/450, item operations 465–607, cover/item images 624–707, authorize image read 726
- Service ใช้ transaction และ lock แถวเจ้าของ (`withTransaction` 136, `lockUser` 154, `lockOwnedPortfolio` 167) เพื่อให้ตรวจ ownership และบันทึกการเปลี่ยนแปลงเป็นชุด

## 7. University Explorer

- หน้า `frontend/university.html` โหลด `university/university-live.js` และ `university-api.js`
- [`university-api.js`](../frontend/assets/js/university-api.js): `list(options)` 47, `get(id)` 61, `programs(id, options)` 68, `loadCatalog()` 114; ฟังก์ชัน normalize แถวมหาวิทยาลัย/คณะอยู่ 82/94
- [`university-live.js`](../frontend/assets/js/university/university-live.js): อ่าน route จาก URL `readRoute` 63; โหลดมหาวิทยาลัย `renderUniversityList` 245; catalog `loadCatalog` 271; กลุ่ม/คณะ `renderGroup` 338; รายละเอียดมหาวิทยาลัย 401; รายละเอียดคณะ 444; สาขา 486; `renderCurrent` 514 เลือกสิ่งที่ต้องวาด
- Backend: `university.routes.js:16/19/22` → `university.controller.js:30 listUniversities`, `:101 getUniversityDetail`, `:136 getUniversityPrograms` → `university.model.js` query MariaDB
- ผลที่รับกลับถูก normalize ก่อน UI สร้าง DOM card/detail; search/filter/page เปลี่ยน state และ render ใหม่ ไม่ได้ทำ query ฐานข้อมูลโดยตรงจาก browser

## 8. Exam Library

- หน้า `frontend/Exam Library.html` โหลด `exam/exam-live.js`, `exam-service.js`
- [`exam-service.js`](../frontend/assets/js/exam-service.js): `queryPath` 17 สร้าง query string, `listExams` 46 เรียกรายการ, `getExam` 59 เรียกรายละเอียด
- [`exam-live.js`](../frontend/assets/js/exam/exam-live.js): route state `readRoute` 42 / `writeRoute` 55; เปิดรายละเอียด `openDetail` 185; render รายการ 217; โหลดข้อมูล `load` 264; event ค้นหา/pagination บรรทัด 330–333
- Backend `exam.routes.js:16/19` → `exam.controller.js:22 listExams` หรือ `:81 getExamDetail` → `exam.model.js`
- หน้ารับรายการ/รายละเอียดเป็น JSON; countdown และการกรอง/วาดหน้าเป็นงาน JavaScript ใน browser

## 9. Live Chat: REST + Socket.IO

### REST สำหรับห้องและประวัติ

- หน้า `frontend/Live Chat.html` โหลด `chat/chat-service.js`, `chat/chat-backend-api.js`, `chat/chat-list.js`, `chat/chat-messages.js`, `chat/chat-add.js`
- [`chat-backend-api.js`](../frontend/assets/js/chat/chat-backend-api.js): `verifiedAccount` 37 ตรวจ account; `fetchRoomList` 101 เรียก `GET /api/v1/chat/rooms`; `getMessagesPage` 155 เรียก `GET /api/v1/chat/rooms/:id/messages`; `createSocket` 197; `subscribeToChat` 225; `sendMessage` 289; สร้าง direct/group room อยู่ช่วง 330 เป็นต้นไป
- `chat.routes.js:18` ใช้ `router.use(requireAuth)` กับ routes ทั้งชุด; `:21` list rooms; `:24` create room พร้อม CSRF; `:27` โหลด message page
- `chat.controller.js:47 listRooms`, `:77 createOrGetRoom`, `:183 listRoomMessages` ตรวจ input/membership และเรียก `chat.model.js`

### ส่งข้อความแบบ real-time

1. `chat-backend-api.js:197 createSocket` สร้าง Socket.IO client โดยเปิด credentials ให้ส่ง cookie session
2. เมื่อ connect แล้ว `subscribeToChat` เรียก `emitJoin` บรรทัด 135 ส่ง `chat:join` พร้อม room ID และ callback acknowledgement
3. Backend [`chat.socket.js`](../backend/src/sockets/chat.socket.js) `registerChatSocket(io)` บรรทัด 106 ตั้ง listener; `chat:join` บรรทัด 163 ตรวจ session และ membership ก่อนให้ socket join channel
4. `sendMessage` บรรทัด 289 ส่ง `chat:send` พร้อม `{roomId, content}` และรอ ack
5. Backend listener `chat:send` บรรทัด 205 ตรวจ payload/สิทธิ์ บันทึกก่อนตอบ success acknowledgement
6. Backend ส่ง `chat:message`; Frontend listener ที่ `chat-backend-api.js` ภายใน `subscribeToChat` รับและส่งต่อ callback ให้ `chat-messages.js` เพิ่มข้อความลง UI
7. ถ้าห้องหรือ session ใช้ไม่ได้ จะได้ `chat:error`/ack error และ UI แสดงข้อผิดพลาด

## 10. Settings, security และ Admin

### Settings และความปลอดภัยบัญชี

- [`settings.js`](../frontend/assets/js/settings.js): `saveUsername` 133, `savePassword` 176, เปิด dialog `openSettings` 243, ปุ่มบันทึกทั่วไป 279; เปลี่ยนชื่อ/รหัสผ่านส่งผ่าน `account-service.js` และ `auth-service.js`
- `auth-service.js:212 changeUsername`, `:239 changePassword`; routes `auth.routes.js:51/52` ตรวจ auth+CSRF+rate limit → `auth.controller.js:185/219` → `auth.service.js:138/161`
- `account-security.service.js` มี `requestEmail` 39, `confirmEmail` 62, `deactivate` 87; routes `auth.routes.js:86–89` ต่อ API สถานะอีเมล/เปลี่ยนอีเมล/ปิดบัญชี

### Admin dashboard

- หน้า `frontend/admin.html` ใช้ `assets/js/admin/admin.js`
- [`admin.js`](../frontend/assets/js/admin/admin.js): `api(path, options)` 236 เป็น HTTP helper ของหน้า admin; `navigate` 351 เปลี่ยนหน้าภายใน dashboard; `loadDashboard` 376; `loadUsers` 434; `loadReports` 532; `loadAudit` 628; `submitAction` 746; `wireEvents` 781 ผูก event
- Helper `api` ส่ง same-origin cookie, JSON body และ CSRF สำหรับ mutation; แปลง response/error ก่อน render
- `admin.routes.js` มี dashboard, reports, post moderation, user management และ audit log; `admin.controller.js` รับ request → `admin.service.js` ตรวจ transaction/role, ทำงาน และบันทึก audit log
- สิทธิ์ admin ตรวจใน backend (`require-admin.js`) ไม่ได้อาศัยค่าที่ browser ส่ง

## 11. ตารางเส้นทาง API หลัก

| ความสามารถ | Frontend caller | HTTP endpoint | Backend route/controller/service |
|---|---|---|---|
| สมัคร/ล็อกอิน | `auth-service.js:441/393` | `POST /api/v1/auth/register`, `/login` | `auth.routes.js` → `auth.controller.js` → `auth.service.js` |
| session ปัจจุบัน | `auth-service.js:130` | `GET /api/v1/auth/me` | `auth.routes.js:26` → `auth.controller.js:253` |
| โปรไฟล์ของฉัน | `auth-service.js:190/197` | `GET/PATCH /api/v1/profiles/me` | `profile.routes.js:30/32` → profile controller/service |
| onboarding | `auth-service.js:250` | `PUT /api/v1/profiles/me/onboarding` | `profile.routes.js:35` → `profile.controller.js:157` |
| feed | `social-api.js:95` | `GET /api/v1/posts` | `post.routes.js:108` → `post.controller.js:203` → `post.service.js:527` |
| สร้างโพสต์ | `social-api.js:126` | `POST /api/v1/posts` | `post.routes.js:142` → `post.controller.js:33` → `post.service.js:62` |
| portfolio | `portfolio-storage.js:208` | `/api/v1/portfolios...` | `portfolio.routes.js:51–69` → controller/service |
| มหาวิทยาลัย | `university-api.js:47` | `GET /api/v1/universities` | `university.routes.js:16` → controller/model |
| ข้อสอบ | `exam-service.js:46` | `GET /api/v1/exams` | `exam.routes.js:16` → controller/model |
| ห้องแชต | `chat-backend-api.js:101` | `GET /api/v1/chat/rooms` | `chat.routes.js:18/21` → `chat.controller.js:47` |
| ข้อความแชตสด | `chat-backend-api.js:289` | Socket event `chat:send` | `chat.socket.js:205` → model/persistence → event `chat:message` |
| Admin | `admin/admin.js:236` | `/api/v1/admin/...` | `admin.routes.js` → `admin.controller.js` → `admin.service.js` |

## 12. วิธีตามฟังก์ชันหนึ่งด้วยตัวเอง

ตัวอย่างจะตาม “กดส่งโพสต์” ให้เปิดตามลำดับ:

1. [`Social Community.html`](../frontend/Social%20Community.html) หา script `feed/posts.js` และปุ่ม `#submit-post`
2. [`feed/posts.js`](../frontend/assets/js/feed/posts.js) บรรทัด 234 ดู click handler และข้อมูลก่อนส่ง
3. [`social-api.js`](../frontend/assets/js/social-api.js) บรรทัด 126 ดูการสร้าง FormData/endpoint
4. [`api-client.js`](../frontend/assets/js/api-client.js) บรรทัด 57 ดูวิธี fetch, cookie, CSRF และ parse response
5. [`app.js`](../backend/src/app.js) บรรทัด 135 ดู mount `/api/v1/posts`
6. [`post.routes.js`](../backend/src/routes/post.routes.js) บรรทัด 142–150 ดู middleware และ controller
7. [`post.controller.js`](../backend/src/controllers/post.controller.js) บรรทัด 33 ดู request/response
8. [`post.service.js`](../backend/src/services/post.service.js) บรรทัด 62 ดูกฎบันทึกและ transaction
9. `post-image-storage.js` ดูการเตรียม/เก็บรูป
10. กลับไปดู response ที่ `social-api.js` คืนให้ `posts.js` แล้วตามว่าหน้าเพิ่ม card หรือโหลด feed ใหม่

ใช้รูปแบบเดียวกันกับฟีเจอร์อื่น: หา event handler ในหน้า → API helper → route → controller → service/model → response handler

## 13. ไฟล์ฟังก์ชันประกอบที่ทำให้หน้าต่าง ๆ ทำงานร่วมกัน

กลุ่มนี้ส่วนใหญ่ไม่ใช่ API endpoint ใหม่ แต่รับข้อมูลจาก service, เก็บ state ชั่วคราว, แปลงรูปแบบ หรือวาด UI

### Account state, navigation และ page guard

- [`profile-store.js`](../frontend/assets/js/profile-store.js): `normalizeState` 67 แปลง/กรอง state; `getState` 132 และ `saveState` 142 อ่าน/เก็บ state; `markIdentityPending/Guest/Verified` 169–173 บันทึกสถานะยืนยันตัวตน; `getSavedItems` 197, `toggleSavedItem` 225 และ `removeSavedItem` 241 จัดการรายการบันทึก; `toggleLikedPortfolio` 342 จัดการสถานะ like portfolio
- [`auth-guard.js`](../frontend/assets/js/auth-guard.js): ตรวจบัญชีก่อนให้เข้าหน้าที่กำหนด และส่งผู้ใช้ guest ไปหน้า login; ใช้ `auth-service.getCurrentAccount()` เป็นแหล่งตรวจ session ไม่เชื่อแค่ state เก่าใน browser
- [`routes.js`](../frontend/assets/js/routes.js): กำหนดปลายทาง/การเปลี่ยนหน้าให้แต่ละ action; ใช้โดย login, navigation และ guard เพื่อให้ลิงก์สอดคล้องกัน
- [`navigation.js`](../frontend/assets/js/navigation.js): `renderAccountFields` 83 วาดข้อมูลบัญชี; listener `unigo-account-state-change` 130 อัปเดตเมื่อ login/logout; `openAccountSettings` 157 และ `openAccountLogout` 167 เปิด dialog; `handleMenuAction` 194 จัด action ของเมนู
- [`account-actions.js`](../frontend/assets/js/account-actions.js): `openLogoutDialog` 11, `handleLogoutConfirm` 33; ยืนยันแล้วเรียก logout service, ล้าง account state และนำทางกลับ
- [`public-profiles.js`](../frontend/assets/js/public-profiles.js): `setRemoteProfile` 53 เก็บโปรไฟล์สาธารณะที่โหลดจาก API; `getProfileUrl` 81 สร้างลิงก์; `renderAvatar` 137 และ `renderCurrentAvatarSlots` 155 วาดรูปบัญชี; listeners 178–197 รับ event จาก profile/auth state

### รายการบันทึกและข้อมูลฝั่ง browser

- [`saved-storage.js`](../frontend/assets/js/saved-storage.js): `openDatabase` 16 เปิด IndexedDB; `getAll` 34, `has` 49, `save` 54, `remove` 74 จัดการรายการ saved ใน browser
- [`saved-button.js`](../frontend/assets/js/saved-button.js): `createSavedButton` 4 สร้างปุ่ม; event click 39 เปลี่ยน saved state แล้วแจ้ง `unigo-saved-items-change` เพื่อให้ส่วนอื่น sync
- [`social-storage.js`](../frontend/assets/js/social-storage.js): `getAll` 15, `getByAuthor` 21, `save` 25, `remove` 29 เป็น adapter สำหรับอ่าน/เก็บ social content ฝั่ง browserที่บางหน้าต้องใช้
- `profile-store.js:256–316` เปิด content database และจัด community posts/profile assets ตาม user ID

### ค้นหาทั่วเว็บ / ค้นหาแบบละเอียด

- [`global-search.js`](../frontend/assets/js/global-search.js): `recentSearches` 74 และ `remember` 81 เก็บประวัติใน browser; `render` 106 วาดผล; `searchNow` 167 เรียกค้น; `scheduleSearch` 184 หน่วงการค้นขณะพิมพ์; `goToResults` 189 ไปหน้าผลลัพธ์
- `community-discovery.js`: โหลด trending hashtags และ ranking มหาวิทยาลัย/พอร์ตจาก API ในช่วงบรรทัด 14 และ 41 แล้ว render panel หน้า community
- [`community-recommendations.js`](../frontend/assets/js/community-recommendations.js): `loadRecommendations` 8 เรียก `/api/v1/users/recommendations`; `render` 19 วาดสมาชิกแนะนำ
- [`following.js`](../frontend/assets/js/following.js): `loadState` 31 อ่านสถานะ follow; `set` 53 เปลี่ยนสถานะผ่าน API; `createButton` 69 สร้างปุ่ม; `updateButtons` 114 sync ปุ่มทุกตำแหน่งหลัง event

### Settings dialog, localization และแสดงโพสต์

- [`settings-shell.js`](../frontend/assets/js/settings-shell.js): `loadScript` 7 และ `loadStyles` 19 โหลด dialog/template และ CSS แบบ lazy; `load` 35 เติมส่วนตั้งค่าเข้า DOM ก่อนเปิดใช้งาน
- [`account-security.js`](../frontend/assets/js/account-security.js): `open` 31 โหลดอีเมลที่รอยืนยันจาก `/api/v1/auth/email/pending`; `requestEmail` 58 ขอเปลี่ยนอีเมล; submit dialog ปิดบัญชีอยู่ 100–108
- [`localize-page.js`](../frontend/assets/js/localize-page.js), `user-preferences.js`, `user-strings.js`: โหลดคำแปล/locale, เลือกข้อความและอัปเดตหน้า ไม่ใช่ API สำหรับข้อมูลโปรไฟล์
- [`post-card.js`](../frontend/assets/js/post-card.js): `formatPostAge` 6 จัดเวลา; `createPost` 29 สร้าง DOM สำหรับ post card และผูก action buttons
- [`post-text.js`](../frontend/assets/js/post-text.js): `attach` 5 ทำปุ่มขยายข้อความ; `refresh` 42 วัดใหม่เมื่อ render/resize
- `feed/post-detail.js`, `feed/post-share.js`, `feed/post-report.js`, `feed/post-manage.js`, `feed/feed-actions.js`: แต่ละไฟล์แยก modal รายละเอียด, แชร์, report, edit/delete และ like/comment interactions ออกจากตัว loader `feed/posts.js`; การเรียกเครือข่ายจริงผ่าน `social-api.js`
- Portfolio UI เช่น `portfolio-viewer.js`, `portfolio-pagination.js`, `portfolio-dropdown.js`, `portfolio-likes.js`, `portfolio-engagement.js`, `portfolio-manage.js`: แยก viewer, pagination, filter, like/comment/share และ soft-delete/restore; ข้อมูลจริงวิ่งผ่าน `portfolio-storage.js` หรือ API adapter ที่เกี่ยวข้อง

## 14. Backend route inventory ตามกลุ่ม

รายการนี้ช่วยเลือกไฟล์ route ที่ต้องตามต่อเมื่อหา endpoint จาก DevTools Network:

- Auth/account: [`auth.routes.js`](../backend/src/routes/auth.routes.js) register/login/me/logout, username/password, reset-password, email change และ deactivate
- Profile: [`profile.routes.js`](../backend/src/routes/profile.routes.js) own/public profile, onboarding, avatar และ cover
- User/follow/search: `user.routes.js` search/recommendation/public portfolio/followers/following/follow summary/follow mutation
- Social: [`post.routes.js`](../backend/src/routes/post.routes.js) feed/detail/comments/report/create/update/delete/media/like; `comment.routes.js` แก้/ลบ comment; `hashtag.routes.js` search/trending/details; `report.routes.js` reports ของผู้ใช้
- Portfolio: [`portfolio.routes.js`](../backend/src/routes/portfolio.routes.js) public listing/capabilities/ranking, portfolio, items, reorder, images และ cover
- Catalog: [`university.routes.js`](../backend/src/routes/university.routes.js) universities/detail/programs; [`exam.routes.js`](../backend/src/routes/exam.routes.js) list/detail
- Chat: [`chat.routes.js`](../backend/src/routes/chat.routes.js) rooms/messages และ [`chat.socket.js`](../backend/src/sockets/chat.socket.js) สำหรับ join/send realtime
- Admin: `admin.routes.js` dashboard/reports/post moderation/users/audit logs; controller/service จะตรวจ admin และทำ audit
- Health: `health.routes.js` ตรวจสถานะ backend และ dependency ที่ตั้งไว้

ไม่ใช่ทุกฟังก์ชันในโปรเจกต์จะส่ง HTTP: ตัวช่วยอย่าง `render`, `normalize`, `validatePath`, `format...` และ event handlers ทำงานเฉพาะใน browser; ส่วน validator/middleware ทำงานระหว่าง Route กับ Controller; service จึงเป็นชั้นที่ติดต่อฐานข้อมูลหรือ file storage
