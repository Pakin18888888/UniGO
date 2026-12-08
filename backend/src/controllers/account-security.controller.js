// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';
const service = require('../services/account-security.service');
const { validateSecurityAction } = require('../validators/auth.validator');
const { clearSessionCookie } = require('../middleware/require-auth');
const { pool } = require('../config/database');

// แสดงอีเมลที่กำลังรอการยืนยัน
async function pending(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[row]]
    // CRUD: อ่านคอลัมน์ email จากตาราง email_change_tokens; เงื่อนไข user_id = ? AND session_version = ? AND expir...; ค่า req.authUser.id, req.session.sessionVersion
    const [[row]] = await pool.execute(
        'SELECT new_email AS email FROM email_change_tokens WHERE user_id = ? AND session_version = ? AND expires_at > UTC_TIMESTAMP()',
        [req.authUser.id, req.session.sessionVersion]);
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.set('Cache-Control', 'no-store').json({ success: true, data: { pendingEmail: row?.email || null } });
}

// เรียกงานที่เปลี่ยนข้อมูลแล้วส่งผลตอบกลับ
function mutate(action) {
  // ค่าที่รับมา: action

    // ส่ง ฟังก์ชันที่จะเรียกใช้ภายหลัง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return async (req, res) => {
        // เรียก validateSecurityAction() โดยส่ง action, req.body แล้วเก็บผลไว้ใน input
        const input = validateSecurityAction(action, req.body);
        // ถ้า input.ok เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
        if (!input.ok) return res.status(input.status).json({ success: false, error: { code: input.code }, message: 'ข้อมูลคำขอไม่ถูกต้อง' });
        // เก็บ ค่า req.authUser ไว้ใน { id }
        const { id } = req.authUser;
        // เก็บ ค่า req.session.sessionVersion ไว้ใน version
        const version = req.session.sessionVersion;
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
            // ถ้า action เท่ากับ “requestEmail” ให้ทำคำสั่งในเงื่อนไขนี้
            if (action === 'requestEmail') {
                // เรียก service.requestEmail() โดยส่ง id, version, input.password และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
                await service.requestEmail(id, version, input.password, input.email);
                // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return res.json({ success: true, data: { pendingEmail: input.email } });
            }
            // เก็บ ออบเจ็กต์ที่รวม ไว้ใน data
            const data = {};
            // ถ้า action เท่ากับ “confirmEmail” ให้ทำคำสั่งในเงื่อนไขนี้
            if (action === 'confirmEmail') data.notificationAccepted = await service.confirmEmail(id, version, input.token);
            else await service.deactivate(id, version, input.password);
            // The committed version change also rejects any session surviving a store failure.
            // เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject ก่อนทำคำสั่งถัดไป
            await new Promise(resolve => req.session.destroy(resolve));
            // เรียก clearSessionCookie() โดยส่ง res
            clearSessionCookie(res);
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.json({ success: true, data });
        } catch (error) {
            // ถ้า error.status เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
            if (error.status) return res.status(error.status).json({ success: false, error: { code: error.code }, message: error.message });
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(500).json({ success: false, error: { code: 'ACCOUNT_UPDATE_FAILED' }, message: 'ไม่สามารถแก้ไขบัญชีได้' });
        }
    };
}

module.exports = { pending, mutate };
