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

function createImageUpload(field, label) {
    return function imageUpload(req, res, next) {
      upload.single(field)(req, res, (error) => {
        if (error) {
            const status =
                error.code === 'LIMIT_FILE_SIZE'
                    ? 413
                    : 400;

            return res.status(status).json({
                success: false,
                message: status === 413
                    ? `${label} exceeds 5 MB.`
                    : `Invalid ${label} upload.`
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: `${label} file is required.`
            });
        }

        next();
      });
    };
}

const uploadAvatar = createImageUpload('avatar', 'avatar');
const uploadProfileCover = createImageUpload('cover', 'profile cover');

module.exports = {
    uploadAvatar,
    uploadProfileCover
};
