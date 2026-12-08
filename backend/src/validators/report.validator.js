// ตรวจข้อมูลคำขอของรายงานปัญหา
'use strict';

const REPORT_REASONS = new Set([
    'spam',
    'harassment',
    'inappropriate',
    'misinformation',
    'other'
]);
const MAX_DESCRIPTION_LENGTH = 1000;
const { validateFollowListQuery } = require('./follow.validator');

// ตรวจเหตุผลและรายละเอียดรายงาน
function validateReportBody(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
    const fail = (status, message) => ({
        valid: false,
        status,
        message
    });
    // ถ้า body เป็นค่าว่างหรือ false หรือ typeof body ไม่เท่ากับ “object” หรือ Array.isArray(body) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        // ส่ง เรียก fail() โดยส่ง 400, “Invalid request.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(400, 'Invalid request.');
    }

    // อ่าน Object.keys(body) ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of Object.keys(body)) {
        // ถ้า ['reason', 'description'].includes(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!['reason', 'description'].includes(key)) {
            // ส่ง เรียก fail() โดยส่ง 400, `Field '${key}' is not allowed.` กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(400, `Field '${key}' is not allowed.`);
        }
    }
    // ถ้า typeof body.reason ไม่เท่ากับ “string” หรือ REPORT_REASONS.has(body.reason) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof body.reason !== 'string' || !REPORT_REASONS.has(body.reason)) {
        // ส่ง เรียก fail() โดยส่ง 422, “Invalid report reason.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return fail(422, 'Invalid report reason.');
    }

    // เก็บ null ไว้ใน description
    let description = null;
    // ถ้า body.description ไม่เท่ากับ undefined และ body.description ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (body.description !== undefined && body.description !== null) {
        // ถ้า typeof body.description ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof body.description !== 'string') {
            // ส่ง เรียก fail() โดยส่ง 422, “Description must be a string.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, 'Description must be a string.');
        }
        // ถ้า [...body.description].length มากกว่า MAX_DESCRIPTION_LENGTH ให้ทำคำสั่งในเงื่อนไขนี้
        if ([...body.description].length > MAX_DESCRIPTION_LENGTH) {
            // ส่ง เรียก fail() โดยส่ง 422, “Description exceeds 1000 characters.” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(422, 'Description exceeds 1000 characters.');
        }
        // ตัดช่องว่างหน้าและหลังข้อความใน body.description ถ้าเป็นค่าว่างหรือ false จึงใช้ null แล้วเก็บไว้ใน description
        description = body.description.trim() || null;
    }

    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        valid: true,
        data: { reason: body.reason, description }
    };
}

// ตรวจตัวกรองและหน้าของรายงานที่เราส่ง
function validateMyReportsQuery(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ถ้า query เป็นค่าว่างหรือ false หรือ typeof query ไม่เท่ากับ “object” หรือ Array.isArray(query) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!query || typeof query !== 'object' || Array.isArray(query)) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { valid: false, status: 400, message: 'Invalid query parameters.' };
    }
    // ถ้า Object.keys(query).some(key => !['limit', 'cursor'].includes(key)) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.keys(query).some(key => !['limit', 'cursor'].includes(key))) {
        // ส่ง ออบเจ็กต์ที่รวม valid, status, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { valid: false, status: 400, message: 'Invalid query parameters.' };
    }
    // ส่ง เรียก validateFollowListQuery() โดยส่ง query กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return validateFollowListQuery(query);
}

module.exports = {
    REPORT_REASONS,
    MAX_DESCRIPTION_LENGTH,
    validateReportBody,
    validateMyReportsQuery
};
