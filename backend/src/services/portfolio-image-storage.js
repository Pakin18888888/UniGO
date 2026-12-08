// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   generatePortfolioImageKey, resolvePortfolioImagePath, portfolioImageUrl
// บันทึกและเปลี่ยนข้อมูล
//   savePreparedPortfolioImage, removePortfolioImage

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const STORAGE_DIR = process.env.NODE_ENV === 'test' && process.env.UNIGO_PORTFOLIO_TEST_DIR
    ? path.resolve(process.env.UNIGO_PORTFOLIO_TEST_DIR)
    : path.resolve(__dirname, '../../uploads/portfolio');
const IMAGE_KEY_PATTERN = /^portfolio\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

// สร้างชื่อไฟล์รูปพอร์ตที่ไม่ซ้ำกัน
function generatePortfolioImageKey() {
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `portfolio/${randomUUID()}.webp`;
}

// หาพาธไฟล์รูปพอร์ตภายในโฟลเดอร์ที่อนุญาต
function resolvePortfolioImagePath(key) {
  // ค่าที่รับมา: key

    // ถ้า typeof key ไม่เท่ากับ “string” หรือ IMAGE_KEY_PATTERN.test(key) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (typeof key !== 'string' || !IMAGE_KEY_PATTERN.test(key)) throw new Error('Invalid portfolio image key.');
    // เรียก path.resolve() โดยส่ง STORAGE_DIR, path.basename(key) แล้วเก็บผลไว้ใน filePath
    const filePath = path.resolve(STORAGE_DIR, path.basename(key));
    // ถ้า filePath.startsWith(`${STORAGE_DIR}${path.sep}`) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!filePath.startsWith(`${STORAGE_DIR}${path.sep}`)) throw new Error('Invalid portfolio image path.');
    // ส่งค่าใน filePath กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return filePath;
}

// บันทึกไฟล์รูปพอร์ตที่ตรวจและเตรียมแล้ว
async function savePreparedPortfolioImage(key, buffer) {
  // ค่าที่รับมา: key / buffer

    // เรียก fs.mkdir() โดยส่ง STORAGE_DIR, { recursive: true } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await fs.mkdir(STORAGE_DIR, { recursive: true });
    // เรียก resolvePortfolioImagePath() เพื่อหาพาธไฟล์รูปพอร์ตภายในโฟลเดอร์ที่อนุญาต แล้วเก็บผลไว้ใน filePath
    const filePath = resolvePortfolioImagePath(key);
    // รอเรียก fs.open() โดยส่ง filePath, “wx” และรอให้เสร็จ แล้วเก็บผลไว้ใน handle
    const handle = await fs.open(filePath, 'wx');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
        try { await handle.writeFile(buffer); }
        finally { await handle.close(); }
    } catch (error) {
        // เรียก fs.unlink(filePath).catch() โดยส่ง () => {} และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await fs.unlink(filePath).catch(() => {});
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// ลบไฟล์รูปพอร์ตที่ไม่ใช้แล้ว
async function removePortfolioImage(key) {
  // ค่าที่รับมา: key

    // เรียก resolvePortfolioImagePath() เพื่อหาพาธไฟล์รูปพอร์ตภายในโฟลเดอร์ที่อนุญาต แล้วเก็บผลไว้ใน filePath
    const filePath = resolvePortfolioImagePath(key);
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { await fs.unlink(filePath); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
}

// สร้าง URL สำหรับเปิดรูปพอร์ต
function portfolioImageUrl(key) {
  // ค่าที่รับมา: key

    // เรียก resolvePortfolioImagePath() เพื่อหาพาธไฟล์รูปพอร์ตภายในโฟลเดอร์ที่อนุญาต
    resolvePortfolioImagePath(key);
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `/uploads/portfolio/${path.basename(key)}`;
}

module.exports = { STORAGE_DIR, IMAGE_KEY_PATTERN, generatePortfolioImageKey, resolvePortfolioImagePath, savePreparedPortfolioImage, removePortfolioImage, portfolioImageUrl };
