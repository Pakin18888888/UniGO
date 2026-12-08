// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   digest, transaction
// อ่านข้อมูลและเรียก API
//   requestEmail
// บันทึกและเปลี่ยนข้อมูล
//   confirmEmail, deactivate

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const { randomBytes, createHash } = require('node:crypto');
const { pool } = require('../config/database');
const { lockAndVerifyPassword, createAuthError } = require('./auth.service');
const mail = require('./mail.service');

// แปลงข้อมูลเป็นค่าแฮชสำหรับตรวจเทียบ
function digest(token) {
  // ค่าที่รับมา: token = โทเคนสำหรับตรวจคำขอ

    // ส่ง เรียก createHash('sha256').update(token).digest() เพื่อแปลงข้อมูลเป็นค่าแฮชสำหรับตรวจเทียบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return createHash('sha256').update(token).digest('hex');
}

// ทำรายการฐานข้อมูลให้สำเร็จหรือยกเลิกเป็นชุดเดียวกัน
async function transaction(work) {
  // ค่าที่รับมา: work

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน db
    const db = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await db.beginTransaction();
        // รอเรียก work() โดยส่ง db และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await work(db);
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await db.commit();
        // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return result;
    } catch (error) {
        // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
        await db.rollback();
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        db.release();
    }
}

// ตรวจอีเมลใหม่และขอส่งลิงก์ยืนยันการเปลี่ยนอีเมล
async function requestEmail(id, version, password, email) {
  // ค่าที่รับมา: id = รหัสรายการ / version / password = รหัสผ่านที่กรอก / email

    // เรียก randomBytes(32).toString() โดยส่ง “hex” แล้วเก็บผลไว้ใน token
    const token = randomBytes(32).toString('hex');
    // เรียก digest() เพื่อแปลงข้อมูลเป็นค่าแฮชสำหรับตรวจเทียบ แล้วเก็บผลไว้ใน hash
    const hash = digest(token);
    // เรียก transaction() เพื่อทำรายการฐานข้อมูลให้สำเร็จหรือยกเลิกเป็นชุดเดียวกัน ก่อนทำคำสั่งถัดไป
    await transaction(async db => {
        // รอเรียก lockAndVerifyPassword() โดยส่ง db, id, version และรอให้เสร็จ แล้วเก็บผลไว้ใน user
        const user = await lockAndVerifyPassword(db, id, version, password);
        // ถ้า user.email.toLowerCase() เท่ากับ email ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (user.email.toLowerCase() === email) throw createAuthError(422, 'EMAIL_UNCHANGED', 'กรุณาใช้อีเมลใหม่');
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [existing]
        // CRUD: อ่านคอลัมน์ id จากตาราง users; เงื่อนไข email = ?; ค่า email
        const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
        // ถ้า existing.length เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (existing.length) throw createAuthError(409, 'EMAIL_UNAVAILABLE', 'ไม่สามารถใช้อีเมลนี้ได้');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: ลบข้อมูลจากตาราง email_change_tokens; กรอง user_id = ?; ค่า id
        await db.execute('DELETE FROM email_change_tokens WHERE user_id = ?', [id]);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await db.execute(
            `INSERT INTO email_change_tokens (user_id, new_email, token_hash, session_version, expires_at)
             VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE))`,
            [id, email, hash, version]);
    });
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก mail.sendVerification() โดยส่ง email, token และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await mail.sendVerification(email, token);
    } catch {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: ลบข้อมูลจากตาราง email_change_tokens; กรอง user_id = ? AND token_hash = ?; ค่า id, hash
        await pool.execute('DELETE FROM email_change_tokens WHERE user_id = ? AND token_hash = ?', [id, hash]);
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createAuthError(503, 'MAIL_UNAVAILABLE', 'ส่งลิงก์ยืนยันไม่สำเร็จ');
    }
}

// ตรวจลิงก์ยืนยันแล้วเปลี่ยนอีเมลบัญชี
async function confirmEmail(id, version, token) {
  // ค่าที่รับมา: id = รหัสรายการ / version / token = โทเคนสำหรับตรวจคำขอ

    // รอเรียก transaction() เพื่อทำรายการฐานข้อมูลให้สำเร็จหรือยกเลิกเป็นชุดเดียวกัน แล้วเก็บผลไว้ใน oldEmail
    const oldEmail = await transaction(async db => {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[user]]
        // CRUD: อ่านคอลัมน์ email, is_active, session_version จากตาราง users; เงื่อนไข id = ?; ค่า id
        const [[user]] = await db.execute('SELECT email, is_active, session_version FROM users WHERE id = ? FOR UPDATE', [id]);
        // ถ้า user?.is_active เป็นค่าว่างหรือ false หรือ String(user.session_version) ไม่เท่ากับ String(version) ให้ทำคำสั่งในเงื่อนไขนี้
        if (!user?.is_active || String(user.session_version) !== String(version)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createAuthError(401, 'SESSION_INVALID', 'กรุณาเข้าสู่ระบบใหม่');
        }
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[pending]]
        // CRUD: อ่านคอลัมน์ new_email จากตาราง email_change_tokens; เงื่อนไข user_id = ? AND token_hash = ? AND session_ve...; ค่า id, digest(token), version
        const [[pending]] = await db.execute(
            `SELECT new_email FROM email_change_tokens WHERE user_id = ? AND token_hash = ?
             AND session_version = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE`, [id, digest(token), version]);
        // ถ้า pending เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!pending) throw createAuthError(400, 'INVALID_VERIFICATION', 'ลิงก์ไม่ถูกต้องหรือหมดอายุ');
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง users; กำหนด email = ?, email_verified_at = UTC_TIMESTAMP(), session...; กรอง id = ?; ค่า pending.new_email, id
            await db.execute('UPDATE users SET email = ?, email_verified_at = UTC_TIMESTAMP(), session_version = session_version + 1 WHERE id = ?', [pending.new_email, id]);
        } catch (error) {
            // ถ้า error.code เท่ากับ “ER_DUP_ENTRY” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (error.code === 'ER_DUP_ENTRY') throw createAuthError(409, 'EMAIL_UNAVAILABLE', 'ไม่สามารถใช้อีเมลนี้ได้');
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: ลบข้อมูลจากตาราง email_change_tokens; กรอง user_id = ?; ค่า id
        await db.execute('DELETE FROM email_change_tokens WHERE user_id = ?', [id]);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await db.execute('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL', [id]);
        // ส่ง ค่า user.email กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return user.email;
    });
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { await mail.sendChangeNotice(oldEmail); return true; }
    catch { return false; } // Account change already committed.
}

// ปิดใช้งานบัญชีและยกเลิก session ที่เกี่ยวข้อง
async function deactivate(id, version, password) {
  // ค่าที่รับมา: id = รหัสรายการ / version / password = รหัสผ่านที่กรอก

    // เรียก transaction() เพื่อทำรายการฐานข้อมูลให้สำเร็จหรือยกเลิกเป็นชุดเดียวกัน ก่อนทำคำสั่งถัดไป
    await transaction(async db => {
        // รอเรียก lockAndVerifyPassword() โดยส่ง db, id, version และรอให้เสร็จ แล้วเก็บผลไว้ใน user
        const user = await lockAndVerifyPassword(db, id, version, password);
        // ถ้า user.role ไม่เท่ากับ “user” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (user.role !== 'user') throw createAuthError(403, 'PRIVILEGED_ACCOUNT', 'ผู้ดูแลระบบปิดบัญชีที่นี่ไม่ได้');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง users; กำหนด is_active = 0, session_version = session_version + 1; กรอง id = ?; ค่า id
        await db.execute('UPDATE users SET is_active = 0, session_version = session_version + 1 WHERE id = ?', [id]);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await db.execute('DELETE FROM email_change_tokens WHERE user_id = ?', [id]);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง password_reset_tokens; กำหนด used_at = UTC_TIMESTAMP(); กรอง user_id = ? AND used_at IS NULL; ค่า id
        await db.execute('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL', [id]);
    });
}

module.exports = { requestEmail, confirmEmail, deactivate };
