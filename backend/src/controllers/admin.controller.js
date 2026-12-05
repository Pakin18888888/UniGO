'use strict';

const validator = require('../validators/admin.validator');
const service = require('../services/admin.service');

function fail(res, status, message, code) {
    return res.status(status).json({ success: false, message, ...(code ? { errors: [{ code }] } : {}) });
}
function asyncHandler(fn) {
    return async (req, res) => {
        try { await fn(req, res); }
        catch (e) {
            if ([400, 401, 403, 404, 409, 422].includes(e.status)) return fail(res, e.status, e.message, e.status === 403 ? 'ADMIN_ACCESS_DENIED' : undefined);
            console.error('Admin request failed:', e.code || e.message);
            return fail(res, 500, 'Internal server error.');
        }
    };
}
function id(req, field) {
    const value = req.params[field];
    return validator.validId(value) ? value : null;
}
function json(req, res) {
    if (!req.is('application/json')) { fail(res, 400, 'Use application/json.'); return false; }
    return true;
}
function validate(res, result) { if (!result.valid) { fail(res, result.status, result.message); return false; } return true; }
function actor(req) { return [req.authUser.id, req.session.sessionVersion]; }

exports.dashboard = asyncHandler(async (req, res) => res.status(200).json({ success: true, message: 'Admin dashboard summary retrieved.', data: await service.dashboard() }));
exports.listReports = asyncHandler(async (req, res) => {
    const v = validator.validateReportList(req.query); if (!validate(res, v)) return;
    res.status(200).json({ success: true, message: 'Reports retrieved successfully.', data: await service.listReports(v.data) });
});
exports.getReport = asyncHandler(async (req, res) => {
    const reportId = id(req, 'reportId'); if (!reportId) return fail(res, 400, 'Invalid reportId.');
    res.status(200).json({ success: true, message: 'Report details retrieved successfully.', data: { report: await service.getReport(reportId) } });
});
exports.dismissReport = asyncHandler(async (req, res) => {
    const reportId = id(req, 'reportId'); if (!reportId) return fail(res, 400, 'Invalid reportId.');
    if (!json(req, res)) return;
    const v = validator.validateNoteBody(req.body, true, 1000); if (!validate(res, v)) return;
    const report = await service.dismissReport(...actor(req), reportId, v.data.adminNote, req.adminRequestId);
    res.status(200).json({ success: true, message: 'Report dismissed successfully.', data: { report } });
});
exports.getPost = asyncHandler(async (req, res) => {
    const postId = id(req, 'postId'); if (!postId) return fail(res, 400, 'Invalid postId.');
    res.status(200).json({ success: true, message: 'Admin post details retrieved successfully.', data: { post: await service.getPost(postId) } });
});
exports.hidePost = asyncHandler(async (req, res) => {
    const postId = id(req, 'postId'); if (!postId) return fail(res, 400, 'Invalid postId.');
    if (!json(req, res)) return;
    const v = validator.validateHideBody(req.body); if (!validate(res, v)) return;
    const data = await service.hidePost(...actor(req), postId, v.data, req.adminRequestId);
    res.status(200).json({ success: true, message: 'Post hidden successfully.', data });
});
exports.restorePost = asyncHandler(async (req, res) => {
    const postId = id(req, 'postId'); if (!postId) return fail(res, 400, 'Invalid postId.');
    if (!json(req, res)) return;
    const v = validator.validateNoteBody(req.body, true, 1000); if (!validate(res, v)) return;
    const post = await service.restorePost(...actor(req), postId, v.data.adminNote, req.adminRequestId);
    res.status(200).json({ success: true, message: 'Post restored successfully.', data: { post } });
});
exports.actionTaken = asyncHandler(async (req, res) => {
    const reportId = id(req, 'reportId'); if (!reportId) return fail(res, 400, 'Invalid reportId.');
    if (!json(req, res)) return;
    const v = validator.validateNoteBody(req.body, true, 1000); if (!validate(res, v)) return;
    const report = await service.actionTaken(...actor(req), reportId, v.data.adminNote, req.adminRequestId);
    res.status(200).json({ success: true, message: 'Report review completed successfully.', data: { report } });
});
exports.listUsers = asyncHandler(async (req, res) => {
    const v = validator.validateUserList(req.query); if (!validate(res, v)) return;
    res.status(200).json({ success: true, message: 'Users retrieved successfully.', data: await service.listUsers(v.data) });
});
exports.getUser = asyncHandler(async (req, res) => {
    const userId = id(req, 'userId'); if (!userId) return fail(res, 400, 'Invalid userId.');
    res.status(200).json({ success: true, message: 'User details retrieved successfully.', data: { user: await service.getUser(userId) } });
});
function changeUserStatus(active) {
    return asyncHandler(async (req, res) => {
        const userId = id(req, 'userId'); if (!userId) return fail(res, 400, 'Invalid userId.');
        if (!json(req, res)) return;
        const v = validator.validateUserStateBody(req.body, active ? 'reactivate' : 'deactivate'); if (!validate(res, v)) return;
        const user = await service.setUserActive(...actor(req), userId, active, v.data, req.adminRequestId);
        res.status(200).json({ success: true, message: active ? 'User account reactivated successfully.' : 'User account deactivated successfully.', data: { user } });
    });
}
exports.deactivateUser = changeUserStatus(false);
exports.reactivateUser = changeUserStatus(true);
exports.listAudit = asyncHandler(async (req, res) => {
    const v = validator.validateAuditList(req.query); if (!validate(res, v)) return;
    res.status(200).json({ success: true, message: 'Audit logs retrieved successfully.', data: await service.listAudit(v.data) });
});
exports.getAudit = asyncHandler(async (req, res) => {
    const auditLogId = id(req, 'auditLogId'); if (!auditLogId) return fail(res, 400, 'Invalid auditLogId.');
    res.status(200).json({ success: true, message: 'Audit log retrieved successfully.', data: { log: await service.getAudit(auditLogId) } });
});
