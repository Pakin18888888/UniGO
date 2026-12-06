'use strict';

const express = require('express');

const {
    getMe,
    updateMe,
    getPublic,
    onboarding,
    uploadMyAvatar,
    deleteMyAvatar
} = require('../controllers/profile.controller');

const {
    requireAuth
} = require('../middleware/require-auth');
const { requirePostCsrf } = require('../middleware/post-csrf');

const {
    uploadAvatar
} = require('../middleware/avatar-upload');

const router = express.Router();

// Private Profile
router.get('/me', requireAuth, getMe);

router.patch('/me', requireAuth, requirePostCsrf, updateMe);

// Onboarding
router.put(
    '/me/onboarding',
    requireAuth,
    requirePostCsrf,
    onboarding
);

// Upload Avatar
router.post(
    '/me/avatar',
    requireAuth,
    requirePostCsrf,
    uploadAvatar,
    uploadMyAvatar
);

// Delete Avatar
router.delete(
    '/me/avatar',
    requireAuth,
    requirePostCsrf,
    deleteMyAvatar
);

// Public Profile
router.get('/:userId', getPublic);

module.exports = router;
