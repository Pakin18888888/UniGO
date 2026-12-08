// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   createError, followUser, unfollowUser
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   withFollowWriteTransaction
// อ่านข้อมูลและเรียก API
//   listFollowUsers, getFollowSummary

// ทำงานและตรวจเงื่อนไขของการติดตาม
'use strict';

const { pool } = require('../config/database');
const { encodeFollowCursor } = require('../validators/follow.validator');

// สร้างข้อผิดพลาดพร้อมสถานะและข้อความอธิบาย
function createError(status, message) {
  // ค่าที่รับมา: status / message = ข้อความที่จะใช้แจ้งผล

    // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
    const error = new Error(message);
    // เก็บค่าจาก status ไว้ใน error.status
    error.status = status;
    // ส่งค่าใน error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return error;
}

// บันทึกสถานะติดตามภายใน transaction
async function withFollowWriteTransaction(
    followerId,
    sessionVersion,
    targetId,
    shouldFollow
) {
  // ค่าที่รับมา: followerId / sessionVersion / targetId / shouldFollow

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query("SET time_zone = '+00:00'");
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // Lock both identities in unsigned numeric order for reciprocal writes.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [users]
        // CRUD: อ่านคอลัมน์ id, isActive, sessionVersion จากตาราง users; เงื่อนไข id IN (?, ?); ค่า String(followerId), String(targetId)
        const [users] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    is_active AS isActive,
                    session_version AS sessionVersion
             FROM users
             WHERE id IN (?, ?)
             ORDER BY id ASC
             FOR UPDATE`,
            [String(followerId), String(targetId)]
        );
        // หาตัวแรกใน users ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน requester
        const requester = users.find(user => user.id === String(followerId));
        // หาตัวแรกใน users ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน target
        const target = users.find(user => user.id === String(targetId));

        // ถ้า requester เป็นค่าว่างหรือ false หรือ Number(requester.isActive) ไม่เท่ากับ 1 หรือ Number(requester.sessionVersion) ไม่เท่ากับ Number(sessionVersion) ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !requester ||
            Number(requester.isActive) !== 1 ||
            Number(requester.sessionVersion) !== Number(sessionVersion)
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(401, 'Account or session is unavailable.');
        }
        // ถ้า target เป็นค่าว่างหรือ false หรือ Number(target.isActive) ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (!target || Number(target.isActive) !== 1) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(404, 'Target user unavailable.');
        }
        // ถ้า shouldFollow เป็นจริงหรือมีค่า และ String(followerId) เท่ากับ String(targetId) ให้ทำคำสั่งในเงื่อนไขนี้
        if (shouldFollow && String(followerId) === String(targetId)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(409, 'You cannot follow yourself.');
        }

        // ถ้า shouldFollow เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (shouldFollow) {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: เพิ่มข้อมูลลงตาราง follows ในคอลัมน์ follower_id, following_id; ค่า String(followerId), String(targetId)
            await connection.execute(
                `INSERT INTO follows (follower_id, following_id)
                 VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE follower_id = VALUES(follower_id)`,
                [String(followerId), String(targetId)]
            );
        } else {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: ลบข้อมูลจากตาราง follows; กรอง follower_id = ? AND following_id = ?; ค่า String(followerId), String(targetId)
            await connection.execute(
                `DELETE FROM follows
                 WHERE follower_id = ? AND following_id = ?`,
                [String(followerId), String(targetId)]
            );
        }

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [counts]
        // CRUD: อ่านคอลัมน์ followerCount จากตาราง follows, users; เงื่อนไข f.following_id = ? AND follower.is_active = 1; ค่า String(targetId)
        const [counts] = await connection.execute(
            `SELECT COUNT(*) AS followerCount
             FROM follows AS f
             INNER JOIN users AS follower ON follower.id = f.follower_id
             WHERE f.following_id = ? AND follower.is_active = 1`,
            [String(targetId)]
        );
        // เรียก Number() โดยส่ง counts[0].followerCount แล้วเก็บผลไว้ใน followerCount
        const followerCount = Number(counts[0].followerCount);
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่งค่าใน followerCount กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return followerCount;
    } catch (error) {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
            // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
            await connection.rollback();
        } catch {
            // เรียก connection.destroy()
            connection.destroy();
        }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

// เพิ่มความสัมพันธ์ติดตามระหว่างผู้ใช้
async function followUser(followerId, sessionVersion, targetId) {
  // ค่าที่รับมา: followerId / sessionVersion / targetId

    // ส่ง เรียก withFollowWriteTransaction() เพื่อบันทึกสถานะติดตามภายใน transaction กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withFollowWriteTransaction(
        followerId,
        sessionVersion,
        targetId,
        true
    );
}

// นำความสัมพันธ์ติดตามระหว่างผู้ใช้ออก
async function unfollowUser(followerId, sessionVersion, targetId) {
  // ค่าที่รับมา: followerId / sessionVersion / targetId

    // ส่ง เรียก withFollowWriteTransaction() เพื่อบันทึกสถานะติดตามภายใน transaction กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withFollowWriteTransaction(
        followerId,
        sessionVersion,
        targetId,
        false
    );
}

// อ่านรายชื่อผู้ใช้จากความสัมพันธ์ติดตาม
async function listFollowUsers(targetId, direction, query) {
  // ค่าที่รับมา: targetId / direction / query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // เก็บ direction === 'followers' ไว้ใน isFollowers
    const isFollowers = direction === 'followers';
    // เก็บ ค่าที่เลือกตามเงื่อนไข isFollowers เป็นจริงหรือมีค่า ไว้ใน listKey
    const listKey = isFollowers ? 'followers' : 'following';
    // เก็บ ค่าที่เลือกตามเงื่อนไข isFollowers เป็นจริงหรือมีค่า ไว้ใน relationshipUser
    const relationshipUser = isFollowers ? 'follower' : 'following';
    // เก็บ ค่าที่เลือกตามเงื่อนไข isFollowers เป็นจริงหรือมีค่า ไว้ใน relationshipId
    const relationshipId = isFollowers ? 'follower_id' : 'following_id';

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query("SET time_zone = '+00:00'");
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: อ่านคอลัมน์ id จากตาราง users; เงื่อนไข id = ? AND is_active = 1; ค่า String(targetId)
        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [targetRows]
        // CRUD: อ่านคอลัมน์ id จากตาราง users; เงื่อนไข id = ? AND is_active = 1; ค่า String(targetId)
        const [targetRows] = await connection.execute(
            'SELECT id FROM users WHERE id = ? AND is_active = 1 LIMIT 1',
            [String(targetId)]
        );
        // ถ้า targetRows.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!targetRows.length) {
            // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
            await connection.commit();
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }

        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน conditions
        const conditions = [
            `f.${isFollowers ? 'following_id' : 'follower_id'} = ?`,
            `${relationshipUser}.is_active = 1`
        ];
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน params
        const params = [String(targetId)];
        // ถ้า query.cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (query.cursor) {
            // เพิ่ม `(f.created_at < ? OR (f.created_at = ? AND f.${relationshipId} < ?))` ต่อท้ายรายการ conditions
            conditions.push(
                `(f.created_at < ? OR (f.created_at = ? AND f.${relationshipId} < ?))`
            );
            // เรียก query.cursor.createdAt.replace('T', ' ').replace() โดยส่ง “Z”, “” แล้วเก็บผลไว้ใน date
            const date = query.cursor.createdAt.replace('T', ' ').replace('Z', '');
            // เพิ่ม date, date, query.cursor.id ต่อท้ายรายการ params
            params.push(date, date, query.cursor.id);
        }
        // เพิ่ม query.limit + 1 ต่อท้ายรายการ params
        params.push(query.limit + 1);

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านข้อมูลผู้ใช้และรายการติดตามจาก follows, users, profiles โดยใช้เงื่อนไขและค่า params ที่สร้างจากตัวกรอง
        const [rows] = await connection.execute(
            `SELECT CAST(${relationshipUser}.id AS CHAR) AS id,
                    ${relationshipUser}.username,
                    profile.display_name AS displayName,
                    profile.avatar_url AS avatarUrl,
                    CAST(f.${relationshipId} AS CHAR) AS cursorId,
                    DATE_FORMAT(f.created_at, '%Y-%m-%dT%H:%i:%sZ') AS followedAt
             FROM follows AS f
             INNER JOIN users AS ${relationshipUser}
                ON ${relationshipUser}.id = f.${relationshipId}
             LEFT JOIN profiles AS profile
                ON profile.user_id = ${relationshipUser}.id
             WHERE ${conditions.join(' AND ')}
             ORDER BY f.created_at DESC, f.${relationshipId} DESC
             LIMIT ?`,
            params
        );

        // เก็บ rows.length > query.limit ไว้ใน hasMore
        const hasMore = rows.length > query.limit;
        // แปลงแต่ละรายการใน rows.slice(0, query.limit) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน page
        const page = rows.slice(0, query.limit).map(row => ({
            user: {
                id: row.id,
                username: row.username,
                displayName: row.displayName,
                avatarUrl: row.avatarUrl
            },
            followedAt: row.followedAt,
            cursorId: row.cursorId
        }));
        // เก็บ ค่า page[page.length - 1] ไว้ใน last
        const last = page[page.length - 1];
        // เก็บ ออบเจ็กต์ที่รวม listKey, nextCursor, hasMore ไว้ใน data
        const data = {
            [listKey]: page.map(({ cursorId, ...item }) => item),
            nextCursor: hasMore && last
                ? encodeFollowCursor(last.followedAt, last.cursorId)
                : null,
            hasMore
        };
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่งค่าใน data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return data;
    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => {} และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => {});
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

// อ่านจำนวนผู้ติดตามและคนที่กำลังติดตาม
async function getFollowSummary(targetId, viewerId = null) {
  // ค่าที่รับมา: targetId / viewerId

    // เก็บ ค่าที่เลือกตามเงื่อนไข viewerId เท่ากับ null ไว้ใน currentViewerId
    const currentViewerId = viewerId === null ? null : String(viewerId);
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ userId, followerCount, followingCount, isFollowing จากตาราง users; เงื่อนไข target.id = ? AND target.is_active = 1; ค่า currentViewerId, currentViewerId, currentViewerId, Stri...
    const [rows] = await pool.execute(
        `SELECT CAST(target.id AS CHAR) AS userId,
                (SELECT COUNT(*)
                 FROM follows AS f
                 INNER JOIN users AS follower ON follower.id = f.follower_id
                 WHERE f.following_id = target.id AND follower.is_active = 1
                ) AS followerCount,
                (SELECT COUNT(*)
                 FROM follows AS f
                 INNER JOIN users AS following ON following.id = f.following_id
                 WHERE f.follower_id = target.id AND following.is_active = 1
                ) AS followingCount,
                CASE
                    WHEN ? IS NULL THEN NULL
                    WHEN ? = target.id THEN 0
                    ELSE EXISTS (
                        SELECT 1 FROM follows AS f
                        INNER JOIN users AS follower ON follower.id = f.follower_id
                        WHERE f.follower_id = ?
                          AND f.following_id = target.id
                          AND follower.is_active = 1
                    )
                END AS isFollowing
         FROM users AS target
         WHERE target.id = ? AND target.is_active = 1
         LIMIT 1`,
        [currentViewerId, currentViewerId, currentViewerId, String(targetId)]
    );
    // ถ้า rows.length เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!rows.length) return null;
    // ส่ง ออบเจ็กต์ที่รวม userId, followerCount, followingCount, isFollowing กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        userId: rows[0].userId,
        followerCount: Number(rows[0].followerCount),
        followingCount: Number(rows[0].followingCount),
        isFollowing: rows[0].isFollowing === null
            ? null
            : Number(rows[0].isFollowing) === 1
    };
}

module.exports = {
    followUser,
    unfollowUser,
    listFollowUsers,
    getFollowSummary
};
