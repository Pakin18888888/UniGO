'use strict';

const { pool } = require('../config/database');
const { encodeFollowCursor } = require('../validators/follow.validator');

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function withFollowWriteTransaction(
    followerId,
    sessionVersion,
    targetId,
    shouldFollow
) {
    const connection = await pool.getConnection();
    try {
        await connection.query("SET time_zone = '+00:00'");
        await connection.beginTransaction();

        // Lock both identities in unsigned numeric order for reciprocal writes.
        const [users] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    is_active AS isActive,
                    session_version AS sessionVersion
             FROM users
             WHERE id IN (?, ?)
             ORDER BY id ASC
             FOR UPDATE`,
            [String(followerId), String(targetId)]
        );
        const requester = users.find(user => user.id === String(followerId));
        const target = users.find(user => user.id === String(targetId));

        if (
            !requester ||
            Number(requester.isActive) !== 1 ||
            Number(requester.sessionVersion) !== Number(sessionVersion)
        ) {
            throw createError(401, 'Account or session is unavailable.');
        }
        if (!target || Number(target.isActive) !== 1) {
            throw createError(404, 'Target user unavailable.');
        }
        if (shouldFollow && String(followerId) === String(targetId)) {
            throw createError(409, 'You cannot follow yourself.');
        }

        if (shouldFollow) {
            await connection.execute(
                `INSERT INTO follows (follower_id, following_id)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE follower_id = VALUES(follower_id)`,
                [String(followerId), String(targetId)]
            );
        } else {
            await connection.execute(
                `DELETE FROM follows
                 WHERE follower_id = ? AND following_id = ?`,
                [String(followerId), String(targetId)]
            );
        }

        const [counts] = await connection.execute(
            `SELECT COUNT(*) AS followerCount
             FROM follows AS f
             INNER JOIN users AS follower ON follower.id = f.follower_id
             WHERE f.following_id = ? AND follower.is_active = 1`,
            [String(targetId)]
        );
        const followerCount = Number(counts[0].followerCount);
        await connection.commit();
        return followerCount;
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

async function followUser(followerId, sessionVersion, targetId) {
    return withFollowWriteTransaction(
        followerId,
        sessionVersion,
        targetId,
        true
    );
}

async function unfollowUser(followerId, sessionVersion, targetId) {
    return withFollowWriteTransaction(
        followerId,
        sessionVersion,
        targetId,
        false
    );
}

async function listFollowUsers(targetId, direction, query) {
    const connection = await pool.getConnection();
    const isFollowers = direction === 'followers';
    const listKey = isFollowers ? 'followers' : 'following';
    const relationshipUser = isFollowers ? 'follower' : 'following';
    const relationshipId = isFollowers ? 'follower_id' : 'following_id';

    try {
        await connection.query("SET time_zone = '+00:00'");
        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );
        await connection.beginTransaction();

        const [targetRows] = await connection.execute(
            'SELECT id FROM users WHERE id = ? AND is_active = 1 LIMIT 1',
            [String(targetId)]
        );
        if (!targetRows.length) {
            await connection.commit();
            return null;
        }

        const conditions = [
            `f.${isFollowers ? 'following_id' : 'follower_id'} = ?`,
            `${relationshipUser}.is_active = 1`
        ];
        const params = [String(targetId)];
        if (query.cursor) {
            conditions.push(
                `(f.created_at < ? OR (f.created_at = ? AND f.${relationshipId} < ?))`
            );
            const date = query.cursor.createdAt.replace('T', ' ').replace('Z', '');
            params.push(date, date, query.cursor.id);
        }
        params.push(query.limit + 1);

        const [rows] = await connection.execute(
            `SELECT CAST(${relationshipUser}.id AS CHAR) AS id,
                    ${relationshipUser}.username,
                    profile.display_name AS displayName,
                    profile.avatar_url AS avatarUrl,
                    CAST(f.${relationshipId} AS CHAR) AS cursorId,
                    DATE_FORMAT(f.created_at, '%Y-%m-%dT%H:%i:%sZ') AS followedAt
             FROM follows AS f
             INNER JOIN users AS ${relationshipUser}
                ON ${relationshipUser}.id = f.${relationshipId}
             LEFT JOIN profiles AS profile
                ON profile.user_id = ${relationshipUser}.id
             WHERE ${conditions.join(' AND ')}
             ORDER BY f.created_at DESC, f.${relationshipId} DESC
             LIMIT ?`,
            params
        );

        const hasMore = rows.length > query.limit;
        const page = rows.slice(0, query.limit).map(row => ({
            user: {
                id: row.id,
                username: row.username,
                displayName: row.displayName,
                avatarUrl: row.avatarUrl
            },
            followedAt: row.followedAt,
            cursorId: row.cursorId
        }));
        const last = page[page.length - 1];
        const data = {
            [listKey]: page.map(({ cursorId, ...item }) => item),
            nextCursor: hasMore && last
                ? encodeFollowCursor(last.followedAt, last.cursorId)
                : null,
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

async function getFollowSummary(targetId, viewerId = null) {
    const currentViewerId = viewerId === null ? null : String(viewerId);
    const [rows] = await pool.execute(
        `SELECT CAST(target.id AS CHAR) AS userId,
                (SELECT COUNT(*)
                 FROM follows AS f
                 INNER JOIN users AS follower ON follower.id = f.follower_id
                 WHERE f.following_id = target.id AND follower.is_active = 1
                ) AS followerCount,
                (SELECT COUNT(*)
                 FROM follows AS f
                 INNER JOIN users AS following ON following.id = f.following_id
                 WHERE f.follower_id = target.id AND following.is_active = 1
                ) AS followingCount,
                CASE
                    WHEN ? IS NULL THEN NULL
                    WHEN ? = target.id THEN 0
                    ELSE EXISTS (
                        SELECT 1 FROM follows AS f
                        INNER JOIN users AS follower ON follower.id = f.follower_id
                        WHERE f.follower_id = ?
                          AND f.following_id = target.id
                          AND follower.is_active = 1
                    )
                END AS isFollowing
         FROM users AS target
         WHERE target.id = ? AND target.is_active = 1
         LIMIT 1`,
        [currentViewerId, currentViewerId, currentViewerId, String(targetId)]
    );
    if (!rows.length) return null;
    return {
        userId: rows[0].userId,
        followerCount: Number(rows[0].followerCount),
        followingCount: Number(rows[0].followingCount),
        isFollowing: rows[0].isFollowing === null
            ? null
            : Number(rows[0].isFollowing) === 1
    };
}

module.exports = {
    followUser,
    unfollowUser,
    listFollowUsers,
    getFollowSummary
};
