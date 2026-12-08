// ทำงานและตรวจเงื่อนไขของรายงานปัญหา
'use strict';

const { pool } = require('../config/database');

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

// บันทึกรายงานโพสต์พร้อมเหตุผลและรายละเอียด
async function createPostReport(
    reporterId,
    sessionVersion,
    postId,
    data
) {
  // ค่าที่รับมา: reporterId / sessionVersion / postId = รหัสโพสต์ / data = ข้อมูลที่จะนำไปใช้

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query("SET time_zone = '+00:00'");
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // Read the owner without a lock so all user rows can be locked
        // together in deterministic ID order before locking the post.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [ownerRows]
        // CRUD: อ่านคอลัมน์ ownerId จากตาราง posts; เงื่อนไข id = ?; ค่า String(postId)
        const [ownerRows] = await connection.execute(
            'SELECT CAST(user_id AS CHAR) AS ownerId FROM posts WHERE id = ? LIMIT 1',
            [String(postId)]
        );
        // ถ้า ownerRows.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!ownerRows.length) {
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [reporters]
            // CRUD: อ่านคอลัมน์ isActive, sessionVersion จากตาราง users; เงื่อนไข id = ?; ค่า String(reporterId)
            const [reporters] = await connection.execute(
                `SELECT is_active AS isActive,
                        session_version AS sessionVersion
                 FROM users WHERE id = ? FOR UPDATE`,
                [String(reporterId)]
            );
            // เก็บ ค่า reporters[0] ไว้ใน reporter
            const reporter = reporters[0];
            // ถ้า reporter เป็นค่าว่างหรือ false หรือ Number(reporter.isActive) ไม่เท่ากับ 1 หรือ Number(reporter.sessionVersion) ไม่เท่ากับ Number(sessionVersion) ให้ทำคำสั่งในเงื่อนไขนี้
            if (
                !reporter ||
                Number(reporter.isActive) !== 1 ||
                Number(reporter.sessionVersion) !== Number(sessionVersion)
            ) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(401, 'Account or session is unavailable.');
            }
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(404, 'Post not found or unavailable.');
        }

        // เก็บ ค่า ownerRows[0].ownerId ไว้ใน ownerId
        const ownerId = ownerRows[0].ownerId;
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [users]
        // CRUD: อ่านคอลัมน์ id, isActive, sessionVersion จากตาราง users; เงื่อนไข id IN (?, ?); ค่า String(reporterId), ownerId
        const [users] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    is_active AS isActive,
                    session_version AS sessionVersion
             FROM users
             WHERE id IN (?, ?)
             ORDER BY id ASC
             FOR UPDATE`,
            [String(reporterId), ownerId]
        );
        // หาตัวแรกใน users ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน reporter
        const reporter = users.find(user => user.id === String(reporterId));
        // หาตัวแรกใน users ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน owner
        const owner = users.find(user => user.id === ownerId);
        // ถ้า reporter เป็นค่าว่างหรือ false หรือ Number(reporter.isActive) ไม่เท่ากับ 1 หรือ Number(reporter.sessionVersion) ไม่เท่ากับ Number(sessionVersion) ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !reporter ||
            Number(reporter.isActive) !== 1 ||
            Number(reporter.sessionVersion) !== Number(sessionVersion)
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(401, 'Account or session is unavailable.');
        }
        // ถ้า owner เป็นค่าว่างหรือ false หรือ Number(owner.isActive) ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (!owner || Number(owner.isActive) !== 1) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(404, 'Post not found or unavailable.');
        }

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
        // CRUD: อ่านคอลัมน์ ownerId, moderationStatus, deletedAt จากตาราง posts; เงื่อนไข id = ?; ค่า String(postId)
        const [posts] = await connection.execute(
            `SELECT CAST(user_id AS CHAR) AS ownerId,
                    moderation_status AS moderationStatus,
                    deleted_at AS deletedAt
             FROM posts
             WHERE id = ?
             FOR UPDATE`,
            [String(postId)]
        );
        // ถ้า !posts.length หรือ posts[0].ownerId !== ownerId หรือ posts[0].moderationStatus ไม่เท่ากับ “visible” หรือ posts[0].deletedAt ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !posts.length ||
            posts[0].ownerId !== ownerId ||
            posts[0].moderationStatus !== 'visible' ||
            posts[0].deletedAt !== null
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(404, 'Post not found or unavailable.');
        }
        // ถ้า ownerId เท่ากับ String(reporterId) ให้ทำคำสั่งในเงื่อนไขนี้
        if (ownerId === String(reporterId)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(403, 'You cannot report your own post.');
        }

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [existing]
        // CRUD: อ่านคอลัมน์ id จากตาราง post_reports; เงื่อนไข post_id = ? AND reporter_id = ?; ค่า String(postId), String(reporterId)
        const [existing] = await connection.execute(
            `SELECT id
             FROM post_reports
             WHERE post_id = ? AND reporter_id = ?
             LIMIT 1
             FOR UPDATE`,
            [String(postId), String(reporterId)]
        );
        // ถ้า existing.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (existing.length) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(409, 'Report already submitted.');
        }

        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: เพิ่มข้อมูลลงตาราง post_reports ในคอลัมน์ post_id, reporter_id, reason, description, status; ค่า String(postId), String(reporterId), data.reason, data.d...
        await connection.execute(
            `INSERT INTO post_reports (post_id, reporter_id, reason, description, status)
             VALUES (?, ?, ?, ?, 'pending')`,
            [String(postId), String(reporterId), data.reason, data.description]
        );
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [inserted]
        // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
        const [inserted] = await connection.query(
            'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'
        );
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, postId, reason, status, createdAt จากตาราง post_reports; เงื่อนไข id = ?; ค่า inserted[0].id
        const [rows] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    CAST(post_id AS CHAR) AS postId,
                    reason,
                    status,
                    DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
             FROM post_reports
             WHERE id = ?`,
            [inserted[0].id]
        );
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่ง ค่า rows[0] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return rows[0];
    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => {} และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => {});
        // ถ้า error.code เท่ากับ “ER_DUP_ENTRY” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.code === 'ER_DUP_ENTRY') {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(409, 'Report already submitted.');
        }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

module.exports = { createPostReport };
