'use strict';

const {
    listPostComments,
    createComment,
    updateComment,
    deleteComment
} = require('../services/comment.service');
const {
    validatePostId
} = require('../validators/post.validator');
const {
    validateCommentContent,
    validateCommentQuery
} = require('../validators/comment.validator');

function sendError(res, error, label) {
    if ([400, 401, 403, 404, 409, 422].includes(error.status)) {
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

async function getList(req, res) {
    const postId = req.params.postId;
    if (!validatePostId(postId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }

    const validation = validateCommentQuery(req.query);
    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const data = await listPostComments(postId, validation.data);
        if (!data) {
            return res.status(404).json({
                success: false,
                message: 'Post not found or unavailable.'
            });
        }
        return res.status(200).json({
            success: true,
            message: 'Comments retrieved successfully.',
            data
        });
    } catch (error) {
        return sendError(res, error, 'Get comments failed:');
    }
}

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

    const validation = validateCommentContent(req.body);
    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const comment = await createComment(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            validation.data.content
        );
        return res.status(201).json({
            success: true,
            message: 'Comment created successfully.',
            data: { comment }
        });
    } catch (error) {
        return sendError(res, error, 'Create comment failed:');
    }
}

async function update(req, res) {
    const commentId = req.params.commentId;
    if (!validatePostId(commentId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid commentId.'
        });
    }
    if (!req.is('application/json')) {
        return res.status(400).json({
            success: false,
            message: 'Use application/json.'
        });
    }

    const validation = validateCommentContent(req.body);
    if (!validation.valid) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const comment = await updateComment(
            req.authUser.id,
            req.session.sessionVersion,
            commentId,
            validation.data.content
        );
        return res.status(200).json({
            success: true,
            message: 'Comment updated successfully.',
            data: { comment }
        });
    } catch (error) {
        return sendError(res, error, 'Update comment failed:');
    }
}

async function remove(req, res) {
    const commentId = req.params.commentId;
    if (!validatePostId(commentId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid commentId.'
        });
    }

    try {
        await deleteComment(
            req.authUser.id,
            req.session.sessionVersion,
            commentId
        );
        return res.status(200).json({
            success: true,
            message: 'Comment deleted successfully.',
            data: null
        });
    } catch (error) {
        return sendError(res, error, 'Delete comment failed:');
    }
}

module.exports = { getList, create, update, remove };
