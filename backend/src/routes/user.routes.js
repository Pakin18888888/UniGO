// เส้นทาง API ของผู้ใช้
'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { requireAuth } = require('../middleware/require-auth');
const { optionalAuth } = require('../middleware/optional-auth');
const { requirePostCsrf } = require('../middleware/post-csrf');
const { search, recommendations } = require('../controllers/user-search.controller');
const { getPublic: getPublicPortfolio, getPublicItems: getPublicPortfolioItems } = require('../controllers/portfolio.controller');
const {
    follow,
    unfollow,
    getFollowers,
    getFollowing,
    getSummary
} = require('../controllers/follow.controller');

const router = express.Router();
const userSearchLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many user search requests.' }
});
const followWriteLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many follow requests.'
    }
});

router.get('/search', userSearchLimiter, search);
router.get('/recommendations', requireAuth, userSearchLimiter, recommendations);
router.get('/:userId/portfolio/items', getPublicPortfolioItems);
router.get('/:userId/portfolio', getPublicPortfolio);
router.get('/:userId/followers', getFollowers);
router.get('/:userId/following', getFollowing);
router.get('/:userId/follow-summary', optionalAuth, getSummary);
router.put(
    '/:userId/follow',
    requireAuth,
    requirePostCsrf,
    followWriteLimiter,
    follow
);
router.delete(
    '/:userId/follow',
    requireAuth,
    requirePostCsrf,
    followWriteLimiter,
    unfollow
);

module.exports = router;
