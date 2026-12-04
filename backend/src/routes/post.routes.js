'use strict';

const express = require('express');

const {
    rateLimit
} = require('express-rate-limit');

const {
    requireAuth
} = require('../middleware/require-auth');

const {
    optionalAuth
} = require('../middleware/optional-auth');

const {
    uploadPostImages
} = require('../middleware/post-upload');

const {
    create,
    getDetail,
    getList
} = require('../controllers/post.controller');

const router = express.Router();

const createPostLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 20,

    standardHeaders: 'draft-7',
    legacyHeaders: false,

    message: {
        success: false,
        message: 'Too many post requests.'
    }
});

// Get Feed
router.get(
    '/',
    optionalAuth,
    getList
);

// Get Post Detail
router.get(
    '/:postId',
    optionalAuth,
    getDetail
);

// Create Post
router.post(
    '/',
    requireAuth,
    createPostLimiter,
    uploadPostImages,
    create
);

module.exports = router;