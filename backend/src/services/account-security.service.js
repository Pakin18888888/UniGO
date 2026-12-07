'use strict';

const { randomBytes, createHash } = require('node:crypto');
const { pool } = require('../config/database');
const { lockAndVerifyPassword, createAuthError } = require('./auth.service');
const mail = require('./mail.service');

function digest(token) {
    return createHash('sha256').update(token).digest('hex');
}

async function transaction(work) {
    const db = await pool.getConnection();
    try {
        await db.beginTransaction();
        const result = await work(db);
        await db.commit();
        return result;
    } catch (error) {
        await db.rollback();
        throw error;
    } finally {
        db.release();
    }
}

async function requestEmail(id, version, password, email) {
    const token = randomBytes(32).toString('hex');
    const hash = digest(token);
    await transaction(async db => {
        const user = await lockAndVerifyPassword(db, id, version, password);
        if (user.email.toLowerCase() === email) throw createAuthError(422, 'EMAIL_UNCHANGED', 'กรุณาใช้อีเมลใหม่');
        const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
        if (existing.length) throw createAuthError(409, 'EMAIL_UNAVAILABLE', 'ไม่สามารถใช้อีเมลนี้ได้');
        await db.execute('DELETE FROM email_change_tokens WHERE user_id = ?', [id]);
        await db.execute(
            `INSERT INTO email_change_tokens (user_id, new_email, token_hash, session_version, expires_at)
             VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE))`,
            [id, email, hash, version]);
    });
    try {
        await mail.sendVerification(email, token);
    } catch {
        await pool.execute('DELETE FROM email_change_tokens WHERE user_id = ? AND token_hash = ?', [id, hash]);
        throw createAuthError(503, 'MAIL_UNAVAILABLE', 'ส่งลิงก์ยืนยันไม่สำเร็จ');
    }
}

async function confirmEmail(id, version, token) {
    const oldEmail = await transaction(async db => {
        const [[user]] = await db.execute('SELECT email, is_active, session_version FROM users WHERE id = ? FOR UPDATE', [id]);
        if (!user?.is_active || String(user.session_version) !== String(version)) {
            throw createAuthError(401, 'SESSION_INVALID', 'กรุณาเข้าสู่ระบบใหม่');
        }
        const [[pending]] = await db.execute(
            `SELECT new_email FROM email_change_tokens WHERE user_id = ? AND token_hash = ?
             AND session_version = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE`, [id, digest(token), version]);
        if (!pending) throw createAuthError(400, 'INVALID_VERIFICATION', 'ลิงก์ไม่ถูกต้องหรือหมดอายุ');
        try {
            await db.execute('UPDATE users SET email = ?, email_verified_at = UTC_TIMESTAMP(), session_version = session_version + 1 WHERE id = ?', [pending.new_email, id]);
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') throw createAuthError(409, 'EMAIL_UNAVAILABLE', 'ไม่สามารถใช้อีเมลนี้ได้');
            throw error;
        }
        await db.execute('DELETE FROM email_change_tokens WHERE user_id = ?', [id]);
        await db.execute('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL', [id]);
        return user.email;
    });
    try { await mail.sendChangeNotice(oldEmail); return true; }
    catch { return false; } // Account change already committed.
}

async function deactivate(id, version, password) {
    await transaction(async db => {
        const user = await lockAndVerifyPassword(db, id, version, password);
        if (user.role !== 'user') throw createAuthError(403, 'PRIVILEGED_ACCOUNT', 'ผู้ดูแลระบบปิดบัญชีที่นี่ไม่ได้');
        await db.execute('UPDATE users SET is_active = 0, session_version = session_version + 1 WHERE id = ?', [id]);
        await db.execute('DELETE FROM email_change_tokens WHERE user_id = ?', [id]);
        await db.execute('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL', [id]);
    });
}

module.exports = { requestEmail, confirmEmail, deactivate };
