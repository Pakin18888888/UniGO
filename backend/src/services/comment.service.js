'use strict';

const { pool } = require('../config/database');
const { encodeCommentCursor } = require('../validators/comment.validator');

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function withCommentWriteTransaction(userId, sessionVersion, operation) {
    const connection = await pool.getConnection();
    try {
        await connection.query("SET time_zone = '+00:00'");
        await connection.beginTransaction();

        const [users] = await connection.execute(
            `SELECT is_active, session_version
             FROM users
             WHERE id = ?
             FOR UPDATE`,
            [String(userId)]
        );
        const user = users[0];
        if (
            !user ||
            Number(user.is_active) !== 1 ||
            Number(user.session_version) !== Number(sessionVersion)
        ) {
            throw createError(401, 'Account or session is unavailable.');
        }

        const result = await operation(connection);
        await connection.commit();
        return result;
    } catch (error) {
        try {
            await connection.rollback();
        } catch {
            connection.destroy();
        }
        throw error;
    } finally {
        connection.release();
    }
}

async function lockAvailablePost(connection, postId) {
    const [rows] = await connection.execute(
        `SELECT p.id
         FROM posts AS p
         INNER JOIN users AS author ON author.id = p.user_id
         WHERE p.id = ?
           AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL
           AND author.is_active = 1
         FOR UPDATE`,
        [String(postId)]
    );
    return rows.length > 0;
}

async function getCommentById(connection, commentId, lock = false) {
    const [rows] = await connection.execute(
        `SELECT CAST(c.id AS CHAR) AS id,
                CAST(c.post_id AS CHAR) AS postId,
                CAST(c.user_id AS CHAR) AS userId,
                c.content,
                c.moderation_status AS moderationStatus,
                c.deleted_at AS deletedAt
         FROM comments AS c
         WHERE c.id = ?${lock ? ' FOR UPDATE' : ''}`,
        [String(commentId)]
    );
    return rows[0] || null;
}

async function listPostComments(postId, query) {
    const connection = await pool.getConnection();
    try {
        await connection.query("SET time_zone = '+00:00'");
        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );
        await connection.beginTransaction();

        const [posts] = await connection.execute(
            `SELECT p.id
             FROM posts AS p
             INNER JOIN users AS author ON author.id = p.user_id
             WHERE p.id = ?
               AND p.moderation_status = 'visible'
               AND p.deleted_at IS NULL
               AND author.is_active = 1
             LIMIT 1`,
            [String(postId)]
        );
        if (!posts.length) {
            await connection.commit();
            return null;
        }

        const conditions = [
            'c.post_id = ?',
            "c.moderation_status = 'visible'",
            'c.deleted_at IS NULL',
            "p.moderation_status = 'visible'",
            'p.deleted_at IS NULL',
            'post_author.is_active = 1',
            'comment_author.is_active = 1'
        ];
        const params = [String(postId)];

        if (query.cursor) {
            conditions.push(
                '(c.created_at < ? OR (c.created_at = ? AND c.id < ?))'
            );
            const cursorDate = query.cursor.createdAt
                .replace('T', ' ').replace('Z', '');
            params.push(cursorDate, cursorDate, query.cursor.id);
        }
        params.push(query.limit + 1);

        const [rows] = await connection.execute(
            `SELECT CAST(c.id AS CHAR) AS id,
                    CAST(c.post_id AS CHAR) AS postId,
                    c.content,
                    CAST(comment_author.id AS CHAR) AS authorId,
                    comment_author.username,
                    profile.display_name AS displayName,
                    profile.avatar_url AS avatarUrl,
                    profile.education_type AS educationType,
                    DATE_FORMAT(c.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                    DATE_FORMAT(c.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
             FROM comments AS c
             INNER JOIN posts AS p ON p.id = c.post_id
             INNER JOIN users AS post_author ON post_author.id = p.user_id
             INNER JOIN users AS comment_author ON comment_author.id = c.user_id
             LEFT JOIN profiles AS profile ON profile.user_id = comment_author.id
             WHERE ${conditions.join(' AND ')}
             ORDER BY c.created_at DESC, c.id DESC
             LIMIT ?`,
            params
        );

        const hasMore = rows.length > query.limit;
        const comments = rows.slice(0, query.limit).map(row => ({
            id: row.id,
            postId: row.postId,
            content: row.content,
            author: {
                id: row.authorId,
                username: row.username,
                displayName: row.displayName,
                avatarUrl: row.avatarUrl,
                educationType: row.educationType
            },
            createdAt: row.createdAt,
            updatedAt: row.updatedAt
        }));

        const last = comments[comments.length - 1];
        const data = {
            comments,
            nextCursor: hasMore && last ? encodeCommentCursor(last) : null,
            hasMore
        };
        await connection.commit();
        return data;
    } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
    } finally {
        connection.release();
    }
}

async function createComment(userId, sessionVersion, postId, content) {
    return withCommentWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            if (!await lockAvailablePost(connection, postId)) {
                throw createError(404, 'Post not found or unavailable.');
            }

            await connection.execute(
                `INSERT INTO comments (post_id, user_id, content)
                 VALUES (?, ?, ?)`,
                [String(postId), String(userId), content]
            );
            const [inserted] = await connection.query(
                'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'
            );
            const [rows] = await connection.execute(
                `SELECT CAST(c.id AS CHAR) AS id,
                        CAST(c.post_id AS CHAR) AS postId,
                        c.content,
                        CAST(u.id AS CHAR) AS authorId,
                        u.username,
                        pr.display_name AS displayName,
                        pr.avatar_url AS avatarUrl,
                        pr.education_type AS educationType,
                        DATE_FORMAT(c.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                        DATE_FORMAT(c.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
                 FROM comments AS c
                 INNER JOIN users AS u ON u.id = c.user_id
                 LEFT JOIN profiles AS pr ON pr.user_id = u.id
                 WHERE c.id = ?`,
                [inserted[0].id]
            );
            const row = rows[0];
            return {
                id: row.id,
                postId: row.postId,
                content: row.content,
                author: {
                    id: row.authorId,
                    username: row.username,
                    displayName: row.displayName,
                    avatarUrl: row.avatarUrl,
                    educationType: row.educationType
                },
                createdAt: row.createdAt,
                updatedAt: row.updatedAt
            };
        }
    );
}

async function updateComment(userId, sessionVersion, commentId, content) {
    return withCommentWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            const initial = await getCommentById(connection, commentId);
            if (!initial) throw createError(404, 'Comment not found.');

            if (!await lockAvailablePost(connection, initial.postId)) {
                throw createError(409, 'Parent post is unavailable.');
            }

            const comment = await getCommentById(connection, commentId, true);
            if (!comment) throw createError(404, 'Comment not found.');
            if (comment.userId !== String(userId)) {
                throw createError(403, 'You are not the comment owner.');
            }
            if (comment.deletedAt !== null) {
                throw createError(404, 'Comment not found.');
            }
            if (comment.moderationStatus !== 'visible') {
                throw createError(409, 'Comment is unavailable.');
            }

            await connection.execute(
                `UPDATE comments
                 SET content = ?, updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ? AND deleted_at IS NULL`,
                [content, String(commentId)]
            );
            const [rows] = await connection.execute(
                `SELECT CAST(id AS CHAR) AS id,
                        CAST(post_id AS CHAR) AS postId,
                        content,
                        DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
                 FROM comments WHERE id = ?`,
                [String(commentId)]
            );
            return rows[0];
        }
    );
}

async function deleteComment(userId, sessionVersion, commentId) {
    return withCommentWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            const initial = await getCommentById(connection, commentId);
            if (!initial) throw createError(404, 'Comment not found.');

            // Preserve the shared write lock order: user, parent post, comment.
            const [posts] = await connection.execute(
                'SELECT id FROM posts WHERE id = ? FOR UPDATE',
                [String(initial.postId)]
            );
            if (!posts.length) throw createError(404, 'Comment not found.');

            const comment = await getCommentById(connection, commentId, true);
            if (!comment) throw createError(404, 'Comment not found.');
            if (comment.userId !== String(userId)) {
                throw createError(403, 'You are not the comment owner.');
            }
            if (comment.deletedAt !== null) return null;

            await connection.execute(
                `UPDATE comments
                 SET deleted_at = UTC_TIMESTAMP(),
                     updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ? AND deleted_at IS NULL`,
                [String(commentId)]
            );
            return null;
        }
    );
}

module.exports = {
    listPostComments,
    createComment,
    updateComment,
    deleteComment
};
