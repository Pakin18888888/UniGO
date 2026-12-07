'use strict';

const MAX_TITLE_LENGTH = 150;
const MAX_SUMMARY_LENGTH = 3000;
const MAX_ACTIVE_ITEMS = 30;
const ITEM_TYPES = new Set(['project', 'certificate', 'activity']);
const UINT64_MAX = 18446744073709551615n;

function validatePortfolioId(value) {
    if (typeof value !== 'string' || !/^[1-9][0-9]{0,19}$/.test(value)) return false;
    return BigInt(value) <= UINT64_MAX;
}

function encodePublicPortfolioCursor(createdAt, id) {
    return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString('base64url');
}

function decodePublicPortfolioCursor(value) {
    if (typeof value !== 'string' || value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
    try {
        const buffer = Buffer.from(value, 'base64url');
        if (buffer.toString('base64url') !== value) return null;
        const decoded = JSON.parse(buffer.toString('utf8'));
        if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)
            || !validatePortfolioId(decoded.id)
            || typeof decoded.createdAt !== 'string'
            || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt)) return null;
        const date = new Date(decoded.createdAt);
        if (Number.isNaN(date.getTime()) || date.toISOString() !== decoded.createdAt.replace('Z', '.000Z')) return null;
        return { createdAt: decoded.createdAt, id: decoded.id };
    } catch {
        return null;
    }
}

function validatePublicPortfolioQuery(query = {}) {
    const fail = message => ({ valid: false, status: 400, message });
    if (Object.keys(query).some(key => !['limit', 'cursor', 'q'].includes(key))) return fail('Invalid query parameters.');
    let limit = 20;
    let cursor = null;
    let q = '';
    if (query.q !== undefined) {
        if (typeof query.q !== 'string' || [...query.q.trim()].length > 100) return fail('Invalid search query.');
        q = query.q.trim();
    }
    if (query.limit !== undefined) {
        if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) return fail('Invalid limit.');
        limit = Number(query.limit);
        if (limit > 50) return fail('Limit must be between 1 and 50.');
    }
    if (query.cursor !== undefined) {
        cursor = decodePublicPortfolioCursor(query.cursor);
        if (!cursor) return fail('Invalid cursor.');
    }
    return { valid: true, data: { limit, cursor, q } };
}

function validateMainPortfolio(body, mode) {
    const fail = (status, message) => ({ valid: false, status, message });
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Invalid request body.');
    const allowed = ['title', 'summary', 'visibility', 'universityId', 'facultyId'];
    if (Object.keys(body).some(key => !allowed.includes(key))) return fail(400, 'Unknown or protected field.');
    if (mode === 'create' && !Object.hasOwn(body, 'title')) return fail(422, 'Title is required.');
    if (mode === 'update' && Object.keys(body).length === 0) return fail(400, 'At least one editable field is required.');

    const data = {};
    if (Object.hasOwn(body, 'title')) {
        if (typeof body.title !== 'string' || !body.title.trim() || [...body.title.trim()].length > MAX_TITLE_LENGTH) return fail(422, 'Invalid portfolio title.');
        data.title = body.title.trim();
    }
    if (Object.hasOwn(body, 'summary')) {
        if (body.summary !== null && typeof body.summary !== 'string') return fail(422, 'Invalid portfolio summary.');
        const summary = typeof body.summary === 'string' ? body.summary.trim() : null;
        if (summary !== null && [...summary].length > MAX_SUMMARY_LENGTH) return fail(422, 'Portfolio summary exceeds 3000 characters.');
        data.summary = summary || null;
    }
    if (Object.hasOwn(body, 'visibility')) {
        if (!['public', 'private'].includes(body.visibility)) return fail(422, 'Invalid portfolio visibility.');
        data.visibility = body.visibility;
    } else if (mode === 'create') {
        data.visibility = 'private';
    }
    for (const key of ['universityId', 'facultyId']) {
        if (!Object.hasOwn(body, key)) continue;
        const value = body[key];
        if (value !== null && (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value) || BigInt(value) > 4294967295n)) {
            return fail(422, `${key} must be a positive INT string or null.`);
        }
        data[key] = value;
    }
    if (data.facultyId != null && (data.universityId === null || (mode === 'create' && data.universityId === undefined))) {
        return fail(422, 'A faculty requires a university.');
    }
    return { valid: true, data };
}

function validateIncludeDeleted(query = {}) {
    if (Object.keys(query).some(key => key !== 'includeDeleted')) return { valid: false, status: 400, message: 'Invalid query parameters.' };
    if (query.includeDeleted !== undefined && !['true', 'false'].includes(query.includeDeleted)) return { valid: false, status: 400, message: 'includeDeleted must be true or false.' };
    return { valid: true, data: { includeDeleted: query.includeDeleted === 'true' } };
}

function validatePortfolioItem(body, mode) {
    const fail = (status, message) => ({ valid: false, status, message });
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Invalid request body.');
    const allowed = ['itemType', 'title', 'description', 'externalUrl'];
    if (Object.keys(body).some(key => !allowed.includes(key))) return fail(400, 'Unknown or protected field.');
    if (mode === 'create' && (!Object.hasOwn(body, 'itemType') || !Object.hasOwn(body, 'title'))) return fail(422, 'itemType and title are required.');
    if (mode === 'update' && Object.keys(body).length === 0) return fail(400, 'At least one editable field is required.');
    const data = {};
    if (Object.hasOwn(body, 'itemType')) {
        if (typeof body.itemType !== 'string' || !ITEM_TYPES.has(body.itemType)) return fail(422, 'Invalid itemType.');
        data.itemType = body.itemType;
    }
    if (Object.hasOwn(body, 'title')) {
        if (typeof body.title !== 'string' || !body.title.trim() || [...body.title.trim()].length > MAX_TITLE_LENGTH) return fail(422, 'Invalid item title.');
        data.title = body.title.trim();
    }
    if (Object.hasOwn(body, 'description')) {
        if (body.description !== null && typeof body.description !== 'string') return fail(422, 'Invalid item description.');
        if (typeof body.description === 'string' && Buffer.byteLength(body.description, 'utf8') > 65535) return fail(422, 'Item description exceeds the database field limit.');
        data.description = typeof body.description === 'string' ? (body.description.trim() || null) : null;
    }
    if (Object.hasOwn(body, 'externalUrl')) {
        if (body.externalUrl === null && mode === 'update') {
            data.externalUrl = null;
        } else {
            if (typeof body.externalUrl !== 'string' || !body.externalUrl.trim() || [...body.externalUrl].length > 2048) return fail(422, 'Invalid externalUrl.');
            try {
                const parsed = new URL(body.externalUrl);
                if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return fail(422, 'externalUrl must be a safe HTTPS URL.');
            } catch {
                return fail(422, 'externalUrl must be a safe HTTPS URL.');
            }
            data.externalUrl = body.externalUrl;
        }
    }
    return { valid: true, data };
}

function validateOrder(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'itemIds') || !Array.isArray(body.itemIds)) return { valid: false, status: 400, message: 'itemIds must be an array.' };
    if (body.itemIds.some(id => typeof id !== 'string' || !validatePortfolioId(id))) return { valid: false, status: 400, message: 'Every item ID must be a valid BIGINT string.' };
    if (new Set(body.itemIds).size !== body.itemIds.length) return { valid: false, status: 400, message: 'Duplicate item IDs are not allowed.' };
    if (body.itemIds.length > MAX_ACTIVE_ITEMS) return { valid: false, status: 422, message: 'Too many portfolio items.' };
    return { valid: true, data: { itemIds: body.itemIds } };
}

module.exports = {
    MAX_ACTIVE_ITEMS, ITEM_TYPES, validatePortfolioId,
    encodePublicPortfolioCursor, decodePublicPortfolioCursor, validatePublicPortfolioQuery,
    validateMainPortfolio, validateIncludeDeleted, validatePortfolioItem, validateOrder
};
