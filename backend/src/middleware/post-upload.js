// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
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

// รับหลายรูปที่แนบมากับโพสต์
function uploadPostImages(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // ถ้า req.is('multipart/form-data') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!req.is('multipart/form-data')) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(415).json({
            success: false,
            message: 'Use multipart/form-data.'
        });
    }

    // เรียก upload.array('images', 4)() โดยส่ง req, res, (error) => { if (!error) { return next(); } let status = 400; let message = 'Invalid post uploa
    upload.array('images', 4)(
        req,
        res,
        (error) => {
            // ถ้า error เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!error) {
                // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return next();
            }

            // เก็บ 400 ไว้ใน status
            let status = 400;
            // เก็บ “Invalid post upload.” ไว้ใน message
            let message = 'Invalid post upload.';

            // ถ้า error.code เท่ากับ “LIMIT_FILE_SIZE” ให้ทำคำสั่งในเงื่อนไขนี้
            if (error.code === 'LIMIT_FILE_SIZE') {
                // เก็บ 413 ไว้ใน status
                status = 413;
                // เก็บ “Image exceeds 5 MB.” ไว้ใน message
                message = 'Image exceeds 5 MB.';
            } else if (
                error.code === 'LIMIT_FILE_COUNT' ||
                (
                    error.code === 'LIMIT_UNEXPECTED_FILE' &&
                    error.field === 'images'
                )
            ) {
                // เก็บ 422 ไว้ใน status
                status = 422;
                // เก็บ “Maximum 4 images per post.” ไว้ใน message
                message = 'Maximum 4 images per post.';
            } else if (
                error.code === 'LIMIT_FIELD_VALUE'
            ) {
                // เก็บ 422 ไว้ใน status
                status = 422;
                // เก็บ “Post content is too large.” ไว้ใน message
                message = 'Post content is too large.';
            }

            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

// รับรูปที่แนบมากับโพสต์ทีละไฟล์
function uploadSinglePostImage(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // ถ้า req.is('multipart/form-data') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!req.is('multipart/form-data')) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(415).json({
            success: false,
            message: 'Use multipart/form-data.'
        });
    }

    // เรียก singleImageUpload.single('image')() โดยส่ง req, res, (error) => { if (error) { const tooLarge = error.code === 'LIMIT_FILE_SIZE'; return res.status(
    singleImageUpload.single('image')(
        req,
        res,
        (error) => {
            // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (error) {
                // เก็บ error.code === 'LIMIT_FILE_SIZE' ไว้ใน tooLarge
                const tooLarge =
                    error.code === 'LIMIT_FILE_SIZE';

                // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return res.status(
                    tooLarge ? 413 : 400
                ).json({
                    success: false,

                    message: tooLarge
                        ? 'Image exceeds 5 MB.'
                        : 'Invalid image upload.'
                });
            }

            // ถ้า req.file เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!req.file) {
                // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return res.status(400).json({
                    success: false,
                    message: 'Image file is required.'
                });
            }

            // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return next();
        }
    );
}

module.exports = {
    uploadPostImages,
    uploadSinglePostImage
};