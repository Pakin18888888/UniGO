// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

// อนุญาตเฉพาะบัญชีที่มีสิทธิ์แอดมิน
function requireAdmin(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // เรียก res.setHeader() โดยส่ง “Cache-Control”, “no-store”
    res.setHeader('Cache-Control', 'no-store');
    // ถ้า req.authUser?.role ไม่เท่ากับ “admin” ให้ทำคำสั่งในเงื่อนไขนี้
    if (req.authUser?.role !== 'admin') {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(403).json({
            success: false,
            message: 'You do not have permission to access this resource.',
            errors: [{ code: 'ADMIN_ACCESS_DENIED' }]
        });
    }
    // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return next();
}

module.exports = { requireAdmin };
