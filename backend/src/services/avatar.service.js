// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   resolveAvatarDirectory, detectFormat, processImage
// บันทึกและเปลี่ยนข้อมูล
//   removeLocalAvatar, saveAvatar, deleteAvatar

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

const { pool } = require('../config/database');

const DEFAULT_AVATAR_DIR = path.resolve(
    __dirname,
    '../../uploads/avatars'
);

// หาตำแหน่งโฟลเดอร์เก็บรูปโปรไฟล์
function resolveAvatarDirectory() {
    // ถ้า process.env.UNIGO_ISOLATED_TEST ไม่เท่ากับ “1” หรือ process.env.UNIGO_TEST_AVATAR_DIR เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.UNIGO_ISOLATED_TEST !== '1' || !process.env.UNIGO_TEST_AVATAR_DIR) {
        // ส่งค่าใน DEFAULT_AVATAR_DIR กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return DEFAULT_AVATAR_DIR;
    }
    // เรียก path.resolve() โดยส่ง process.env.UNIGO_TEST_AVATAR_DIR แล้วเก็บผลไว้ใน testDirectory
    const testDirectory = path.resolve(process.env.UNIGO_TEST_AVATAR_DIR);
    // เรียก path.relative() โดยส่ง path.resolve(os.tmpdir()), testDirectory แล้วเก็บผลไว้ใน relative
    const relative = path.relative(path.resolve(os.tmpdir()), testDirectory);
    // ถ้า !relative หรือ relative === '..' หรือ relative.startsWith(`..${path.sep}`) เป็นจริงหรือมีค่า หรือ path.isAbsolute(relative) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Isolated avatar storage must be a dedicated directory under the system temp directory.');
    }
    // ส่งค่าใน testDirectory กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return testDirectory;
}

const AVATAR_DIR = resolveAvatarDirectory();

const AVATAR_PREFIX = '/uploads/avatars/';

// ตรวจชนิดไฟล์รูปจากข้อมูลจริง
function detectFormat(buffer) {
  // ค่าที่รับมา: buffer

    // ถ้า buffer.length >= 3 และ buffer[0] === 0xff และ buffer[1] เท่ากับ 216 และ buffer[2] เท่ากับ 255 ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        // ส่ง “jpeg” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return 'jpeg';
    }

    // ถ้า buffer.subarray(0, 8).toString('hex') เท่ากับ “89504e470d0a1a0a” ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        buffer.subarray(0, 8).toString('hex') ===
        '89504e470d0a1a0a'
    ) {
        // ส่ง “png” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return 'png';
    }

    // ถ้า buffer.length ไม่น้อยกว่า 12 และ buffer.toString('ascii', 0, 4) เท่ากับ “RIFF” และ buffer.toString('ascii', 8, 12) เท่ากับ “WEBP” ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
        // ส่ง “webp” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return 'webp';
    }

    // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return null;
}

// ตรวจและแปลงรูปก่อนบันทึกเป็นไฟล์ที่ระบบใช้
async function processImage(buffer) {
  // ค่าที่รับมา: buffer

    // เรียก detectFormat() เพื่อตรวจชนิดไฟล์รูปจากข้อมูลจริง แล้วเก็บผลไว้ใน format
    const format = detectFormat(buffer);

    // ถ้า format เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!format) {
        // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
        const error = new Error('Unsupported image format.');
        // เก็บ 415 ไว้ใน error.status
        error.status = 415;
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก sharp() โดยส่ง buffer, { failOn: 'warning', limitInputPixels: 16000000 } แล้วเก็บผลไว้ใน image
        const image = sharp(buffer, {
            failOn: 'warning',
            limitInputPixels: 16000000
        });

        // รอเรียก image.metadata() และรอให้เสร็จ แล้วเก็บผลไว้ใน metadata
        const metadata = await image.metadata();

        // ถ้า metadata.format ไม่เท่ากับ format หรือ metadata.pages || 1 มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            metadata.format !== format ||
            (metadata.pages || 1) > 1
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Invalid image.');
        }

        // ส่ง ผลจาก เรียก image .rotate() .resize(512, 512, { fit: 'cover', position: 'centre' }) .webp({ quality: 85 }).toBuffer() และรอให้เสร็จ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return await image
            .rotate()
            .resize(512, 512, {
                fit: 'cover',
                position: 'centre'
            })
            .webp({ quality: 85 })
            .toBuffer();

    } catch {
        // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
        const error = new Error('Invalid or damaged image.');
        // เก็บ 422 ไว้ใน error.status
        error.status = 422;
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// ลบไฟล์รูปโปรไฟล์เดิมที่อยู่ในเครื่องเซิร์ฟเวอร์
async function removeLocalAvatar(avatarUrl) {
  // ค่าที่รับมา: avatarUrl

    // ถ้า typeof avatarUrl ไม่เท่ากับ “string” ให้จบฟังก์ชันตรงนี้
    if (typeof avatarUrl !== 'string') return;

    // เก็บ /^\/uploads\/avatars\/([a-f0-9-]{36}\.webp)$/i ไว้ใน pattern
    const pattern =
        /^\/uploads\/avatars\/([a-f0-9-]{36}\.webp)$/i;

    // เรียก avatarUrl.match() โดยส่ง pattern แล้วเก็บผลไว้ใน match
    const match = avatarUrl.match(pattern);

    // ถ้า match เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!match) return;

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก fs.unlink() โดยส่ง path.join(AVATAR_DIR, match[1]) และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await fs.unlink(path.join(AVATAR_DIR, match[1]));
    } catch (error) {
        // ถ้า error.code ไม่เท่ากับ “ENOENT” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.code !== 'ENOENT') {
            // เรียก console.error() โดยส่ง “Avatar cleanup failed:”, error.code
            console.error(
                'Avatar cleanup failed:',
                error.code
            );
        }
    }
}

// บันทึกรูปโปรไฟล์ใหม่และอัปเดตข้อมูลบัญชี
async function saveAvatar(userId, buffer) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / buffer

    // รอเรียก processImage() เพื่อตรวจและแปลงรูปก่อนบันทึกเป็นไฟล์ที่ระบบใช้ แล้วเก็บผลไว้ใน output
    const output = await processImage(buffer);

    // เรียก fs.mkdir() โดยส่ง AVATAR_DIR, { recursive: true } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await fs.mkdir(AVATAR_DIR, {
        recursive: true
    });

    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน filename
    const filename = `${randomUUID()}.webp`;
    // เก็บ AVATAR_PREFIX + filename ไว้ใน avatarUrl
    const avatarUrl = AVATAR_PREFIX + filename;

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();

    // เก็บ null ไว้ใน previousAvatar
    let previousAvatar = null;
    // เก็บ false ไว้ใน fileWritten
    let fileWritten = false;
    // เก็บ false ไว้ใน commitAttempted
    let commitAttempted = false;

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ avatar_url จากตาราง profiles; เงื่อนไข user_id = ?; ค่า String(userId)
        const [rows] = await connection.execute(
            `SELECT avatar_url
       FROM profiles
       WHERE user_id = ?
       FOR UPDATE`,
            [String(userId)]
        );

        // ถ้า rows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (rows.length === 0) {
            // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
            const error = new Error('Profile not found.');
            // เก็บ 404 ไว้ใน error.status
            error.status = 404;
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }

        // เก็บ ค่า rows[0].avatar_url ไว้ใน previousAvatar
        previousAvatar = rows[0].avatar_url;

        // เรียก fs.writeFile() โดยส่ง path.join(AVATAR_DIR, filename), output, { flag: 'wx' } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await fs.writeFile(
            path.join(AVATAR_DIR, filename),
            output,
            { flag: 'wx' }
        );

        // เก็บ true ไว้ใน fileWritten
        fileWritten = true;

        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง profiles; กำหนด avatar_url = ?; กรอง user_id = ?; ค่า avatarUrl, String(userId)
        await connection.execute(
            `UPDATE profiles
       SET avatar_url = ?
       WHERE user_id = ?`,
            [avatarUrl, String(userId)]
        );

        // เก็บ true ไว้ใน commitAttempted
        commitAttempted = true;
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();

    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => { });

        // ถ้า fileWritten เป็นจริงหรือมีค่า และ commitAttempted เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (fileWritten && !commitAttempted) {
            // เรียก removeLocalAvatar() เพื่อลบไฟล์รูปโปรไฟล์เดิมที่อยู่ในเครื่องเซิร์ฟเวอร์ ก่อนทำคำสั่งถัดไป
            await removeLocalAvatar(avatarUrl);
        }

        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;

    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }

    // เรียก removeLocalAvatar() เพื่อลบไฟล์รูปโปรไฟล์เดิมที่อยู่ในเครื่องเซิร์ฟเวอร์ ก่อนทำคำสั่งถัดไป
    await removeLocalAvatar(previousAvatar);

    // ส่งค่าใน avatarUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return avatarUrl;
}

// ลบรูปโปรไฟล์ของบัญชี
async function deleteAvatar(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();

    // เก็บ null ไว้ใน previousAvatar
    let previousAvatar = null;

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ avatar_url จากตาราง profiles; เงื่อนไข user_id = ?; ค่า String(userId)
        const [rows] = await connection.execute(
            `SELECT avatar_url
       FROM profiles
       WHERE user_id = ?
       FOR UPDATE`,
            [String(userId)]
        );

        // ถ้า rows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (rows.length === 0) {
            // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
            const error = new Error('Profile not found.');
            // เก็บ 404 ไว้ใน error.status
            error.status = 404;
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }

        // เก็บ ค่า rows[0].avatar_url ไว้ใน previousAvatar
        previousAvatar = rows[0].avatar_url;

        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง profiles; กำหนด avatar_url = NULL; กรอง user_id = ?; ค่า String(userId)
        await connection.execute(
            `UPDATE profiles
       SET avatar_url = NULL
       WHERE user_id = ?`,
            [String(userId)]
        );

        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();

    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => { });
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;

    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }

    // เรียก removeLocalAvatar() เพื่อลบไฟล์รูปโปรไฟล์เดิมที่อยู่ในเครื่องเซิร์ฟเวอร์ ก่อนทำคำสั่งถัดไป
    await removeLocalAvatar(previousAvatar);

    // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return null;
}

module.exports = {
    AVATAR_DIR,
    processImage,
    saveAvatar,
    removeLocalAvatar,
    deleteAvatar
};
