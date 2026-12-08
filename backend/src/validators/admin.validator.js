// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   fail, encodeCursor, decodeCursor, limitOf
//   note
// ตรวจข้อมูลและสิทธิ์
//   validId, checkKeys, validatePage, validateReportList
//   validateUserList, validateAuditList, validateNoteBody, validateHideBody
//   validateUserStateBody

// ตรวจข้อมูลคำขอของส่วนแอดมิน
'use strict';

const { validatePostId } = require('./post.validator');
const ACTIONS = new Set([
    'post.hide', 'post.restore', 'report.dismiss', 'report.action_taken',
    'user.deactivate', 'user.reactivate'
]);
const TARGETS = new Set(['user', 'post', 'report']);

// สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
function fail(message, status = 400) { return { valid: false, status, message }; }
// ตรวจว่ารหัสอยู่ในรูปแบบที่ระบบรับ
function validId(value) { return validatePostId(value); }
// เข้ารหัสตำแหน่งเริ่มรายการหน้าถัดไป
function encodeCursor(date, id, filters) {
  // ค่าที่รับมา: date / id = รหัสรายการ / filters

    // ส่ง เรียก Buffer.from(JSON.stringify({ date, id, filters }), 'utf8').toString() โดยส่ง “base64url” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Buffer.from(JSON.stringify({ date, id, filters }), 'utf8').toString('base64url');
}
// อ่านและตรวจตำแหน่งหน้าถัดไปจากคำขอ
function decodeCursor(value, filters) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / filters

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ value.length มากกว่า 2048 หรือ /^[A-Za-z0-9_-]+$/.test(value) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (typeof value !== 'string' || value.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก Buffer.from() โดยส่ง value, “base64url” แล้วเก็บผลไว้ใน buf
        const buf = Buffer.from(value, 'base64url');
        // ถ้า buf.toString('base64url') ไม่เท่ากับ value ให้ส่ง null กลับไปทันที
        if (buf.toString('base64url') !== value) return null;
        // แปลงข้อความ JSON กลับเป็นข้อมูลที่ JavaScript ใช้ได้ แล้วเก็บไว้ใน c
        const c = JSON.parse(buf.toString('utf8'));
        // ถ้า !c || !validId(c.id) หรือ typeof c.date !== 'string' หรือ /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(c.date) เป็นค่าว่างหรือ false หรือ c.filters ไม่เท่ากับ filters ให้ส่ง null กลับไปทันที
        if (!c || !validId(c.id) || typeof c.date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(c.date) || c.filters !== filters) return null;
        // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน d
        const d = new Date(c.date);
        // ถ้า Number.isNaN(d.getTime()) เป็นจริงหรือมีค่า หรือ d.toISOString() ไม่เท่ากับ c.date.replace('Z', '.000Z') ให้ส่ง null กลับไปทันที
        if (Number.isNaN(d.getTime()) || d.toISOString() !== c.date.replace('Z', '.000Z')) return null;
        // ส่ง ออบเจ็กต์ที่รวม date, id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { date: c.date, id: c.id };
    } catch { return null; }
}
// อ่านจำนวนรายการต่อหน้าให้อยู่ในขอบเขตที่กำหนด
function limitOf(query) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ถ้า query.limit เท่ากับ undefined ให้ส่ง { valid: true, value: 20 } กลับไปทันที
    if (query.limit === undefined) return { valid: true, value: 20 };
    // ถ้า typeof query.limit ไม่เท่ากับ “string” หรือ /^[1-9][0-9]?$/.test(query.limit) เป็นค่าว่างหรือ false ให้ส่ง { valid: false } กลับไปทันที
    if (typeof query.limit !== 'string' || !/^[1-9][0-9]?$/.test(query.limit)) return { valid: false };
    // เรียก Number() โดยส่ง query.limit แล้วเก็บผลไว้ใน value
    const value = Number(query.limit);
    // ส่ง ค่าที่เลือกตามเงื่อนไข value ไม่เกิน 50 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return value <= 50 ? { valid: true, value } : { valid: false };
}
// ตรวจว่าไม่มีชื่อช่องที่ระบบไม่ได้อนุญาต
function checkKeys(obj, allowed) { return obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every(k => allowed.includes(k)); }
// ตรวจความยาวและความจำเป็นของข้อความเหตุผล
function note(value, required, max) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / required / max

    // ถ้า value เท่ากับ undefined และ required เป็นค่าว่างหรือ false ให้ส่ง { valid: true, value: null } กลับไปทันที
    if (value === undefined && !required) return { valid: true, value: null };
    // ถ้า typeof value ไม่เท่ากับ “string” หรือ value.trim() เป็นค่าว่างหรือ false หรือ value.length มากกว่า max ให้ส่ง { valid: false } กลับไปทันที
    if (typeof value !== 'string' || !value.trim() || value.length > max) return { valid: false };
    // ส่ง ออบเจ็กต์ที่รวม valid, value กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, value: value.trim() };
}
// ตรวจตัวกรองและข้อมูลแบ่งหน้าจากคำขอ
function validatePage(query, allowedKeys, filterObj) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา / allowedKeys / filterObj

    // ถ้า checkKeys(query, allowedKeys) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid query parameters.') กลับไปทันที
    if (!checkKeys(query, allowedKeys)) return fail('Invalid query parameters.');
    // เรียก limitOf() เพื่ออ่านจำนวนรายการต่อหน้าให้อยู่ในขอบเขตที่กำหนด แล้วเก็บผลไว้ใน limit
    const limit = limitOf(query);
    // ถ้า limit.valid เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid limit.') กลับไปทันที
    if (!limit.valid) return fail('Invalid limit.');
    // แปลงข้อมูลเป็นข้อความ JSON เพื่อเก็บหรือส่งต่อ แล้วเก็บไว้ใน filters
    const filters = JSON.stringify(filterObj);
    // เก็บ null ไว้ใน cursor
    let cursor = null;
    // ถ้า query.cursor ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.cursor !== undefined) {
        // เรียก decodeCursor() เพื่ออ่านและตรวจตำแหน่งหน้าถัดไปจากคำขอ แล้วเก็บผลไว้ใน cursor
        cursor = decodeCursor(query.cursor, filters);
        // ถ้า cursor เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid cursor.') กลับไปทันที
        if (!cursor) return fail('Invalid cursor.');
    }
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { limit: limit.value, cursor, filters } };
}
// ตรวจตัวกรองสำหรับอ่านรายการรายงาน
function validateReportList(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ถ้า query.status ไม่เท่ากับ undefined และ ['pending', 'dismissed', 'action_taken'].includes(query.status) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid status.') กลับไปทันที
    if (query.status !== undefined && !['pending', 'dismissed', 'action_taken'].includes(query.status)) return fail('Invalid status.');
    // ส่ง เรียก validatePage() เพื่อตรวจตัวกรองและข้อมูลแบ่งหน้าจากคำขอ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return validatePage(query, ['status', 'limit', 'cursor'], { status: query.status || null });
}
// ตรวจตัวกรองสำหรับค้นหาผู้ใช้
function validateUserList(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // เก็บ null ไว้ใน search
    let search = null;
    // ถ้า query.query ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (query.query !== undefined) {
        // ถ้า typeof query.query ไม่เท่ากับ “string” หรือ query.query.trim() เป็นค่าว่างหรือ false หรือ query.query.trim().length มากกว่า 100 ให้ส่ง fail('Invalid query.') กลับไปทันที
        if (typeof query.query !== 'string' || !query.query.trim() || query.query.trim().length > 100) return fail('Invalid query.');
        // ตัดช่องว่างหน้าและหลังข้อความใน query.query แล้วเก็บไว้ใน search
        search = query.query.trim();
    }
    // ถ้า query.status ไม่เท่ากับ undefined และ ['active', 'inactive'].includes(query.status) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid status.') กลับไปทันที
    if (query.status !== undefined && !['active', 'inactive'].includes(query.status)) return fail('Invalid status.');
    // ส่ง เรียก validatePage() เพื่อตรวจตัวกรองและข้อมูลแบ่งหน้าจากคำขอ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return validatePage(query, ['query', 'status', 'limit', 'cursor'], { query: search, status: query.status || null });
}
// ตรวจช่วงเวลาและตัวกรองประวัติแอดมิน
function validateAuditList(query = {}) {
  // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ถ้า query.actorUserId ไม่เท่ากับ undefined และ validId(query.actorUserId) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid actorUserId.') กลับไปทันที
    if (query.actorUserId !== undefined && !validId(query.actorUserId)) return fail('Invalid actorUserId.');
    // ถ้า query.action ไม่เท่ากับ undefined และ ACTIONS.has(query.action) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid action.') กลับไปทันที
    if (query.action !== undefined && !ACTIONS.has(query.action)) return fail('Invalid action.');
    // ถ้า query.targetType ไม่เท่ากับ undefined และ TARGETS.has(query.targetType) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid targetType.') กลับไปทันที
    if (query.targetType !== undefined && !TARGETS.has(query.targetType)) return fail('Invalid targetType.');
    // ถ้า query.result ไม่เท่ากับ undefined และ ['success', 'failed'].includes(query.result) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid result.') กลับไปทันที
    if (query.result !== undefined && !['success', 'failed'].includes(query.result)) return fail('Invalid result.');
    // ตรวจและแปลงค่าเวลาให้อยู่ในรูปแบบ ISO
    const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) && !Number.isNaN(Date.parse(value));
    // ถ้า query.startDate ไม่เท่ากับ undefined และ iso(query.startDate) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid startDate.') กลับไปทันที
    if (query.startDate !== undefined && !iso(query.startDate)) return fail('Invalid startDate.');
    // ถ้า query.endDate ไม่เท่ากับ undefined และ iso(query.endDate) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid endDate.') กลับไปทันที
    if (query.endDate !== undefined && !iso(query.endDate)) return fail('Invalid endDate.');
    // ถ้า query.startDate เป็นจริงหรือมีค่า และ query.endDate เป็นจริงหรือมีค่า และ Date.parse(query.startDate) มากกว่า Date.parse(query.endDate) ให้ส่ง fail('startDate must not follow endDate.') กลับไปทันที
    if (query.startDate && query.endDate && Date.parse(query.startDate) > Date.parse(query.endDate)) return fail('startDate must not follow endDate.');
    // ถ้า query.startDate เป็นจริงหรือมีค่า และ query.endDate เป็นจริงหรือมีค่า และ Date.parse(query.endDate) - Date.parse(query.startDate) มากกว่า 90 * 86400000 ให้ส่ง fail('Date range cannot exceed 90 days.') กลับไปทันที
    if (query.startDate && query.endDate && Date.parse(query.endDate) - Date.parse(query.startDate) > 90 * 86400000) return fail('Date range cannot exceed 90 days.');
    // เก็บ ออบเจ็กต์ที่รวม actorUserId, action, targetType, result, startDate, endDate ไว้ใน filtersObj
    const filtersObj = {
        actorUserId: query.actorUserId || null, action: query.action || null,
        targetType: query.targetType || null, result: query.result || null,
        startDate: query.startDate || null, endDate: query.endDate || null
    };
    // ส่ง เรียก validatePage() เพื่อตรวจตัวกรองและข้อมูลแบ่งหน้าจากคำขอ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return validatePage(query, ['actorUserId', 'action', 'targetType', 'result', 'startDate', 'endDate', 'limit', 'cursor'], filtersObj);
}
// ตรวจเหตุผลที่ส่งมากับคำขอจัดการ
function validateNoteBody(body, required = true, max = 1000, extra = []) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก / required / max / extra

    // ถ้า checkKeys(body, ['adminNote', ...extra]) เป็นค่าว่างหรือ false ให้ส่ง fail('Unknown request fields.') กลับไปทันที
    if (!checkKeys(body, ['adminNote', ...extra])) return fail('Unknown request fields.');
    // เรียก note() เพื่อตรวจความยาวและความจำเป็นของข้อความเหตุผล แล้วเก็บผลไว้ใน n
    const n = note(body.adminNote, required, max);
    // ถ้า n.valid เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid adminNote.', 422) กลับไปทันที
    if (!n.valid) return fail('Invalid adminNote.', 422);
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { adminNote: n.value } };
}
// ตรวจเหตุผลก่อนซ่อนเนื้อหา
function validateHideBody(body) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก

    // ถ้า checkKeys(body, ['reportId', 'adminNote']) เป็นค่าว่างหรือ false ให้ส่ง fail('Unknown request fields.') กลับไปทันที
    if (!checkKeys(body, ['reportId', 'adminNote'])) return fail('Unknown request fields.');
    // ถ้า body.reportId ไม่เท่ากับ undefined และ body.reportId ไม่เท่ากับ null และ validId(body.reportId) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid reportId.') กลับไปทันที
    if (body.reportId !== undefined && body.reportId !== null && !validId(body.reportId)) return fail('Invalid reportId.');
    // เรียก note() เพื่อตรวจความยาวและความจำเป็นของข้อความเหตุผล แล้วเก็บผลไว้ใน n
    const n = note(body.adminNote, true, 1000);
    // ส่ง ค่าที่เลือกตามเงื่อนไข n.valid เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return n.valid ? { valid: true, data: { reportId: body.reportId || null, adminNote: n.value } } : fail('Invalid adminNote.', 422);
}
// ตรวจข้อมูลก่อนเปลี่ยนสถานะผู้ใช้
function validateUserStateBody(body, mode) {
  // ค่าที่รับมา: body = ข้อมูลคำขอที่จะบันทึก / mode

    // เก็บ ค่าที่เลือกตามเงื่อนไข mode เท่ากับ “deactivate” ไว้ใน codes
    const codes = mode === 'deactivate' ? ['policy_violation', 'spam_abuse', 'security_concern', 'other'] : ['review_cleared', 'appeal_approved', 'other'];
    // ถ้า checkKeys(body, ['reasonCode', 'adminNote']) เป็นค่าว่างหรือ false ให้ส่ง fail('Unknown or protected request fields.') กลับไปทันที
    if (!checkKeys(body, ['reasonCode', 'adminNote'])) return fail('Unknown or protected request fields.');
    // ถ้า codes.includes(body.reasonCode) เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid reasonCode.', 422) กลับไปทันที
    if (!codes.includes(body.reasonCode)) return fail('Invalid reasonCode.', 422);
    // เก็บ ค่าที่เลือกตามเงื่อนไข body.adminNote เท่ากับ undefined ไว้ใน n
    const n = body.adminNote === undefined ? { valid: true, value: null } : note(body.adminNote, false, 500);
    // ถ้า n.valid เป็นค่าว่างหรือ false ให้ส่ง fail('Invalid adminNote.', 422) กลับไปทันที
    if (!n.valid) return fail('Invalid adminNote.', 422);
    // ส่ง ออบเจ็กต์ที่รวม valid, data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { valid: true, data: { reasonCode: body.reasonCode, adminNote: n.value } };
}

module.exports = { validId, encodeCursor, validateReportList, validateUserList, validateAuditList, validateNoteBody, validateHideBody, validateUserStateBody };
