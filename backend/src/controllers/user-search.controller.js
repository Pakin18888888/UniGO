'use strict';

const { searchUsers } = require('../services/user-search.service');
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

module.exports = { search };
