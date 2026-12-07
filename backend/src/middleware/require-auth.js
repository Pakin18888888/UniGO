
'use strict';

const { pool } = require('../config/database');

function clearSessionCookie(res) {
    res.clearCookie('unigo.sid', {
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
    });
}

async function requireAuth(req, res, next) {
    const userId = req.session?.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'กรุณาเข้าสู่ระบบก่อน'
        });
    }

    try {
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

        const user = rows[0];

        const valid =
            user &&
            Number(user.is_active) === 1 &&
            Number(user.session_version) ===
            Number(req.session.sessionVersion);

        if (!valid) {
            return req.session.destroy(error => {
                if (error) return next(error);

                clearSessionCookie(res);

                return res.status(401).json({
                    success: false,
                    message: 'Session ไม่ถูกต้องหรือหมดสิทธิ์ใช้งาน'
                });
            });
        }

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

        next();
    } catch (error) {
        next(error);
    }
}

module.exports = { requireAuth, clearSessionCookie };