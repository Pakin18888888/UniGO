'use strict';

const { pool } = require('../config/database');
const { encodeFollowCursor } = require('../validators/follow.validator');

async function getMyReports(reporterId, { limit, cursor }) {
    const conditions = ['reporter_id = ?'];
    const params = [String(reporterId)];
    if (cursor) {
        const date = cursor.createdAt.replace('T', ' ').replace('Z', '');
        conditions.push('(created_at < ? OR (created_at = ? AND id < ?))');
        params.push(date, date, cursor.id);
    }
    params.push(limit + 1);
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id,
                CAST(post_id AS CHAR) AS postId,
                reason,
                description,
                status,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
         FROM post_reports
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
        params
    );
    const hasMore = rows.length > limit;
    const reports = rows.slice(0, limit);
    const last = reports[reports.length - 1];
    return {
        reports,
        nextCursor: hasMore && last ? encodeFollowCursor(last.createdAt, last.id) : null,
        hasMore
    };
}

module.exports = { getMyReports };
