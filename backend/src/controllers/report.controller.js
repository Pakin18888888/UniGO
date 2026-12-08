// รับคำขอและส่งผลตอบกลับของรายงานปัญหา
'use strict';

const { validatePostId } = require('../validators/post.validator');
const {
    validateReportBody,
    validateMyReportsQuery
} = require('../validators/report.validator');
const { createPostReport } = require('../services/report.service');
const { getMyReports } = require('../services/report-list.service');

// รับข้อมูลเพื่อสร้างรายการใหม่
async function create(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.postId ไว้ใน postId
    const postId = req.params.postId;
    // ถ้า validatePostId(postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(postId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid postId.'
        });
    }
    // ถ้า req.is('application/json') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!req.is('application/json')) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Use application/json.'
        });
    }

    // เรียก validateReportBody() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateReportBody(req.body);
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.valid) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก createPostReport() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ แล้วเก็บผลไว้ใน report
        const report = await createPostReport(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            validation.data
        );
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(201).json({
            success: true,
            message: 'Post report submitted successfully.',
            data: { report }
        });
    } catch (error) {
        // ถ้า [401, 403, 404, 409].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if ([401, 403, 404, 409].includes(error.status)) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }
        // เรียก console.error() โดยส่ง “Create post report failed:”, error.code || error.message
        console.error('Create post report failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// อ่านรายการของบัญชีปัจจุบันตามคำขอ
async function listMine(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateMyReportsQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateMyReportsQuery(req.query);
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.valid) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({ success: false, message: validation.message });
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก getMyReports() โดยส่ง req.authUser.id, validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await getMyReports(req.authUser.id, validation.data);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Your reports retrieved successfully.',
            data
        });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Get my reports failed:”, error.code || error.message
        console.error('Get my reports failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { create, listMine };
