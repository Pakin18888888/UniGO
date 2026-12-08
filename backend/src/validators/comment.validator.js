// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   validateCommentContent, validateCommentQuery
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   encodeCommentCursor, decodeCommentCursor

// ตรวจข้อมูลคำขอของความคิดเห็น
'use strict';

const { validatePostId } = require('./post.validator');

const MAX_COMMENT_LENGTH = 2000;

// ตรวจข้อความความคิดเห็นก่อนบันทึก
function validateCommentContent(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });

    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        // ส่ง เรียก fail() โดยส่ง 400, “Invalid request.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(400, 'Invalid request.');
    }

    // อ่าน Object.keys(body) ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of Object.keys(body)) {
        // ถ้า key ไม่เท่ากับ “content” ให้ทำคำสั่งในเงื่อนไขนี้
        if (key !== 'content') {
            // ส่ง เรียก fail() โดยส่ง 400, `Field '${key}' is not allowed.` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(400, `Field '${key}' is not allowed.`);
        }
    }

    // ถ้า typeof body.content ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof body.content !== 'string') {
        // ส่ง เรียก fail() โดยส่ง 422, “Content is required.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Content is required.');
    }

    // ตัดช่องว่างหน้าและหลังข้อความใน body.content แล้วเก็บไว้ใน content
    const content = body.content.trim();
    // ถ้า content เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!content) {
        // ส่ง เรียก fail() โดยส่ง 422, “Content cannot be empty.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Content cannot be empty.');
    }

    // ถ้า [...content].length มากกว่า MAX_COMMENT_LENGTH ให้ทำคำสั่งในเงื่อนไขนี้
    if ([...content].length > MAX_COMMENT_LENGTH) {
        // ส่ง เรียก fail() โดยส่ง 422, “Content exceeds 2000 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Content exceeds 2000 characters.');
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { content } };
}

// ตรวจเงื่อนไขอ่านความคิดเห็นและแบ่งหน้า
function validateCommentQuery(query = {}) {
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
        // เรียก decodeCommentCursor() เพื่ออ่านและตรวจตำแหน่งหน้าถัดไปของความคิดเห็น แล้วเก็บผลไว้ใน cursor
        cursor = decodeCommentCursor(query.cursor);
        // ถ้า cursor เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!cursor) {
            // ส่ง เรียก fail() โดยส่ง “Invalid cursor.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid cursor.');
        }
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { limit, cursor } };
}

// เข้ารหัสตำแหน่งความคิดเห็นหน้าถัดไป
function encodeCommentCursor(comment) {
  // ค่าที่รับมา: comment

    // ส่ง เรียก Buffer.from(JSON.stringify({ id: comment.id, createdAt: comment.createdAt }), 'utf8').toString() โดยส่ง “base64url” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Buffer.from(JSON.stringify({
        id: comment.id,
        createdAt: comment.createdAt
    }), 'utf8').toString('base64url');
}

// อ่านและตรวจตำแหน่งหน้าถัดไปของความคิดเห็น
function decodeCommentCursor(value) {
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
        // ถ้า !decoded || typeof decoded !== 'object' || Array.isArray(decoded) หรือ !validatePostId(decoded.id) หรือ typeof decoded.createdAt ไม่เท่ากับ “string” หรือ /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !decoded ||
            typeof decoded !== 'object' ||
            Array.isArray(decoded) ||
            !validatePostId(decoded.id) ||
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

        // ส่ง ออบเจ็กต์ที่รวม id, createdAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: decoded.id, createdAt: decoded.createdAt };
    } catch {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
}

module.exports = {
    MAX_COMMENT_LENGTH,
    validateCommentContent,
    validateCommentQuery,
    encodeCommentCursor,
    decodeCommentCursor
};
