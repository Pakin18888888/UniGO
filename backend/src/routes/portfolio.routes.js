// เส้นทาง API ของพอร์ตโฟลิโอ
'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { requireAuth } = require('../middleware/require-auth');
const { requirePostCsrf } = require('../middleware/post-csrf');
const { uploadPortfolioImage } = require('../middleware/portfolio-upload');
const controller = require('../controllers/portfolio.controller');

const router = express.Router();
const isolatedPortfolioTestMode = process.env.UNIGO_ISOLATED_TEST === '1';
if (isolatedPortfolioTestMode && !['unigo_integration_test', 'unigo_account_test'].includes(process.env.APP_DB_NAME)) {
    throw new Error('Isolated Portfolio rate-limit mode requires an allowlisted test database.');
}

const portfolioWriteLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many portfolio requests.' }
});
const portfolioItemWriteLimiterOptions = {
    windowMs: 5 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many portfolio item requests.' }
};
if (isolatedPortfolioTestMode) {
    // สร้างคีย์สำหรับนับจำนวนคำขอของผู้ใช้หรือการเชื่อมต่อ
    portfolioItemWriteLimiterOptions.keyGenerator = req => {
      // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ

        // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.authUser?.id เท่ากับ “string” ไว้ใน userId
        const userId = typeof req.authUser?.id === 'string' ? req.authUser.id : 'unauthenticated';
        // เก็บ req.route?.path ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า req.path ไว้ใน routePath
        const routePath = req.route?.path || req.path;
        // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return `portfolio-test:${userId}:${req.method}:${req.baseUrl}${routePath}`;
    };
}
const portfolioItemWriteLimiter = rateLimit(portfolioItemWriteLimiterOptions);
const portfolioImageWriteLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many portfolio image requests.' }
});
const mainWrite = [requireAuth, requirePostCsrf, portfolioWriteLimiter];
const itemWrite = [requireAuth, requirePostCsrf, portfolioItemWriteLimiter];
const imageWrite = [requireAuth, requirePostCsrf, portfolioImageWriteLimiter];

router.get('/', controller.listPublic);
router.get('/capabilities', controller.capabilities);
router.get('/university-ranking', controller.universityRanking);
router.put('/me/cover', ...imageWrite, uploadPortfolioImage, controller.replaceCover);
router.delete('/me/cover', ...imageWrite, controller.removeCover);
router.get('/me', requireAuth, controller.getMine);
router.post('/', ...mainWrite, controller.create);
router.patch('/me', ...mainWrite, controller.update);
router.delete('/me', ...mainWrite, controller.remove);
router.post('/me/restore', ...mainWrite, controller.restore);

router.get('/me/items', requireAuth, controller.getMyItems);
router.post('/me/items', ...itemWrite, controller.createItem);
router.put('/me/items/order', ...itemWrite, controller.reorderItems);
router.patch('/me/items/:itemId', ...itemWrite, controller.validateItemId, controller.updateItem);
router.delete('/me/items/:itemId', ...itemWrite, controller.validateItemId, controller.removeItem);
router.post('/me/items/:itemId/restore', ...itemWrite, controller.validateItemId, controller.restoreItem);
router.put('/me/items/:itemId/image', ...imageWrite, controller.validateItemId, uploadPortfolioImage, controller.replaceImage);
router.delete('/me/items/:itemId/image', ...imageWrite, controller.validateItemId, controller.removeImage);

module.exports = router;
