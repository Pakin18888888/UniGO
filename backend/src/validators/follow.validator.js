'use strict';

const { validatePostId: validateUserId } = require('./post.validator');

function validateFollowListQuery(query = {}) {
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
        cursor = decodeFollowCursor(query.cursor);
        if (!cursor) return fail('Invalid cursor.');
    }

    return { valid: true, data: { limit, cursor } };
}

function encodeFollowCursor(createdAt, id) {
    return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8')
        .toString('base64url');
}

function decodeFollowCursor(value) {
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
            !validateUserId(decoded.id) ||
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
        return { createdAt: decoded.createdAt, id: decoded.id };
    } catch {
        return null;
    }
}

module.exports = {
    validateUserId,
    validateFollowListQuery,
    encodeFollowCursor,
    decodeFollowCursor
};
