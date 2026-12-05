'use strict';

const REPORT_REASONS = new Set([
    'spam',
    'harassment',
    'inappropriate',
    'misinformation',
    'other'
]);
const MAX_DESCRIPTION_LENGTH = 1000;

function validateReportBody(body) {
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return fail(400, 'Invalid request.');
    }

    for (const key of Object.keys(body)) {
        if (!['reason', 'description'].includes(key)) {
            return fail(400, `Field '${key}' is not allowed.`);
        }
    }
    if (typeof body.reason !== 'string' || !REPORT_REASONS.has(body.reason)) {
        return fail(422, 'Invalid report reason.');
    }

    let description = null;
    if (body.description !== undefined && body.description !== null) {
        if (typeof body.description !== 'string') {
            return fail(422, 'Description must be a string.');
        }
        if ([...body.description].length > MAX_DESCRIPTION_LENGTH) {
            return fail(422, 'Description exceeds 1000 characters.');
        }
        description = body.description.trim() || null;
    }

    return {
        valid: true,
        data: { reason: body.reason, description }
    };
}

module.exports = {
    REPORT_REASONS,
    MAX_DESCRIPTION_LENGTH,
    validateReportBody
};
