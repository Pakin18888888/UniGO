'use strict';

const multer = require('multer');

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 0,
        parts: 2
    }
});

function uploadAvatar(req, res, next) {
    upload.single('avatar')(req, res, (error) => {
        if (error) {
            const status =
                error.code === 'LIMIT_FILE_SIZE'
                    ? 413
                    : 400;

            return res.status(status).json({
                success: false,
                message: status === 413
                    ? 'Avatar exceeds 5 MB.'
                    : 'Invalid avatar upload.'
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Avatar file is required.'
            });
        }

        next();
    });
}

module.exports = {
    uploadAvatar
};