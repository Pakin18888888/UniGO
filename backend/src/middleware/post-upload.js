'use strict';

const multer = require('multer');

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 4,
        fields: 1,
        fieldSize: 32 * 1024,
        parts: 6
    }
});

function uploadPostImages(req, res, next) {
    if (!req.is('multipart/form-data')) {
        return res.status(415).json({
            success: false,
            message: 'Use multipart/form-data.'
        });
    }

    upload.array('images', 4)(
        req,
        res,
        (error) => {
            if (!error) {
                return next();
            }

            let status = 400;
            let message = 'Invalid post upload.';

            if (error.code === 'LIMIT_FILE_SIZE') {
                status = 413;
                message = 'Image exceeds 5 MB.';
            } else if (
                error.code === 'LIMIT_FILE_COUNT' ||
                (
                    error.code === 'LIMIT_UNEXPECTED_FILE' &&
                    error.field === 'images'
                )
            ) {
                status = 422;
                message = 'Maximum 4 images per post.';
            } else if (
                error.code === 'LIMIT_FIELD_VALUE'
            ) {
                status = 422;
                message = 'Post content is too large.';
            }

            return res.status(status).json({
                success: false,
                message
            });
        }
    );
}

const singleImageUpload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 0,
        parts: 2
    }
});

function uploadSinglePostImage(req, res, next) {
    if (!req.is('multipart/form-data')) {
        return res.status(415).json({
            success: false,
            message: 'Use multipart/form-data.'
        });
    }

    singleImageUpload.single('image')(
        req,
        res,
        (error) => {
            if (error) {
                const tooLarge =
                    error.code === 'LIMIT_FILE_SIZE';

                return res.status(
                    tooLarge ? 413 : 400
                ).json({
                    success: false,

                    message: tooLarge
                        ? 'Image exceeds 5 MB.'
                        : 'Invalid image upload.'
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'Image file is required.'
                });
            }

            return next();
        }
    );
}

module.exports = {
    uploadPostImages,
    uploadSinglePostImage
};