# UniGO!

## เปิดเว็บไซต์ในโหมดพัฒนา

```powershell
cd backend
npm run api:dev
```

เมื่อการเชื่อมต่อฐานข้อมูล, session store และ HTTP server พร้อมแล้ว ระบบจะเปิดเว็บไซต์ใน default browser หนึ่งครั้งโดยอัตโนมัติ เฉพาะเมื่อ `NODE_ENV=development` เท่านั้น หากเปิด browser ไม่สำเร็จ ให้ใช้ URL ที่แสดงใน terminal (สร้างจากค่า `HOST` และ `APP_PORT` ปัจจุบัน) เปิดด้วยตนเอง การเปิด browser ไม่กระทบการทำงานของ backend.
