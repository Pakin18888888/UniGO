// เส้นทาง API ของส่วนแอดมิน
'use strict';

const express = require('express');
const crypto = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const { requireAuth } = require('../middleware/require-auth');
const { requireAdmin } = require('../middleware/require-admin');
const { requirePostCsrf } = require('../middleware/post-csrf');
const controller = require('../controllers/admin.controller');

const router = express.Router();
const writeLimiter = rateLimit({ windowMs: 5 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message: 'Too many Admin requests.' } });
const auditReadLimiter = rateLimit({ windowMs: 5 * 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message: 'Too many audit log requests.' } });
router.use((req, res, next) => {
    // เรียก res.setHeader() โดยส่ง “Cache-Control”, “no-store”
    res.setHeader('Cache-Control', 'no-store');
    // เรียก crypto.randomUUID() แล้วเก็บผลไว้ใน req.adminRequestId
    req.adminRequestId = crypto.randomUUID();
    // เรียก next()
    next();
});
router.use(requireAuth, requireAdmin);
const write = [requirePostCsrf, writeLimiter];

router.get('/dashboard/summary', controller.dashboard);
router.get('/reports', controller.listReports);
router.get('/reports/:reportId', controller.getReport);
router.post('/reports/:reportId/dismiss', ...write, controller.dismissReport);
router.post('/reports/:reportId/action-taken', ...write, controller.actionTaken);
router.get('/posts/:postId', controller.getPost);
router.post('/posts/:postId/hide', ...write, controller.hidePost);
router.post('/posts/:postId/restore', ...write, controller.restorePost);
router.get('/users', controller.listUsers);
router.get('/users/:userId', controller.getUser);
router.post('/users/:userId/deactivate', ...write, controller.deactivateUser);
router.post('/users/:userId/reactivate', ...write, controller.reactivateUser);
router.get('/audit-logs', auditReadLimiter, controller.listAudit);
router.get('/audit-logs/:auditLogId', auditReadLimiter, controller.getAudit);

module.exports = router;
