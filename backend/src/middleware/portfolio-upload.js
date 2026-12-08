// ตรวจฟอร์ม รับรูป และส่งบันทึกพอร์ต
'use strict';

const multer = require('multer');

const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 2 }
});

// รับรูปพอร์ตแล้วตรวจเงื่อนไขก่อนบันทึก
function uploadPortfolioImage(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // ถ้า req.is('multipart/form-data') เป็นค่าว่างหรือ false ให้ส่ง res.status(415).json({ success: false, message: 'Use multipart/form-data.' }) กลับไปทันที
    if (!req.is('multipart/form-data')) return res.status(415).json({ success: false, message: 'Use multipart/form-data.' });
    // เรียก imageUpload.single('image')() โดยส่ง req, res, error => { if (error) { const tooLarge = error.code === 'LIMIT_FILE_SIZE'; return res.status(to
    imageUpload.single('image')(req, res, error => {
        // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (error) {
            // เก็บ error.code === 'LIMIT_FILE_SIZE' ไว้ใน tooLarge
            const tooLarge = error.code === 'LIMIT_FILE_SIZE';
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(tooLarge ? 413 : 400).json({ success: false, message: tooLarge ? 'Image exceeds 5 MB.' : 'Invalid image upload.' });
        }
        // ถ้า req.file เป็นค่าว่างหรือ false ให้ส่ง res.status(400).json({ success: false, message: 'Image file is required.' }) กลับไปทันที
        if (!req.file) return res.status(400).json({ success: false, message: 'Image file is required.' });
        // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return next();
    });
}

module.exports = { uploadPortfolioImage };
