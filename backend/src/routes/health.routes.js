// เส้นทาง API ของสถานะระบบ

'use strict';

const express = require('express');
const { pool } = require('../config/database');

const router = express.Router();

// GET /api/health
router.get('/', async (req, res) => {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // ตรวจสอบว่า Database ตอบสนองจริง
        await pool.query('SELECT 1 AS ok');

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            status: 'ok',
            service: 'unigo-backend',
            database: 'connected'
        });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Health check failed:”, error.message
        console.error('Health check failed:', error.message);

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(503).json({
            status: 'error',
            service: 'unigo-backend',
            database: 'unavailable'
        });
    }
});

module.exports = router;
