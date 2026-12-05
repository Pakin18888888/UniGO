'use strict';

const { validatePostId } = require('./post.validator');
const ACTIONS = new Set([
    'post.hide', 'post.restore', 'report.dismiss', 'report.action_taken',
    'user.deactivate', 'user.reactivate'
]);
const TARGETS = new Set(['user', 'post', 'report']);

function fail(message, status = 400) { return { valid: false, status, message }; }
function validId(value) { return validatePostId(value); }
function encodeCursor(date, id, filters) {
    return Buffer.from(JSON.stringify({ date, id, filters }), 'utf8').toString('base64url');
}
function decodeCursor(value, filters) {
    if (typeof value !== 'string' || value.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
    try {
        const buf = Buffer.from(value, 'base64url');
        if (buf.toString('base64url') !== value) return null;
        const c = JSON.parse(buf.toString('utf8'));
        if (!c || !validId(c.id) || typeof c.date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(c.date) || c.filters !== filters) return null;
        const d = new Date(c.date);
        if (Number.isNaN(d.getTime()) || d.toISOString() !== c.date.replace('Z', '.000Z')) return null;
        return { date: c.date, id: c.id };
    } catch { return null; }
}
function limitOf(query) {
    if (query.limit === undefined) return { valid: true, value: 20 };
    if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) return { valid: false };
    const value = Number(query.limit);
    return value <= 50 ? { valid: true, value } : { valid: false };
}
function checkKeys(obj, allowed) { return obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every(k => allowed.includes(k)); }
function note(value, required, max) {
    if (value === undefined && !required) return { valid: true, value: null };
    if (typeof value !== 'string' || !value.trim() || value.length > max) return { valid: false };
    return { valid: true, value: value.trim() };
}
function validatePage(query, allowedKeys, filterObj) {
    if (!checkKeys(query, allowedKeys)) return fail('Invalid query parameters.');
    const limit = limitOf(query);
    if (!limit.valid) return fail('Invalid limit.');
    const filters = JSON.stringify(filterObj);
    let cursor = null;
    if (query.cursor !== undefined) {
        cursor = decodeCursor(query.cursor, filters);
        if (!cursor) return fail('Invalid cursor.');
    }
    return { valid: true, data: { limit: limit.value, cursor, filters } };
}
function validateReportList(query = {}) {
    if (query.status !== undefined && !['pending', 'dismissed', 'action_taken'].includes(query.status)) return fail('Invalid status.');
    return validatePage(query, ['status', 'limit', 'cursor'], { status: query.status || null });
}
function validateUserList(query = {}) {
    let search = null;
    if (query.query !== undefined) {
        if (typeof query.query !== 'string' || !query.query.trim() || query.query.trim().length > 100) return fail('Invalid query.');
        search = query.query.trim();
    }
    if (query.status !== undefined && !['active', 'inactive'].includes(query.status)) return fail('Invalid status.');
    return validatePage(query, ['query', 'status', 'limit', 'cursor'], { query: search, status: query.status || null });
}
function validateAuditList(query = {}) {
    if (query.actorUserId !== undefined && !validId(query.actorUserId)) return fail('Invalid actorUserId.');
    if (query.action !== undefined && !ACTIONS.has(query.action)) return fail('Invalid action.');
    if (query.targetType !== undefined && !TARGETS.has(query.targetType)) return fail('Invalid targetType.');
    if (query.result !== undefined && !['success', 'failed'].includes(query.result)) return fail('Invalid result.');
    const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) && !Number.isNaN(Date.parse(value));
    if (query.startDate !== undefined && !iso(query.startDate)) return fail('Invalid startDate.');
    if (query.endDate !== undefined && !iso(query.endDate)) return fail('Invalid endDate.');
    if (query.startDate && query.endDate && Date.parse(query.startDate) > Date.parse(query.endDate)) return fail('startDate must not follow endDate.');
    if (query.startDate && query.endDate && Date.parse(query.endDate) - Date.parse(query.startDate) > 90 * 86400000) return fail('Date range cannot exceed 90 days.');
    const filtersObj = {
        actorUserId: query.actorUserId || null, action: query.action || null,
        targetType: query.targetType || null, result: query.result || null,
        startDate: query.startDate || null, endDate: query.endDate || null
    };
    return validatePage(query, ['actorUserId', 'action', 'targetType', 'result', 'startDate', 'endDate', 'limit', 'cursor'], filtersObj);
}
function validateNoteBody(body, required = true, max = 1000, extra = []) {
    if (!checkKeys(body, ['adminNote', ...extra])) return fail('Unknown request fields.');
    const n = note(body.adminNote, required, max);
    if (!n.valid) return fail('Invalid adminNote.', 422);
    return { valid: true, data: { adminNote: n.value } };
}
function validateHideBody(body) {
    if (!checkKeys(body, ['reportId', 'adminNote'])) return fail('Unknown request fields.');
    if (body.reportId !== undefined && body.reportId !== null && !validId(body.reportId)) return fail('Invalid reportId.');
    const n = note(body.adminNote, true, 1000);
    return n.valid ? { valid: true, data: { reportId: body.reportId || null, adminNote: n.value } } : fail('Invalid adminNote.', 422);
}
function validateUserStateBody(body, mode) {
    const codes = mode === 'deactivate' ? ['policy_violation', 'spam_abuse', 'security_concern', 'other'] : ['review_cleared', 'appeal_approved', 'other'];
    if (!checkKeys(body, ['reasonCode', 'adminNote'])) return fail('Unknown or protected request fields.');
    if (!codes.includes(body.reasonCode)) return fail('Invalid reasonCode.', 422);
    const n = body.adminNote === undefined ? { valid: true, value: null } : note(body.adminNote, false, 500);
    if (!n.valid) return fail('Invalid adminNote.', 422);
    return { valid: true, data: { reasonCode: body.reasonCode, adminNote: n.value } };
}

module.exports = { validId, encodeCursor, validateReportList, validateUserList, validateAuditList, validateNoteBody, validateHideBody, validateUserStateBody };
