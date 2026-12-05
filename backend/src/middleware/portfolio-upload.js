'use strict';

const multer = require('multer');

const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 2 }
});

function uploadPortfolioImage(req, res, next) {
    if (!req.is('multipart/form-data')) return res.status(415).json({ success: false, message: 'Use multipart/form-data.' });
    imageUpload.single('image')(req, res, error => {
        if (error) {
            const tooLarge = error.code === 'LIMIT_FILE_SIZE';
            return res.status(tooLarge ? 413 : 400).json({ success: false, message: tooLarge ? 'Image exceeds 5 MB.' : 'Invalid image upload.' });
        }
        if (!req.file) return res.status(400).json({ success: false, message: 'Image file is required.' });
        return next();
    });
}

module.exports = { uploadPortfolioImage };
