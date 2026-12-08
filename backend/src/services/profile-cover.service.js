// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   resolveDirectory
// ตรวจข้อมูลและสิทธิ์
//   hasCoverColumn
// บันทึกและเปลี่ยนข้อมูล
//   removeCover, saveCover, deleteCover

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/database');
const { processImage } = require('./avatar.service');

const DEFAULT_DIR = path.resolve(__dirname, '../../uploads/profile-covers');
// หาตำแหน่งโฟลเดอร์เก็บไฟล์ตามค่าที่ระบบตั้งไว้
function resolveDirectory() {
    // ถ้า process.env.UNIGO_ISOLATED_TEST ไม่เท่ากับ “1” หรือ process.env.UNIGO_TEST_PROFILE_COVER_DIR เป็นค่าว่างหรือ false ให้ส่ง DEFAULT_DIR กลับไปทันที
    if (process.env.UNIGO_ISOLATED_TEST !== '1' || !process.env.UNIGO_TEST_PROFILE_COVER_DIR) return DEFAULT_DIR;
    // เรียก path.resolve() โดยส่ง process.env.UNIGO_TEST_PROFILE_COVER_DIR แล้วเก็บผลไว้ใน target
    const target = path.resolve(process.env.UNIGO_TEST_PROFILE_COVER_DIR);
    // เรียก path.relative() โดยส่ง path.resolve(os.tmpdir()), target แล้วเก็บผลไว้ใน relative
    const relative = path.relative(path.resolve(os.tmpdir()), target);
    // ถ้า !relative หรือ relative === '..' หรือ relative.startsWith(`..${path.sep}`) เป็นจริงหรือมีค่า หรือ path.isAbsolute(relative) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Isolated profile-cover storage must be inside the system temp directory.');
    }
    // ส่งค่าใน target กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return target;
}

const PROFILE_COVER_DIR = resolveDirectory();
const PREFIX = '/uploads/profile-covers/';
const FILE_PATTERN = /^\/uploads\/profile-covers\/([a-f0-9-]{36}\.webp)$/i;

// ตรวจว่าฐานข้อมูลมีช่องเก็บรูปปกแล้วหรือยัง
async function hasCoverColumn(executor = pool) {
  // ค่าที่รับมา: executor = ตัวที่ใช้ส่งคำสั่งฐานข้อมูล

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ present จากตาราง information_schema.COLUMNS; เงื่อนไข TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'p...
    const [rows] = await executor.execute(
        `SELECT 1 AS present FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'profiles' AND COLUMN_NAME = 'cover_url' LIMIT 1`
    );
    // ส่ง rows.length > 0 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows.length > 0;
}

// นำรูปปกพอร์ตที่แยกไว้ต่างหากออก
async function removeCover(url) {
  // ค่าที่รับมา: url = ที่อยู่ข้อมูล

    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof url เท่ากับ “string” ไว้ใน match
    const match = typeof url === 'string' ? url.match(FILE_PATTERN) : null;
    // ถ้า match เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!match) return;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { await fs.unlink(path.join(PROFILE_COVER_DIR, match[1])); }
    catch (error) { if (error.code !== 'ENOENT') console.error('Profile cover cleanup failed:', error.code); }
}

// บันทึกรูปปกใหม่ของโปรไฟล์
async function saveCover(userId, buffer) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / buffer

    // รอเรียก processImage() โดยส่ง buffer และรอให้เสร็จ แล้วเก็บผลไว้ใน output
    const output = await processImage(buffer);
    // เรียก fs.mkdir() โดยส่ง PROFILE_COVER_DIR, { recursive: true } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await fs.mkdir(PROFILE_COVER_DIR, { recursive: true });
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน filename
    const filename = `${randomUUID()}.webp`;
    // เก็บ PREFIX + filename ไว้ใน url
    const url = PREFIX + filename;
    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // เก็บ null ไว้ใน previous
    let previous = null;
    // เก็บ false ไว้ใน written
    let written = false;
    // เก็บ false ไว้ใน commitAttempted
    let commitAttempted = false;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();
        // ถ้า await hasCoverColumn(connection) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!await hasCoverColumn(connection)) {
            // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
            const error = new Error('Profile cover storage requires database migration 026.');
            // เก็บ 503 ไว้ใน error.status
            error.status = 503;
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ cover_url จากตาราง profiles; เงื่อนไข user_id = ?; ค่า String(userId)
        const [rows] = await connection.execute('SELECT cover_url FROM profiles WHERE user_id = ? FOR UPDATE', [String(userId)]);
        // ถ้า rows.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!rows.length) { const error = new Error('Profile not found.'); error.status = 404; throw error; }
        // เก็บ ค่า rows[0].cover_url ไว้ใน previous
        previous = rows[0].cover_url;
        // เรียก fs.writeFile() โดยส่ง path.join(PROFILE_COVER_DIR, filename), output, { flag: 'wx' } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await fs.writeFile(path.join(PROFILE_COVER_DIR, filename), output, { flag: 'wx' });
        // เก็บ true ไว้ใน written
        written = true;
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง profiles; กำหนด cover_url = ?; กรอง user_id = ?; ค่า url, String(userId)
        await connection.execute('UPDATE profiles SET cover_url = ? WHERE user_id = ?', [url, String(userId)]);
        // เก็บ true ไว้ใน commitAttempted
        commitAttempted = true;
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => {} และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => {});
        // ถ้า written เป็นจริงหรือมีค่า และ commitAttempted เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (written && !commitAttempted) await removeCover(url);
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally { connection.release(); }
    // เรียก removeCover() เพื่อนำรูปปกพอร์ตที่แยกไว้ต่างหากออก ก่อนทำคำสั่งถัดไป
    await removeCover(previous);
    // ส่งค่าใน url กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return url;
}

// ลบรูปปกโปรไฟล์และอัปเดตฐานข้อมูล
async function deleteCover(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // เก็บ null ไว้ใน previous
    let previous = null;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();
        // ถ้า await hasCoverColumn(connection) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!await hasCoverColumn(connection)) {
            // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
            const error = new Error('Profile cover storage requires database migration 026.');
            // เก็บ 503 ไว้ใน error.status
            error.status = 503;
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
        }
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ cover_url จากตาราง profiles; เงื่อนไข user_id = ?; ค่า String(userId)
        const [rows] = await connection.execute('SELECT cover_url FROM profiles WHERE user_id = ? FOR UPDATE', [String(userId)]);
        // ถ้า rows.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!rows.length) { const error = new Error('Profile not found.'); error.status = 404; throw error; }
        // เก็บ ค่า rows[0].cover_url ไว้ใน previous
        previous = rows[0].cover_url;
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง profiles; กำหนด cover_url = NULL; กรอง user_id = ?; ค่า String(userId)
        await connection.execute('UPDATE profiles SET cover_url = NULL WHERE user_id = ?', [String(userId)]);
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => {} และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => {});
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally { connection.release(); }
    // เรียก removeCover() เพื่อนำรูปปกพอร์ตที่แยกไว้ต่างหากออก ก่อนทำคำสั่งถัดไป
    await removeCover(previous);
    // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return null;
}

module.exports = { PROFILE_COVER_DIR, hasCoverColumn, saveCover, deleteCover };
