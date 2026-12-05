'use strict';

const { pool } = require('../config/database');

const {
    clearSessionCookie
} = require('./require-auth');

async function optionalAuth(req, res, next) {
    req.authUser = null;

    const userId = req.session?.userId;

    if (!userId) {
        return next();
    }

    try {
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

        const user = rows[0];

        const valid =
            user &&
            Number(user.is_active) === 1 &&
            Number(user.session_version) ===
            Number(req.session.sessionVersion);

        if (!valid) {
            return req.session.destroy(error => {
                if (error) {
                    return next(error);
                }

                clearSessionCookie(res);

                return next();
            });
        }

        req.authUser = {
            id: user.id,
            username: user.username,
            role: user.role
        };

        return next();

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    optionalAuth
};