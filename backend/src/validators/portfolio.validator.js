// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   validatePortfolioId, validatePublicPortfolioQuery, validateMainPortfolio, validateIncludeDeleted
//   validatePortfolioItem, validateOrder
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   encodePublicPortfolioCursor, decodePublicPortfolioCursor

// ตรวจข้อมูลคำขอของพอร์ตโฟลิโอ
'use strict';

const MAX_TITLE_LENGTH = 150;
const MAX_SUMMARY_LENGTH = 3000;
const MAX_ACTIVE_ITEMS = 30;
const ITEM_TYPES = new Set(['project', 'certificate', 'activity']);
const UINT64_MAX = 18446744073709551615n;

// ตรวจรหัสพอร์ตจากคำขอ
function validatePortfolioId(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ /^[1-9][0-9]{0,19}$/.test(value) เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (typeof value !== 'string' || !/^[1-9][0-9]{0,19}$/.test(value)) return false;
    // ส่ง BigInt(value) <= UINT64_MAX กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return BigInt(value) <= UINT64_MAX;
}

// เข้ารหัสตำแหน่งพอร์ตสาธารณะหน้าถัดไป
function encodePublicPortfolioCursor(createdAt, id) {
  // ค่าที่รับมา: createdAt / id = รหัสรายการ

    // ส่ง เรียก Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString() โดยส่ง “base64url” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString('base64url');
}

// ตรวจและอ่านตำแหน่งพอร์ตสาธารณะหน้าถัดไป
function decodePublicPortfolioCursor(value) {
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
        // ถ้า !decoded || typeof decoded !== 'object' || Array.isArray(decoded) หรือ !validatePortfolioId(decoded.id) หรือ typeof decoded.createdAt ไม่เท่ากับ “string” หรือ /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
        if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)
            || !validatePortfolioId(decoded.id)
            || typeof decoded.createdAt !== 'string'
            || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(decoded.createdAt)) return null;
        // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
        const date = new Date(decoded.createdAt);
        // ถ้า Number.isNaN(date.getTime()) เป็นจริงหรือมีค่า หรือ date.toISOString() ไม่เท่ากับ decoded.createdAt.replace('Z', '.000Z') ให้ส่ง null กลับไปทันที
        if (Number.isNaN(date.getTime()) || date.toISOString() !== decoded.createdAt.replace('Z', '.000Z')) return null;
        // ส่ง ออบเจ็กต์ที่รวม createdAt, id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { createdAt: decoded.createdAt, id: decoded.id };
    } catch {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
}

// ตรวจคำค้นและตัวกรองรายการพอร์ตสาธารณะ
function validatePublicPortfolioQuery(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = message => ({ valid: false, status: 400, message });
    // ถ้า Object.keys(query).some(key => !['limit', 'cursor', 'q'].includes(key)) เป็นจริงหรือมีค่า ให้ส่ง fail('Invalid query parameters.') กลับไปทันที
    if (Object.keys(query).some(key => !['limit', 'cursor', 'q'].includes(key))) return fail('Invalid query parameters.');
    // เก็บ 20 ไว้ใน limit
    let limit = 20;
    // เก็บ null ไว้ใน cursor
    let cursor = null;
    // เก็บ “” ไว้ใน q
    let q = '';
    // ถ้า query.q ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.q !== undefined) {
        // ถ้า typeof query.q ไม่เท่ากับ “string” หรือ [...query.q.trim()].length มากกว่า 100 ให้ส่ง fail('Invalid search query.') กลับไปทันที
        if (typeof query.q !== 'string' || [...query.q.trim()].length > 100) return fail('Invalid search query.');
        // ตัดช่องว่างหน้าและหลังข้อความใน query.q แล้วเก็บไว้ใน q
        q = query.q.trim();
    }
    // ถ้า query.limit ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.limit !== undefined) {
        // ถ้า typeof query.limit ไม่เท่ากับ “string” หรือ /^[1-9][0-9]?$/.test(query.limit) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid limit.') กลับไปทันที
        if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) return fail('Invalid limit.');
        // เรียก Number() โดยส่ง query.limit แล้วเก็บผลไว้ใน limit
        limit = Number(query.limit);
        // ถ้า limit มากกว่า 50 ให้ส่ง fail('Limit must be between 1 and 50.') กลับไปทันที
        if (limit > 50) return fail('Limit must be between 1 and 50.');
    }
    // ถ้า query.cursor ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.cursor !== undefined) {
        // เรียก decodePublicPortfolioCursor() เพื่อตรวจและอ่านตำแหน่งพอร์ตสาธารณะหน้าถัดไป แล้วเก็บผลไว้ใน cursor
        cursor = decodePublicPortfolioCursor(query.cursor);
        // ถ้า cursor เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid cursor.') กลับไปทันที
        if (!cursor) return fail('Invalid cursor.');
    }
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { limit, cursor, q } };
}

// ตรวจข้อมูลหลักของพอร์ตก่อนบันทึก
function validateMainPortfolio(body, mode) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก / mode

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = (status, message) => ({ valid: false, status, message });
    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ส่ง fail(400, 'Invalid request body.') กลับไปทันที
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Invalid request body.');
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowed
    const allowed = ['title', 'summary', 'visibility', 'universityId', 'facultyId'];
    // ถ้า Object.keys(body).some(key => !allowed.includes(key)) เป็นจริงหรือมีค่า ให้ส่ง fail(400, 'Unknown or protected field.') กลับไปทันที
    if (Object.keys(body).some(key => !allowed.includes(key))) return fail(400, 'Unknown or protected field.');
    // ถ้า mode เท่ากับ “create” และ Object.hasOwn(body, 'title') เป็นค่าว่างหรือ false ให้ส่ง fail(422, 'Title is required.') กลับไปทันที
    if (mode === 'create' && !Object.hasOwn(body, 'title')) return fail(422, 'Title is required.');
    // ถ้า mode เท่ากับ “update” และ Object.keys(body).length เท่ากับ 0 ให้ส่ง fail(400, 'At least one editable field is required.') กลับไปทันที
    if (mode === 'update' && Object.keys(body).length === 0) return fail(400, 'At least one editable field is required.');

    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน data
    const data = {};
    // ถ้า Object.hasOwn(body, 'title') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'title')) {
        // ถ้า typeof body.title ไม่เท่ากับ “string” หรือ body.title.trim() เป็นค่าว่างหรือ false หรือ [...body.title.trim()].length มากกว่า MAX_TITLE_LENGTH ให้ส่ง fail(422, 'Invalid portfolio title.') กลับไปทันที
        if (typeof body.title !== 'string' || !body.title.trim() || [...body.title.trim()].length > MAX_TITLE_LENGTH) return fail(422, 'Invalid portfolio title.');
        // ตัดช่องว่างหน้าและหลังข้อความใน body.title แล้วเก็บไว้ใน data.title
        data.title = body.title.trim();
    }
    // ถ้า Object.hasOwn(body, 'summary') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'summary')) {
        // ถ้า body.summary ไม่เท่ากับ null และ typeof body.summary ไม่เท่ากับ “string” ให้ส่ง fail(422, 'Invalid portfolio summary.') กลับไปทันที
        if (body.summary !== null && typeof body.summary !== 'string') return fail(422, 'Invalid portfolio summary.');
        // เก็บ ค่าที่เลือกตามเงื่อนไข typeof body.summary เท่ากับ “string” ไว้ใน summary
        const summary = typeof body.summary === 'string' ? body.summary.trim() : null;
        // ถ้า summary ไม่เท่ากับ null และ [...summary].length มากกว่า MAX_SUMMARY_LENGTH ให้ส่ง fail(422, 'Portfolio summary exceeds 3000 characters.') กลับไปทันที
        if (summary !== null && [...summary].length > MAX_SUMMARY_LENGTH) return fail(422, 'Portfolio summary exceeds 3000 characters.');
        // เก็บค่าจาก summary ถ้าเป็นค่าว่างหรือ false จึงใช้ null ไว้ใน data.summary
        data.summary = summary || null;
    }
    // ถ้า Object.hasOwn(body, 'visibility') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'visibility')) {
        // ถ้า ['public', 'private'].includes(body.visibility) เป็นค่าว่างหรือ false ให้ส่ง fail(422, 'Invalid portfolio visibility.') กลับไปทันที
        if (!['public', 'private'].includes(body.visibility)) return fail(422, 'Invalid portfolio visibility.');
        // เก็บ ค่า body.visibility ไว้ใน data.visibility
        data.visibility = body.visibility;
    } else if (mode === 'create') {
        // เก็บ “private” ไว้ใน data.visibility
        data.visibility = 'private';
    }
    // อ่าน ['universityId', 'facultyId'] ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of ['universityId', 'facultyId']) {
        // ถ้า Object.hasOwn(body, key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!Object.hasOwn(body, key)) continue;
        // เก็บ ค่า body[key] ไว้ใน value
        const value = body[key];
        // ถ้า value ไม่เท่ากับ null และ typeof value !== 'string' หรือ !/^[1-9][0-9]{0,9}$/.test(value) หรือ BigInt(value) มากกว่า 4294967295 ให้ทำคำสั่งในเงื่อนไขนี้
        if (value !== null && (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value) || BigInt(value) > 4294967295n)) {
            // ส่ง เรียก fail() โดยส่ง 422, `${key} must be a positive INT string or null.` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, `${key} must be a positive INT string or null.`);
        }
        // เก็บค่าจาก value ไว้ใน data[key]
        data[key] = value;
    }
    // ถ้า data.facultyId ไม่เท่ากับ null และ data.universityId เท่ากับ null หรือ mode === 'create' และ data.universityId === undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (data.facultyId != null && (data.universityId === null || (mode === 'create' && data.universityId === undefined))) {
        // ส่ง เรียก fail() โดยส่ง 422, “A faculty requires a university.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'A faculty requires a university.');
    }
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data };
}

// ตรวจตัวเลือกว่าจะรวมรายการที่ถูกลบหรือไม่
function validateIncludeDeleted(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ถ้า Object.keys(query).some(key => key !== 'includeDeleted') เป็นจริงหรือมีค่า ให้ส่ง { valid: false, status: 400, message: 'Invalid query parameters.' } กลับไปทันที
    if (Object.keys(query).some(key => key !== 'includeDeleted')) return { valid: false, status: 400, message: 'Invalid query parameters.' };
    // ถ้า query.includeDeleted ไม่เท่ากับ undefined และ ['true', 'false'].includes(query.includeDeleted) เป็นค่าว่างหรือ false ให้ส่ง { valid: false, status: 400, message: 'includeDeleted must be true or false.' } กลับไปทันที
    if (query.includeDeleted !== undefined && !['true', 'false'].includes(query.includeDeleted)) return { valid: false, status: 400, message: 'includeDeleted must be true or false.' };
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { includeDeleted: query.includeDeleted === 'true' } };
}

// ตรวจข้อมูลของผลงานก่อนเพิ่มหรือแก้ไข
function validatePortfolioItem(body, mode) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก / mode

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = (status, message) => ({ valid: false, status, message });
    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ส่ง fail(400, 'Invalid request body.') กลับไปทันที
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Invalid request body.');
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowed
    const allowed = ['itemType', 'title', 'description', 'externalUrl'];
    // ถ้า Object.keys(body).some(key => !allowed.includes(key)) เป็นจริงหรือมีค่า ให้ส่ง fail(400, 'Unknown or protected field.') กลับไปทันที
    if (Object.keys(body).some(key => !allowed.includes(key))) return fail(400, 'Unknown or protected field.');
    // ถ้า mode เท่ากับ “create” และ Object.hasOwn(body, 'itemType') เป็นค่าว่างหรือ false หรือ Object.hasOwn(body, 'title') เป็นค่าว่างหรือ false ให้ส่ง fail(422, 'itemType and title are required.') กลับไปทันที
    if (mode === 'create' && (!Object.hasOwn(body, 'itemType') || !Object.hasOwn(body, 'title'))) return fail(422, 'itemType and title are required.');
    // ถ้า mode เท่ากับ “update” และ Object.keys(body).length เท่ากับ 0 ให้ส่ง fail(400, 'At least one editable field is required.') กลับไปทันที
    if (mode === 'update' && Object.keys(body).length === 0) return fail(400, 'At least one editable field is required.');
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน data
    const data = {};
    // ถ้า Object.hasOwn(body, 'itemType') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'itemType')) {
        // ถ้า typeof body.itemType ไม่เท่ากับ “string” หรือ ITEM_TYPES.has(body.itemType) เป็นค่าว่างหรือ false ให้ส่ง fail(422, 'Invalid itemType.') กลับไปทันที
        if (typeof body.itemType !== 'string' || !ITEM_TYPES.has(body.itemType)) return fail(422, 'Invalid itemType.');
        // เก็บ ค่า body.itemType ไว้ใน data.itemType
        data.itemType = body.itemType;
    }
    // ถ้า Object.hasOwn(body, 'title') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'title')) {
        // ถ้า typeof body.title ไม่เท่ากับ “string” หรือ body.title.trim() เป็นค่าว่างหรือ false หรือ [...body.title.trim()].length มากกว่า MAX_TITLE_LENGTH ให้ส่ง fail(422, 'Invalid item title.') กลับไปทันที
        if (typeof body.title !== 'string' || !body.title.trim() || [...body.title.trim()].length > MAX_TITLE_LENGTH) return fail(422, 'Invalid item title.');
        // ตัดช่องว่างหน้าและหลังข้อความใน body.title แล้วเก็บไว้ใน data.title
        data.title = body.title.trim();
    }
    // ถ้า Object.hasOwn(body, 'description') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'description')) {
        // ถ้า body.description ไม่เท่ากับ null และ typeof body.description ไม่เท่ากับ “string” ให้ส่ง fail(422, 'Invalid item description.') กลับไปทันที
        if (body.description !== null && typeof body.description !== 'string') return fail(422, 'Invalid item description.');
        // ถ้า typeof body.description เท่ากับ “string” และ Buffer.byteLength(body.description, 'utf8') มากกว่า 65535 ให้ส่ง fail(422, 'Item description exceeds the database field limit.') กลับไปทันที
        if (typeof body.description === 'string' && Buffer.byteLength(body.description, 'utf8') > 65535) return fail(422, 'Item description exceeds the database field limit.');
        // เก็บ ค่าที่เลือกตามเงื่อนไข typeof body.description เท่ากับ “string” ไว้ใน data.description
        data.description = typeof body.description === 'string' ? (body.description.trim() || null) : null;
    }
    // ถ้า Object.hasOwn(body, 'externalUrl') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(body, 'externalUrl')) {
        // ถ้า body.externalUrl เท่ากับ null และ mode เท่ากับ “update” ให้ทำคำสั่งในเงื่อนไขนี้
        if (body.externalUrl === null && mode === 'update') {
            // เก็บ null ไว้ใน data.externalUrl
            data.externalUrl = null;
        } else {
            // ถ้า typeof body.externalUrl ไม่เท่ากับ “string” หรือ body.externalUrl.trim() เป็นค่าว่างหรือ false หรือ [...body.externalUrl].length มากกว่า 2048 ให้ส่ง fail(422, 'Invalid externalUrl.') กลับไปทันที
            if (typeof body.externalUrl !== 'string' || !body.externalUrl.trim() || [...body.externalUrl].length > 2048) return fail(422, 'Invalid externalUrl.');
            // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
            try {
                // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน parsed
                const parsed = new URL(body.externalUrl);
                // ถ้า parsed.protocol !== 'https:' หรือ !parsed.hostname หรือ parsed.username เป็นจริงหรือมีค่า หรือ parsed.password เป็นจริงหรือมีค่า ให้ส่ง fail(422, 'externalUrl must be a safe HTTPS URL.') กลับไปทันที
                if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return fail(422, 'externalUrl must be a safe HTTPS URL.');
            } catch {
                // ส่ง เรียก fail() โดยส่ง 422, “externalUrl must be a safe HTTPS URL.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return fail(422, 'externalUrl must be a safe HTTPS URL.');
            }
            // เก็บ ค่า body.externalUrl ไว้ใน data.externalUrl
            data.externalUrl = body.externalUrl;
        }
    }
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data };
}

// ตรวจรหัสและลำดับรายการก่อนเรียงใหม่
function validateOrder(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ถ้า !body || typeof body !== 'object' หรือ Array.isArray(body) หรือ Object.keys(body).some(key => key !== 'itemIds') เป็นจริงหรือมีค่า หรือ Array.isArray(body.itemIds) เป็นค่าว่างหรือ false ให้ส่ง { valid: false, status: 400, message: 'itemIds must be an array.' } กลับไปทันที
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'itemIds') || !Array.isArray(body.itemIds)) return { valid: false, status: 400, message: 'itemIds must be an array.' };
    // ถ้า body.itemIds.some(id => typeof id !== 'string' || !validatePortfolioId(id)) เป็นจริงหรือมีค่า ให้ส่ง { valid: false, status: 400, message: 'Every item ID must be a valid BIGINT string.' } กลับไปทันที
    if (body.itemIds.some(id => typeof id !== 'string' || !validatePortfolioId(id))) return { valid: false, status: 400, message: 'Every item ID must be a valid BIGINT string.' };
    // ถ้า new Set(body.itemIds).size ไม่เท่ากับ body.itemIds.length ให้ส่ง { valid: false, status: 400, message: 'Duplicate item IDs are not allowed.' } กลับไปทันที
    if (new Set(body.itemIds).size !== body.itemIds.length) return { valid: false, status: 400, message: 'Duplicate item IDs are not allowed.' };
    // ถ้า body.itemIds.length มากกว่า MAX_ACTIVE_ITEMS ให้ส่ง { valid: false, status: 422, message: 'Too many portfolio items.' } กลับไปทันที
    if (body.itemIds.length > MAX_ACTIVE_ITEMS) return { valid: false, status: 422, message: 'Too many portfolio items.' };
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { itemIds: body.itemIds } };
}

module.exports = {
    MAX_ACTIVE_ITEMS, ITEM_TYPES, validatePortfolioId,
    encodePublicPortfolioCursor, decodePublicPortfolioCursor, validatePublicPortfolioQuery,
    validateMainPortfolio, validateIncludeDeleted, validatePortfolioItem, validateOrder
};
