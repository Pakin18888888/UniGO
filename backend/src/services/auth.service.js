
'use strict';

const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');

async function registerUser(data) {
    // Hash ก่อนเริ่ม Transaction เพื่อลดเวลาล็อกฐานข้อมูล
    const passwordHash = await bcrypt.hash(data.password, 12);

    let connection;

    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // สร้างบัญชีผู้ใช้
        const [result] = await connection.execute(
            `INSERT INTO users
         (username, email, password_hash)
       VALUES (?, ?, ?)`,
            [data.username, data.email, passwordHash]
        );

        const userId = result.insertId;

        // สร้าง Profile ด้วย user_id เดียวกัน
        await connection.execute(
            `INSERT INTO profiles
         (user_id, first_name, last_name, display_name)
       VALUES (?, ?, ?, ?)`,
            [userId, data.firstName, data.lastName, data.nickname]
        );

        await connection.commit();

        return {
            id: String(userId),
            username: data.username,
            email: data.email,
            role: 'user',
            sessionVersion: 0
        };

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        throw error;

    } finally {
        if (connection) {
            connection.release();
        }
    }
}


async function loginUser(identifier, password) {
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

    const user = rows[0];

    if (!user || Number(user.is_active) !== 1) {
        return null;
    }

    const validPassword = await bcrypt.compare(
        password,
        user.password_hash
    );

    if (!validPassword) {
        return null;
    }

    return {
        id: String(user.id),
        username: user.username,
        email: user.email,
        role: user.role,
        sessionVersion: Number(user.session_version)
    };
}

function createAuthError(status, code, message) {
    const error = new Error(message);
    error.status = status;
    error.code = code;
    return error;
}

async function lockAndVerifyPassword(connection, userId, sessionVersion, currentPassword) {
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, email, role, password_hash, is_active, session_version
         FROM users WHERE id = ? FOR UPDATE`,
        [String(userId)]
    );
    const user = rows[0];
    if (!user || Number(user.is_active) !== 1 ||
        String(user.session_version) !== String(sessionVersion)) {
        throw createAuthError(401, 'SESSION_INVALID', 'Session ไม่ถูกต้องหรือหมดสิทธิ์ใช้งาน');
    }
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
        throw createAuthError(403, 'CURRENT_PASSWORD_INVALID', 'รหัสผ่านปัจจุบันไม่ถูกต้อง');
    }
    return user;
}

async function changeUsername(userId, sessionVersion, currentPassword, newUsername) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await lockAndVerifyPassword(connection, userId, sessionVersion, currentPassword);
        const [updated] = await connection.execute(
            'UPDATE users SET username = ? WHERE id = ?',
            [newUsername, String(userId)]
        );
        if (updated.affectedRows !== 1) {
            throw createAuthError(401, 'SESSION_INVALID', 'ไม่พบบัญชีที่ใช้งาน');
        }
        await connection.commit();
        return { id: String(userId), username: newUsername };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function changePassword(userId, sessionVersion, currentPassword, newPassword) {
    // Hash before taking the row lock so bcrypt work does not extend lock time.
    const passwordHash = await bcrypt.hash(newPassword, 12);
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const user = await lockAndVerifyPassword(
            connection, userId, sessionVersion, currentPassword
        );
        if (await bcrypt.compare(newPassword, user.password_hash)) {
            throw createAuthError(422, 'PASSWORD_UNCHANGED', 'รหัสผ่านใหม่ต้องต่างจากรหัสผ่านปัจจุบัน');
        }
        const [updated] = await connection.execute(
            `UPDATE users
             SET password_hash = ?, session_version = session_version + 1
             WHERE id = ? AND session_version = ? AND is_active = 1`,
            [passwordHash, String(userId), String(sessionVersion)]
        );
        if (updated.affectedRows !== 1) {
            throw createAuthError(401, 'SESSION_INVALID', 'Session ไม่ถูกต้องหรือหมดสิทธิ์ใช้งาน');
        }
        await connection.commit();
        return { id: String(userId) };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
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
