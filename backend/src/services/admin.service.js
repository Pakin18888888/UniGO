'use strict';

const { pool } = require('../config/database');
const { encodeCursor } = require('../validators/admin.validator');

function error(status, message) { const e = new Error(message); e.status = status; return e; }
function makePage(rows, limit, filters, key = 'rows') {
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    const data = { [key]: items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id, filters) : null, hasMore };
    return data;
}
async function readRows(sql, params = []) {
    const c = await pool.getConnection();
    try {
        await c.query("SET time_zone = '+00:00'");
        const [rows] = await c.execute(sql, params);
        return rows;
    } finally { c.release(); }
}

async function dashboard() {
    const rows = await readRows(
        `SELECT
          (SELECT COUNT(*) FROM users WHERE is_active = 1) AS activeUsers,
          (SELECT COUNT(*) FROM posts p JOIN users u ON u.id = p.user_id WHERE p.moderation_status = 'visible' AND p.deleted_at IS NULL AND u.is_active = 1) AS visiblePosts,
          (SELECT COUNT(*) FROM post_reports WHERE status = 'pending') AS pendingReports,
          (SELECT COUNT(*) FROM portfolios p JOIN users u ON u.id = p.user_id WHERE p.visibility = 'public' AND p.deleted_at IS NULL AND u.is_active = 1) AS publicPortfolios,
          DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS generatedAt`
    );
    const r = rows[0];
    return { activeUsers: Number(r.activeUsers), visiblePosts: Number(r.visiblePosts), pendingReports: Number(r.pendingReports), publicPortfolios: Number(r.publicPortfolios), generatedAt: r.generatedAt };
}

async function listReports({ status, limit, cursor, filters }) {
    const where = [], params = [];
    if (status) { where.push('r.status = ?'); params.push(status); }
    if (cursor) { const dt = cursor.date.replace('T', ' ').replace('Z', ''); where.push('(r.created_at < ? OR (r.created_at = ? AND r.id < ?))'); params.push(dt, dt, cursor.id); }
    params.push(limit + 1);
    const rows = await readRows(`SELECT CAST(r.id AS CHAR) id, CAST(r.post_id AS CHAR) postId,
      r.reason, r.status, DATE_FORMAT(r.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt,
      DATE_FORMAT(r.reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt
      FROM post_reports r ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY r.created_at DESC, r.id DESC LIMIT ?`, params);
    return makePage(rows, limit, filters, 'reports');
}
async function getReport(reportId) {
    const rows = await readRows(`SELECT CAST(r.id AS CHAR) id, CAST(r.post_id AS CHAR) postId,
      CAST(r.reporter_id AS CHAR) reporterId, u.username reporterUsername,
      r.reason, r.description, r.status, r.admin_note adminNote,
      CAST(r.reviewed_by AS CHAR) reviewedBy,
      DATE_FORMAT(r.reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt,
      DATE_FORMAT(r.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt
      FROM post_reports r JOIN users u ON u.id = r.reporter_id WHERE r.id = ? LIMIT 1`, [reportId]);
    const r = rows[0];
    if (!r) throw error(404, 'Report not found.');
    return { id: r.id, postId: r.postId, reporter: { id: r.reporterId, username: r.reporterUsername }, reason: r.reason, description: r.description, status: r.status, adminNote: r.adminNote, reviewedBy: r.reviewedBy, reviewedAt: r.reviewedAt, createdAt: r.createdAt };
}
async function getPost(postId) {
    const rows = await readRows(`SELECT CAST(id AS CHAR) id, CAST(user_id AS CHAR) userId, content,
      moderation_status moderationStatus, DATE_FORMAT(deleted_at, '%Y-%m-%dT%H:%i:%sZ') deletedAt,
      DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt,
      DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') updatedAt FROM posts WHERE id = ? LIMIT 1`, [postId]);
    if (!rows[0]) throw error(404, 'Post not found.');
    return rows[0];
}
async function listUsers({ query, status, limit, cursor, filters }) {
    const where = [], params = [];
    if (status) { where.push('u.is_active = ?'); params.push(status === 'active' ? 1 : 0); }
    if (query) { where.push('u.username LIKE ? ESCAPE \'!\''); params.push(`%${query.replace(/[!%_]/g, '!$&')}%`); }
    if (cursor) { const dt = cursor.date.replace('T', ' ').replace('Z', ''); where.push('(u.created_at < ? OR (u.created_at = ? AND u.id < ?))'); params.push(dt, dt, cursor.id); }
    params.push(limit + 1);
    const rows = await readRows(`SELECT CAST(u.id AS CHAR) id, u.username, p.display_name displayName,
      u.role, u.is_active isActive, DATE_FORMAT(u.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt
      FROM users u LEFT JOIN profiles p ON p.user_id = u.id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY u.created_at DESC, u.id DESC LIMIT ?`, params);
    return makePage(rows.map(r => ({ ...r, isActive: Boolean(Number(r.isActive)) })), limit, filters, 'users');
}
async function getUser(userId) {
    const rows = await readRows(`SELECT CAST(u.id AS CHAR) id, u.username, p.display_name displayName,
      u.role, u.is_active isActive, DATE_FORMAT(u.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt
      FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ? LIMIT 1`, [userId]);
    if (!rows[0]) throw error(404, 'User not found.');
    return { ...rows[0], isActive: Boolean(Number(rows[0].isActive)) };
}

async function withAdminTransaction(actorId, sessionVersion, work) {
    const c = await pool.getConnection();
    try {
        await c.query("SET time_zone = '+00:00'");
        await c.beginTransaction();
        const [actors] = await c.execute('SELECT id, role, is_active, session_version FROM users WHERE id = ? FOR UPDATE', [String(actorId)]);
        const actor = actors[0];
        if (!actor || Number(actor.is_active) !== 1 || Number(actor.session_version) !== Number(sessionVersion)) throw error(401, 'Account or session is unavailable.');
        if (actor.role !== 'admin') throw error(403, 'Admin permission required.');
        const result = await work(c, actor);
        await c.commit();
        return result;
    } catch (e) { await c.rollback().catch(() => { }); throw e; }
    finally { c.release(); }
}
async function audit(c, actorId, action, type, targetId, metadata, requestId) {
    await c.execute(`INSERT INTO admin_audit_logs (actor_user_id, action, target_type, target_id, result, metadata, request_id)
      VALUES (?, ?, ?, ?, 'success', ?, ?)`, [String(actorId), action, type, targetId === null ? null : String(targetId), metadata ? JSON.stringify(metadata) : null, requestId || null]);
}
async function dismissReport(actorId, version, reportId, note, requestId) {
    return withAdminTransaction(actorId, version, async (c, actor) => {
        const [rows] = await c.execute('SELECT id, status FROM post_reports WHERE id = ? FOR UPDATE', [reportId]);
        if (!rows[0]) throw error(404, 'Report not found.');
        if (rows[0].status !== 'pending') throw error(409, 'Report already reviewed.');
        await c.execute("UPDATE post_reports SET status = 'dismissed', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), admin_note = ? WHERE id = ?", [String(actor.id), note, reportId]);
        await audit(c, actor.id, 'report.dismiss', 'report', reportId, { adminNote: note }, requestId);
        const [updated] = await c.execute(`SELECT CAST(id AS CHAR) id, CAST(post_id AS CHAR) postId, status, CAST(reviewed_by AS CHAR) reviewedBy, DATE_FORMAT(reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt FROM post_reports WHERE id = ?`, [reportId]);
        return updated[0];
    });
}
async function hidePost(actorId, version, postId, body, requestId) {
    return withAdminTransaction(actorId, version, async (c, actor) => {
        const [posts] = await c.execute('SELECT id, moderation_status, deleted_at FROM posts WHERE id = ? FOR UPDATE', [postId]);
        if (!posts[0]) throw error(404, 'Post not found.');
        if (posts[0].deleted_at || posts[0].moderation_status !== 'visible') throw error(409, 'Post is already hidden or deleted.');
        let report = null;
        if (body.reportId) {
            const [reports] = await c.execute('SELECT id, post_id, status FROM post_reports WHERE id = ? FOR UPDATE', [body.reportId]);
            if (!reports[0]) throw error(404, 'Linked report not found.');
            if (String(reports[0].post_id) !== String(postId)) throw error(400, 'Report does not belong to this post.');
            if (reports[0].status !== 'pending') throw error(409, 'Linked report already reviewed.');
            report = reports[0];
        }
        await c.execute("UPDATE posts SET moderation_status = 'hidden' WHERE id = ?", [postId]);
        await audit(c, actor.id, 'post.hide', 'post', postId, { adminNote: body.adminNote }, requestId);
        if (report) {
            await c.execute("UPDATE post_reports SET status = 'action_taken', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), admin_note = ? WHERE id = ?", [String(actor.id), body.adminNote, body.reportId]);
            await audit(c, actor.id, 'report.action_taken', 'report', body.reportId, { adminNote: body.adminNote }, requestId);
        }
        return { post: { id: String(postId), moderationStatus: 'hidden' }, report: report ? { id: String(report.id), status: 'action_taken' } : null };
    });
}
async function restorePost(actorId, version, postId, note, requestId) {
    return withAdminTransaction(actorId, version, async (c, actor) => {
        const [rows] = await c.execute('SELECT id, moderation_status, deleted_at FROM posts WHERE id = ? FOR UPDATE', [postId]);
        if (!rows[0]) throw error(404, 'Post not found.');
        if (rows[0].deleted_at || rows[0].moderation_status !== 'hidden') throw error(409, 'Only hidden, non-deleted posts can be restored.');
        await c.execute("UPDATE posts SET moderation_status = 'visible' WHERE id = ?", [postId]);
        await audit(c, actor.id, 'post.restore', 'post', postId, { adminNote: note }, requestId);
        return { id: String(postId), moderationStatus: 'visible' };
    });
}
async function actionTaken(actorId, version, reportId, note, requestId) {
    return withAdminTransaction(actorId, version, async (c, actor) => {
        const [peek] = await c.execute('SELECT post_id FROM post_reports WHERE id = ?', [reportId]);
        if (!peek[0]) throw error(404, 'Report not found.');
        const [posts] = await c.execute('SELECT id, moderation_status FROM posts WHERE id = ? FOR UPDATE', [String(peek[0].post_id)]);
        if (!posts[0]) throw error(404, 'Post not found.');
        const [reports] = await c.execute('SELECT id, post_id, status FROM post_reports WHERE id = ? FOR UPDATE', [reportId]);
        if (!reports[0]) throw error(404, 'Report not found.');
        if (reports[0].status !== 'pending') throw error(409, 'Report already reviewed.');
        if (posts[0].moderation_status !== 'hidden') throw error(409, 'Linked post is not hidden.');
        await c.execute("UPDATE post_reports SET status = 'action_taken', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), admin_note = ? WHERE id = ?", [String(actor.id), note, reportId]);
        await audit(c, actor.id, 'report.action_taken', 'report', reportId, { adminNote: note }, requestId);
        const [updated] = await c.execute(`SELECT CAST(id AS CHAR) id, CAST(post_id AS CHAR) postId, status, CAST(reviewed_by AS CHAR) reviewedBy, DATE_FORMAT(reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt FROM post_reports WHERE id = ?`, [reportId]);
        return updated[0];
    });
}
async function setUserActive(actorId, version, userId, active, body, requestId) {
    return withAdminTransaction(actorId, version, async (c, actor) => {
        if (String(actorId) === String(userId)) throw error(403, 'Admins cannot change their own account status.');
        const [rows] = await c.execute('SELECT id, username, role, is_active FROM users WHERE id = ? FOR UPDATE', [userId]);
        if (!rows[0]) throw error(404, 'User not found.');
        if (rows[0].role !== 'user') throw error(403, 'Admin accounts are protected.');
        if (Number(rows[0].is_active) === Number(active)) throw error(409, active ? 'Account is already active.' : 'Account is already inactive.');
        await c.execute('UPDATE users SET is_active = ?, session_version = session_version + 1 WHERE id = ?', [active ? 1 : 0, userId]);
        const action = active ? 'user.reactivate' : 'user.deactivate';
        await audit(c, actor.id, action, 'user', userId, { reasonCode: body.reasonCode, ...(body.adminNote ? { adminNote: body.adminNote } : {}) }, requestId);
        return { id: String(userId), username: rows[0].username, isActive: Boolean(active) };
    });
}

async function listAudit({ actorUserId, action, targetType, result, startDate, endDate, limit, cursor, filters }) {
    const where = [], params = [];
    if (actorUserId) { where.push('l.actor_user_id = ?'); params.push(actorUserId); }
    if (action) { where.push('l.action = ?'); params.push(action); }
    if (targetType) { where.push('l.target_type = ?'); params.push(targetType); }
    if (result) { where.push('l.result = ?'); params.push(result); }
    if (startDate) { where.push('l.created_at >= ?'); params.push(startDate.replace('T', ' ').replace('Z', '').replace(/\.\d{3}$/, '')); }
    if (endDate) { where.push('l.created_at <= ?'); params.push(endDate.replace('T', ' ').replace('Z', '').replace(/\.\d{3}$/, '')); }
    if (cursor) { const dt = cursor.date.replace('T', ' ').replace('Z', ''); where.push('(l.created_at < ? OR (l.created_at = ? AND l.id < ?))'); params.push(dt, dt, cursor.id); }
    params.push(limit + 1);
    const rows = await readRows(`SELECT CAST(l.id AS CHAR) id, CAST(l.actor_user_id AS CHAR) actorId, u.username actorUsername,
      l.action, l.target_type targetType, CAST(l.target_id AS CHAR) targetId, l.result,
      DATE_FORMAT(l.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt FROM admin_audit_logs l
      LEFT JOIN users u ON u.id = l.actor_user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY l.created_at DESC, l.id DESC LIMIT ?`, params);
    return makePage(rows.map(r => ({ id: r.id, actor: { id: r.actorId, username: r.actorUsername }, action: r.action, targetType: r.targetType, targetId: r.targetId, result: r.result, createdAt: r.createdAt })), limit, filters, 'logs');
}
function safeMetadata(action, raw) {
    let obj = raw;
    if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch { return {}; } }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    const allowed = action.startsWith('user.') ? ['reasonCode', 'adminNote'] : ['adminNote'];
    const result = {};
    for (const key of allowed) if (typeof obj[key] === 'string') result[key] = obj[key].slice(0, 1000);
    return result;
}
async function getAudit(auditId) {
    const rows = await readRows(`SELECT CAST(l.id AS CHAR) id, CAST(l.actor_user_id AS CHAR) actorId, u.username actorUsername,
      l.action, l.target_type targetType, CAST(l.target_id AS CHAR) targetId, l.result, l.metadata, l.request_id requestId,
      DATE_FORMAT(l.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt FROM admin_audit_logs l
      LEFT JOIN users u ON u.id = l.actor_user_id WHERE l.id = ? LIMIT 1`, [auditId]);
    const r = rows[0];
    if (!r) throw error(404, 'Audit log not found.');
    return { id: r.id, actor: { id: r.actorId, username: r.actorUsername }, action: r.action, targetType: r.targetType, targetId: r.targetId, result: r.result, metadata: safeMetadata(r.action, r.metadata), requestId: r.requestId, createdAt: r.createdAt };
}

module.exports = { dashboard, listReports, getReport, getPost, listUsers, getUser, dismissReport, hidePost, restorePost, actionTaken, setUserActive, listAudit, getAudit };
