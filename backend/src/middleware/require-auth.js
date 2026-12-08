// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ

'use strict';

const { pool } = require('../config/database');

// ล้างคุกกี้ session ของบัญชี
function clearSessionCookie(res) {
  // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก res.clearCookie() โดยส่ง “unigo.sid”, { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production' }
    res.clearCookie('unigo.sid', {
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
    });
}

// ตรวจว่ามีบัญชีที่เข้าสู่ระบบและยังใช้งานได้
async function requireAuth(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // เก็บ req.session?.userId ไว้ใน userId
    const userId = req.session?.userId;

    // ถ้า userId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!userId) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(401).json({
            success: false,
            message: 'กรุณาเข้าสู่ระบบก่อน'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, username, email, role, is_active, session_version, ... จากตาราง users, profiles; เงื่อนไข u.id = ?; ค่า String(userId)
        const [rows] = await pool.execute(
            `SELECT
         CAST(u.id AS CHAR) AS id, u.username, u.email,
         u.role, u.is_active, u.session_version,
         p.first_name, p.last_name, p.display_name
       FROM users AS u
       LEFT JOIN profiles AS p ON p.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
            [String(userId)]
        );

        // เก็บ ค่า rows[0] ไว้ใน user
        const user = rows[0];

        // เก็บ ผลตรวจเงื่อนไข user เป็นจริงหรือมีค่า และ Number(user.is_active) เท่ากับ 1 และ Number(user.session_version) เท่ากับ Number(req.session.sessionVersion) ไว้ใน valid
        const valid =
            user &&
            Number(user.is_active) === 1 &&
            Number(user.session_version) ===
            Number(req.session.sessionVersion);

        // ถ้า valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!valid) {
            // ส่ง เรียก req.session.destroy() โดยส่ง error => { if (error) return next(error); clearSessionCookie(res); return res.status(401).json( กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return req.session.destroy(error => {
                // ถ้า error เป็นจริงหรือมีค่า ให้ส่ง next(error) กลับไปทันที
                if (error) return next(error);

                // เรียก clearSessionCookie() เพื่อล้างคุกกี้ session ของบัญชี
                clearSessionCookie(res);

                // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return res.status(401).json({
                    success: false,
                    message: 'Session ไม่ถูกต้องหรือหมดสิทธิ์ใช้งาน'
                });
            });
        }

        // เก็บ ออบเจ็กต์ที่รวม id, username, email, role, profile ไว้ใน req.authUser
        req.authUser = {
            id: String(user.id),
            username: user.username,
            email: user.email,
            role: user.role,
            profile: {
                firstName: user.first_name,
                lastName: user.last_name,
                displayName: user.display_name
            }
        };

        // เรียก next()
        next();
    } catch (error) {
        // เรียก next() โดยส่ง error
        next(error);
    }
}

module.exports = { requireAuth, clearSessionCookie };