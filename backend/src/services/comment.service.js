// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   createError, createComment, updateComment, deleteComment
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   withCommentWriteTransaction
// ตรวจข้อมูลและสิทธิ์
//   lockAvailablePost
// อ่านข้อมูลและเรียก API
//   getCommentById, listPostComments

// ทำงานและตรวจเงื่อนไขของความคิดเห็น
'use strict';

const { pool } = require('../config/database');
const { encodeCommentCursor } = require('../validators/comment.validator');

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

// ทำรายการแก้ความคิดเห็นภายใน transaction
async function withCommentWriteTransaction(userId, sessionVersion, operation) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / operation = ชื่อขั้นตอนที่กำลังทำ

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query("SET time_zone = '+00:00'");
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [users]
        // CRUD: อ่านคอลัมน์ is_active, session_version จากตาราง users; เงื่อนไข id = ?; ค่า String(userId)
        const [users] = await connection.execute(
            `SELECT is_active, session_version
             FROM users
             WHERE id = ?
             FOR UPDATE`,
            [String(userId)]
        );
        // เก็บ ค่า users[0] ไว้ใน user
        const user = users[0];
        // ถ้า user เป็นค่าว่างหรือ false หรือ Number(user.is_active) ไม่เท่ากับ 1 หรือ Number(user.session_version) ไม่เท่ากับ Number(sessionVersion) ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !user ||
            Number(user.is_active) !== 1 ||
            Number(user.session_version) !== Number(sessionVersion)
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(401, 'Account or session is unavailable.');
        }

        // รอเรียก operation() โดยส่ง connection และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await operation(connection);
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return result;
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

// ล็อกโพสต์ที่ยังเข้าถึงได้ก่อนแก้ข้อมูลที่เกี่ยวข้อง
async function lockAvailablePost(connection, postId) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / postId = รหัสโพสต์

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id จากตาราง posts, users; เงื่อนไข p.id = ? AND p.moderation_status = 'visible' ...; ค่า String(postId)
    const [rows] = await connection.execute(
        `SELECT p.id
         FROM posts AS p
         INNER JOIN users AS author ON author.id = p.user_id
         WHERE p.id = ?
           AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL
           AND author.is_active = 1
         FOR UPDATE`,
        [String(postId)]
    );
    // ส่ง rows.length > 0 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows.length > 0;
}

// อ่านความคิดเห็นตามรหัส
async function getCommentById(connection, commentId, lock = false) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / commentId = รหัสความคิดเห็น / lock

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, postId, userId, content, moderationStatus, deletedAt จากตาราง comments; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า String(commentId)
    const [rows] = await connection.execute(
        `SELECT CAST(c.id AS CHAR) AS id,
                CAST(c.post_id AS CHAR) AS postId,
                CAST(c.user_id AS CHAR) AS userId,
                c.content,
                c.moderation_status AS moderationStatus,
                c.deleted_at AS deletedAt
         FROM comments AS c
         WHERE c.id = ?${lock ? ' FOR UPDATE' : ''}`,
        [String(commentId)]
    );
    // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0] || null;
}

// อ่านความคิดเห็นของโพสต์พร้อมจุดเริ่มหน้าถัดไป
async function listPostComments(postId, query) {
  // ค่าที่รับมา: postId = รหัสโพสต์ / query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query("SET time_zone = '+00:00'");
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: อ่านคอลัมน์ id จากตาราง posts, users; เงื่อนไข p.id = ? AND p.moderation_status = 'visible' ...; ค่า String(postId)
        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
        // CRUD: อ่านคอลัมน์ id จากตาราง posts, users; เงื่อนไข p.id = ? AND p.moderation_status = 'visible' ...; ค่า String(postId)
        const [posts] = await connection.execute(
            `SELECT p.id
             FROM posts AS p
             INNER JOIN users AS author ON author.id = p.user_id
             WHERE p.id = ?
               AND p.moderation_status = 'visible'
               AND p.deleted_at IS NULL
               AND author.is_active = 1
             LIMIT 1`,
            [String(postId)]
        );
        // ถ้า posts.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!posts.length) {
            // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
            await connection.commit();
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }

        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน conditions
        const conditions = [
            'c.post_id = ?',
            "c.moderation_status = 'visible'",
            'c.deleted_at IS NULL',
            "p.moderation_status = 'visible'",
            'p.deleted_at IS NULL',
            'post_author.is_active = 1',
            'comment_author.is_active = 1'
        ];
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน params
        const params = [String(postId)];

        // ถ้า query.cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (query.cursor) {
            // เพิ่ม “(c.created_at < ? OR (c.created_at = ? AND c.id < ?))” ต่อท้ายรายการ conditions
            conditions.push(
                '(c.created_at < ? OR (c.created_at = ? AND c.id < ?))'
            );
            // เรียก query.cursor.createdAt .replace('T', ' ').replace() โดยส่ง “Z”, “” แล้วเก็บผลไว้ใน cursorDate
            const cursorDate = query.cursor.createdAt
                .replace('T', ' ').replace('Z', '');
            // เพิ่ม cursorDate, cursorDate, query.cursor.id ต่อท้ายรายการ params
            params.push(cursorDate, cursorDate, query.cursor.id);
        }
        // เพิ่ม query.limit + 1 ต่อท้ายรายการ params
        params.push(query.limit + 1);

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, postId, content, authorId, username, displayName, ... จากตาราง comments, posts, users, profiles; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า params
        const [rows] = await connection.execute(
            `SELECT CAST(c.id AS CHAR) AS id,
                    CAST(c.post_id AS CHAR) AS postId,
                    c.content,
                    CAST(comment_author.id AS CHAR) AS authorId,
                    comment_author.username,
                    profile.display_name AS displayName,
                    profile.avatar_url AS avatarUrl,
                    profile.education_type AS educationType,
                    DATE_FORMAT(c.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                    DATE_FORMAT(c.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
             FROM comments AS c
             INNER JOIN posts AS p ON p.id = c.post_id
             INNER JOIN users AS post_author ON post_author.id = p.user_id
             INNER JOIN users AS comment_author ON comment_author.id = c.user_id
             LEFT JOIN profiles AS profile ON profile.user_id = comment_author.id
             WHERE ${conditions.join(' AND ')}
             ORDER BY c.created_at DESC, c.id DESC
             LIMIT ?`,
            params
        );

        // เก็บ rows.length > query.limit ไว้ใน hasMore
        const hasMore = rows.length > query.limit;
        // แปลงแต่ละรายการใน rows.slice(0, query.limit) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน comments
        const comments = rows.slice(0, query.limit).map(row => ({
            id: row.id,
            postId: row.postId,
            content: row.content,
            author: {
                id: row.authorId,
                username: row.username,
                displayName: row.displayName,
                avatarUrl: row.avatarUrl,
                educationType: row.educationType
            },
            createdAt: row.createdAt,
            updatedAt: row.updatedAt
        }));

        // เก็บ ค่า comments[comments.length - 1] ไว้ใน last
        const last = comments[comments.length - 1];
        // เก็บ ออบเจ็กต์ที่รวม comments, nextCursor, hasMore ไว้ใน data
        const data = {
            comments,
            nextCursor: hasMore && last ? encodeCommentCursor(last) : null,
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

// เพิ่มความคิดเห็นให้โพสต์
async function createComment(userId, sessionVersion, postId, content) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / postId = รหัสโพสต์ / content

    // ส่ง เรียก withCommentWriteTransaction() เพื่อทำรายการแก้ความคิดเห็นภายใน transaction กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withCommentWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            // ถ้า await lockAvailablePost(connection, postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!await lockAvailablePost(connection, postId)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(404, 'Post not found or unavailable.');
            }

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: เพิ่มข้อมูลลงตาราง comments ในคอลัมน์ post_id, user_id, content; ค่า String(postId), String(userId), content
            await connection.execute(
                `INSERT INTO comments (post_id, user_id, content)
                 VALUES (?, ?, ?)`,
                [String(postId), String(userId), content]
            );
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [inserted]
            // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
            const [inserted] = await connection.query(
                'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'
            );
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
            // CRUD: อ่านคอลัมน์ id, postId, content, authorId, username, displayName, ... จากตาราง comments, users, profiles; เงื่อนไข c.id = ?; ค่า inserted[0].id
            const [rows] = await connection.execute(
                `SELECT CAST(c.id AS CHAR) AS id,
                        CAST(c.post_id AS CHAR) AS postId,
                        c.content,
                        CAST(u.id AS CHAR) AS authorId,
                        u.username,
                        pr.display_name AS displayName,
                        pr.avatar_url AS avatarUrl,
                        pr.education_type AS educationType,
                        DATE_FORMAT(c.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                        DATE_FORMAT(c.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
                 FROM comments AS c
                 INNER JOIN users AS u ON u.id = c.user_id
                 LEFT JOIN profiles AS pr ON pr.user_id = u.id
                 WHERE c.id = ?`,
                [inserted[0].id]
            );
            // เก็บ ค่า rows[0] ไว้ใน row
            const row = rows[0];
            // ส่ง ออบเจ็กต์ที่รวม id, postId, content, author, createdAt, updatedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                id: row.id,
                postId: row.postId,
                content: row.content,
                author: {
                    id: row.authorId,
                    username: row.username,
                    displayName: row.displayName,
                    avatarUrl: row.avatarUrl,
                    educationType: row.educationType
                },
                createdAt: row.createdAt,
                updatedAt: row.updatedAt
            };
        }
    );
}

// บันทึกข้อความความคิดเห็นที่แก้ไข
async function updateComment(userId, sessionVersion, commentId, content) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / commentId = รหัสความคิดเห็น / content

    // ส่ง เรียก withCommentWriteTransaction() เพื่อทำรายการแก้ความคิดเห็นภายใน transaction กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withCommentWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            // รอเรียก getCommentById() เพื่ออ่านความคิดเห็นตามรหัส แล้วเก็บผลไว้ใน initial
            const initial = await getCommentById(connection, commentId);
            // ถ้า initial เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!initial) throw createError(404, 'Comment not found.');

            // ถ้า await lockAvailablePost(connection, initial.postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!await lockAvailablePost(connection, initial.postId)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(409, 'Parent post is unavailable.');
            }

            // รอเรียก getCommentById() เพื่ออ่านความคิดเห็นตามรหัส แล้วเก็บผลไว้ใน comment
            const comment = await getCommentById(connection, commentId, true);
            // ถ้า comment เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!comment) throw createError(404, 'Comment not found.');
            // ถ้า comment.userId ไม่เท่ากับ String(userId) ให้ทำคำสั่งในเงื่อนไขนี้
            if (comment.userId !== String(userId)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(403, 'You are not the comment owner.');
            }
            // ถ้า comment.deletedAt ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
            if (comment.deletedAt !== null) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(404, 'Comment not found.');
            }
            // ถ้า comment.moderationStatus ไม่เท่ากับ “visible” ให้ทำคำสั่งในเงื่อนไขนี้
            if (comment.moderationStatus !== 'visible') {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(409, 'Comment is unavailable.');
            }

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง comments; กำหนด content = ?, updated_at = CURRENT_TIMESTAMP(); กรอง id = ? AND deleted_at IS NULL; ค่า content, String(commentId)
            await connection.execute(
                `UPDATE comments
                 SET content = ?, updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ? AND deleted_at IS NULL`,
                [content, String(commentId)]
            );
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
            // CRUD: อ่านคอลัมน์ id, postId, content, updatedAt จากตาราง comments; เงื่อนไข id = ?; ค่า String(commentId)
            const [rows] = await connection.execute(
                `SELECT CAST(id AS CHAR) AS id,
                        CAST(post_id AS CHAR) AS postId,
                        content,
                        DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
                 FROM comments WHERE id = ?`,
                [String(commentId)]
            );
            // ส่ง ค่า rows[0] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return rows[0];
        }
    );
}

// ลบความคิดเห็นหลังตรวจสิทธิ์เจ้าของ
async function deleteComment(userId, sessionVersion, commentId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / commentId = รหัสความคิดเห็น

    // ส่ง เรียก withCommentWriteTransaction() เพื่อทำรายการแก้ความคิดเห็นภายใน transaction กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withCommentWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            // รอเรียก getCommentById() เพื่ออ่านความคิดเห็นตามรหัส แล้วเก็บผลไว้ใน initial
            const initial = await getCommentById(connection, commentId);
            // ถ้า initial เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!initial) throw createError(404, 'Comment not found.');

            // Preserve the shared write lock order: user, parent post, comment.
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
            // CRUD: อ่านคอลัมน์ id จากตาราง posts; เงื่อนไข id = ?; ค่า String(initial.postId)
            const [posts] = await connection.execute(
                'SELECT id FROM posts WHERE id = ? FOR UPDATE',
                [String(initial.postId)]
            );
            // ถ้า posts.length เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!posts.length) throw createError(404, 'Comment not found.');

            // รอเรียก getCommentById() เพื่ออ่านความคิดเห็นตามรหัส แล้วเก็บผลไว้ใน comment
            const comment = await getCommentById(connection, commentId, true);
            // ถ้า comment เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!comment) throw createError(404, 'Comment not found.');
            // ถ้า comment.userId ไม่เท่ากับ String(userId) ให้ทำคำสั่งในเงื่อนไขนี้
            if (comment.userId !== String(userId)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(403, 'You are not the comment owner.');
            }
            // ถ้า comment.deletedAt ไม่เท่ากับ null ให้ส่ง null กลับไปทันที
            if (comment.deletedAt !== null) return null;

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง comments; กำหนด deleted_at = UTC_TIMESTAMP(), updated_at = CURRENT_TIME...; กรอง id = ? AND deleted_at IS NULL; ค่า String(commentId)
            await connection.execute(
                `UPDATE comments
                 SET deleted_at = UTC_TIMESTAMP(),
                     updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ? AND deleted_at IS NULL`,
                [String(commentId)]
            );
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }
    );
}

module.exports = {
    listPostComments,
    createComment,
    updateComment,
    deleteComment
};
