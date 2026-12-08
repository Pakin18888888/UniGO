// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   fail, asyncHandler, id, json
//   actor
// ตรวจข้อมูลและสิทธิ์
//   validate
// บันทึกและเปลี่ยนข้อมูล
//   changeUserStatus

// รับคำขอและส่งผลตอบกลับของส่วนแอดมิน
'use strict';

const validator = require('../validators/admin.validator');
const service = require('../services/admin.service');

// สร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย
function fail(res, status, message, code) {
  // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ / status / message = ข้อความที่จะใช้แจ้งผล / code

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(status).json({ success: false, message, ...(code ? { errors: [{ code }] } : {}) });
}
// ส่งข้อผิดพลาดจากงาน async ไปให้ตัวจัดการส่วนกลาง
function asyncHandler(fn) {
  // ค่าที่รับมา: fn

    // ส่ง ฟังก์ชันที่จะเรียกใช้ภายหลัง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return async (req, res) => {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { await fn(req, res); }
        catch (e) {
            // ถ้า [400, 401, 403, 404, 409, 422].includes(e.status) เป็นจริงหรือมีค่า ให้ส่ง fail(res, e.status, e.message, e.status === 403 ? 'ADMIN_ACCESS_DENIED' : undefined) กลับไปทันที
            if ([400, 401, 403, 404, 409, 422].includes(e.status)) return fail(res, e.status, e.message, e.status === 403 ? 'ADMIN_ACCESS_DENIED' : undefined);
            // เรียก console.error() โดยส่ง “Admin request failed:”, e.code || e.message
            console.error('Admin request failed:', e.code || e.message);
            // ส่ง เรียก fail() เพื่อสร้างผลตรวจสอบที่ไม่ผ่านพร้อมข้อความอธิบาย กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return fail(res, 500, 'Internal server error.');
        }
    };
}
// อ่านและตรวจรหัสจากคำขอ
function id(req, field) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / field

    // เก็บ ค่า req.params[field] ไว้ใน value
    const value = req.params[field];
    // ส่ง ค่าที่เลือกตามเงื่อนไข validator.validId(value) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return validator.validId(value) ? value : null;
}
// ตรวจข้อมูล JSON ที่รับจากคำขอ
function json(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า req.is('application/json') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!req.is('application/json')) { fail(res, 400, 'Use application/json.'); return false; }
    // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return true;
}
// ตรวจข้อมูลก่อนส่งต่อให้ส่วนทำงาน
function validate(res, result) { if (!result.valid) { fail(res, result.status, result.message); return false; } return true; }
// อ่านผู้ใช้ที่เป็นคนทำรายการ
function actor(req) { return [req.authUser.id, req.session.sessionVersion]; }

exports.dashboard = asyncHandler(async (req, res) => res.status(200).json({ success: true, message: 'Admin dashboard summary retrieved.', data: await service.dashboard() }));
exports.listReports = asyncHandler(async (req, res) => {
    // เรียก validator.validateReportList() โดยส่ง req.query แล้วเก็บผลไว้ใน v
    const v = validator.validateReportList(req.query); if (!validate(res, v)) return;
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Reports retrieved successfully.', data: await service.listReports(v.data) });
});
exports.getReport = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน reportId
    const reportId = id(req, 'reportId'); if (!reportId) return fail(res, 400, 'Invalid reportId.');
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Report details retrieved successfully.', data: { report: await service.getReport(reportId) } });
});
exports.dismissReport = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน reportId
    const reportId = id(req, 'reportId'); if (!reportId) return fail(res, 400, 'Invalid reportId.');
    // ถ้า json(req, res) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!json(req, res)) return;
    // เรียก validator.validateNoteBody() โดยส่ง req.body, true, 1000 แล้วเก็บผลไว้ใน v
    const v = validator.validateNoteBody(req.body, true, 1000); if (!validate(res, v)) return;
    // รอเรียก service.dismissReport() โดยส่ง ...actor(req), reportId, v.data.adminNote และรอให้เสร็จ แล้วเก็บผลไว้ใน report
    const report = await service.dismissReport(...actor(req), reportId, v.data.adminNote, req.adminRequestId);
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Report dismissed successfully.', data: { report } });
});
exports.getPost = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน postId
    const postId = id(req, 'postId'); if (!postId) return fail(res, 400, 'Invalid postId.');
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Admin post details retrieved successfully.', data: { post: await service.getPost(postId) } });
});
exports.hidePost = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน postId
    const postId = id(req, 'postId'); if (!postId) return fail(res, 400, 'Invalid postId.');
    // ถ้า json(req, res) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!json(req, res)) return;
    // เรียก validator.validateHideBody() โดยส่ง req.body แล้วเก็บผลไว้ใน v
    const v = validator.validateHideBody(req.body); if (!validate(res, v)) return;
    // รอเรียก service.hidePost() โดยส่ง ...actor(req), postId, v.data และรอให้เสร็จ แล้วเก็บผลไว้ใน data
    const data = await service.hidePost(...actor(req), postId, v.data, req.adminRequestId);
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Post hidden successfully.', data });
});
exports.restorePost = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน postId
    const postId = id(req, 'postId'); if (!postId) return fail(res, 400, 'Invalid postId.');
    // ถ้า json(req, res) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!json(req, res)) return;
    // เรียก validator.validateNoteBody() โดยส่ง req.body, true, 1000 แล้วเก็บผลไว้ใน v
    const v = validator.validateNoteBody(req.body, true, 1000); if (!validate(res, v)) return;
    // รอเรียก service.restorePost() โดยส่ง ...actor(req), postId, v.data.adminNote และรอให้เสร็จ แล้วเก็บผลไว้ใน post
    const post = await service.restorePost(...actor(req), postId, v.data.adminNote, req.adminRequestId);
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Post restored successfully.', data: { post } });
});
exports.actionTaken = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน reportId
    const reportId = id(req, 'reportId'); if (!reportId) return fail(res, 400, 'Invalid reportId.');
    // ถ้า json(req, res) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!json(req, res)) return;
    // เรียก validator.validateNoteBody() โดยส่ง req.body, true, 1000 แล้วเก็บผลไว้ใน v
    const v = validator.validateNoteBody(req.body, true, 1000); if (!validate(res, v)) return;
    // รอเรียก service.actionTaken() โดยส่ง ...actor(req), reportId, v.data.adminNote และรอให้เสร็จ แล้วเก็บผลไว้ใน report
    const report = await service.actionTaken(...actor(req), reportId, v.data.adminNote, req.adminRequestId);
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Report review completed successfully.', data: { report } });
});
exports.listUsers = asyncHandler(async (req, res) => {
    // เรียก validator.validateUserList() โดยส่ง req.query แล้วเก็บผลไว้ใน v
    const v = validator.validateUserList(req.query); if (!validate(res, v)) return;
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Users retrieved successfully.', data: await service.listUsers(v.data) });
});
exports.getUser = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน userId
    const userId = id(req, 'userId'); if (!userId) return fail(res, 400, 'Invalid userId.');
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'User details retrieved successfully.', data: { user: await service.getUser(userId) } });
});
// เปลี่ยนสถานะบัญชีตามคำขอของแอดมิน
function changeUserStatus(active) {
  // ค่าที่รับมา: active

    // ส่ง เรียก asyncHandler() เพื่อส่งข้อผิดพลาดจากงาน async ไปให้ตัวจัดการส่วนกลาง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return asyncHandler(async (req, res) => {
        // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน userId
        const userId = id(req, 'userId'); if (!userId) return fail(res, 400, 'Invalid userId.');
        // ถ้า json(req, res) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
        if (!json(req, res)) return;
        // เรียก validator.validateUserStateBody() โดยส่ง req.body, active ? 'reactivate' : 'deactivate' แล้วเก็บผลไว้ใน v
        const v = validator.validateUserStateBody(req.body, active ? 'reactivate' : 'deactivate'); if (!validate(res, v)) return;
        // รอเรียก service.setUserActive() โดยส่ง ...actor(req), userId, active และรอให้เสร็จ แล้วเก็บผลไว้ใน user
        const user = await service.setUserActive(...actor(req), userId, active, v.data, req.adminRequestId);
        // แปลงผลตอบกลับเป็นข้อมูล JavaScript
        res.status(200).json({ success: true, message: active ? 'User account reactivated successfully.' : 'User account deactivated successfully.', data: { user } });
    });
}
exports.deactivateUser = changeUserStatus(false);
exports.reactivateUser = changeUserStatus(true);
exports.listAudit = asyncHandler(async (req, res) => {
    // เรียก validator.validateAuditList() โดยส่ง req.query แล้วเก็บผลไว้ใน v
    const v = validator.validateAuditList(req.query); if (!validate(res, v)) return;
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Audit logs retrieved successfully.', data: await service.listAudit(v.data) });
});
exports.getAudit = asyncHandler(async (req, res) => {
    // เรียก id() เพื่ออ่านและตรวจรหัสจากคำขอ แล้วเก็บผลไว้ใน auditLogId
    const auditLogId = id(req, 'auditLogId'); if (!auditLogId) return fail(res, 400, 'Invalid auditLogId.');
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(200).json({ success: true, message: 'Audit log retrieved successfully.', data: { log: await service.getAudit(auditLogId) } });
});
