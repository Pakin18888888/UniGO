// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const { pool } = require('../config/database');

const {
    clearSessionCookie
} = require('./require-auth');

// อ่านบัญชีจาก session ถ้ามี โดยยังยอมให้ผู้เยี่ยมชมผ่านได้
async function optionalAuth(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // เก็บ null ไว้ใน req.authUser
    req.authUser = null;

    // เก็บ req.session?.userId ไว้ใน userId
    const userId = req.session?.userId;

    // ถ้า userId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!userId) {
        // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return next();
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, username, role, is_active, session_version จากตาราง users; เงื่อนไข id = ?; ค่า String(userId)
        const [rows] = await pool.execute(
            `SELECT
                CAST(id AS CHAR) AS id,
                username,
                role,
                is_active,
                session_version
             FROM users
             WHERE id = ?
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
            // ส่ง เรียก req.session.destroy() โดยส่ง error => { if (error) { return next(error); } clearSessionCookie(res); return next(); } กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return req.session.destroy(error => {
                // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (error) {
                    // ส่ง เรียก next() โดยส่ง error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                    return next(error);
                }

                // เรียก clearSessionCookie() โดยส่ง res
                clearSessionCookie(res);

                // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return next();
            });
        }

        // เก็บ ออบเจ็กต์ที่รวม id, username, role ไว้ใน req.authUser
        req.authUser = {
            id: user.id,
            username: user.username,
            role: user.role
        };

        // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return next();

    } catch (error) {
        // ส่ง เรียก next() โดยส่ง error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return next(error);
    }
}

module.exports = {
    optionalAuth
};