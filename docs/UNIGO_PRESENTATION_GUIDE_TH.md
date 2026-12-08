# บทพูดนำเสนอ UniGO พร้อมทางเดินเปิดโค้ด

เอกสารรวมฉบับเดียว: ใช้พูดตามได้ และบอกว่าต้องเปิดไฟล์ใด/บรรทัดใดเพื่อชี้โค้ดประกอบ ครอบคลุมฟังก์ชันหลักของระบบ ตั้งแต่หน้าจอส่งข้อมูล จนถึง Backend และการตอบกลับ

**วิธีใช้:** เปิดโฟลเดอร์ `UniGO` ใน VS Code → กด `Ctrl+P` แล้วพิมพ์ชื่อไฟล์ → กด `Ctrl+G` แล้วพิมพ์เลขบรรทัด ข้อความใต้หัวข้อ **พูด:** คือประโยคพร้อมนำเสนอ คำว่า **ชี้:** บอกตำแหน่งโค้ดที่ควรเลื่อนให้ผู้ฟังเห็น

> เลขบรรทัดอ้างอิงโค้ดใน workspace ณ วันที่จัดทำ หากมีการแก้ไฟล์ภายหลังให้ค้นด้วยชื่อฟังก์ชัน

## สารบัญลำดับนำเสนอ

1. ภาพรวมและตัวกลาง API
2. สมัครสมาชิก / Login / Logout
3. ลืมรหัสผ่าน / ตั้งรหัสใหม่
4. Onboarding และโปรไฟล์
5. ฟีดและการสร้างโพสต์
6. Like / Comment / Follow / Report / Search
7. Portfolio
8. มหาวิทยาลัยและข้อสอบ
9. แชต
10. ตั้งค่าบัญชีและ Admin
11. สรุปภาพรวม

## 1. ภาพรวมระบบและทางเดินของ request

**เปิด:** `backend/src/app.js` บรรทัด 57–67 แล้ว 92–143

**พูด:**

> “UniGO มีส่วนที่ผู้ใช้เห็นกับส่วนหลังบ้านครับ ส่วนที่ผู้ใช้เห็นคือหน้า HTML และ JavaScript ในโฟลเดอร์ `frontend` ส่วนหลังบ้านคือ Express ใน `backend` เวลาเรากดปุ่ม JavaScript จะส่งคำขอไปหลังบ้าน หลังบ้านตรวจคำขอ ทำงานกับฐานข้อมูล แล้วตอบผลกลับมาให้หน้าเว็บแสดง
>
> ขอชี้จุดรวมเส้นทางใน `app.js` ก่อน บรรทัด 57 ทำให้ Express เปิดไฟล์หน้าเว็บได้ ส่วนช่วงบรรทัด 92 เป็นต้นไปเป็นการบอกว่า URL กลุ่มไหนต้องส่งต่อไป route ชุดไหน เช่น auth, profile, portfolio, มหาวิทยาลัย, ข้อสอบ, chat และ posts ครับ”

**ชี้:** `app.use('/api/v1/auth'...)`, `.../profiles`, `.../portfolios`, `.../universities`, `.../exams`, `.../chat`, `.../posts`

**เปิด:** `frontend/assets/js/api-client.js` บรรทัด 42 และ 83

**พูด:**

> “ฟีเจอร์ส่วนใหญ่ใช้ตัวกลางใน `api-client.js` ฟังก์ชัน `request` บรรทัด 83 รับ URL กับข้อมูลที่จะส่ง แล้วใช้ `fetch` ส่งไปหลังบ้าน ถ้าส่งข้อมูลข้อความจะเป็น JSON ถ้าส่งรูปจะเป็น FormData คำขอที่เปลี่ยนข้อมูลจะมี CSRF header และ browser ส่ง cookie session ไปด้วย
>
> หลังบ้านตอบกลับมาเป็น JSON ตัวกลางอ่านคำตอบ ถ้าสำเร็จก็คืนข้อมูลให้ฟังก์ชันที่เรียก ถ้าล้มเหลวก็ส่ง error กลับไปให้หน้าฟีเจอร์แสดงข้อความครับ”

**ชี้:** `validatePath` บรรทัด 42, `request` บรรทัด 83, จุดตั้ง `credentials`, การเพิ่ม `X-UniGO-CSRF`, `fetch`, และส่วนอ่าน `response.json()`

### อธิบายคำที่ผู้ฟังอาจถาม

- **Frontend:** โค้ดใน browser ที่รับการกดและวาดหน้าจอ
- **Backend:** โค้ดบน server ที่ตรวจสิทธิ์และทำงานกับข้อมูล
- **API:** ที่อยู่/ช่องทางที่หน้าเว็บใช้ส่งคำขอให้ Backend
- **Route:** จุดจับคู่ URL กับฟังก์ชัน Backend
- **Controller:** รับ request แล้วเลือกว่าจะเรียกงานอะไรและตอบสถานะใด
- **Service:** ทำกฎของระบบและอ่าน/เขียนข้อมูล
- **Request/Response:** คำขอที่ส่งไป / คำตอบที่ส่งกลับ
- **Session:** หลักฐาน login ที่เก็บโดย server; browser ส่งกลับมาเป็น cookie
- **Middleware:** ด่านตรวจที่ทำก่อนเข้า Controller เช่นตรวจ login หรือ CSRF

## 2. สมัครสมาชิก, Login และ Logout

### 2.1 สมัครสมาชิก

**เปิดตามลำดับ:**

1. `frontend/assets/js/auth/register.js` บรรทัด 176 (`validateRegisterFields`), 234 (`handleRegisterSubmit`)
2. `frontend/assets/js/auth-service.js` บรรทัด 680 (`register`)
3. `backend/src/routes/auth.routes.js` บรรทัด 23–27
4. `backend/src/controllers/auth.controller.js` บรรทัด 32 (`register`)
5. `backend/src/services/auth.service.js` บรรทัด 15 (`registerUser`)

**พูด:**

> “เริ่มจากผู้ใช้กรอกชื่อ อีเมล ชื่อบัญชี และรหัสผ่านในหน้าสมัคร `register.js` ตรวจว่ากรอกครบและรูปแบบผ่านหรือยัง ถ้าไม่ผ่านจะแสดงข้อความในหน้าและยังไม่ส่งข้อมูล
>
> ถ้าผ่าน `handleRegisterSubmit` จะเรียก `auth-service.js` ฟังก์ชัน `register` ซึ่งส่ง POST ไป `/api/v1/auth/register` ข้อมูลส่งเป็น JSON เช่นชื่อผู้ใช้ อีเมล รหัสผ่าน และการยืนยันเงื่อนไข
>
> route `/register` ส่ง request ให้ `auth.controller.register` Controller ตรวจข้อมูลอีกครั้ง แล้วเรียก `auth.service.registerUser` เพื่อสร้างบัญชีกับโปรไฟล์ในฐานข้อมูล ถ้าสำเร็จ server สร้าง session และส่งข้อมูลบัญชีที่จำเป็นกลับมา หน้าเว็บจึงแสดงว่าสมัครสำเร็จครับ”

**ชี้:** ใน controller ให้เน้น `validateRegister`, การเรียก `registerUser`, การสร้าง session และ response `status(201)`; ใน service ชี้การ hash password และ insert users/profile

### 2.2 Login

**เปิดตามลำดับ:**

1. `frontend/assets/js/auth/login.js` บรรทัด 95 (`form.addEventListener('submit', ...)`)
2. `frontend/assets/js/auth-service.js` บรรทัด 598 (`login`)
3. `backend/src/routes/auth.routes.js` บรรทัด 23–27
4. `backend/src/controllers/auth.controller.js` บรรทัด 124 (`login`)
5. `backend/src/services/auth.service.js` บรรทัด 87 (`loginUser`)
6. `backend/src/config/session.js` ชี้การตั้ง cookie/session ถ้าต้องการอธิบายเพิ่ม

**พูดพร้อมเปิด `login.js`:**

> “เมื่อกดปุ่มหรือ Enter ฟอร์มจะเข้า event ที่บรรทัด 95 JavaScript อ่านชื่อผู้ใช้หรืออีเมลกับรหัสผ่าน ถ้าช่องว่างก็เตือนและหยุด ถ้ากรอกครบก็ปิดปุ่มชั่วคราวกันการกดซ้ำ แล้วเรียก `UniGoAuth.login` ครับ”

**เปิด `auth-service.js:598` แล้วพูด:**

> “ฟังก์ชัน login ส่ง POST ไป `/api/v1/auth/login` โดยแนบ JSON สามค่า คือ identifier, password และ rememberMe ตัวอย่างข้อมูลที่ส่งหน้าตาประมาณนี้ครับ”

```json
{"identifier":"อีเมลหรือชื่อผู้ใช้","password":"รหัสผ่าน","rememberMe":false}
```

**เปิด route/controller/service แล้วพูด:**

> “route บรรทัด 24 รับ POST `/login` แล้วส่งให้ controller ฟังก์ชัน login Controller ตรวจรูปแบบข้อมูลก่อน จากนั้นเรียก `loginUser` ใน service ให้ค้นบัญชีและตรวจรหัสผ่านกับ hash ที่เก็บอยู่
>
> ถ้ารหัสไม่ถูก server ส่ง 401 กลับ ถ้าถูก controller สร้าง session ใหม่ เก็บ user ID ไว้ฝั่ง server และส่ง cookie ให้ browser พร้อมข้อมูลบัญชีที่ปลอดภัย เช่น ID, username และ role โดยไม่ส่งรหัสผ่านกลับมาครับ”

**กลับไป `auth-service.js` แล้วพูด:**

> “หลัง login สำเร็จ service ยังถาม `/api/v1/auth/me` และ `/api/v1/profiles/me` เพื่อยืนยันว่า session ที่เพิ่งได้ตรงกับบัญชีที่ล็อกอิน จากนั้น `login.js` เลือกหน้าปลายทาง: admin ไปหน้า admin, คนที่ยังไม่ทำ onboarding ไป onboarding, คนที่พร้อมแล้วไปหน้า community ครับ”

### 2.3 Logout

**เปิด:** `frontend/assets/js/auth-service.js` บรรทัด 728 (`logout`), `backend/src/routes/auth.routes.js` บรรทัด 27 และ `backend/src/controllers/auth.controller.js` ค้น `logout`

**พูด:**

> “ตอนออกจากระบบ frontend ส่ง POST `/api/v1/auth/logout` พร้อม cookie session และ CSRF header หลังบ้านยกเลิก session แล้วตอบกลับ หน้าเว็บจึงล้างข้อมูลบัญชีที่จำไว้และเปลี่ยนสถานะเป็น guest ครับ”

## 3. ลืมรหัสผ่านและตั้งรหัสใหม่

**เปิดตามลำดับ:**

1. `frontend/assets/js/auth/forgot-password.js` บรรทัด 125 (`handleForgotSubmit`)
2. `frontend/assets/js/auth-service.js` บรรทัด 492 (`requestPasswordReset`)
3. `backend/src/controllers/auth.controller.js` บรรทัด 376 (`forgotPassword`)
4. `backend/src/services/password-reset.service.js` บรรทัด 22 (`requestPasswordReset`)
5. `frontend/assets/js/auth/reset-password.js` บรรทัด 123 (`handleResetSubmit`)
6. `frontend/assets/js/auth-service.js` บรรทัด 503 (`resetPassword`)
7. `backend/src/controllers/auth.controller.js` บรรทัด 420 (`resetPasswordController`)
8. `backend/src/services/password-reset.service.js` บรรทัด 79 (`resetPassword`)

**พูด:**

> “หน้าลืมรหัสผ่านรับอีเมล แล้วส่ง POST ไป `/api/v1/auth/forgot-password` ตัว service สร้าง token สำหรับรีเซ็ตและส่งอีเมลให้ผู้ใช้ โดยไม่เปิดเผยว่ามีบัญชีอีเมลนี้หรือไม่
>
> ผู้ใช้กดลิงก์ในอีเมลแล้วมาหน้าตั้งรหัสใหม่ หน้าเว็บอ่าน token จากลิงก์และรับรหัสใหม่สองช่อง ส่งไป `/api/v1/auth/reset-password` เป็น JSON ฝั่ง server ตรวจ token ว่ายังใช้ได้และตรงกับผู้ใช้ จากนั้นเปลี่ยนรหัสในฐานข้อมูลและตอบผลกลับครับ”

## 4. Onboarding และโปรไฟล์

### 4.1 Onboarding หลังสมัคร

**เปิด:** `frontend/assets/js/auth/onboarding.js` บรรทัด 507 (`validateEducationStep`), 579 (`validateIntroStep`), 989 (`handleConfirmSubmit`), 1197 (`initializeOnboarding`); จากนั้น `auth-service.js:369`, `profile.routes.js:35–41`, `profile.controller.js:192`, `profile.service.js:161`

**พูด:**

> “Onboarding คือการเก็บข้อมูลเพิ่มเติมหลังสร้างบัญชีครับ หน้า onboarding แบ่งข้อมูลเป็นขั้น เช่น ประเภทผู้เรียนและข้อมูลแนะนำตัว ฟังก์ชัน validate ตรวจแต่ละขั้นก่อนให้ไปต่อ พอผู้ใช้กดยืนยัน `handleConfirmSubmit` จะรวบรวมข้อมูลทั้งหมดและเรียก `completeOnboarding`
>
> service ส่ง PUT ไป `/api/v1/profiles/me/onboarding` พร้อม JSON ข้อมูลการศึกษาและแนะนำตัว route ตรวจ login กับ CSRF แล้ว controller เรียก profile service ให้บันทึก เมื่อสำเร็จ backend ตอบ profile ที่อัปเดต หน้าเว็บจึงถือว่า onboarding เสร็จและพาไปหน้า community ครับ”

### 4.2 อ่านและแก้โปรไฟล์

**เปิด:** `frontend/assets/js/profile/profile.js` บรรทัด 1263 (`loadProfileContent`); `frontend/assets/js/profile/edit-profile.js` บรรทัด 228 (`openEditProfile`), 453 (`handleEditProfileSubmit`); `auth-service.js` บรรทัด 276 (`getMyProfile`), 286 (`updateMyProfile`); `profile.routes.js` บรรทัด 30–63; `profile.controller.js` บรรทัด 33 (`getMe`), 78 (`updateMe`); `profile.service.js` บรรทัด 27 และ 80

**พูด:**

> “หน้าโปรไฟล์โหลดข้อมูลของบัญชีปัจจุบันผ่าน `getMyProfile` ซึ่งเรียก GET `/api/v1/profiles/me` คำว่า me หมายถึงบัญชีที่ยืนยันจาก session ไม่ใช่ ID ที่หน้าเว็บส่งมาเอง route บังคับให้ login ก่อน controller เรียก service ไปอ่านข้อมูลแล้วส่งกลับ
>
> ตอนกดแก้ไข `openEditProfile` ดึงข้อมูลเดิมมาใส่ในฟอร์ม ผู้ใช้แก้เสร็จ `handleEditProfileSubmit` ตรวจข้อมูลและเรียก `updateMyProfile` ส่ง PATCH ไป path เดิมเป็น JSON server ตรวจ login/CSRF ตรวจข้อมูลและสิทธิ์ แล้วบันทึกและส่ง profile ล่าสุดกลับมา หน้าเว็บเอาผลนั้นไปอัปเดตชื่อ รูป และข้อมูลการศึกษาครับ”

### 4.3 รูปโปรไฟล์และรูปปก

**เปิด:** `auth-service.js` บรรทัด 391 (`uploadAvatar`), 434 (`uploadProfileCover`); `profile.routes.js` บรรทัด 43–60; `profile.controller.js` บรรทัด 262/351; services `avatar.service.js` และ `profile-cover.service.js`

**พูด:**

> “รูปเป็นไฟล์ ไม่ได้ส่งเป็น JSON หน้าเว็บห่อไฟล์ด้วย FormData แล้วส่งให้ route อัปโหลด middleware ตรวจไฟล์ก่อน controller เรียก service เก็บรูป ระบบตอบ URL ของรูปกลับมา แล้วหน้าเว็บใช้ URL นั้นแสดงภาพ ถ้าลบรูปจะส่ง DELETE ไป endpoint เดิมครับ”

## 5. Social Feed และโพสต์

### 5.1 โหลดฟีด

**เปิด:** `frontend/assets/js/feed/posts.js` บรรทัด 78 (`loadFeed`); `frontend/assets/js/social-api.js` บรรทัด 134 (`listPosts`); `post.routes.js` บรรทัด 108–120; `post.controller.js` บรรทัด 246 (`getList`); `post.service.js` บรรทัด 624 (`getFeed`)

**พูด:**

> “เวลาเปิดหน้า community `loadFeed` ขอรายการโพสต์จาก `listPosts` โดยส่ง GET `/api/v1/posts` พร้อมตัวกรอง จำนวนต่อหน้า และ cursor สำหรับหน้าถัดไป
>
> route ใช้ `optionalAuth` หมายถึงคนทั่วไปอ่านโพสต์สาธารณะได้ แต่ถ้า login แล้ว server จะใส่บริบทผู้ชมเพื่อคำนวณสถานะ like หรือข้อมูลเฉพาะ Controller ส่งตัวกรองไป `getFeed` ใน service ให้ query ฐานข้อมูล
>
> เมื่อได้ JSON กลับมา `loadFeed` วนโพสต์ทีละรายการ สร้าง card แล้วใส่ในหน้า ถ้ายังมีหน้าต่อไปจะเก็บ cursor และเปิดปุ่มโหลดเพิ่มครับ”

### 5.2 สร้างโพสต์พร้อมรูป

**เปิดตามลำดับ:** `feed/posts.js:361` (ปุ่ม `#submit-post`), `social-api.js:164` (`fileFromImage`) และ 184 (`createPost`), `post.routes.js:142–150`, `post.controller.js:33`, `post.service.js:73`, `post-image-storage.js`

**พูด:**

> “ตอนกดปุ่มโพสต์ handler ตรวจว่ามีข้อความหรือรูปอย่างน้อยหนึ่งอย่าง จากนั้นเรียก `createPost` ถ้ามีรูป preview เป็น data URL ฟังก์ชัน `fileFromImage` แปลงกลับเป็นไฟล์ก่อน
>
> `createPost` สร้าง FormData ใส่ข้อความในช่อง `content` และใส่รูปแต่ละไฟล์ในช่อง `images` แล้วส่ง POST `/api/v1/posts` ครับ”

**ชี้ route/controller แล้วพูด:**

> “route ตรวจ login, CSRF, จำกัดจำนวนครั้ง และรับไฟล์ก่อนถึง controller Controller แยกข้อความจาก `req.body` และไฟล์จาก `req.files` ตรวจข้อมูล แล้วเรียก service พร้อม user ID จาก session
>
> service บันทึกโพสต์ลง MariaDB และเก็บรูปใน file storage ถ้าสำเร็จ API ตอบ status 201 พร้อมข้อมูลโพสต์ หน้าเว็บใช้ข้อมูลนี้วาดการ์ดใหม่ครับ”

### 5.3 แก้โพสต์และลบโพสต์

**เปิด:** `social-api.js:210` (`updatePost`), `:310` (`savePost`), `:318` (`removePost`); `post.routes.js:152–166`; `post.controller.js:298` (`update`) และ 383 (`remove`); `post.service.js:1283` และ 1393

**พูด:**

> “เวลาแก้โพสต์ `savePost` ดูว่ามี ID แล้วหรือยัง ถ้ามีจะใช้ `updatePost` ส่ง PATCH พร้อมเนื้อหาใหม่ ถ้ามีการเพิ่มหรือลบรูปจะส่ง request แยกสำหรับรูป แล้วโหลดโพสต์กลับมาตรวจอีกครั้ง
>
> การลบส่ง DELETE ไป `/api/v1/posts/:id` route บังคับ login กับ CSRF controller/service ตรวจว่าโพสต์เป็นของผู้ใช้นั้นก่อนเปลี่ยนสถานะครับ”

## 6. Like, Comment, Follow, Report และ Search

### 6.1 Like และ unlike

**เปิด:** `social-api.js:326` (`setLike`); `post.routes.js:186–200`; `post.controller.js:574` (`changeLike`) และ 636/644 (`like`/`unlike`); `post.service.js:1138` (`setPostLike`)

**พูด:**

> “ปุ่มหัวใจเรียก `setLike` ถ้าตอนนี้ยังไม่ถูกใจจะส่ง PUT `/api/v1/posts/:id/like`; ถ้าถูกใจอยู่แล้วจะส่ง DELETE path เดิม route ตรวจสิทธิ์และ CSRF แล้ว controller เรียก service เปลี่ยนสถานะในฐานข้อมูล ผลที่ตอบกลับมีสถานะ/จำนวน like ให้หน้าเว็บปรับปุ่มครับ”

### 6.2 Comment

**เปิด:** `social-api.js:336` (`listComments`), `:360` (`createComment`), `:370` (`updateComment`), `:380` (`removeComment`); `post.routes.js:115` และ 124–131; `comment.routes.js`; `comment.controller.js:47/97/152/207`; `comment.service.js:129/261/328/392`

**พูด:**

> “ความคิดเห็นอ่านด้วย GET `/api/v1/posts/:id/comments`; เพิ่มด้วย POST path เดิมและส่ง JSON `{content: "ข้อความ"}`; แก้ด้วย PATCH `/api/v1/comments/:commentId`; ลบด้วย DELETE path นั้น
>
> Controller รับข้อความหรือ comment ID แล้ว service ตรวจว่าโพสต์ยังใช้งานได้และผู้ใช้มีสิทธิ์แก้ comment นั้น ก่อนบันทึกและส่ง comment กลับมาครับ”

### 6.3 Follow / unfollow

**เปิด:** `social-api.js:426` (`setFollow`), `frontend/assets/js/following.js:73` (`set`); `user.routes.js:45–58`; `follow.controller.js:43/95/103`; `follow.service.js:136/149`

**พูด:**

> “ปุ่มติดตามส่ง PUT ไป `/api/v1/users/:userId/follow`; เลิกติดตามส่ง DELETE endpoint เดียวกัน Frontend เปลี่ยนสถานะปุ่มจากผล API ส่วน Backend ตรวจ session และป้องกันติดตามตัวเอง ก่อนบันทึกความสัมพันธ์ผู้ติดตามครับ”

### 6.4 ค้นหาผู้ใช้, hashtag และรายงานโพสต์

**เปิด:** `social-api.js:388` (`searchUsers`), `:402` (`searchHashtags`), `:458` (`reportPost`); `user.routes.js:38–39`; `hashtag.routes.js:20–22`; `report.routes.js`; `user-search.controller.js`, `hashtag.controller.js`, `report.controller.js`

**พูด:**

> “ค้นหาผู้ใช้ส่งคำค้นเป็น query string ไป `/api/v1/users/search`; ค้น hashtag ส่งไป `/api/v1/hashtags`; Backend controller ส่งต่อให้ service ค้นข้อมูลแล้วคืนรายการให้ UI แสดง
>
> ถ้ากดรายงานโพสต์ หน้าเว็บส่ง POST `/api/v1/posts/:id/reports` พร้อมเหตุผลและคำอธิบายเป็น JSON ฝั่ง Backend ตรวจข้อมูลและบันทึกเป็น report ให้ผู้ใช้กับ Admin ตรวจต่อครับ”

## 7. Portfolio

**เปิดตามลำดับ:**

1. `frontend/assets/js/portfolio/portfolio-upload.js` บรรทัด 719 (submit form)
2. `frontend/assets/js/portfolio-storage.js` บรรทัด 82 (`getMineRecord`), 89 (`getMyItems`), 218 (`requestStep`), 295 (`sendImage`), 307 (`save`)
3. `backend/src/routes/portfolio.routes.js` บรรทัด 56–74
4. `backend/src/controllers/portfolio.controller.js` บรรทัด 103 (`getMine`), 164 (`create`), 178 (`update`), 230 เป็นต้นไปสำหรับ item
5. `backend/src/services/portfolio.service.js` บรรทัด 335 (`getMyPortfolio`), 509 (`createPortfolio`), 569 (`updatePortfolio`), 721 (`createPortfolioItem`), 1001 (`replacePortfolioItemImage`)

**พูด:**

> “Portfolio มีหลายส่วน ทั้งข้อมูลหลัก รายการผลงาน และรูป เพราะฉะนั้นปุ่มบันทึกครั้งเดียวอาจส่งหลาย request ต่อกันครับ
>
> ฟอร์มตรวจชื่อ มหาวิทยาลัย คณะ และไฟล์ก่อน แล้วเรียก `save` ใน `portfolio-storage.js` ฟังก์ชันนี้โหลด Portfolio เดิมก่อน ถ้ายังไม่มีจะ POST เพื่อสร้าง ถ้ามีแล้วและข้อมูลเปลี่ยนจะ PATCH
>
> จากนั้นโหลดรายการเดิมมาเทียบ ถ้าเพิ่มผลงานจะ POST สร้าง item ก่อน แล้ว PUT รูปเป็น FormData ช่อง `image`; ถ้าเปลี่ยนชื่อใช้ PATCH; ถ้าลบใช้ DELETE; ถ้าเปลี่ยนลำดับส่ง JSON ที่มี `itemIds`
>
> Backend route ตรวจ login, CSRF และอัตราการเรียก แล้ว Controller เรียก service Service ตรวจว่าเป็นเจ้าของ Portfolio และบันทึกข้อมูลกับไฟล์ เมื่อเสร็จ Frontend โหลดข้อมูลกลับมาตรวจอีกครั้งก่อนปิดฟอร์มครับ”

**พูดเสริมถ้าถามว่ารูปอยู่ไหน:**

> “ไฟล์รูปจริงอยู่ใน file storage ส่วนฐานข้อมูลเก็บข้อมูล Portfolio, รายการ, เจ้าของ, ลำดับ และ key/URL ที่ใช้หาไฟล์ครับ”

## 8. มหาวิทยาลัยและข้อสอบ

### 8.1 University Explorer

**เปิด:** `frontend/assets/js/university/university-live.js` บรรทัด 403 (`renderUniversityList`), 446 (`loadCatalog`), 670 (`renderUniversityDetail`), 747 (`renderFacultyDetail`), 821 (`renderProgramDetail`); `university-api.js` บรรทัด 70 (`list`), 90 (`get`), 102 (`programs`); `university.routes.js:16–22`; `university.controller.js:35/125/172`

**พูด:**

> “หน้า University Explorer มีหน้าที่แสดง catalog ครับ JavaScript รับคำค้นหรือ ID ที่ผู้ใช้เลือก แล้วเรียก API เพื่อขอรายการมหาวิทยาลัย รายละเอียด หรือหลักสูตร
>
> Route ส่งให้ controller อ่าน query/ID แล้วอ่านข้อมูลผ่าน model จาก MariaDB ผลกลับมาเป็น JSON; `university-live.js` เอาผลไปสร้าง card และหน้ารายละเอียด การเปลี่ยนแท็บหรือเปิด card เป็นการควบคุมหน้าจอ ส่วนข้อมูล catalog มาจาก API ครับ”

### 8.2 Exam Library

**เปิด:** `frontend/assets/js/exam/exam-live.js` บรรทัด 307 (`openDetail`), 440 (`load`); `exam-service.js` บรรทัด 69 (`listExams`), 88 (`getExam`); `exam.routes.js:16–19`; `exam.controller.js:27/103`

**พูด:**

> “หน้า Exam Library ขอรายการผ่าน GET `/api/v1/exams` และขอรายละเอียดด้วย GET `/api/v1/exams/:id` ตัว service ประกอบ URL กับตัวกรอง controller ตรวจเลขหน้าและ ID แล้วอ่านข้อมูลจาก model กลับมาเป็น JSON ส่วนการวาด card, เปิดรายละเอียด และ countdown ทำใน browser ครับ”

## 9. Live Chat

**เปิดตามลำดับ:** `frontend/assets/js/chat/chat-backend-api.js` บรรทัด 149 (`fetchRoomList`), 206 (`emitJoin`), 241 (`getMessagesPage`), 309 (`createSocket`), 359 (`subscribeToChat`), 463 (`sendMessage`); `backend/src/routes/chat.routes.js:18–27`; `backend/src/sockets/chat.socket.js:164`, 261 (`chat:join`), 336 (`chat:send`)

**พูด:**

> “แชตมีสองทางครับ การโหลดห้องและประวัติใช้ HTTP GET เช่น `/api/v1/chat/rooms` และ `/api/v1/chat/rooms/:id/messages` ส่วนการส่งข้อความสดใช้ Socket.IO ซึ่งเปิดการเชื่อมต่อค้างไว้
>
> ก่อนเข้าห้อง browser ตรวจ session แล้วส่ง event `chat:join` พร้อม roomId Backend ตรวจ session และเช็กว่าผู้ใช้เป็นสมาชิกห้องจริงไหม ถ้าผ่านจึงอนุญาตให้เข้าห้อง
>
> ตอนส่งข้อความ `sendMessage` ส่ง `{roomId, content}` ผ่าน event `chat:send` และรอ acknowledgement Backend ตรวจความถูกต้องและสิทธิ์สมาชิก บันทึกข้อความลงฐานข้อมูลก่อน จากนั้นตอบยืนยันผู้ส่งและส่ง event `chat:message` ให้สมาชิกห้องเห็นข้อความใหม่ครับ”

**ชี้เพิ่มเติม:** ใน `chat.routes.js` บรรทัด 18 ใช้ `requireAuth` กับทุก REST route ของแชต

## 10. ตั้งค่าบัญชีและ Admin

### 10.1 เปลี่ยน username/password และอีเมล

**เปิด:** `frontend/assets/js/settings.js` บรรทัด 203 (`saveUsername`), 273 (`savePassword`); `frontend/assets/js/auth-service.js` บรรทัด 310 (`changeUsername`), 352 (`changePassword`); `frontend/assets/js/account-security.js` ค้น `requestEmail`; `auth.routes.js:51–52` และ 87–90; `auth.service.js:181/219`; `account-security.service.js`

**พูด:**

> “ปุ่มใน Settings เรียกฟังก์ชันบันทึก username หรือ password หน้าเว็บตรวจช่องและส่งข้อมูลไป auth service เป็น PATCH ฝั่ง server บังคับ session, CSRF และจำกัดจำนวนครั้ง จากนั้น service ตรวจรหัสผ่านปัจจุบันและเงื่อนไขใหม่ก่อนบันทึก
>
> การเปลี่ยนอีเมลต้องยืนยันด้วย token จึงแยกเป็นขอเปลี่ยนอีเมลและยืนยันอีเมล ส่วนปิดบัญชีเป็นอีก endpoint และต้องยืนยันข้อมูลตามที่ระบบกำหนดครับ”

### 10.2 Admin

**เปิด:** `frontend/assets/js/admin/admin.js` บรรทัด 524 (`loadDashboard`), 623 (`loadUsers`), 804 (`loadReports`), 978 (`loadAudit`), 1198 (`submitAction`); `backend/src/routes/admin.routes.js` บรรทัด 23–39; `backend/src/controllers/admin.controller.js`; `backend/src/services/admin.service.js`

**พูด:**

> “หน้า Admin โหลดข้อมูลเป็นส่วน ๆ เช่น dashboard, ผู้ใช้, รายงาน และ audit log แต่ละฟังก์ชันเรียก endpoint ของตัวเองแล้ว render ผลใน dashboard
>
> ตอน Admin ทำ action เช่น ซ่อนโพสต์หรือปิดบัญชี `submitAction` ส่งข้อมูลการกระทำไป backend route ของ Admin ตรวจ login และ role admin ก่อน controller/service ทำรายการและบันทึก audit log เพื่อให้ตรวจย้อนหลังได้ครับ”

## 11. โพยเส้นทาง endpoint ของฟังก์ชันหลัก

| สิ่งที่ผู้ใช้ทำ | Frontend เริ่มที่ | API/เหตุการณ์ | Backend ทำงานต่อ |
|---|---|---|---|
| สมัคร | `auth/register.js:234` → `auth-service.js:680` | `POST /api/v1/auth/register` | `auth.routes` → `auth.controller.register:32` → `auth.service.registerUser:15` |
| Login | `auth/login.js:95` → `auth-service.js:598` | `POST /api/v1/auth/login` | `auth.routes:24` → `auth.controller.login:124` → `auth.service.loginUser:87` |
| ลืมรหัส | `auth/forgot-password.js:125` | `POST /api/v1/auth/forgot-password` | `auth.controller:376` → `password-reset.service:22` |
| รีเซ็ตรหัส | `auth/reset-password.js:123` | `POST /api/v1/auth/reset-password` | `auth.controller:420` → `password-reset.service:79` |
| แก้โปรไฟล์ | `profile/edit-profile.js:453` | `PATCH /api/v1/profiles/me` | `profile.routes:32` → `profile.controller:78` → `profile.service:80` |
| โหลดฟีด | `feed/posts.js:78` | `GET /api/v1/posts` | `post.routes:108` → `post.controller:246` → `post.service:624` |
| สร้างโพสต์ | `feed/posts.js:361` → `social-api.js:184` | `POST /api/v1/posts` (FormData) | `post.routes:142` → `post.controller:33` → `post.service:73` |
| กด like | `social-api.js:326` | `PUT/DELETE /api/v1/posts/:id/like` | `post.routes:186/195` → `post.controller:574` → `post.service:1138` |
| เพิ่ม comment | `social-api.js:360` | `POST /api/v1/posts/:id/comments` | `comment.controller:97` → `comment.service:261` |
| Follow | `social-api.js:426` | `PUT/DELETE /api/v1/users/:id/follow` | `follow.controller:43` → `follow.service:136/149` |
| บันทึก Portfolio | `portfolio-upload.js:719` → `portfolio-storage.js:307` | หลาย request `/api/v1/portfolios/...` | `portfolio.routes:56–74` → portfolio controller/service |
| ค้นมหาวิทยาลัย | `university-api.js:70` | `GET /api/v1/universities` | `university.controller:35` → model |
| โหลดข้อสอบ | `exam-service.js:69` | `GET /api/v1/exams` | `exam.controller:27` → model |
| โหลดห้องแชต | `chat-backend-api.js:149` | `GET /api/v1/chat/rooms` | `chat.routes:18/21` → `chat.controller:59` |
| ส่งข้อความสด | `chat-backend-api.js:463` | Socket `chat:send` | `chat.socket.js:336` → บันทึก → broadcast |
| Admin action | `admin.js:1198` | `/api/v1/admin/...` | `admin.routes:23` ตรวจ auth/admin → controller/service |

## 12. วิธีเปิดโค้ดและเล่าให้ไม่หลง

ทุกฟีเจอร์ใช้คำถามชุดเดียวกัน:

1. **ผู้ใช้ทำอะไร?** เปิด HTML ดูปุ่มหรือฟอร์ม
2. **ใครรับการกด?** เปิด JS หา `addEventListener` หรือชื่อ handler
3. **ส่งอะไร?** ดู `api.request(path, options)`; `path` คือปลายทาง, `method` คือชนิดคำขอ, `json` หรือ `body` คือข้อมูลที่ส่ง
4. **Backend รับที่ไหน?** เปิด `app.js` ดู mount path แล้วเปิด route ที่ตรงกัน
5. **ใครตรวจ/ทำงาน?** route ชี้ controller; controller ชี้ service
6. **ผลกลับมาอย่างไร?** ดู `res.json(...)` ใน controller แล้วกลับไปดู frontend หลัง `await` ว่านำ `payload.data` ไปทำอะไร

ประโยคจำง่ายสำหรับพูดทุกฟีเจอร์:

> “ผู้ใช้กดตรงนี้ → ฟังก์ชันนี้อ่านข้อมูล → ส่ง method นี้ไป URL นี้ พร้อมข้อมูลแบบนี้ → route ตรวจด่านและส่งให้ controller → service ทำงานกับฐานข้อมูล/ไฟล์ → response กลับมา → หน้าเว็บเอาผลไปแสดงตรงนี้”
