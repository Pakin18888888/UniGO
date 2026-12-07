
'use strict';

const { randomBytes, createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { sendResetEmail } = require('./mail.service');

function hashToken(token) {
    return createHash('sha256')
        .update(token)
        .digest('hex');
}

// Forgot Password
async function requestPasswordReset(email) {
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, email
     FROM users
     WHERE email = ? AND is_active = 1
     LIMIT 1`,
        [email]
    );

    // Never reveal whether an account exists.
    if (rows.length === 0) return;

    const user = rows[0];
    const token = randomBytes(32).toString('hex');
    const tokenHash = hashToken(token);

    // Store only the hash; expiry is recorded in UTC.
    const [inserted] = await pool.execute(
        `INSERT INTO password_reset_tokens
       (user_id, token_hash, expires_at)
     SELECT id, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) FROM users WHERE id = ? AND email = ? AND is_active = 1 LOCK IN SHARE MODE`,
        [tokenHash, user.id, email]
    );

    if (!inserted.affectedRows) return;
    try {
        await sendResetEmail(user.email, token);
    } catch (error) {
        // Avoid leaving an undelivered usable token.
        await pool.execute(
            `DELETE FROM password_reset_tokens
       WHERE token_hash = ? AND used_at IS NULL`,
            [tokenHash]
        ).catch(() => { });

        console.error('Reset email delivery failed:', error.code || 'MAIL_ERROR');
    }
}

// Reset Password
async function resetPassword(token, newPassword) {
    const tokenHash = hashToken(token);
    const passwordHash = await bcrypt.hash(newPassword, 12);

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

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

        const record = rows[0];

        if (!record) {
            await connection.rollback();
            return false;
        }

        await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [record.user_id]);
        // Verify expiry using the same UTC clock as insertion.
        const [validRows] = await connection.execute(
            `SELECT id
       FROM password_reset_tokens
       WHERE id = ?
         AND used_at IS NULL
         AND expires_at > UTC_TIMESTAMP() FOR UPDATE`,
            [record.id]
        );

        if (validRows.length === 0) {
            await connection.rollback();
            return false;
        }

        const [updated] = await connection.execute(
            `UPDATE users
       SET password_hash = ?,
           session_version = session_version + 1
       WHERE id = ? AND is_active = 1`,
            [passwordHash, record.user_id]
        );

        if (updated.affectedRows !== 1) {
            await connection.rollback();
            return false;
        }

        // Invalidate all unused reset tokens for this account.
        await connection.execute(
            `UPDATE password_reset_tokens
       SET used_at = UTC_TIMESTAMP()
       WHERE user_id = ? AND used_at IS NULL`,
            [record.user_id]
        );

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    requestPasswordReset,
    resetPassword
};
