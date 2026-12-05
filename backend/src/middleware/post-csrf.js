'use strict';

function requirePostCsrf(req, res, next) {
    const allowedOrigins = new Set(
        (process.env.POST_ALLOWED_ORIGINS || '')
            .split(',')
            .map(value => value.trim())
            .filter(Boolean)
    );

    if (process.env.NODE_ENV === 'development') {
        allowedOrigins.add(
            `http://127.0.0.1:${process.env.APP_PORT || 3000}`
        );

        allowedOrigins.add(
            `http://localhost:${process.env.APP_PORT || 3000}`
        );
    }

    const origin = req.get('Origin');

    if (origin && !allowedOrigins.has(origin)) {
        return res.status(403).json({
            success: false,
            message: 'Request origin is not allowed.'
        });
    }

    if (req.get('X-UniGO-CSRF') !== '1') {
        return res.status(403).json({
            success: false,
            message: 'CSRF protection check failed.'
        });
    }

    return next();
}

module.exports = {
    requirePostCsrf
};