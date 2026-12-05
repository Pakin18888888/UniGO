'use strict';

const { validatePostId } = require('../validators/post.validator');
const { validateReportBody } = require('../validators/report.validator');
const { createPostReport } = require('../services/report.service');

async function create(req, res) {
    const postId = req.params.postId;
    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }
    if (!req.is('application/json')) {
        return res.status(400).json({
            success: false,
            message: 'Use application/json.'
        });
    }

    const validation = validateReportBody(req.body);
    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const report = await createPostReport(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            validation.data
        );
        return res.status(201).json({
            success: true,
            message: 'Post report submitted successfully.',
            data: { report }
        });
    } catch (error) {
        if ([401, 403, 404, 409].includes(error.status)) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }
        console.error('Create post report failed:', error.code || error.message);
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

module.exports = { create };
