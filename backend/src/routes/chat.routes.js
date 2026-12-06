/**
 * Routes: Live Chat (/api/v1/chat)
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 *
 * วิธีที่คินนำไปต่อใน app.js:
 *   const chatRoutes = require('./routes/chat.routes');
 *   app.use('/api/v1/chat', chatRoutes);
 */

const express = require('express');
const chatController = require('../controllers/chat.controller');
const { requireAuth } = require('../middleware/require-auth');
const { requirePostCsrf } = require('../middleware/post-csrf');

const router = express.Router();

// ทุกเส้นทางของ Chat ต้องผ่าน requireAuth (ล็อกอินก่อนเท่านั้น)
router.use(requireAuth);

// รายการห้องแชตของผู้ใช้ที่ล็อกอินอยู่
router.get('/rooms', chatController.listRooms);

// สร้าง/เริ่มห้องสนทนา (1-ต่อ-1 หรือกลุ่ม)
router.post('/rooms', requirePostCsrf, chatController.createOrGetRoom);

// ประวัติข้อความในห้องแชต (ตรวจสิทธิ์สมาชิกใน controller)
router.get('/rooms/:id/messages', chatController.listRoomMessages);

module.exports = router;
