'use strict';

const { validatePostId } = require('./post.validator');

const MAX_COMMENT_LENGTH = 2000;

function validateCommentContent(body) {
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });

    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        return fail(400, 'Invalid request.');
    }

    for (const key of Object.keys(body)) {
        if (key !== 'content') {
            return fail(400, `Field '${key}' is not allowed.`);
        }
    }

    if (typeof body.content !== 'string') {
        return fail(422, 'Content is required.');
    }

    const content = body.content.trim();
    if (!content) {
        return fail(422, 'Content cannot be empty.');
    }

    if ([...content].length > MAX_COMMENT_LENGTH) {
        return fail(422, 'Content exceeds 2000 characters.');
    }

    return { valid: true, data: { content } };
}

function validateCommentQuery(query = {}) {
    const fail = message => ({
        valid: false,
        status: 400,
        message
    });

    let limit = 20;
    let cursor = null;

    if (query.limit !== undefined) {
        if (
            typeof query.limit !== 'string' ||
            !/^[1-9][0-9]?$/.test(query.limit)
        ) {
            return fail('Invalid limit.');
        }

        limit = Number(query.limit);
        if (limit > 50) {
            return fail('Limit must be between 1 and 50.');
        }
    }

    if (query.cursor !== undefined) {
        cursor = decodeCommentCursor(query.cursor);
        if (!cursor) {
            return fail('Invalid cursor.');
        }
    }

    return { valid: true, data: { limit, cursor } };
}

function encodeCommentCursor(comment) {
    return Buffer.from(JSON.stringify({
        id: comment.id,
        createdAt: comment.createdAt
    }), 'utf8').toString('base64url');
}

function decodeCommentCursor(value) {
    if (
        typeof value !== 'string' ||
        value.length > 1024 ||
        !/^[A-Za-z0-9_-]+$/.test(value)
    ) {
        return null;
    }

    try {
        const buffer = Buffer.from(value, 'base64url');
        if (buffer.toString('base64url') !== value) return null;

        const decoded = JSON.parse(buffer.toString('utf8'));
        if (
            !decoded ||
            typeof decoded !== 'object' ||
            Array.isArray(decoded) ||
            !validatePostId(decoded.id) ||
            typeof decoded.createdAt !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt)
        ) {
            return null;
        }

        const date = new Date(decoded.createdAt);
        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString() !== decoded.createdAt.replace('Z', '.000Z')
        ) {
            return null;
        }

        return { id: decoded.id, createdAt: decoded.createdAt };
    } catch {
        return null;
    }
}

module.exports = {
    MAX_COMMENT_LENGTH,
    validateCommentContent,
    validateCommentQuery,
    encodeCommentCursor,
    decodeCommentCursor
};
