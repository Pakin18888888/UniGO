// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const { pool } = require('../config/database');
const { encodeFollowCursor } = require('../validators/follow.validator');

// อ่านรายงานที่บัญชีปัจจุบันเคยส่ง
async function getMyReports(reporterId, { limit, cursor }) {
  // ค่าที่รับมา: reporterId / แยกค่าจากออบเจ็กต์ limit, cursor

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน conditions
    const conditions = ['reporter_id = ?'];
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน params
    const params = [String(reporterId)];
    // ถ้า cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor) {
        // เรียก cursor.createdAt.replace('T', ' ').replace() โดยส่ง “Z”, “” แล้วเก็บผลไว้ใน date
        const date = cursor.createdAt.replace('T', ' ').replace('Z', '');
        // เพิ่ม “(created_at < ? OR (created_at = ? AND id < ?))” ต่อท้ายรายการ conditions
        conditions.push('(created_at < ? OR (created_at = ? AND id < ?))');
        // เพิ่ม date, date, cursor.id ต่อท้ายรายการ params
        params.push(date, date, cursor.id);
    }
    // เพิ่ม limit + 1 ต่อท้ายรายการ params
    params.push(limit + 1);
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, postId, reason, description, status, createdAt จากตาราง post_reports; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า params
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id,
                CAST(post_id AS CHAR) AS postId,
                reason,
                description,
                status,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
         FROM post_reports
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
        params
    );
    // เก็บ rows.length > limit ไว้ใน hasMore
    const hasMore = rows.length > limit;
    // เก็บ คัดลอกข้อมูลบางช่วงจาก rows โดยไม่ลบต้นฉบับ ไว้ใน reports
    const reports = rows.slice(0, limit);
    // เก็บ ค่า reports[reports.length - 1] ไว้ใน last
    const last = reports[reports.length - 1];
    // ส่ง ออบเจ็กต์ที่รวม reports, nextCursor, hasMore กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        reports,
        nextCursor: hasMore && last ? encodeFollowCursor(last.createdAt, last.id) : null,
        hasMore
    };
}

module.exports = { getMyReports };
