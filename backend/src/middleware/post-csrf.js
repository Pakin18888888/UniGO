// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

// ตรวจโทเคนป้องกันคำขอปลอมก่อนแก้ข้อมูลโพสต์
function requirePostCsrf(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowedOrigins
    const allowedOrigins = new Set(
        (process.env.POST_ALLOWED_ORIGINS || '')
            .split(',')
            .map(value => value.trim())
            .filter(Boolean)
    );

    // ถ้า process.env.NODE_ENV เท่ากับ “development” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.NODE_ENV === 'development') {
        // เก็บ ค่า process.env.APP_PORT ถ้าเป็นค่าว่างหรือ false จึงใช้ 3000 ไว้ใน port
        const port = process.env.APP_PORT || 3000;
        // เรียก allowedOrigins.add() โดยส่ง `http://127.0.0.1:${port}`
        allowedOrigins.add(
            `http://127.0.0.1:${port}`
        );

        // เรียก allowedOrigins.add() โดยส่ง `http://localhost:${port}`
        allowedOrigins.add(
            `http://localhost:${port}`
        );
        // เก็บ ค่า process.env.APP_HOST ถ้าเป็นค่าว่างหรือ false จึงใช้ “127.0.0.1” ไว้ใน host
        const host = process.env.APP_HOST || '127.0.0.1';
        // ถ้า host ไม่เท่ากับ “0.0.0.0” และ host ไม่เท่ากับ “::” ให้ทำคำสั่งในเงื่อนไขนี้
        if (host !== '0.0.0.0' && host !== '::') allowedOrigins.add(`http://${host}:${port}`);
    }

    // เรียก req.get() โดยส่ง “Origin” แล้วเก็บผลไว้ใน origin
    const origin = req.get('Origin');

    // ถ้า origin เป็นจริงหรือมีค่า และ allowedOrigins.has(origin) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (origin && !allowedOrigins.has(origin)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(403).json({
            success: false,
            message: 'Request origin is not allowed.'
        });
    }

    // ถ้า req.get('X-UniGO-CSRF') ไม่เท่ากับ “1” ให้ทำคำสั่งในเงื่อนไขนี้
    if (req.get('X-UniGO-CSRF') !== '1') {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(403).json({
            success: false,
            message: 'CSRF protection check failed.'
        });
    }

    // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return next();
}

module.exports = {
    requirePostCsrf
};
