
'use strict';

const express = require('express');
const {
    register,
    login,
    changeUsername,
    changePasswordController,
    me,
    logout,
    forgotPassword,
    resetPasswordController
} = require('../controllers/auth.controller');
const { requireAuth } =
    require('../middleware/require-auth');
const { requirePostCsrf } =
    require('../middleware/post-csrf');
const router = express.Router();
const { rateLimit } = require('express-rate-limit');

router.post('/register', register);
router.post('/login', login);

router.get('/me', requireAuth, me);
router.post('/logout', requireAuth, requirePostCsrf, logout);

const usernameChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'เปลี่ยนข้อมูลบัญชีบ่อยเกินไป กรุณาลองใหม่ภายหลัง'
    }
});

const passwordChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'เปลี่ยนข้อมูลบัญชีบ่อยเกินไป กรุณาลองใหม่ภายหลัง'
    }
});

router.patch('/username', requireAuth, requirePostCsrf, usernameChangeLimiter, changeUsername);
router.patch('/password', requireAuth, requirePostCsrf, passwordChangeLimiter, changePasswordController);

const resetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง'
    }
});

router.post(
    '/forgot-password',
    resetLimiter,
    forgotPassword
);

router.post(
    '/reset-password',
    resetLimiter,
    resetPasswordController
);


module.exports = router;
