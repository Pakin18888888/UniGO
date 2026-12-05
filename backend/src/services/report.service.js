'use strict';

const { pool } = require('../config/database');

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function createPostReport(
    reporterId,
    sessionVersion,
    postId,
    data
) {
    const connection = await pool.getConnection();
    try {
        await connection.query("SET time_zone = '+00:00'");
        await connection.beginTransaction();

        // Read the owner without a lock so all user rows can be locked
        // together in deterministic ID order before locking the post.
        const [ownerRows] = await connection.execute(
            'SELECT CAST(user_id AS CHAR) AS ownerId FROM posts WHERE id = ? LIMIT 1',
            [String(postId)]
        );
        if (!ownerRows.length) {
            const [reporters] = await connection.execute(
                `SELECT is_active AS isActive,
                        session_version AS sessionVersion
                 FROM users WHERE id = ? FOR UPDATE`,
                [String(reporterId)]
            );
            const reporter = reporters[0];
            if (
                !reporter ||
                Number(reporter.isActive) !== 1 ||
                Number(reporter.sessionVersion) !== Number(sessionVersion)
            ) {
                throw createError(401, 'Account or session is unavailable.');
            }
            throw createError(404, 'Post not found or unavailable.');
        }

        const ownerId = ownerRows[0].ownerId;
        const [users] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    is_active AS isActive,
                    session_version AS sessionVersion
             FROM users
             WHERE id IN (?, ?)
             ORDER BY id ASC
             FOR UPDATE`,
            [String(reporterId), ownerId]
        );
        const reporter = users.find(user => user.id === String(reporterId));
        const owner = users.find(user => user.id === ownerId);
        if (
            !reporter ||
            Number(reporter.isActive) !== 1 ||
            Number(reporter.sessionVersion) !== Number(sessionVersion)
        ) {
            throw createError(401, 'Account or session is unavailable.');
        }
        if (!owner || Number(owner.isActive) !== 1) {
            throw createError(404, 'Post not found or unavailable.');
        }

        const [posts] = await connection.execute(
            `SELECT CAST(user_id AS CHAR) AS ownerId,
                    moderation_status AS moderationStatus,
                    deleted_at AS deletedAt
             FROM posts
             WHERE id = ?
             FOR UPDATE`,
            [String(postId)]
        );
        if (
            !posts.length ||
            posts[0].ownerId !== ownerId ||
            posts[0].moderationStatus !== 'visible' ||
            posts[0].deletedAt !== null
        ) {
            throw createError(404, 'Post not found or unavailable.');
        }
        if (ownerId === String(reporterId)) {
            throw createError(403, 'You cannot report your own post.');
        }

        const [existing] = await connection.execute(
            `SELECT id
             FROM post_reports
             WHERE post_id = ? AND reporter_id = ?
             LIMIT 1
             FOR UPDATE`,
            [String(postId), String(reporterId)]
        );
        if (existing.length) {
            throw createError(409, 'Report already submitted.');
        }

        await connection.execute(
            `INSERT INTO post_reports (post_id, reporter_id, reason, description, status)
             VALUES (?, ?, ?, ?, 'pending')`,
            [String(postId), String(reporterId), data.reason, data.description]
        );
        const [inserted] = await connection.query(
            'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'
        );
        const [rows] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    CAST(post_id AS CHAR) AS postId,
                    reason,
                    status,
                    DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
             FROM post_reports
             WHERE id = ?`,
            [inserted[0].id]
        );
        await connection.commit();
        return rows[0];
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (error.code === 'ER_DUP_ENTRY') {
            throw createError(409, 'Report already submitted.');
        }
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = { createPostReport };
