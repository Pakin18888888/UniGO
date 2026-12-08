// ตรวจข้อมูลคำขอของการติดตาม
'use strict';

const { validatePostId: validateUserId } = require('./post.validator');

// ตรวจคำขออ่านรายชื่อผู้ติดตาม
function validateFollowListQuery(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = message => ({
        valid: false,
        status: 400,
        message
    });
    // เก็บ 20 ไว้ใน limit
    let limit = 20;
    // เก็บ null ไว้ใน cursor
    let cursor = null;

    // ถ้า query.limit ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.limit !== undefined) {
        // ถ้า typeof query.limit ไม่เท่ากับ “string” หรือ /^[1-9][0-9]?$/.test(query.limit) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            typeof query.limit !== 'string' ||
            !/^[1-9][0-9]?$/.test(query.limit)
        ) {
            // ส่ง เรียก fail() โดยส่ง “Invalid limit.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid limit.');
        }
        // เรียก Number() โดยส่ง query.limit แล้วเก็บผลไว้ใน limit
        limit = Number(query.limit);
        // ถ้า limit มากกว่า 50 ให้ทำคำสั่งในเงื่อนไขนี้
        if (limit > 50) {
            // ส่ง เรียก fail() โดยส่ง “Limit must be between 1 and 50.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Limit must be between 1 and 50.');
        }
    }

    // ถ้า query.cursor ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.cursor !== undefined) {
        // เรียก decodeFollowCursor() เพื่อตรวจและอ่านตำแหน่งในรายชื่อผู้ติดตาม แล้วเก็บผลไว้ใน cursor
        cursor = decodeFollowCursor(query.cursor);
        // ถ้า cursor เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid cursor.') กลับไปทันที
        if (!cursor) return fail('Invalid cursor.');
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { limit, cursor } };
}

// เข้ารหัสตำแหน่งถัดไปของรายชื่อผู้ติดตาม
function encodeFollowCursor(createdAt, id) {
  // ค่าที่รับมา: createdAt / id = รหัสรายการ

    // ส่ง เรียก Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString() โดยส่ง “base64url” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8')
        .toString('base64url');
}

// ตรวจและอ่านตำแหน่งในรายชื่อผู้ติดตาม
function decodeFollowCursor(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ value.length มากกว่า 1024 หรือ /^[A-Za-z0-9_-]+$/.test(value) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof value !== 'string' ||
        value.length > 1024 ||
        !/^[A-Za-z0-9_-]+$/.test(value)
    ) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก Buffer.from() โดยส่ง value, “base64url” แล้วเก็บผลไว้ใน buffer
        const buffer = Buffer.from(value, 'base64url');
        // ถ้า buffer.toString('base64url') ไม่เท่ากับ value ให้ส่ง null กลับไปทันที
        if (buffer.toString('base64url') !== value) return null;
        // แปลงข้อความ JSON กลับเป็นข้อมูลที่ JavaScript ใช้ได้ แล้วเก็บไว้ใน decoded
        const decoded = JSON.parse(buffer.toString('utf8'));
        // ถ้า !decoded || typeof decoded !== 'object' || Array.isArray(decoded) หรือ !validateUserId(decoded.id) หรือ typeof decoded.createdAt ไม่เท่ากับ “string” หรือ /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !decoded ||
            typeof decoded !== 'object' ||
            Array.isArray(decoded) ||
            !validateUserId(decoded.id) ||
            typeof decoded.createdAt !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt)
        ) {
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }
        // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
        const date = new Date(decoded.createdAt);
        // ถ้า Number.isNaN(date.getTime()) เป็นจริงหรือมีค่า หรือ date.toISOString() ไม่เท่ากับ decoded.createdAt.replace('Z', '.000Z') ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString() !== decoded.createdAt.replace('Z', '.000Z')
        ) {
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }
        // ส่ง ออบเจ็กต์ที่รวม createdAt, id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { createdAt: decoded.createdAt, id: decoded.id };
    } catch {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
}

module.exports = {
    validateUserId,
    validateFollowListQuery,
    encodeFollowCursor,
    decodeFollowCursor
};
