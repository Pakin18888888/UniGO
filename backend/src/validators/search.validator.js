'use strict';

const MAX_QUERY_LENGTH = 100;

function escapeLikePattern(value) {
    return value.replace(/[!%_]/g, character => `!${character}`);
}

function decodeUserSearchCursor(value) {
    if (typeof value !== 'string' || value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
    try {
        const buffer = Buffer.from(value, 'base64url');
        if (buffer.toString('base64url') !== value) return null;
        const decoded = JSON.parse(buffer.toString('utf8'));
        if (!decoded || typeof decoded.username !== 'string' || !decoded.username ||
            typeof decoded.id !== 'string' || !/^[1-9][0-9]{0,19}$/.test(decoded.id) ||
            BigInt(decoded.id) > 18446744073709551615n) return null;
        return { username: decoded.username, id: decoded.id };
    } catch {
        return null;
    }
}

function encodeUserSearchCursor(username, id) {
    return Buffer.from(JSON.stringify({ username, id }), 'utf8').toString('base64url');
}

function validateUsersSearchQuery(query = {}) {
    const fail = message => ({ valid: false, status: 400, message });
    if (Object.keys(query).some(key => !['q', 'limit', 'cursor'].includes(key))) return fail('Invalid query parameters.');
    if (typeof query.q !== 'string') return fail('Search query is required.');
    const term = query.q.trim().normalize('NFC');
    if (!term || [...term].length > MAX_QUERY_LENGTH) return fail('Search query must contain 1 to 100 characters.');
    let limit = 20;
    if (query.limit !== undefined) {
        if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) return fail('Invalid limit.');
        limit = Number(query.limit);
        if (limit > 50) return fail('Limit must be between 1 and 50.');
    }
    let cursor = null;
    if (query.cursor !== undefined) {
        cursor = decodeUserSearchCursor(query.cursor);
        if (!cursor) return fail('Invalid cursor.');
    }
    return { valid: true, data: { term, limit, cursor } };
}

module.exports = { escapeLikePattern, validateUsersSearchQuery, encodeUserSearchCursor, decodeUserSearchCursor };
