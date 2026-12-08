// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   escapeLikePattern, decodeUserSearchCursor, encodeUserSearchCursor
// ตรวจข้อมูลและสิทธิ์
//   validateUsersSearchQuery

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const MAX_QUERY_LENGTH = 100;

// กันอักขระพิเศษก่อนใช้ค้นหาด้วย LIKE
function escapeLikePattern(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ส่ง เรียก value.replace() โดยส่ง /[!%_]/g, character => `!${character}` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return value.replace(/[!%_]/g, character => `!${character}`);
}

// อ่านและตรวจจุดเริ่มหน้าถัดไปของผลค้นหาผู้ใช้
function decodeUserSearchCursor(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ value.length มากกว่า 1024 หรือ /^[A-Za-z0-9_-]+$/.test(value) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (typeof value !== 'string' || value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก Buffer.from() โดยส่ง value, “base64url” แล้วเก็บผลไว้ใน buffer
        const buffer = Buffer.from(value, 'base64url');
        // ถ้า buffer.toString('base64url') ไม่เท่ากับ value ให้ส่ง null กลับไปทันที
        if (buffer.toString('base64url') !== value) return null;
        // แปลงข้อความ JSON กลับเป็นข้อมูลที่ JavaScript ใช้ได้ แล้วเก็บไว้ใน decoded
        const decoded = JSON.parse(buffer.toString('utf8'));
        // ถ้า !decoded || typeof decoded.username !== 'string' || !decoded.username หรือ typeof decoded.id !== 'string' หรือ /^[1-9][0-9]{0,19}$/.test(decoded.id) เป็นค่าว่างหรือ false หรือ BigInt(decoded.id) มากกว่า 18446744073709551615 ให้ส่ง null กลับไปทันที
        if (!decoded || typeof decoded.username !== 'string' || !decoded.username ||
            typeof decoded.id !== 'string' || !/^[1-9][0-9]{0,19}$/.test(decoded.id) ||
            BigInt(decoded.id) > 18446744073709551615n) return null;
        // ส่ง ออบเจ็กต์ที่รวม username, id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { username: decoded.username, id: decoded.id };
    } catch {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
}

// เข้ารหัสจุดเริ่มหน้าถัดไปของผลค้นหาผู้ใช้
function encodeUserSearchCursor(username, id) {
  // ค่าที่รับมา: username / id = รหัสรายการ

    // ส่ง เรียก Buffer.from(JSON.stringify({ username, id }), 'utf8').toString() โดยส่ง “base64url” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Buffer.from(JSON.stringify({ username, id }), 'utf8').toString('base64url');
}

// ตรวจคำค้นผู้ใช้และตัวเลือกแบ่งหน้า
function validateUsersSearchQuery(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = message => ({ valid: false, status: 400, message });
    // ถ้า Object.keys(query).some(key => !['q', 'limit', 'cursor'].includes(key)) เป็นจริงหรือมีค่า ให้ส่ง fail('Invalid query parameters.') กลับไปทันที
    if (Object.keys(query).some(key => !['q', 'limit', 'cursor'].includes(key))) return fail('Invalid query parameters.');
    // ถ้า typeof query.q ไม่เท่ากับ “string” ให้ส่ง fail('Search query is required.') กลับไปทันที
    if (typeof query.q !== 'string') return fail('Search query is required.');
    // เรียก query.q.trim().normalize() โดยส่ง “NFC” แล้วเก็บผลไว้ใน term
    const term = query.q.trim().normalize('NFC');
    // ถ้า term เป็นค่าว่างหรือ false หรือ [...term].length มากกว่า MAX_QUERY_LENGTH ให้ส่ง fail('Search query must contain 1 to 100 characters.') กลับไปทันที
    if (!term || [...term].length > MAX_QUERY_LENGTH) return fail('Search query must contain 1 to 100 characters.');
    // เก็บ 20 ไว้ใน limit
    let limit = 20;
    // ถ้า query.limit ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.limit !== undefined) {
        // ถ้า typeof query.limit ไม่เท่ากับ “string” หรือ /^[1-9][0-9]?$/.test(query.limit) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid limit.') กลับไปทันที
        if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) return fail('Invalid limit.');
        // เรียก Number() โดยส่ง query.limit แล้วเก็บผลไว้ใน limit
        limit = Number(query.limit);
        // ถ้า limit มากกว่า 50 ให้ส่ง fail('Limit must be between 1 and 50.') กลับไปทันที
        if (limit > 50) return fail('Limit must be between 1 and 50.');
    }
    // เก็บ null ไว้ใน cursor
    let cursor = null;
    // ถ้า query.cursor ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.cursor !== undefined) {
        // เรียก decodeUserSearchCursor() เพื่ออ่านและตรวจจุดเริ่มหน้าถัดไปของผลค้นหาผู้ใช้ แล้วเก็บผลไว้ใน cursor
        cursor = decodeUserSearchCursor(query.cursor);
        // ถ้า cursor เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid cursor.') กลับไปทันที
        if (!cursor) return fail('Invalid cursor.');
    }
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { term, limit, cursor } };
}

module.exports = { escapeLikePattern, validateUsersSearchQuery, encodeUserSearchCursor, decodeUserSearchCursor };
