// เส้นทาง API ของโพสต์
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
    uploadPostImages,
    uploadSinglePostImage
} = require('../middleware/post-upload');

const {
    create,
    getDetail,
    getList,
    update,
    remove,
    addMedia,
    removeMedia,
    like,
    unlike
} = require('../controllers/post.controller');

const {
    getList: getComments,
    create: createComment
} = require('../controllers/comment.controller');

const { create: reportPost } = require('../controllers/report.controller');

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

const mediaUploadLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 20,

    standardHeaders: 'draft-7',
    legacyHeaders: false,

    message: {
        success: false,
        message: 'Too many image upload requests.'
    }
});

const postLikeLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many post like requests.'
    }
});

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

const postReportLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many post report requests.'
    }
});

// GET: Feed
router.get(
    '/',
    optionalAuth,
    getList
);

// GET: Post details
router.get('/:postId/comments', optionalAuth, getComments);

router.get(
    '/:postId',
    optionalAuth,
    getDetail
);

// POST: Create a comment
router.post(
    '/:postId/comments',
    requireAuth,
    requirePostCsrf,
    commentWriteLimiter,
    createComment
);

// POST: Report a post
router.post(
    '/:postId/reports',
    requireAuth,
    requirePostCsrf,
    postReportLimiter,
    reportPost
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

// POST: Add an image
router.post(
    '/:postId/media',
    requireAuth,
    requirePostCsrf,
    mediaUploadLimiter,
    uploadSinglePostImage,
    addMedia
);

// DELETE: Remove an image
router.delete(
    '/:postId/media/:mediaId',
    requireAuth,
    requirePostCsrf,
    removeMedia
);

// PUT: Like a post
router.put(
    '/:postId/like',
    requireAuth,
    requirePostCsrf,
    postLikeLimiter,
    like
);

// DELETE: Unlike a post
router.delete(
    '/:postId/like',
    requireAuth,
    requirePostCsrf,
    postLikeLimiter,
    unlike
);

module.exports = router;
