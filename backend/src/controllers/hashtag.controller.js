// รับคำขอและส่งผลตอบกลับของแฮชแท็ก
'use strict';

const {
    searchHashtags,
    getHashtagDetails,
    getTrendingHashtags
} = require('../services/hashtag.service');
const {
    validateHashtagSearchQuery,
    validateHashtagName
} = require('../validators/hashtag.validator');

// ค้นหาข้อมูลตามคำค้น หมวด และเงื่อนไขที่เลือก
async function search(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateHashtagSearchQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateHashtagSearchQuery(req.query);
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
        // รอเรียก searchHashtags() โดยส่ง validation.data.term, validation.data.limit และรอให้เสร็จ แล้วเก็บผลไว้ใน hashtags
        const hashtags = await searchHashtags(
            validation.data.term,
            validation.data.limit
        );
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Hashtags retrieved successfully.',
            data: { hashtags }
        });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Search hashtags failed:”, error.code || error.message
        console.error('Search hashtags failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// อ่านข้อมูลรายละเอียดของรายการที่ร้องขอ
async function getDetails(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateHashtagName() โดยส่ง req.params.name แล้วเก็บผลไว้ใน name
    const name = validateHashtagName(req.params.name);
    // ถ้า name เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!name) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Invalid hashtag name.'
        });
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก getHashtagDetails() โดยส่ง name และรอให้เสร็จ แล้วเก็บผลไว้ใน hashtag
        const hashtag = await getHashtagDetails(name);
        // ถ้า hashtag เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!hashtag) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(404).json({
                success: false,
                message: 'Hashtag not found.'
            });
        }
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'Hashtag retrieved successfully.',
            data: { hashtag }
        });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Get hashtag failed:”, error.code || error.message
        console.error('Get hashtag failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'Internal server error.'
        });
    }
}

// อ่านหัวข้อที่กำลังได้รับความสนใจ
async function trending(req, res) {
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
        // รอเรียก getTrendingHashtags() โดยส่ง limit และรอให้เสร็จ แล้วเก็บผลไว้ใน hashtags
        const hashtags = await getTrendingHashtags(limit);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({ success: true, message: 'Trending hashtags retrieved successfully.', data: { hashtags } });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Get trending hashtags failed:”, error.code || error.message
        console.error('Get trending hashtags failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { search, getDetails, trending };
