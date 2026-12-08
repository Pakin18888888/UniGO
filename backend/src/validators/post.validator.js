// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   extractHashtags, encodeFeedCursor, decodeFeedCursor
// ตรวจข้อมูลและสิทธิ์
//   validateCreatePost, validatePostId, validateFeedQuery, validateUpdatePost

// ตรวจข้อมูลคำขอของโพสต์
'use strict';

const MAX_CONTENT_LENGTH = 5000;
const MAX_IMAGES = 4;
const MAX_HASHTAG_LENGTH = 60;

// แยกแฮชแท็กออกจากข้อความโพสต์
function extractHashtags(content) {
  // ค่าที่รับมา: content

    // ถ้า content เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!content) {
        // ส่ง รายการว่างสำหรับเก็บข้อมูล กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return [];
    }

    // เรียก content.match() โดยส่ง /#[\p{L}\p{M}\p{N}_]+/gu ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล แล้วเก็บผลไว้ใน matches
    const matches =
        content.match(/#[\p{L}\p{M}\p{N}_]+/gu) || [];

    // ส่ง รายการค่าที่กำหนดในวงเล็บเหลี่ยม กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return [...new Set(
        matches.map(tag =>
            tag
                .slice(1)
                .normalize('NFC')
                .toLowerCase()
                .normalize('NFC')
        )
    )];
}

// ตรวจข้อมูลสำหรับสร้างโพสต์ใหม่
function validateCreatePost(body, files = []) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก / files = ไฟล์ที่เลือกทั้งหมด

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });

    // ถ้า body เป็นจริงหรือมีค่า และ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        body &&
        (
            typeof body !== 'object' ||
            Array.isArray(body)
        )
    ) {
        // ส่ง เรียก fail() โดยส่ง 400, “Invalid request body.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(400, 'Invalid request body.');
    }

    // เก็บค่าจาก body ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน body
    body = body || {};

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedFields
    const allowedFields = ['content'];

    // อ่าน Object.keys(body) ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of Object.keys(body)) {
        // ถ้า allowedFields.includes(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!allowedFields.includes(key)) {
            // ส่ง เรียก fail() โดยส่ง 400, `Field '${key}' is not allowed.` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(
                400,
                `Field '${key}' is not allowed.`
            );
        }
    }

    // ถ้า body.content ไม่เท่ากับ undefined และ typeof body.content ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        body.content !== undefined &&
        typeof body.content !== 'string'
    ) {
        // ส่ง เรียก fail() โดยส่ง 422, “Content must be a string.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Content must be a string.');
    }

    // ตัดช่องว่างหน้าและหลังข้อความใน body.content || '' แล้วเก็บไว้ใน content
    const content = (body.content || '').trim();

    // ถ้า [...content].length มากกว่า MAX_CONTENT_LENGTH ให้ทำคำสั่งในเงื่อนไขนี้
    if ([...content].length > MAX_CONTENT_LENGTH) {
        // ส่ง เรียก fail() โดยส่ง 422, “Content exceeds 5000 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(
            422,
            'Content exceeds 5000 characters.'
        );
    }

    // ถ้า files.length มากกว่า MAX_IMAGES ให้ทำคำสั่งในเงื่อนไขนี้
    if (files.length > MAX_IMAGES) {
        // ส่ง เรียก fail() โดยส่ง 422, “Maximum 4 images per post.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(
            422,
            'Maximum 4 images per post.'
        );
    }

    // ถ้า content เป็นค่าว่างหรือ false และ files.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!content && files.length === 0) {
        // ส่ง เรียก fail() โดยส่ง 422, “Post must contain text or images.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(
            422,
            'Post must contain text or images.'
        );
    }

    // เรียก extractHashtags() เพื่อแยกแฮชแท็กออกจากข้อความโพสต์ แล้วเก็บผลไว้ใน hashtags
    const hashtags = extractHashtags(content);

    // ถ้า hashtags.some( tag => [...tag].length > MAX_HASHTAG_LENGTH ) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        hashtags.some(
            tag => [...tag].length > MAX_HASHTAG_LENGTH
        )
    ) {
        // ส่ง เรียก fail() โดยส่ง 422, “Hashtag exceeds 60 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(
            422,
            'Hashtag exceeds 60 characters.'
        );
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        valid: true,
        data: {
            content: content || null,
            hashtags
        }
    };
}

// ตรวจรหัสโพสต์ก่อนทำรายการ
function validatePostId(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ /^[1-9][0-9]{0,19}$/.test(value) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof value !== 'string' ||
        !/^[1-9][0-9]{0,19}$/.test(value)
    ) {
        // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return false;
    }

    // เก็บ 18446744073709551615 ไว้ใน max
    const max = 18446744073709551615n;

    // ส่ง BigInt(value) <= max กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return BigInt(value) <= max;
}

// เข้ารหัสตำแหน่งโพสต์ถัดไปในฟีต
function encodeFeedCursor(post, hashtag = null, keyword = null, authorId = null) {
  // ค่าที่รับมา: post = ข้อมูลโพสต์ / hashtag / keyword / authorId

    // เก็บ ออบเจ็กต์ที่รวม createdAt, id, hashtag, query, authorId ไว้ใน payload
    const payload = {
        createdAt: post.createdAt,
        id: post.id,
        hashtag,
        query: keyword,
        authorId
    };

    // ส่ง เรียก Buffer .from(JSON.stringify(payload), 'utf8').toString() โดยส่ง “base64url” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Buffer
        .from(JSON.stringify(payload), 'utf8')
        .toString('base64url');
}

// ตรวจและอ่านตำแหน่งหน้าถัดไปของฟีต
function decodeFeedCursor(value, hashtag, keyword = null, authorId = null) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / hashtag / keyword / authorId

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
        const buffer = Buffer.from(
            value,
            'base64url'
        );

        // ถ้า buffer.toString('base64url') ไม่เท่ากับ value ให้ทำคำสั่งในเงื่อนไขนี้
        if (buffer.toString('base64url') !== value) {
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }

        // แปลงข้อความ JSON กลับเป็นข้อมูลที่ JavaScript ใช้ได้ แล้วเก็บไว้ใน decoded
        const decoded = JSON.parse(
            buffer.toString('utf8')
        );

        if (
            !decoded ||
            typeof decoded !== 'object' ||
            Array.isArray(decoded) ||
            !validatePostId(decoded.id) ||
            decoded.hashtag !== hashtag ||
            (decoded.query ?? null) !== keyword ||
            (decoded.authorId ?? null) !== authorId ||
            typeof decoded.createdAt !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
                .test(decoded.createdAt)
        ) {
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }

        // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
        const date = new Date(decoded.createdAt);

        // ถ้า Number.isNaN(date.getTime()) เป็นจริงหรือมีค่า หรือ date.toISOString() ไม่เท่ากับ decoded.createdAt.replace('Z', '.000Z') ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString() !==
            decoded.createdAt.replace('Z', '.000Z')
        ) {
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }

        // ส่ง ออบเจ็กต์ที่รวม id, createdAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            id: decoded.id,
            createdAt: decoded.createdAt
        };

    } catch {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }
}

// ตรวจตัวกรองและเงื่อนไขโหลดหน้าฟีต
function validateFeedQuery(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = message => ({
        valid: false,
        status: 400,
        message
    });

    // เก็บ 20 ไว้ใน limit
    let limit = 20;
    // เก็บ null ไว้ใน hashtag
    let hashtag = null;
    // เก็บ null ไว้ใน cursor
    let cursor = null;
    // เก็บ null ไว้ใน keyword
    let keyword = null;
    // เก็บ null ไว้ใน authorId
    let authorId = null;

    // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowed
    const allowed = new Set(['limit', 'hashtag', 'cursor', 'q', 'authorId']);
    // ถ้า Object.keys(query).some(key => !allowed.has(key)) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.keys(query).some(key => !allowed.has(key))) {
        // ส่ง เรียก fail() โดยส่ง “Invalid query parameters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail('Invalid query parameters.');
    }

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

        // ถ้า limit น้อยกว่า 1 หรือ limit มากกว่า 50 ให้ทำคำสั่งในเงื่อนไขนี้
        if (limit < 1 || limit > 50) {
            // ส่ง เรียก fail() โดยส่ง “Limit must be between 1 and 50.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Limit must be between 1 and 50.');
        }
    }

    // ถ้า query.hashtag ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.hashtag !== undefined) {
        // ถ้า typeof query.hashtag ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof query.hashtag !== 'string') {
            // ส่ง เรียก fail() โดยส่ง “Invalid hashtag.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid hashtag.');
        }

        // เรียก query.hashtag .trim() .replace(/^#/, '') .normalize('NFC') .toLowerCase().normalize() โดยส่ง “NFC” แล้วเก็บผลไว้ใน hashtag
        hashtag = query.hashtag
            .trim()
            .replace(/^#/, '')
            .normalize('NFC')
            .toLowerCase()
            .normalize('NFC');

        // ถ้า /^[\p{L}\p{M}\p{N}_]+$/u.test(hashtag) เป็นค่าว่างหรือ false หรือ [...hashtag].length มากกว่า 60 ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !/^[\p{L}\p{M}\p{N}_]+$/u.test(hashtag) ||
            [...hashtag].length > 60
        ) {
            // ส่ง เรียก fail() โดยส่ง “Invalid hashtag.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid hashtag.');
        }
    }

    // ถ้า query.q ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.q !== undefined) {
        // ถ้า typeof query.q ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof query.q !== 'string') {
            // ส่ง เรียก fail() โดยส่ง “Invalid search query.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid search query.');
        }
        // เรียก query.q.trim().normalize() โดยส่ง “NFC” แล้วเก็บผลไว้ใน keyword
        keyword = query.q.trim().normalize('NFC');
        // ถ้า keyword เป็นค่าว่างหรือ false หรือ [...keyword].length มากกว่า 100 ให้ทำคำสั่งในเงื่อนไขนี้
        if (!keyword || [...keyword].length > 100) {
            // ส่ง เรียก fail() โดยส่ง “Search query must contain 1 to 100 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Search query must contain 1 to 100 characters.');
        }
    }

    // ถ้า query.authorId ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.authorId !== undefined) {
        // ถ้า validatePostId(query.authorId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!validatePostId(query.authorId)) {
            // ส่ง เรียก fail() โดยส่ง “Invalid authorId.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid authorId.');
        }
        // เก็บ ค่า query.authorId ไว้ใน authorId
        authorId = query.authorId;
    }

    // ถ้า query.cursor ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.cursor !== undefined) {
        // เรียก decodeFeedCursor() เพื่อตรวจและอ่านตำแหน่งหน้าถัดไปของฟีต แล้วเก็บผลไว้ใน cursor
        cursor = decodeFeedCursor(query.cursor, hashtag, keyword, authorId);

        // ถ้า cursor เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!cursor) {
            // ส่ง เรียก fail() โดยส่ง “Invalid cursor.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail('Invalid cursor.');
        }
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        valid: true,
        data: {
            limit,
            hashtag,
            keyword,
            authorId,
            cursor
        }
    };
}

// ตรวจข้อมูลที่ใช้แก้ไขโพสต์
function validateUpdatePost(body) {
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
        // ส่ง เรียก fail() โดยส่ง 400, “Invalid request body.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(400, 'Invalid request body.');
    }

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedFields
    const allowedFields = ['content'];

    // อ่าน Object.keys(body) ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of Object.keys(body)) {
        // ถ้า allowedFields.includes(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!allowedFields.includes(key)) {
            // ส่ง เรียก fail() โดยส่ง 400, `Field '${key}' is not editable.` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(
                400,
                `Field '${key}' is not editable.`
            );
        }
    }

    // ถ้า Object.hasOwn(body, 'content') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Object.hasOwn(body, 'content')) {
        // ส่ง เรียก fail() โดยส่ง 400, “Content is required.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(400, 'Content is required.');
    }

    // ถ้า typeof body.content ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof body.content !== 'string') {
        // ส่ง เรียก fail() โดยส่ง 422, “Content must be a string.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Content must be a string.');
    }

    // ตัดช่องว่างหน้าและหลังข้อความใน body.content แล้วเก็บไว้ใน content
    const content = body.content.trim();

    // ถ้า [...content].length มากกว่า MAX_CONTENT_LENGTH ให้ทำคำสั่งในเงื่อนไขนี้
    if ([...content].length > MAX_CONTENT_LENGTH) {
        // ส่ง เรียก fail() โดยส่ง 422, “Content exceeds 5000 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(
            422,
            'Content exceeds 5000 characters.'
        );
    }

    // เรียก extractHashtags() เพื่อแยกแฮชแท็กออกจากข้อความโพสต์ แล้วเก็บผลไว้ใน hashtags
    const hashtags = extractHashtags(content);

    // ถ้า hashtags.some( tag => [...tag].length > MAX_HASHTAG_LENGTH ) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        hashtags.some(
            tag => [...tag].length > MAX_HASHTAG_LENGTH
        )
    ) {
        // ส่ง เรียก fail() โดยส่ง 422, “Hashtag exceeds 60 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(
            422,
            'Hashtag exceeds 60 characters.'
        );
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        valid: true,
        data: {
            content: content || null,
            hashtags
        }
    };
}

module.exports = {
    extractHashtags,
    validateCreatePost,
    validatePostId,
    encodeFeedCursor,
    validateFeedQuery,
    validateUpdatePost
};
