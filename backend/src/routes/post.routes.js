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
    requirePostCsrf
} = require('../middleware/post-csrf');

const {
    uploadPostImages
} = require('../middleware/post-upload');

const {
    create,
    getDetail,
    getList,
    update,
    remove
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

// GET: Feed
router.get(
    '/',
    optionalAuth,
    getList
);

// GET: Post details
router.get(
    '/:postId',
    optionalAuth,
    getDetail
);

// POST: Create post
router.post(
    '/',
    requireAuth,
    requirePostCsrf,
    createPostLimiter,
    uploadPostImages,
    create
);

// PATCH: Update post
router.patch(
    '/:postId',
    requireAuth,
    requirePostCsrf,
    update
);

// DELETE: Soft delete post
router.delete(
    '/:postId',
    requireAuth,
    requirePostCsrf,
    remove
);

module.exports = router;