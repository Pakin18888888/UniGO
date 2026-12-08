// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   sendError, mutate, follow, unfollow
// อ่านข้อมูลและเรียก API
//   list, getFollowers, getFollowing, getSummary

// รับคำขอและส่งผลตอบกลับของการติดตาม
'use strict';

const {
    followUser,
    unfollowUser,
    listFollowUsers,
    getFollowSummary
} = require('../services/follow.service');
const {
    validateUserId,
    validateFollowListQuery
} = require('../validators/follow.validator');

// ส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน
function sendError(res, error, label) {
  // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ / error = ข้อผิดพลาดที่เกิดขึ้น / label = ข้อความหัวข้อ

    // ถ้า [401, 404, 409].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if ([401, 404, 409].includes(error.status)) {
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

// เรียกงานที่เปลี่ยนข้อมูลแล้วส่งผลตอบกลับ
async function mutate(req, res, shouldFollow) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / shouldFollow

    // เก็บ ค่า req.params.userId ไว้ใน targetId
    const targetId = req.params.userId;
    // ถ้า validateUserId(targetId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validateUserId(targetId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เก็บ ค่าที่เลือกตามเงื่อนไข shouldFollow เป็นจริงหรือมีค่า ไว้ใน followerCount
        const followerCount = shouldFollow
            ? await followUser(
                req.authUser.id,
                req.session.sessionVersion,
                targetId
            )
            : await unfollowUser(
                req.authUser.id,
                req.session.sessionVersion,
                targetId
            );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: shouldFollow
                ? 'User followed successfully.'
                : 'User unfollowed successfully.',
            data: {
                userId: targetId,
                isFollowing: shouldFollow,
                followerCount
            }
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(
            res,
            error,
            shouldFollow ? 'Follow user failed:' : 'Unfollow user failed:'
        );
    }
}

// เพิ่มการติดตามผู้ใช้ที่ระบุ
function follow(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก mutate() เพื่องานที่เปลี่ยนข้อมูลแล้วส่งผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return mutate(req, res, true);
}

// ยกเลิกการติดตามผู้ใช้ที่ระบุ
function unfollow(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก mutate() เพื่องานที่เปลี่ยนข้อมูลแล้วส่งผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return mutate(req, res, false);
}

// อ่านรายชื่อผู้ติดตามหรือคนที่ผู้ใช้ติดตามตามทิศทางที่ขอ
async function list(req, res, direction) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / direction

    // เก็บ ค่า req.params.userId ไว้ใน userId
    const userId = req.params.userId;
    // ถ้า validateUserId(userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validateUserId(userId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }
    // เรียก validateFollowListQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateFollowListQuery(req.query);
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
        // รอเรียก listFollowUsers() โดยส่ง userId, direction, validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await listFollowUsers(
            userId,
            direction,
            validation.data
        );
        // ถ้า data เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!data) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'User not found or unavailable.'
            });
        }
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: direction === 'followers'
                ? 'Followers retrieved successfully.'
                : 'Following list retrieved successfully.',
            data
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, 'Get follow list failed:');
    }
}

// อ่านรายชื่อผู้ติดตามของผู้ใช้
function getFollowers(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก list() เพื่ออ่านรายชื่อผู้ติดตามหรือคนที่ผู้ใช้ติดตามตามทิศทางที่ขอ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return list(req, res, 'followers');
}

// อ่านรายชื่อคนที่ผู้ใช้กำลังติดตาม
function getFollowing(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก list() เพื่ออ่านรายชื่อผู้ติดตามหรือคนที่ผู้ใช้ติดตามตามทิศทางที่ขอ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return list(req, res, 'following');
}

// อ่านข้อมูลสรุปของรายการที่ร้องขอ
async function getSummary(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.params.userId ไว้ใน targetId
    const targetId = req.params.userId;
    // ถ้า validateUserId(targetId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validateUserId(targetId)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid userId.'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก getFollowSummary() โดยส่ง targetId, req.authUser?.id ?? null และรอให้เสร็จ แล้วเก็บผลไว้ใน summary
        const summary = await getFollowSummary(
            targetId,
            req.authUser?.id ?? null
        );
        // ถ้า summary เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!summary) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'User not found or unavailable.'
            });
        }
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Follow summary retrieved successfully.',
            data: summary
        });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, 'Get follow summary failed:');
    }
}

module.exports = {
    follow,
    unfollow,
    getFollowers,
    getFollowing,
    getSummary
};
