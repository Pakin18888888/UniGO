// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ
'use strict';

const { pool } = require('../config/database');

// เลือกผู้ใช้ที่แนะนำให้บัญชีปัจจุบันติดตาม
async function getRecommendedUsers(userId, limit) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / limit = จำนวนรายการต่อหน้า

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, username, displayName, avatarUrl, educationType, mu... จากตาราง users, profiles, follows; เงื่อนไข candidate.is_active = 1 AND candidate.id <> ?...; ค่า String(userId), String(userId), String(userId), limit
    const [rows] = await pool.execute(
        `SELECT CAST(candidate.id AS CHAR) AS id, candidate.username,
                profile.display_name AS displayName, profile.avatar_url AS avatarUrl,
                profile.education_type AS educationType,
                COUNT(DISTINCT recommendation.follower_id) AS mutualSources
         FROM users AS candidate
         INNER JOIN profiles AS profile ON profile.user_id = candidate.id
         LEFT JOIN follows AS followed ON followed.follower_id = ?
         LEFT JOIN users AS referrer ON referrer.id = followed.following_id AND referrer.is_active = 1
         LEFT JOIN follows AS recommendation
           ON recommendation.follower_id = referrer.id
          AND recommendation.following_id = candidate.id
         WHERE candidate.is_active = 1 AND candidate.id <> ?
           AND NOT EXISTS (
             SELECT 1 FROM follows AS existing
             WHERE existing.follower_id = ? AND existing.following_id = candidate.id
           )
         GROUP BY candidate.id, candidate.username, profile.display_name, profile.avatar_url, profile.education_type
         ORDER BY mutualSources DESC, candidate.id ASC
         LIMIT ?`,
        [String(userId), String(userId), String(userId), limit]
    );
    // ส่ง ออบเจ็กต์ที่รวม users กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        users: rows.map(row => ({
            id: String(row.id),
            username: row.username,
            displayName: row.displayName || row.username,
            avatarUrl: row.avatarUrl || null,
            educationType: row.educationType || null
        }))
    };
}

module.exports = { getRecommendedUsers };
