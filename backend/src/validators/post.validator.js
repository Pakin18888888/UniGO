'use strict';

const MAX_CONTENT_LENGTH = 5000;
const MAX_IMAGES = 4;
const MAX_HASHTAG_LENGTH = 60;

function extractHashtags(content) {
    if (!content) {
        return [];
    }

    const matches =
        content.match(/#[\p{L}\p{M}\p{N}_]+/gu) || [];

    return [...new Set(
        matches.map(tag =>
            tag
                .slice(1)
                .normalize('NFC')
                .toLowerCase()
                .normalize('NFC')
        )
    )];
}

function validateCreatePost(body, files = []) {
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });

    if (
        body &&
        (
            typeof body !== 'object' ||
            Array.isArray(body)
        )
    ) {
        return fail(400, 'Invalid request body.');
    }

    body = body || {};

    const allowedFields = ['content'];

    for (const key of Object.keys(body)) {
        if (!allowedFields.includes(key)) {
            return fail(
                400,
                `Field '${key}' is not allowed.`
            );
        }
    }

    if (
        body.content !== undefined &&
        typeof body.content !== 'string'
    ) {
        return fail(422, 'Content must be a string.');
    }

    const content = (body.content || '').trim();

    if ([...content].length > MAX_CONTENT_LENGTH) {
        return fail(
            422,
            'Content exceeds 5000 characters.'
        );
    }

    if (files.length > MAX_IMAGES) {
        return fail(
            422,
            'Maximum 4 images per post.'
        );
    }

    if (!content && files.length === 0) {
        return fail(
            422,
            'Post must contain text or images.'
        );
    }

    const hashtags = extractHashtags(content);

    if (
        hashtags.some(
            tag => [...tag].length > MAX_HASHTAG_LENGTH
        )
    ) {
        return fail(
            422,
            'Hashtag exceeds 60 characters.'
        );
    }

    return {
        valid: true,
        data: {
            content: content || null,
            hashtags
        }
    };
}

function validatePostId(value) {
    if (
        typeof value !== 'string' ||
        !/^[1-9][0-9]{0,19}$/.test(value)
    ) {
        return false;
    }

    const max = 18446744073709551615n;

    return BigInt(value) <= max;
}

function encodeFeedCursor(post, hashtag = null, keyword = null, authorId = null) {
    const payload = {
        createdAt: post.createdAt,
        id: post.id,
        hashtag,
        query: keyword,
        authorId
    };

    return Buffer
        .from(JSON.stringify(payload), 'utf8')
        .toString('base64url');
}

function decodeFeedCursor(value, hashtag, keyword = null, authorId = null) {
    if (
        typeof value !== 'string' ||
        value.length > 1024 ||
        !/^[A-Za-z0-9_-]+$/.test(value)
    ) {
        return null;
    }

    try {
        const buffer = Buffer.from(
            value,
            'base64url'
        );

        if (buffer.toString('base64url') !== value) {
            return null;
        }

        const decoded = JSON.parse(
            buffer.toString('utf8')
        );

        if (
            !decoded ||
            typeof decoded !== 'object' ||
            Array.isArray(decoded) ||
            !validatePostId(decoded.id) ||
            decoded.hashtag !== hashtag ||
            (decoded.query ?? null) !== keyword ||
            (decoded.authorId ?? null) !== authorId ||
            typeof decoded.createdAt !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
                .test(decoded.createdAt)
        ) {
            return null;
        }

        const date = new Date(decoded.createdAt);

        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString() !==
            decoded.createdAt.replace('Z', '.000Z')
        ) {
            return null;
        }

        return {
            id: decoded.id,
            createdAt: decoded.createdAt
        };

    } catch {
        return null;
    }
}

function validateFeedQuery(query = {}) {
    const fail = message => ({
        valid: false,
        status: 400,
        message
    });

    let limit = 20;
    let hashtag = null;
    let cursor = null;
    let keyword = null;
    let authorId = null;

    const allowed = new Set(['limit', 'hashtag', 'cursor', 'q', 'authorId']);
    if (Object.keys(query).some(key => !allowed.has(key))) {
        return fail('Invalid query parameters.');
    }

    if (query.limit !== undefined) {
        if (
            typeof query.limit !== 'string' ||
            !/^[1-9][0-9]?$/.test(query.limit)
        ) {
            return fail('Invalid limit.');
        }

        limit = Number(query.limit);

        if (limit < 1 || limit > 50) {
            return fail('Limit must be between 1 and 50.');
        }
    }

    if (query.hashtag !== undefined) {
        if (typeof query.hashtag !== 'string') {
            return fail('Invalid hashtag.');
        }

        hashtag = query.hashtag
            .trim()
            .replace(/^#/, '')
            .normalize('NFC')
            .toLowerCase()
            .normalize('NFC');

        if (
            !/^[\p{L}\p{M}\p{N}_]+$/u.test(hashtag) ||
            [...hashtag].length > 60
        ) {
            return fail('Invalid hashtag.');
        }
    }

    if (query.q !== undefined) {
        if (typeof query.q !== 'string') {
            return fail('Invalid search query.');
        }
        keyword = query.q.trim().normalize('NFC');
        if (!keyword || [...keyword].length > 100) {
            return fail('Search query must contain 1 to 100 characters.');
        }
    }

    if (query.authorId !== undefined) {
        if (!validatePostId(query.authorId)) {
            return fail('Invalid authorId.');
        }
        authorId = query.authorId;
    }

    if (query.cursor !== undefined) {
        cursor = decodeFeedCursor(query.cursor, hashtag, keyword, authorId);

        if (!cursor) {
            return fail('Invalid cursor.');
        }
    }

    return {
        valid: true,
        data: {
            limit,
            hashtag,
            keyword,
            authorId,
            cursor
        }
    };
}

function validateUpdatePost(body) {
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
        return fail(400, 'Invalid request body.');
    }

    const allowedFields = ['content'];

    for (const key of Object.keys(body)) {
        if (!allowedFields.includes(key)) {
            return fail(
                400,
                `Field '${key}' is not editable.`
            );
        }
    }

    if (!Object.hasOwn(body, 'content')) {
        return fail(400, 'Content is required.');
    }

    if (typeof body.content !== 'string') {
        return fail(422, 'Content must be a string.');
    }

    const content = body.content.trim();

    if ([...content].length > MAX_CONTENT_LENGTH) {
        return fail(
            422,
            'Content exceeds 5000 characters.'
        );
    }

    const hashtags = extractHashtags(content);

    if (
        hashtags.some(
            tag => [...tag].length > MAX_HASHTAG_LENGTH
        )
    ) {
        return fail(
            422,
            'Hashtag exceeds 60 characters.'
        );
    }

    return {
        valid: true,
        data: {
            content: content || null,
            hashtags
        }
    };
}

module.exports = {
    extractHashtags,
    validateCreatePost,
    validatePostId,
    encodeFeedCursor,
    validateFeedQuery,
    validateUpdatePost
};
