'use strict';

const { pool } = require('../config/database');
const { escapeLikePrefix } = require('../validators/hashtag.validator');

async function searchHashtags(term, limit) {
    const [rows] = await pool.execute(
        `SELECT CAST(h.id AS CHAR) AS id,
                h.name,
                COUNT(DISTINCT CASE
                    WHEN author_profile.user_id IS NOT NULL THEN p.id
                    ELSE NULL
                END) AS postCount
         FROM hashtags AS h
         LEFT JOIN post_hashtags AS ph ON ph.hashtag_id = h.id
         LEFT JOIN posts AS p
            ON p.id = ph.post_id
           AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL
         LEFT JOIN users AS author
            ON author.id = p.user_id
           AND author.is_active = 1
         LEFT JOIN profiles AS author_profile
            ON author_profile.user_id = author.id
         WHERE h.name LIKE ? ESCAPE '!'
         GROUP BY h.id, h.name
         ORDER BY h.name ASC
         LIMIT ?`,
        [escapeLikePrefix(term), limit]
    );
    return rows.map(row => ({
        id: row.id,
        name: row.name,
        postCount: Number(row.postCount)
    }));
}

async function getTrendingHashtags(limit) {
    const [rows] = await pool.execute(
        `SELECT CAST(h.id AS CHAR) AS id, h.name,
                COUNT(DISTINCT p.id) AS postCount
         FROM hashtags AS h
         INNER JOIN post_hashtags AS ph ON ph.hashtag_id = h.id
         INNER JOIN posts AS p ON p.id = ph.post_id
           AND p.moderation_status = 'visible' AND p.deleted_at IS NULL
         INNER JOIN users AS u ON u.id = p.user_id AND u.is_active = 1
         INNER JOIN profiles AS profile ON profile.user_id = u.id
         GROUP BY h.id, h.name
         HAVING COUNT(DISTINCT p.id) > 0
         ORDER BY postCount DESC, h.name ASC, h.id ASC
         LIMIT ?`,
        [limit]
    );
    return rows.map(row => ({ id: String(row.id), name: row.name, postCount: Number(row.postCount) }));
}

async function getHashtagDetails(name) {
    const [rows] = await pool.execute(
        `SELECT CAST(h.id AS CHAR) AS id,
                h.name,
                COUNT(DISTINCT CASE
                    WHEN author_profile.user_id IS NOT NULL THEN p.id
                    ELSE NULL
                END) AS postCount
         FROM hashtags AS h
         LEFT JOIN post_hashtags AS ph ON ph.hashtag_id = h.id
         LEFT JOIN posts AS p
            ON p.id = ph.post_id
           AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL
         LEFT JOIN users AS author
            ON author.id = p.user_id
           AND author.is_active = 1
         LEFT JOIN profiles AS author_profile
            ON author_profile.user_id = author.id
         WHERE h.name = ?
         GROUP BY h.id, h.name
         LIMIT 1`,
        [name]
    );
    const row = rows[0];
    if (!row) return null;
    return {
        id: row.id,
        name: row.name,
        postCount: Number(row.postCount)
    };
}

module.exports = { searchHashtags, getHashtagDetails, getTrendingHashtags };
