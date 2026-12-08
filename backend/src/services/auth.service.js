// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   registerUser, loginUser, createAuthError, changeUsername
//   changePassword
// ตรวจข้อมูลและสิทธิ์
//   lockAndVerifyPassword


'use strict';

const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');

// สร้างบัญชีผู้ใช้หลังตรวจข้อมูลสมัคร
async function registerUser(data) {
  // ค่าที่รับมา: data = ข้อมูลที่จะนำไปใช้

  // สร้างบัญชีกับโปรไฟล์ใน transaction เดียวกัน ถ้าบันทึกส่วนใดไม่สำเร็จต้องไม่เหลือบัญชีครึ่งชุด

    // Hash ก่อนเริ่ม Transaction เพื่อลดเวลาล็อกฐานข้อมูล
    const passwordHash = await bcrypt.hash(data.password, 12);

    // เตรียมตัวแปร connection ไว้รับค่าภายหลัง
    let connection;

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เก็บ ผลจาก ขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ ไว้ใน connection
        connection = await pool.getConnection();
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // สร้างบัญชีผู้ใช้
        // CRUD: เพิ่มข้อมูลลงตาราง users ในคอลัมน์ username, email, password_hash; ค่า data.username, data.email, passwordHash
        const [result] = await connection.execute(
            `INSERT INTO users
         (username, email, password_hash)
       VALUES (?, ?, ?)`,
            [data.username, data.email, passwordHash]
        );

        // เก็บ ค่า result.insertId ไว้ใน userId
        const userId = result.insertId;

        // สร้าง Profile ด้วย user_id เดียวกัน
        // CRUD: เพิ่มข้อมูลลงตาราง profiles ในคอลัมน์ user_id, first_name, last_name, display_name; ค่า userId, data.firstName, data.lastName, data.nickname
        await connection.execute(
            `INSERT INTO profiles
         (user_id, first_name, last_name, display_name)
       VALUES (?, ?, ?, ?)`,
            [userId, data.firstName, data.lastName, data.nickname]
        );

        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();

        // ส่ง ออบเจ็กต์ที่รวม id, username, email, role, sessionVersion กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            id: String(userId),
            username: data.username,
            email: data.email,
            role: 'user',
            sessionVersion: 0
        };

    } catch (error) {
        // ถ้า connection เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (connection) {
            // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
            await connection.rollback();
        }

        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;

    } finally {
        // ถ้า connection เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (connection) {
            // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
            connection.release();
        }
    }
}


// ตรวจรหัสผ่านแล้วเตรียมข้อมูลบัญชีสำหรับ session
async function loginUser(identifier, password) {
  // ค่าที่รับมา: identifier = ชื่อผู้ใช้หรืออีเมลสำหรับเข้าสู่ระบบ / password = รหัสผ่านที่กรอก

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, username, email, password_hash, role, is_active, ... จากตาราง users; เงื่อนไข username = ? OR email = ?; ค่า identifier, identifier
    const [rows] = await pool.execute(
        `SELECT
       CAST(id AS CHAR) AS id,
       username,
       email,
       password_hash,
       role,
       is_active,
       session_version
     FROM users
     WHERE username = ? OR email = ?
     LIMIT 1`,
        [identifier, identifier]
    );

    // เก็บ ค่า rows[0] ไว้ใน user
    const user = rows[0];

    // ถ้า user เป็นค่าว่างหรือ false หรือ Number(user.is_active) ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!user || Number(user.is_active) !== 1) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }

    // รอตรวจรหัสผ่านที่กรอกกับค่าแฮชที่เก็บไว้ แล้วเก็บผลไว้ใน validPassword
    const validPassword = await bcrypt.compare(
        password,
        user.password_hash
    );

    // ถ้า validPassword เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validPassword) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }

    // ส่ง ออบเจ็กต์ที่รวม id, username, email, role, sessionVersion กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        id: String(user.id),
        username: user.username,
        email: user.email,
        role: user.role,
        sessionVersion: Number(user.session_version)
    };
}

// สร้างข้อผิดพลาดพร้อมรหัสและสถานะของงานบัญชี
function createAuthError(status, code, message) {
  // ค่าที่รับมา: status / code / message = ข้อความที่จะใช้แจ้งผล

    // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
    const error = new Error(message);
    // เก็บค่าจาก status ไว้ใน error.status
    error.status = status;
    // เก็บค่าจาก code ไว้ใน error.code
    error.code = code;
    // ส่งค่าใน error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return error;
}

// ล็อกข้อมูลบัญชีแล้วตรวจรหัสผ่านก่อนเปลี่ยนข้อมูลสำคัญ
async function lockAndVerifyPassword(connection, userId, sessionVersion, currentPassword) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / userId = รหัสผู้ใช้ / sessionVersion / currentPassword = รหัสผ่านเดิมสำหรับยืนยัน

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, email, role, password_hash, is_active, session_version จากตาราง users; เงื่อนไข id = ?; ค่า String(userId)
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, email, role, password_hash, is_active, session_version
         FROM users WHERE id = ? FOR UPDATE`,
        [String(userId)]
    );
    // เก็บ ค่า rows[0] ไว้ใน user
    const user = rows[0];
    // ถ้า user เป็นค่าว่างหรือ false หรือ Number(user.is_active) ไม่เท่ากับ 1 หรือ String(user.session_version) ไม่เท่ากับ String(sessionVersion) ให้ทำคำสั่งในเงื่อนไขนี้
    if (!user || Number(user.is_active) !== 1 ||
        String(user.session_version) !== String(sessionVersion)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createAuthError(401, 'SESSION_INVALID', 'Session ไม่ถูกต้องหรือหมดสิทธิ์ใช้งาน');
    }
    // ถ้า await bcrypt.compare(currentPassword, user.password_hash) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createAuthError(403, 'CURRENT_PASSWORD_INVALID', 'รหัสผ่านปัจจุบันไม่ถูกต้อง');
    }
    // ส่งค่าใน user กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return user;
}

// ขอเปลี่ยนชื่อผู้ใช้หลังยืนยันรหัสผ่านปัจจุบัน
async function changeUsername(userId, sessionVersion, currentPassword, newUsername) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / currentPassword = รหัสผ่านเดิมสำหรับยืนยัน / newUsername

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();
        // เรียก lockAndVerifyPassword() เพื่อล็อกข้อมูลบัญชีแล้วตรวจรหัสผ่านก่อนเปลี่ยนข้อมูลสำคัญ ก่อนทำคำสั่งถัดไป
        await lockAndVerifyPassword(connection, userId, sessionVersion, currentPassword);
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [updated]
        // CRUD: แก้ไขตาราง users; กำหนด username = ?; กรอง id = ?; ค่า newUsername, String(userId)
        const [updated] = await connection.execute(
            'UPDATE users SET username = ? WHERE id = ?',
            [newUsername, String(userId)]
        );
        // ถ้า updated.affectedRows ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (updated.affectedRows !== 1) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createAuthError(401, 'SESSION_INVALID', 'ไม่พบบัญชีที่ใช้งาน');
        }
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่ง ออบเจ็กต์ที่รวม id, username กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: String(userId), username: newUsername };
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

// ขอเปลี่ยนรหัสผ่านและยกเลิก session เดิมตามกติกาของระบบ
async function changePassword(userId, sessionVersion, currentPassword, newPassword) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / currentPassword = รหัสผ่านเดิมสำหรับยืนยัน / newPassword = รหัสผ่านใหม่

    // Hash before taking the row lock so bcrypt work does not extend lock time.
    // รอแฮชข้อมูลให้เป็นค่าที่ใช้ตรวจเทียบโดยไม่เก็บข้อความเดิม แล้วเก็บผลไว้ใน passwordHash
    const passwordHash = await bcrypt.hash(newPassword, 12);
    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();
        // รอเรียก lockAndVerifyPassword() เพื่อล็อกข้อมูลบัญชีแล้วตรวจรหัสผ่านก่อนเปลี่ยนข้อมูลสำคัญ แล้วเก็บผลไว้ใน user
        const user = await lockAndVerifyPassword(
            connection, userId, sessionVersion, currentPassword
        );
        // ถ้า await bcrypt.compare(newPassword, user.password_hash) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (await bcrypt.compare(newPassword, user.password_hash)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createAuthError(422, 'PASSWORD_UNCHANGED', 'รหัสผ่านใหม่ต้องต่างจากรหัสผ่านปัจจุบัน');
        }
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [updated]
        // CRUD: แก้ไขตาราง users; กำหนด password_hash = ?, session_version = session_version + 1; กรอง id = ? AND session_version = ? AND is_acti...; ค่า passwordHash, String(userId), String(sessionVersion)
        const [updated] = await connection.execute(
            `UPDATE users
             SET password_hash = ?, session_version = session_version + 1
             WHERE id = ? AND session_version = ? AND is_active = 1`,
            [passwordHash, String(userId), String(sessionVersion)]
        );
        // ถ้า updated.affectedRows ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (updated.affectedRows !== 1) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createAuthError(401, 'SESSION_INVALID', 'Session ไม่ถูกต้องหรือหมดสิทธิ์ใช้งาน');
        }
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่ง ออบเจ็กต์ที่รวม id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: String(userId) };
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
    lockAndVerifyPassword,
    createAuthError,
    registerUser,
    loginUser,
    changeUsername,
    changePassword
};
