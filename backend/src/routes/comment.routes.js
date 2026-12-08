// เส้นทาง API ของความคิดเห็น
'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { requireAuth } = require('../middleware/require-auth');
const { requirePostCsrf } = require('../middleware/post-csrf');
const { update, remove } = require('../controllers/comment.controller');

const router = express.Router();
const commentWriteLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many comment requests.'
    }
});

router.patch('/:commentId', requireAuth, requirePostCsrf, commentWriteLimiter, update);
router.delete('/:commentId', requireAuth, requirePostCsrf, commentWriteLimiter, remove);

module.exports = router;
