// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   sendError, create, update, remove
// อ่านข้อมูลและเรียก API
//   getList

// รับคำขอและส่งผลตอบกลับของความคิดเห็น
'use strict';

const {
    listPostComments,
    createComment,
    updateComment,
    deleteComment
} = require('../services/comment.service');
const {
    validatePostId
} = require('../validators/post.validator');
const {
    validateCommentContent,
    validateCommentQuery
} = require('../validators/comment.validator');

// ส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน
function sendError(res, error, label) {
  // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ / error = ข้อผิดพลาดที่เกิดขึ้น / label = ข้อความหัวข้อ

    // ถ้า [400, 401, 403, 404, 409, 422].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if ([400, 401, 403, 404, 409, 422].includes(error.status)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(error.status).json({
            success: false,
            message: error.message
        });
    }

    // เรียก console.error() โดยส่ง label, error.code || error.message
    console.error(label, error.code || error.message);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
        success: false,
        message: 'Internal server error.'
    });
}

// อ่านรายการตามตัวกรองของคำขอ
async function getList(req, res) {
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

    // เรียก validateCommentQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateCommentQuery(req.query);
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
        // รอเรียก listPostComments() โดยส่ง postId, validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await listPostComments(postId, validation.data);
        // ถ้า data เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!data) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Post not found or unavailable.'
            });
        }
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Comments retrieved successfully.',
            data
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, 'Get comments failed:');
    }
}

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

    // เรียก validateCommentContent() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateCommentContent(req.body);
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
        // รอเรียก createComment() โดยส่ง req.authUser.id, req.session.sessionVersion, postId และรอให้เสร็จ แล้วเก็บผลไว้ใน comment
        const comment = await createComment(
            req.authUser.id,
            req.session.sessionVersion,
            postId,
            validation.data.content
        );
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(201).json({
            success: true,
            message: 'Comment created successfully.',
            data: { comment }
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, 'Create comment failed:');
    }
}

// รับข้อมูลเพื่อแก้ไขรายการเดิม
async function update(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.commentId ไว้ใน commentId
    const commentId = req.params.commentId;
    // ถ้า validatePostId(commentId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(commentId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid commentId.'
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

    // เรียก validateCommentContent() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateCommentContent(req.body);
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
        // รอเรียก updateComment() โดยส่ง req.authUser.id, req.session.sessionVersion, commentId และรอให้เสร็จ แล้วเก็บผลไว้ใน comment
        const comment = await updateComment(
            req.authUser.id,
            req.session.sessionVersion,
            commentId,
            validation.data.content
        );
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Comment updated successfully.',
            data: { comment }
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, 'Update comment failed:');
    }
}

// นำรายการที่ระบุออกจากที่จัดเก็บ
async function remove(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.commentId ไว้ใน commentId
    const commentId = req.params.commentId;
    // ถ้า validatePostId(commentId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validatePostId(commentId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid commentId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก deleteComment() โดยส่ง req.authUser.id, req.session.sessionVersion, commentId และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await deleteComment(
            req.authUser.id,
            req.session.sessionVersion,
            commentId
        );
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Comment deleted successfully.',
            data: null
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, 'Delete comment failed:');
    }
}

module.exports = { getList, create, update, remove };
