'use strict';

const { validatePostId } = require('../validators/post.validator');
const {
    validateReportBody,
    validateMyReportsQuery
} = require('../validators/report.validator');
const { createPostReport } = require('../services/report.service');
const { getMyReports } = require('../services/report-list.service');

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

async function listMine(req, res) {
    const validation = validateMyReportsQuery(req.query);
    if (!validation.valid) {
        return res.status(400).json({ success: false, message: validation.message });
    }
    try {
        const data = await getMyReports(req.authUser.id, validation.data);
        return res.status(200).json({
            success: true,
            message: 'Your reports retrieved successfully.',
            data
        });
    } catch (error) {
        console.error('Get my reports failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { create, listMine };
