// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ

'use strict';

const { randomBytes, createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { sendResetEmail } = require('./mail.service');

// แฮชโทเคนก่อนนำไปเก็บหรือเทียบค่า
function hashToken(token) {
  // ค่าที่รับมา: token = โทเคนสำหรับตรวจคำขอ

    // ส่ง เรียก createHash('sha256') .update(token).digest() โดยส่ง “hex” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return createHash('sha256')
        .update(token)
        .digest('hex');
}

// Forgot Password
// ขอส่งลิงก์สำหรับตั้งรหัสผ่านใหม่
async function requestPasswordReset(email) {
  // ค่าที่รับมา: email

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, email จากตาราง users; เงื่อนไข email = ? AND is_active = 1; ค่า email
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, email
     FROM users
     WHERE email = ? AND is_active = 1
     LIMIT 1`,
        [email]
    );

    // Never reveal whether an account exists.
    // ถ้า rows.length เท่ากับ 0 ให้จบฟังก์ชันตรงนี้
    if (rows.length === 0) return;

    // เก็บ ค่า rows[0] ไว้ใน user
    const user = rows[0];
    // เรียก randomBytes(32).toString() โดยส่ง “hex” แล้วเก็บผลไว้ใน token
    const token = randomBytes(32).toString('hex');
    // เรียก hashToken() เพื่อแฮชโทเคนก่อนนำไปเก็บหรือเทียบค่า แล้วเก็บผลไว้ใน tokenHash
    const tokenHash = hashToken(token);

    // Store only the hash; expiry is recorded in UTC.
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [inserted]
    // CRUD: เพิ่มข้อมูลลงตาราง password_reset_tokens ในคอลัมน์ user_id, token_hash, expires_at; ค่า tokenHash, user.id, email
    const [inserted] = await pool.execute(
        `INSERT INTO password_reset_tokens
       (user_id, token_hash, expires_at)
     SELECT id, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) FROM users WHERE id = ? AND email = ? AND is_active = 1 LOCK IN SHARE MODE`,
        [tokenHash, user.id, email]
    );

    // ถ้า inserted.affectedRows เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!inserted.affectedRows) return;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก sendResetEmail() โดยส่ง user.email, token และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await sendResetEmail(user.email, token);
    } catch (error) {
        // Avoid leaving an undelivered usable token.
        // เรียก pool.execute( `DELETE FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL`, [to.catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        // CRUD: ลบข้อมูลจากตาราง password_reset_tokens; กรอง token_hash = ? AND used_at IS NULL; ค่า tokenHash
        await pool.execute(
            `DELETE FROM password_reset_tokens
       WHERE token_hash = ? AND used_at IS NULL`,
            [tokenHash]
        ).catch(() => { });

        // เรียก console.error() โดยส่ง “Reset email delivery failed:”, error.code || 'MAIL_ERROR'
        console.error('Reset email delivery failed:', error.code || 'MAIL_ERROR');
    }
}

// Reset Password
// ตรวจคำขอแล้วตั้งรหัสผ่านใหม่
async function resetPassword(token, newPassword) {
  // ค่าที่รับมา: token = โทเคนสำหรับตรวจคำขอ / newPassword = รหัสผ่านใหม่

    // เรียก hashToken() เพื่อแฮชโทเคนก่อนนำไปเก็บหรือเทียบค่า แล้วเก็บผลไว้ใน tokenHash
    const tokenHash = hashToken(token);
    // รอแฮชข้อมูลให้เป็นค่าที่ใช้ตรวจเทียบโดยไม่เก็บข้อความเดิม แล้วเก็บผลไว้ใน passwordHash
    const passwordHash = await bcrypt.hash(newPassword, 12);

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, user_id, used_at, expires_at จากตาราง password_reset_tokens; เงื่อนไข token_hash = ?; ค่า tokenHash
        const [rows] = await connection.execute(
            `SELECT
         id,
         CAST(user_id AS CHAR) AS user_id,
         used_at,
         expires_at
       FROM password_reset_tokens
       WHERE token_hash = ?`,
            [tokenHash]
        );

        // เก็บ ค่า rows[0] ไว้ใน record
        const record = rows[0];

        // ถ้า record เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!record) {
            // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
            await connection.rollback();
            // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return false;
        }

        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: อ่านคอลัมน์ id จากตาราง users; เงื่อนไข id = ?; ค่า record.user_id
        await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [record.user_id]);
        // Verify expiry using the same UTC clock as insertion.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [validRows]
        // CRUD: อ่านคอลัมน์ id จากตาราง password_reset_tokens; เงื่อนไข id = ? AND used_at IS NULL AND expires_at > U...; ค่า record.id
        const [validRows] = await connection.execute(
            `SELECT id
       FROM password_reset_tokens
       WHERE id = ?
         AND used_at IS NULL
         AND expires_at > UTC_TIMESTAMP() FOR UPDATE`,
            [record.id]
        );

        // ถ้า validRows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (validRows.length === 0) {
            // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
            await connection.rollback();
            // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return false;
        }

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [updated]
        // CRUD: แก้ไขตาราง users; กำหนด password_hash = ?, session_version = session_version + 1; กรอง id = ? AND is_active = 1; ค่า passwordHash, record.user_id
        const [updated] = await connection.execute(
            `UPDATE users
       SET password_hash = ?,
           session_version = session_version + 1
       WHERE id = ? AND is_active = 1`,
            [passwordHash, record.user_id]
        );

        // ถ้า updated.affectedRows ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (updated.affectedRows !== 1) {
            // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
            await connection.rollback();
            // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return false;
        }

        // Invalidate all unused reset tokens for this account.
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง password_reset_tokens; กำหนด used_at = UTC_TIMESTAMP(); กรอง user_id = ? AND used_at IS NULL; ค่า record.user_id
        await connection.execute(
            `UPDATE password_reset_tokens
       SET used_at = UTC_TIMESTAMP()
       WHERE user_id = ? AND used_at IS NULL`,
            [record.user_id]
        );

        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return true;
    } catch (error) {
        // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback();
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

module.exports = {
    requestPasswordReset,
    resetPassword
};
