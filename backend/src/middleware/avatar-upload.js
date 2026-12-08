// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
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

// สร้างตัวรับอัปโหลดพร้อมข้อจำกัดชนิดและขนาดไฟล์
function createImageUpload(field, label) {
  // ค่าที่รับมา: field / label = ข้อความหัวข้อ

    // ส่ง ฟังก์ชันที่จะเรียกใช้ภายหลัง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return function imageUpload(req, res, next) {
      // เรียก upload.single(field)() โดยส่ง req, res, (error) => { if (error) { const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400; return r
      upload.single(field)(req, res, (error) => {
        // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (error) {
            // เก็บ ค่าที่เลือกตามเงื่อนไข error.code เท่ากับ “LIMIT_FILE_SIZE” ไว้ใน status
            const status =
                error.code === 'LIMIT_FILE_SIZE'
                    ? 413
                    : 400;

            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(status).json({
                success: false,
                message: status === 413
                    ? `${label} exceeds 5 MB.`
                    : `Invalid ${label} upload.`
            });
        }

        // ถ้า req.file เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!req.file) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(400).json({
                success: false,
                message: `${label} file is required.`
            });
        }

        // เรียก next()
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
