'use strict';

const { pool } = require('../config/database');

async function getRecommendedUsers(userId, limit) {
    const [rows] = await pool.execute(
        `SELECT CAST(candidate.id AS CHAR) AS id, candidate.username,
                profile.display_name AS displayName, profile.avatar_url AS avatarUrl,
                profile.education_type AS educationType,
                COUNT(DISTINCT recommendation.follower_id) AS mutualSources
         FROM users AS candidate
         INNER JOIN profiles AS profile ON profile.user_id = candidate.id
         LEFT JOIN follows AS followed ON followed.follower_id = ?
         LEFT JOIN users AS referrer ON referrer.id = followed.following_id AND referrer.is_active = 1
         LEFT JOIN follows AS recommendation
           ON recommendation.follower_id = referrer.id
          AND recommendation.following_id = candidate.id
         WHERE candidate.is_active = 1 AND candidate.id <> ?
           AND NOT EXISTS (
             SELECT 1 FROM follows AS existing
             WHERE existing.follower_id = ? AND existing.following_id = candidate.id
           )
         GROUP BY candidate.id, candidate.username, profile.display_name, profile.avatar_url, profile.education_type
         ORDER BY mutualSources DESC, candidate.id ASC
         LIMIT ?`,
        [String(userId), String(userId), String(userId), limit]
    );
    return {
        users: rows.map(row => ({
            id: String(row.id),
            username: row.username,
            displayName: row.displayName || row.username,
            avatarUrl: row.avatarUrl || null,
            educationType: row.educationType || null
        }))
    };
}

module.exports = { getRecommendedUsers };
