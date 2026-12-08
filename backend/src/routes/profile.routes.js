// เส้นทาง API ของโปรไฟล์
'use strict';

const express = require('express');

const {
    getMe,
    updateMe,
    getPublic,
    onboarding,
    uploadMyAvatar,
    deleteMyAvatar,
    uploadMyCover,
    deleteMyCover
} = require('../controllers/profile.controller');

const {
    requireAuth
} = require('../middleware/require-auth');
const { requirePostCsrf } = require('../middleware/post-csrf');

const {
    uploadAvatar,
    uploadProfileCover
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

router.post('/me/cover', requireAuth, requirePostCsrf, uploadProfileCover, uploadMyCover);
router.delete('/me/cover', requireAuth, requirePostCsrf, deleteMyCover);

// Public Profile
router.get('/:userId', getPublic);

module.exports = router;
