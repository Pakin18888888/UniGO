// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const { searchUsers } = require('../services/user-search.service');
const { getRecommendedUsers } = require('../services/user-recommendation.service');
const { validateUsersSearchQuery } = require('../validators/search.validator');

// ค้นหาข้อมูลตามคำค้น หมวด และเงื่อนไขที่เลือก
async function search(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateUsersSearchQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateUsersSearchQuery(req.query);
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก searchUsers() โดยส่ง validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await searchUsers(validation.data);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({ success: true, message: 'Users retrieved successfully.', data });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Search users failed:”, error.code || error.message
        console.error('Search users failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

// อ่านผู้ใช้ที่แนะนำสำหรับบัญชีปัจจุบัน
async function recommendations(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า Object.keys(req.query).some(key => key !== 'limit') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.keys(req.query).some(key => key !== 'limit')) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({ success: false, message: 'Invalid query parameters.' });
    }
    // เก็บ 5 ไว้ใน limit
    let limit = 5;
    // ถ้า req.query.limit ไม่เท่ากับ undefined ให้ทำคำสั่งในเงื่อนไขนี้
    if (req.query.limit !== undefined) {
        // ถ้า typeof req.query.limit ไม่เท่ากับ “string” หรือ /^[1-9][0-9]?$/.test(req.query.limit) เป็นค่าว่างหรือ false หรือ Number(req.query.limit) มากกว่า 20 ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof req.query.limit !== 'string' || !/^[1-9][0-9]?$/.test(req.query.limit) || Number(req.query.limit) > 20) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(400).json({ success: false, message: 'Invalid limit.' });
        }
        // เรียก Number() โดยส่ง req.query.limit แล้วเก็บผลไว้ใน limit
        limit = Number(req.query.limit);
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก getRecommendedUsers() โดยส่ง req.authUser.id, limit และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await getRecommendedUsers(req.authUser.id, limit);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({ success: true, message: 'Recommended users retrieved successfully.', data });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Get recommended users failed:”, error.code || error.message
        console.error('Get recommended users failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { search, recommendations };
