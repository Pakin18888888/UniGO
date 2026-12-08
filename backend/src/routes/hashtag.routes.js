// เส้นทาง API ของแฮชแท็ก
'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { search, getDetails, trending } = require('../controllers/hashtag.controller');

const router = express.Router();
const hashtagSearchLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many hashtag search requests.'
    }
});

router.get('/trending', hashtagSearchLimiter, trending);
router.get('/', hashtagSearchLimiter, search);
router.get('/:name', hashtagSearchLimiter, getDetails);

module.exports = router;
