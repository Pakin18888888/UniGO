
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
         (user_id, first_name, last_name)
       VALUES (?, ?, ?)`,
            [userId, data.firstName, data.lastName]
        );

        await connection.commit();

        return {
            id: String(userId),
            username: data.username,
            email: data.email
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
       id,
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


module.exports = {
    registerUser,
    loginUser
};