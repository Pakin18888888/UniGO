'use strict';

const { searchUsers } = require('../services/user-search.service');
const { getRecommendedUsers } = require('../services/user-recommendation.service');
const { validateUsersSearchQuery } = require('../validators/search.validator');

async function search(req, res) {
    const validation = validateUsersSearchQuery(req.query);
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    try {
        const data = await searchUsers(validation.data);
        return res.status(200).json({ success: true, message: 'Users retrieved successfully.', data });
    } catch (error) {
        console.error('Search users failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

async function recommendations(req, res) {
    if (Object.keys(req.query).some(key => key !== 'limit')) {
        return res.status(400).json({ success: false, message: 'Invalid query parameters.' });
    }
    let limit = 5;
    if (req.query.limit !== undefined) {
        if (typeof req.query.limit !== 'string' || !/^[1-9][0-9]?$/.test(req.query.limit) || Number(req.query.limit) > 20) {
            return res.status(400).json({ success: false, message: 'Invalid limit.' });
        }
        limit = Number(req.query.limit);
    }
    try {
        const data = await getRecommendedUsers(req.authUser.id, limit);
        return res.status(200).json({ success: true, message: 'Recommended users retrieved successfully.', data });
    } catch (error) {
        console.error('Get recommended users failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { search, recommendations };
