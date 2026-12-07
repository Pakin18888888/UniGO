'use strict';

const {
    searchHashtags,
    getHashtagDetails,
    getTrendingHashtags
} = require('../services/hashtag.service');
const {
    validateHashtagSearchQuery,
    validateHashtagName
} = require('../validators/hashtag.validator');

async function search(req, res) {
    const validation = validateHashtagSearchQuery(req.query);
    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }
    try {
        const hashtags = await searchHashtags(
            validation.data.term,
            validation.data.limit
        );
        return res.status(200).json({
            success: true,
            message: 'Hashtags retrieved successfully.',
            data: { hashtags }
        });
    } catch (error) {
        console.error('Search hashtags failed:', error.code || error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function getDetails(req, res) {
    const name = validateHashtagName(req.params.name);
    if (!name) {
        return res.status(400).json({
            success: false,
            message: 'Invalid hashtag name.'
        });
    }
    try {
        const hashtag = await getHashtagDetails(name);
        if (!hashtag) {
            return res.status(404).json({
                success: false,
                message: 'Hashtag not found.'
            });
        }
        return res.status(200).json({
            success: true,
            message: 'Hashtag retrieved successfully.',
            data: { hashtag }
        });
    } catch (error) {
        console.error('Get hashtag failed:', error.code || error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

async function trending(req, res) {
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
        const hashtags = await getTrendingHashtags(limit);
        return res.status(200).json({ success: true, message: 'Trending hashtags retrieved successfully.', data: { hashtags } });
    } catch (error) {
        console.error('Get trending hashtags failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { search, getDetails, trending };
