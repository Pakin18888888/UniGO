// เส้นทาง API ของบัญชีและการเข้าสู่ระบบ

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


const security = require('../controllers/account-security.controller');
// สร้างข้อจำกัดจำนวนคำขอของงานที่เกี่ยวกับบัญชี
function securityLimiter() {
    // ส่ง เรียก rateLimit() โดยส่ง { windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, // สร้า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false,
        // สร้างคีย์สำหรับนับจำนวนคำขอของผู้ใช้หรือการเชื่อมต่อ
        keyGenerator: req => String(req.authUser.id),
        message: { success: false, error: { code: 'RATE_LIMITED' }, message: 'ส่งคำขอบ่อยเกินไป' } });
}
router.get('/email/pending', requireAuth, security.pending);
router.post('/email/change-request', requireAuth, requirePostCsrf, securityLimiter(), security.mutate('requestEmail'));
router.post('/email/change-confirm', requireAuth, requirePostCsrf, securityLimiter(), security.mutate('confirmEmail'));
router.post('/deactivate', requireAuth, requirePostCsrf, securityLimiter(), security.mutate('deactivate'));

module.exports = router;
