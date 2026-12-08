// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   normalizeHashtag, escapeLikePrefix
// ตรวจข้อมูลและสิทธิ์
//   isValidHashtagCharacters, validateHashtagSearchQuery, validateHashtagName

// ตรวจข้อมูลคำขอของแฮชแท็ก
'use strict';

const MAX_SEARCH_LENGTH = 50;
const MAX_STORED_TAG_LENGTH = 60;

// จัดรูปแบบแฮชแท็กก่อนค้นหาหรือบันทึก
function normalizeHashtag(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ส่ง เรียก value.normalize('NFC').toLowerCase().normalize() โดยส่ง “NFC” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return value.normalize('NFC').toLowerCase().normalize('NFC');
}

// ตรวจว่าแฮชแท็กใช้ตัวอักษรที่ระบบรองรับ
function isValidHashtagCharacters(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ส่ง เรียก /^[\p{L}\p{M}\p{N}_]+$/u.test() โดยส่ง value กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return /^[\p{L}\p{M}\p{N}_]+$/u.test(value);
}

// ตรวจคำค้นและจำนวนแฮชแท็กที่ขอ
function validateHashtagSearchQuery(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowed
    const allowed = new Set(['query', 'limit']);
    // ถ้า Object.keys(query).some(key => !allowed.has(key)) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.keys(query).some(key => !allowed.has(key))) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { valid: false, status: 400, message: 'Invalid query parameters.' };
    }

    // ถ้า Object.hasOwn(query, 'query') เป็นค่าว่างหรือ false หรือ typeof query.query ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Object.hasOwn(query, 'query') || typeof query.query !== 'string') {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { valid: false, status: 400, message: 'Query is required.' };
    }

    // ตัดช่องว่างหน้าและหลังข้อความใน query.query แล้วเก็บไว้ใน term
    let term = query.query.trim();
    // ถ้า term.startsWith('#') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (term.startsWith('#')) term = term.slice(1);
    // เรียก normalizeHashtag() เพื่อจัดรูปแบบแฮชแท็กก่อนค้นหาหรือบันทึก แล้วเก็บผลไว้ใน term
    term = normalizeHashtag(term.trim());
    // ถ้า term เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!term) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { valid: false, status: 422, message: 'Search term cannot be empty.' };
    }
    // ถ้า [...term].length มากกว่า MAX_SEARCH_LENGTH หรือ isValidHashtagCharacters(term) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        [...term].length > MAX_SEARCH_LENGTH ||
        !isValidHashtagCharacters(term)
    ) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { valid: false, status: 422, message: 'Invalid search term.' };
    }

    // เก็บ 10 ไว้ใน limit
    let limit = 10;
    // ถ้า query.limit ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.limit !== undefined) {
        // ถ้า typeof query.limit ไม่เท่ากับ “string” หรือ /^[1-9][0-9]?$/.test(query.limit) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return { valid: false, status: 400, message: 'Invalid limit.' };
        }
        // เรียก Number() โดยส่ง query.limit แล้วเก็บผลไว้ใน limit
        limit = Number(query.limit);
        // ถ้า limit มากกว่า 20 ให้ทำคำสั่งในเงื่อนไขนี้
        if (limit > 20) {
            // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return { valid: false, status: 400, message: 'Limit must be between 1 and 20.' };
        }
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { term, limit } };
}

// ตรวจชื่อแฮชแท็กจากคำขอ
function validateHashtagName(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ value.trim() เป็นค่าว่างหรือ false หรือ value.trim().startsWith('#') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof value !== 'string' ||
        !value.trim() ||
        value.trim().startsWith('#')
    ) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
    // เรียก normalizeHashtag() เพื่อจัดรูปแบบแฮชแท็กก่อนค้นหาหรือบันทึก แล้วเก็บผลไว้ใน name
    const name = normalizeHashtag(value.trim());
    // ถ้า [...name].length มากกว่า MAX_STORED_TAG_LENGTH หรือ isValidHashtagCharacters(name) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        [...name].length > MAX_STORED_TAG_LENGTH ||
        !isValidHashtagCharacters(name)
    ) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
    // ส่งค่าใน name กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return name;
}

// กันอักขระพิเศษก่อนใช้ค้นหาแบบขึ้นต้นข้อความ
function escapeLikePrefix(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ส่ง value.replace(/[!%_]/g, character => `!${character}`) + '%' กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return value.replace(/[!%_]/g, character => `!${character}`) + '%';
}

module.exports = {
    MAX_SEARCH_LENGTH,
    MAX_STORED_TAG_LENGTH,
    normalizeHashtag,
    validateHashtagSearchQuery,
    validateHashtagName,
    escapeLikePrefix
};
