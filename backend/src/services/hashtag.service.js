// ทำงานและตรวจเงื่อนไขของแฮชแท็ก
'use strict';

const { pool } = require('../config/database');
const { escapeLikePrefix } = require('../validators/hashtag.validator');

// ค้นหาแฮชแท็กตามคำที่กรอก
async function searchHashtags(term, limit) {
  // ค่าที่รับมา: term / limit = จำนวนรายการต่อหน้า

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, name, postCount จากตาราง hashtags, post_hashtags, posts, users, profiles; เงื่อนไข h.name LIKE ? ESCAPE '!'; ค่า escapeLikePrefix(term), limit
    const [rows] = await pool.execute(
        `SELECT CAST(h.id AS CHAR) AS id,
                h.name,
                COUNT(DISTINCT CASE
                    WHEN author_profile.user_id IS NOT NULL THEN p.id
                    ELSE NULL
                END) AS postCount
         FROM hashtags AS h
         LEFT JOIN post_hashtags AS ph ON ph.hashtag_id = h.id
         LEFT JOIN posts AS p
            ON p.id = ph.post_id
           AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL
         LEFT JOIN users AS author
            ON author.id = p.user_id
           AND author.is_active = 1
         LEFT JOIN profiles AS author_profile
            ON author_profile.user_id = author.id
         WHERE h.name LIKE ? ESCAPE '!'
         GROUP BY h.id, h.name
         ORDER BY h.name ASC
         LIMIT ?`,
        [escapeLikePrefix(term), limit]
    );
    // ส่ง แปลงแต่ละรายการใน rows แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows.map(row => ({
        id: row.id,
        name: row.name,
        postCount: Number(row.postCount)
    }));
}

// อ่านแฮชแท็กยอดนิยมจากข้อมูลโพสต์
async function getTrendingHashtags(limit) {
  // ค่าที่รับมา: limit = จำนวนรายการต่อหน้า

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, name, postCount จากตาราง hashtags, post_hashtags, posts, users, profiles; ค่า limit
    const [rows] = await pool.execute(
        `SELECT CAST(h.id AS CHAR) AS id, h.name,
                COUNT(DISTINCT p.id) AS postCount
         FROM hashtags AS h
         INNER JOIN post_hashtags AS ph ON ph.hashtag_id = h.id
         INNER JOIN posts AS p ON p.id = ph.post_id
           AND p.moderation_status = 'visible' AND p.deleted_at IS NULL
         INNER JOIN users AS u ON u.id = p.user_id AND u.is_active = 1
         INNER JOIN profiles AS profile ON profile.user_id = u.id
         GROUP BY h.id, h.name
         HAVING COUNT(DISTINCT p.id) > 0
         ORDER BY postCount DESC, h.name ASC, h.id ASC
         LIMIT ?`,
        [limit]
    );
    // ส่ง แปลงแต่ละรายการใน rows แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows.map(row => ({ id: String(row.id), name: row.name, postCount: Number(row.postCount) }));
}

// อ่านรายละเอียดและโพสต์ของแฮชแท็กที่เลือก
async function getHashtagDetails(name) {
  // ค่าที่รับมา: name = ชื่อที่ใช้ระบุรายการ

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, name, postCount จากตาราง hashtags, post_hashtags, posts, users, profiles; เงื่อนไข h.name = ?; ค่า name
    const [rows] = await pool.execute(
        `SELECT CAST(h.id AS CHAR) AS id,
                h.name,
                COUNT(DISTINCT CASE
                    WHEN author_profile.user_id IS NOT NULL THEN p.id
                    ELSE NULL
                END) AS postCount
         FROM hashtags AS h
         LEFT JOIN post_hashtags AS ph ON ph.hashtag_id = h.id
         LEFT JOIN posts AS p
            ON p.id = ph.post_id
           AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL
         LEFT JOIN users AS author
            ON author.id = p.user_id
           AND author.is_active = 1
         LEFT JOIN profiles AS author_profile
            ON author_profile.user_id = author.id
         WHERE h.name = ?
         GROUP BY h.id, h.name
         LIMIT 1`,
        [name]
    );
    // เก็บ ค่า rows[0] ไว้ใน row
    const row = rows[0];
    // ถ้า row เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!row) return null;
    // ส่ง ออบเจ็กต์ที่รวม id, name, postCount กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        id: row.id,
        name: row.name,
        postCount: Number(row.postCount)
    };
}

module.exports = { searchHashtags, getHashtagDetails, getTrendingHashtags };
