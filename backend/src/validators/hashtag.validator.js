'use strict';

const MAX_SEARCH_LENGTH = 50;
const MAX_STORED_TAG_LENGTH = 60;

function normalizeHashtag(value) {
    return value.normalize('NFC').toLowerCase().normalize('NFC');
}

function isValidHashtagCharacters(value) {
    return /^[\p{L}\p{M}\p{N}_]+$/u.test(value);
}

function validateHashtagSearchQuery(query = {}) {
    const allowed = new Set(['query', 'limit']);
    if (Object.keys(query).some(key => !allowed.has(key))) {
        return { valid: false, status: 400, message: 'Invalid query parameters.' };
    }

    if (!Object.hasOwn(query, 'query') || typeof query.query !== 'string') {
        return { valid: false, status: 400, message: 'Query is required.' };
    }

    let term = query.query.trim();
    if (term.startsWith('#')) term = term.slice(1);
    term = normalizeHashtag(term.trim());
    if (!term) {
        return { valid: false, status: 422, message: 'Search term cannot be empty.' };
    }
    if (
        [...term].length > MAX_SEARCH_LENGTH ||
        !isValidHashtagCharacters(term)
    ) {
        return { valid: false, status: 422, message: 'Invalid search term.' };
    }

    let limit = 10;
    if (query.limit !== undefined) {
        if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) {
            return { valid: false, status: 400, message: 'Invalid limit.' };
        }
        limit = Number(query.limit);
        if (limit > 20) {
            return { valid: false, status: 400, message: 'Limit must be between 1 and 20.' };
        }
    }

    return { valid: true, data: { term, limit } };
}

function validateHashtagName(value) {
    if (
        typeof value !== 'string' ||
        !value.trim() ||
        value.trim().startsWith('#')
    ) {
        return null;
    }
    const name = normalizeHashtag(value.trim());
    if (
        [...name].length > MAX_STORED_TAG_LENGTH ||
        !isValidHashtagCharacters(name)
    ) {
        return null;
    }
    return name;
}

function escapeLikePrefix(value) {
    return value.replace(/[!%_]/g, character => `!${character}`) + '%';
}

module.exports = {
    MAX_SEARCH_LENGTH,
    MAX_STORED_TAG_LENGTH,
    normalizeHashtag,
    validateHashtagSearchQuery,
    validateHashtagName,
    escapeLikePrefix
};
