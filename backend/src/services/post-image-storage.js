// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   imageError, preparePostImage, generatePostImageKey, resolvePostImagePath
//   postImageUrl
// บันทึกและเปลี่ยนข้อมูล
//   savePreparedPostImage, removePostImage

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

const STORAGE_DIR = path.resolve(
    __dirname,
    '../../uploads/posts'
);

const ALLOWED_TYPES = new Map([
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp']
]);

// สร้างข้อผิดพลาดสำหรับกรณีรูปไม่ผ่านเงื่อนไข
function imageError(status, message) {
  // ค่าที่รับมา: status / message = ข้อความที่จะใช้แจ้งผล

    // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
    const error = new Error(message);
    // เก็บค่าจาก status ไว้ใน error.status
    error.status = status;

    // ส่งค่าใน error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return error;
}

// ตรวจและแปลงรูปโพสต์ก่อนเขียนไฟล์
async function preparePostImage(file) {
  // ค่าที่รับมา: file = ไฟล์ที่เลือก

    // ถ้า file เป็นค่าว่างหรือ false หรือ Buffer.isBuffer(file.buffer) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!file || !Buffer.isBuffer(file.buffer)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw imageError(
            400,
            'Image file is required.'
        );
    }

    // ถ้า file.buffer.length มากกว่า 5 * 1024 * 1024 ให้ทำคำสั่งในเงื่อนไขนี้
    if (file.buffer.length > 5 * 1024 * 1024) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw imageError(
            413,
            'Image exceeds 5 MB.'
        );
    }

    // เก็บ ค่า file.mimetype ไว้ใน declaredType
    const declaredType = file.mimetype;

    // ถ้า [...ALLOWED_TYPES.values()] .includes(declaredType) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        ![...ALLOWED_TYPES.values()]
            .includes(declaredType)
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw imageError(
            415,
            'Unsupported image format.'
        );
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก sharp() โดยส่ง file.buffer, { limitInputPixels: 16_000_000, failOn: 'warning' } แล้วเก็บผลไว้ใน image
        const image = sharp(file.buffer, {
            limitInputPixels: 16_000_000,
            failOn: 'warning'
        });

        // รอเรียก image.metadata() และรอให้เสร็จ แล้วเก็บผลไว้ใน metadata
        const metadata = await image.metadata();

        // ถ้า ALLOWED_TYPES.has(metadata.format) เป็นค่าว่างหรือ false หรือ ALLOWED_TYPES.get(metadata.format) ไม่เท่ากับ declaredType ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !ALLOWED_TYPES.has(metadata.format) ||
            ALLOWED_TYPES.get(metadata.format) !==
            declaredType
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw imageError(
                415,
                'Unsupported image format or MIME type.'
            );
        }

        // ถ้า metadata.width เป็นค่าว่างหรือ false หรือ metadata.height เป็นค่าว่างหรือ false หรือ metadata.pages || 1 มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !metadata.width ||
            !metadata.height ||
            (metadata.pages || 1) > 1
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw imageError(
                422,
                'Invalid or animated image.'
            );
        }

        // ส่ง ผลจาก เรียก image .rotate() .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).toBuffer() และรอให้เสร็จ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return await image
            .rotate()
            .resize({
                width: 1600,
                height: 1600,
                fit: 'inside',
                withoutEnlargement: true
            })
            .webp({
                quality: 82
            })
            .toBuffer();

    } catch (error) {
        // ถ้า error.status เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.status) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }

        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw imageError(
            422,
            'Invalid or corrupted image.'
        );
    }
}

// สร้างชื่อไฟล์รูปโพสต์ที่ไม่ซ้ำ
function generatePostImageKey() {
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `posts/${randomUUID()}.webp`;
}

// ตรวจชื่อแล้วหาพาธรูปโพสต์ในโฟลเดอร์ที่อนุญาต
function resolvePostImagePath(fileKey) {
  // ค่าที่รับมา: fileKey

    // ถ้า typeof fileKey ไม่เท่ากับ “string” หรือ /^posts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i .test(fileKey) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof fileKey !== 'string' ||
        !/^posts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i
            .test(fileKey)
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(
            'Invalid post image storage key.'
        );
    }

    // ส่ง รวมข้อความใน path โดยคั่นด้วย STORAGE_DIR กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return path.join(
        STORAGE_DIR,
        path.basename(fileKey)
    );
}

// เขียนไฟล์รูปโพสต์ที่ผ่านการตรวจแล้ว
async function savePreparedPostImage(
    fileKey,
    buffer
) {
  // ค่าที่รับมา: fileKey / buffer

    // เรียก fs.mkdir() โดยส่ง STORAGE_DIR, { recursive: true } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await fs.mkdir(STORAGE_DIR, {
        recursive: true
    });

    // เรียก resolvePostImagePath() เพื่อตรวจชื่อแล้วหาพาธรูปโพสต์ในโฟลเดอร์ที่อนุญาต แล้วเก็บผลไว้ใน filePath
    const filePath =
        resolvePostImagePath(fileKey);

    // Exclusive creation prevents overwrite.
    // รอเรียก fs.open() โดยส่ง filePath, “wx” และรอให้เสร็จ แล้วเก็บผลไว้ใน handle
    const handle = await fs.open(
        filePath,
        'wx'
    );

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
        try {
            // เรียก handle.writeFile() โดยส่ง buffer และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await handle.writeFile(buffer);
        } finally {
            // เรียก handle.close() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await handle.close();
        }

    } catch (error) {
        // เรียก fs.unlink(filePath).catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await fs.unlink(filePath).catch(() => { });
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// ลบไฟล์รูปโพสต์ที่ไม่ได้ใช้งาน
async function removePostImage(fileKey) {
  // ค่าที่รับมา: fileKey

    // เรียก resolvePostImagePath() เพื่อตรวจชื่อแล้วหาพาธรูปโพสต์ในโฟลเดอร์ที่อนุญาต แล้วเก็บผลไว้ใน filePath
    const filePath =
        resolvePostImagePath(fileKey);

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก fs.unlink() โดยส่ง filePath และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await fs.unlink(filePath);

    } catch (error) {
        // ถ้า error.code ไม่เท่ากับ “ENOENT” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.code !== 'ENOENT') {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }
    }
}

// สร้าง URL สำหรับเปิดรูปโพสต์
function postImageUrl(fileKey) {
  // ค่าที่รับมา: fileKey

    // เรียก resolvePostImagePath() เพื่อตรวจชื่อแล้วหาพาธรูปโพสต์ในโฟลเดอร์ที่อนุญาต
    resolvePostImagePath(fileKey);

    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `/uploads/${fileKey}`;
}

module.exports = {
    preparePostImage,
    generatePostImageKey,
    savePreparedPostImage,
    removePostImage,
    postImageUrl
};