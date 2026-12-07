'use strict';

const { pool } = require('../config/database');
const { escapeLikePattern, encodeUserSearchCursor } = require('../validators/search.validator');

async function searchUsers({ term, limit, cursor }) {
    const conditions = [
        'u.is_active = 1',
        `(u.username LIKE ? ESCAPE '!' OR COALESCE(p.display_name, '') LIKE ? ESCAPE '!')`
    ];
    const pattern = `%${escapeLikePattern(term)}%`;
    const params = [pattern, pattern];
    if (cursor) {
        conditions.push('(u.username > ? OR (u.username = ? AND u.id > ?))');
        params.push(cursor.username, cursor.username, cursor.id);
    }
    params.push(limit + 1);
    const [rows] = await pool.execute(
        `SELECT CAST(u.id AS CHAR) AS id,
                u.username,
                p.display_name AS displayName,
                p.education_type AS educationType,
                p.avatar_url AS avatarUrl
         FROM users AS u
         INNER JOIN profiles AS p ON p.user_id = u.id
         WHERE ${conditions.join(' AND ')}
         ORDER BY u.username ASC, u.id ASC
         LIMIT ?`,
        params
    );
    const hasMore = rows.length > limit;
    const users = rows.slice(0, limit);
    const last = users[users.length - 1];
    return {
        users,
        nextCursor: hasMore && last ? encodeUserSearchCursor(last.username, last.id) : null,
        hasMore
    };
}

module.exports = { searchUsers };
