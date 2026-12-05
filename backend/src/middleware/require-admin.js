'use strict';

function requireAdmin(req, res, next) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.authUser?.role !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'You do not have permission to access this resource.',
            errors: [{ code: 'ADMIN_ACCESS_DENIED' }]
        });
    }
    return next();
}

module.exports = { requireAdmin };
