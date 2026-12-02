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

const {
    uploadAvatar
} = require('../middleware/avatar-upload');

const router = express.Router();

// Private Profile
router.get('/me', requireAuth, getMe);

router.patch('/me', requireAuth, updateMe);

// Onboarding
router.put(
    '/me/onboarding',
    requireAuth,
    onboarding
);

// Upload Avatar
router.post(
    '/me/avatar',
    requireAuth,
    uploadAvatar,
    uploadMyAvatar
);

// Delete Avatar
router.delete(
    '/me/avatar',
    requireAuth,
    deleteMyAvatar
);

// Public Profile
router.get('/:userId', getPublic);

module.exports = router;