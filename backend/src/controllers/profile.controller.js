'use strict';

const {
    getMyProfile,
    updateMyProfile,
    getPublicProfile,
    completeOnboarding
} = require('../services/profile.service');

const {
    validateProfileUpdate,
    validateUserId,
    validateOnboarding
} = require('../validators/profile.validator');

const {
    saveAvatar,
    deleteAvatar
} = require('../services/avatar.service');
const { saveCover, deleteCover } = require('../services/profile-cover.service');

async function getMe(req, res) {
    try {
        const userId = req.authUser.id;

        const profile = await getMyProfile(userId);

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: 'Profile not found.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Profile retrieved successfully.',
            data: {
                profile
            }
        });

    } catch (error) {
        console.error(
            'Get profile failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function updateMe(req, res) {
    const validation = validateProfileUpdate(req.body);

    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const userId = req.authUser.id;

        const profile = await updateMyProfile(
            userId,
            validation.data
        );

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: 'Profile not found.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Profile updated successfully.',
            data: {
                profile
            }
        });

    } catch (error) {
        console.error(
            'Update profile failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function getPublic(req, res) {
    const { userId } = req.params;

    if (!validateUserId(userId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }

    try {
        const profile = await getPublicProfile(userId);

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: 'Profile not found or unavailable.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Public profile retrieved successfully.',
            data: {
                profile
            }
        });

    } catch (error) {
        console.error(
            'Get public profile failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function onboarding(req, res) {
    const validation = validateOnboarding(req.body);

    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const userId = req.authUser.id;

        const profile = await completeOnboarding(
            userId,
            validation.data
        );

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: 'Profile not found.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Onboarding completed successfully.',
            data: {
                profile: {
                    userId: profile.userId,
                    educationType: profile.educationType,
                    age: profile.age,
                    schoolName: profile.schoolName,
                    gradeLevel: profile.gradeLevel,
                    universityName: profile.universityName,
                    universityYear: profile.universityYear,
                    onboardingCompletedAt:
                        profile.onboardingCompletedAt
                }
            }
        });

    } catch (error) {
        console.error(
            'Onboarding failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function uploadMyAvatar(req, res) {
    try {
        const avatarUrl = await saveAvatar(
            req.authUser.id,
            req.file.buffer
        );

        return res.status(200).json({
            success: true,
            message: 'Avatar uploaded successfully.',
            data: {
                avatarUrl
            }
        });

    } catch (error) {
        if ([404, 415, 422].includes(error.status)) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Avatar upload failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function deleteMyAvatar(req, res) {
    try {
        const avatarUrl = await deleteAvatar(
            req.authUser.id
        );

        return res.status(200).json({
            success: true,
            message: 'Avatar removed successfully.',
            data: {
                avatarUrl
            }
        });

    } catch (error) {
        if (error.status === 404) {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        console.error(
            'Delete avatar failed:',
            error.code || error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function uploadMyCover(req, res) {
    try {
        const coverUrl = await saveCover(req.authUser.id, req.file.buffer);
        return res.status(200).json({ success: true, message: 'Profile cover uploaded successfully.', data: { coverUrl } });
    } catch (error) {
        if ([404, 415, 422, 503].includes(error.status)) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        console.error('Profile cover upload failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

async function deleteMyCover(req, res) {
    try {
        const coverUrl = await deleteCover(req.authUser.id);
        return res.status(200).json({ success: true, message: 'Profile cover removed successfully.', data: { coverUrl } });
    } catch (error) {
        if ([404, 503].includes(error.status)) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        console.error('Profile cover removal failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = {
    getMe,
    updateMe,
    getPublic,
    onboarding,
    uploadMyAvatar,
    deleteMyAvatar,
    uploadMyCover,
    deleteMyCover
};
