// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const { pool } = require('../config/database');
const { escapeLikePattern, encodeUserSearchCursor } = require('../validators/search.validator');

// ค้นหารายชื่อผู้ใช้ตามคำที่ระบุ
async function searchUsers({ term, limit, cursor }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ term, limit, cursor

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน conditions
    const conditions = [
        'u.is_active = 1',
        `(u.username LIKE ? ESCAPE '!' OR COALESCE(p.display_name, '') LIKE ? ESCAPE '!')`
    ];
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน pattern
    const pattern = `%${escapeLikePattern(term)}%`;
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน params
    const params = [pattern, pattern];
    // ถ้า cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor) {
        // เพิ่ม “(u.username > ? OR (u.username = ? AND u.id > ?))” ต่อท้ายรายการ conditions
        conditions.push('(u.username > ? OR (u.username = ? AND u.id > ?))');
        // เพิ่ม cursor.username, cursor.username, cursor.id ต่อท้ายรายการ params
        params.push(cursor.username, cursor.username, cursor.id);
    }
    // เพิ่ม limit + 1 ต่อท้ายรายการ params
    params.push(limit + 1);
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, username, displayName, educationType, avatarUrl จากตาราง users, profiles; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า params
    const [rows] = await pool.execute(
        `SELECT CAST(u.id AS CHAR) AS id,
                u.username,
                p.display_name AS displayName,
                p.education_type AS educationType,
                p.avatar_url AS avatarUrl
         FROM users AS u
         INNER JOIN profiles AS p ON p.user_id = u.id
         WHERE ${conditions.join(' AND ')}
         ORDER BY u.username ASC, u.id ASC
         LIMIT ?`,
        params
    );
    // เก็บ rows.length > limit ไว้ใน hasMore
    const hasMore = rows.length > limit;
    // เก็บ คัดลอกข้อมูลบางช่วงจาก rows โดยไม่ลบต้นฉบับ ไว้ใน users
    const users = rows.slice(0, limit);
    // เก็บ ค่า users[users.length - 1] ไว้ใน last
    const last = users[users.length - 1];
    // ส่ง ออบเจ็กต์ที่รวม users, nextCursor, hasMore กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        users,
        nextCursor: hasMore && last ? encodeUserSearchCursor(last.username, last.id) : null,
        hasMore
    };
}

module.exports = { searchUsers };
