'use strict';

const {
    followUser,
    unfollowUser,
    listFollowUsers,
    getFollowSummary
} = require('../services/follow.service');
const {
    validateUserId,
    validateFollowListQuery
} = require('../validators/follow.validator');

function sendError(res, error, label) {
    if ([401, 404, 409].includes(error.status)) {
        return res.status(error.status).json({
            success: false,
            message: error.message
        });
    }
    console.error(label, error.code || error.message);
    return res.status(500).json({
        success: false,
        message: 'Internal server error.'
    });
}

async function mutate(req, res, shouldFollow) {
    const targetId = req.params.userId;
    if (!validateUserId(targetId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }

    try {
        const followerCount = shouldFollow
            ? await followUser(
                req.authUser.id,
                req.session.sessionVersion,
                targetId
            )
            : await unfollowUser(
                req.authUser.id,
                req.session.sessionVersion,
                targetId
            );

        return res.status(200).json({
            success: true,
            message: shouldFollow
                ? 'User followed successfully.'
                : 'User unfollowed successfully.',
            data: {
                userId: targetId,
                isFollowing: shouldFollow,
                followerCount
            }
        });
    } catch (error) {
        return sendError(
            res,
            error,
            shouldFollow ? 'Follow user failed:' : 'Unfollow user failed:'
        );
    }
}

function follow(req, res) {
    return mutate(req, res, true);
}

function unfollow(req, res) {
    return mutate(req, res, false);
}

async function list(req, res, direction) {
    const userId = req.params.userId;
    if (!validateUserId(userId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }
    const validation = validateFollowListQuery(req.query);
    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const data = await listFollowUsers(
            userId,
            direction,
            validation.data
        );
        if (!data) {
            return res.status(404).json({
                success: false,
                message: 'User not found or unavailable.'
            });
        }
        return res.status(200).json({
            success: true,
            message: direction === 'followers'
                ? 'Followers retrieved successfully.'
                : 'Following list retrieved successfully.',
            data
        });
    } catch (error) {
        return sendError(res, error, 'Get follow list failed:');
    }
}

function getFollowers(req, res) {
    return list(req, res, 'followers');
}

function getFollowing(req, res) {
    return list(req, res, 'following');
}

async function getSummary(req, res) {
    const targetId = req.params.userId;
    if (!validateUserId(targetId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }

    try {
        const summary = await getFollowSummary(
            targetId,
            req.authUser?.id ?? null
        );
        if (!summary) {
            return res.status(404).json({
                success: false,
                message: 'User not found or unavailable.'
            });
        }
        return res.status(200).json({
            success: true,
            message: 'Follow summary retrieved successfully.',
            data: summary
        });
    } catch (error) {
        return sendError(res, error, 'Get follow summary failed:');
    }
}

module.exports = {
    follow,
    unfollow,
    getFollowers,
    getFollowing,
    getSummary
};
