// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   createError, createPost, setPostLike, updatePost
//   deletePost, addPostMedia, deletePostMedia
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   cleanupFiles, withPostWriteTransaction, synchronizePostHashtags
// อ่านข้อมูลและเรียก API
//   findVisiblePostImage, getPostDetail, getFeed
// ตรวจข้อมูลและสิทธิ์
//   lockOwnedPost, ensurePostMediaEditable

// ทำงานและตรวจเงื่อนไขของโพสต์
'use strict';

const path = require('node:path');

const { pool } = require('../config/database');

const POST_MEDIA_DIR = path.resolve(
    __dirname,
    '../../uploads/posts'
);

const FILE_KEY_PREFIX = 'posts/';
const MEDIA_URL_PREFIX = '/uploads/posts/';
const {
    encodeFeedCursor
} = require('../validators/post.validator');
const { escapeLikePattern } = require('../validators/search.validator');

const {
    preparePostImage,
    generatePostImageKey,
    savePreparedPostImage,
    removePostImage,
    postImageUrl
} = require('./post-image-storage');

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

// ลบไฟล์ชั่วคราวหรือไฟล์ที่ต้องเก็บกวาด
async function cleanupFiles(fileKeys) {
  // ค่าที่รับมา: fileKeys

    // อ่าน fileKeys ทีละรายการแล้วทำคำสั่งในลูป
    for (const fileKey of fileKeys) {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
            // เรียก removePostImage() โดยส่ง fileKey และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await removePostImage(fileKey);

        } catch (error) {
            // เรียก console.error() โดยส่ง “Post media cleanup failed:”, error.code || error.message
            console.error(
                'Post media cleanup failed:',
                error.code || error.message
            );
        }
    }
}

// สร้างโพสต์จากข้อมูลที่ส่งมา
async function createPost(userId, data, files) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / data = ข้อมูลที่จะนำไปใช้ / files = ไฟล์ที่เลือกทั้งหมด

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน processedImages
    const processedImages = [];

    // Validate and process every image first.
    // อ่าน files ทีละรายการแล้วทำคำสั่งในลูป
    for (const file of files) {
        // รอเรียก preparePostImage() โดยส่ง file และรอให้เสร็จ แล้วเก็บผลไว้ใน buffer
        const buffer = await preparePostImage(file);

        // เพิ่ม buffer ต่อท้ายรายการ processedImages
        processedImages.push(buffer);
    }

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน writtenFiles
    const writtenFiles = [];

    // เก็บ false ไว้ใน commitAttempted
    let commitAttempted = false;
    // เก็บ null ไว้ใน responsePost
    let responsePost = null;

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // Verify the active account.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [authors]
        // CRUD: อ่านคอลัมน์ id, username, displayName, avatarUrl, educationType จากตาราง users, profiles; เงื่อนไข u.id = ? AND u.is_active = 1; ค่า String(userId)
        const [authors] = await connection.execute(
            `SELECT
          CAST(u.id AS CHAR) AS id,
          u.username,
          p.display_name AS displayName,
          p.avatar_url AS avatarUrl,
          p.education_type AS educationType
       FROM users AS u
       INNER JOIN profiles AS p
          ON p.user_id = u.id
       WHERE u.id = ?
         AND u.is_active = 1
       FOR UPDATE`,
            [String(userId)]
        );

        // ถ้า authors.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (authors.length === 0) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(
                401,
                'Account is unavailable.'
            );
        }

        // Create the post.
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: เพิ่มข้อมูลลงตาราง posts ในคอลัมน์ user_id, content, moderation_status; ค่า String(userId), data.content
        await connection.execute(
            `INSERT INTO posts (
          user_id,
          content,
          moderation_status
       )
       VALUES (?, ?, 'visible')`,
            [
                String(userId),
                data.content
            ]
        );

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [postIds]
        // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
        const [postIds] = await connection.query(
            `SELECT
          CAST(LAST_INSERT_ID() AS CHAR) AS id`
        );

        // เก็บ ค่า postIds[0].id ไว้ใน postId
        const postId = postIds[0].id;

        // Save image files and media records.
        // ทำขั้นตอนในลูปซ้ำขณะที่ index น้อยกว่า processedImages.length
        for (
            // เก็บ 0 ไว้ใน index
            let index = 0;
            index < processedImages.length;
            index++
        ) {
            // เรียก generatePostImageKey() แล้วเก็บผลไว้ใน fileKey
            const fileKey = generatePostImageKey();

            // เรียก savePreparedPostImage() โดยส่ง fileKey, processedImages[index] และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await savePreparedPostImage(
                fileKey,
                processedImages[index]
            );

            // เพิ่ม fileKey ต่อท้ายรายการ writtenFiles
            writtenFiles.push(fileKey);

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: เพิ่มข้อมูลลงตาราง post_media ในคอลัมน์ post_id, file_key, mime_type, sort_order; ค่า postId, fileKey, 'image/webp', index
            await connection.execute(
                `INSERT INTO post_media (
            post_id,
            file_key,
            mime_type,
            sort_order
         )
         VALUES (?, ?, ?, ?)`,
                [
                    postId,
                    fileKey,
                    'image/webp',
                    index
                ]
            );
        }

        // Create or reuse hashtags.
        // เก็บ เรียงลำดับ [...data.hashtags] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน sortedHashtags
        const sortedHashtags =
            [...data.hashtags].sort();

        // อ่าน sortedHashtags ทีละรายการแล้วทำคำสั่งในลูป
        for (const tag of sortedHashtags) {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: เพิ่มข้อมูลลงตาราง hashtags ในคอลัมน์ name; ค่า tag
            await connection.execute(
                `INSERT INTO hashtags (name)
         VALUES (?)
         ON DUPLICATE KEY UPDATE
            id = LAST_INSERT_ID(id)`,
                [tag]
            );

            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [tagIds]
            // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
            const [tagIds] = await connection.query(
                `SELECT
            CAST(LAST_INSERT_ID() AS CHAR) AS id`
            );

            // เก็บ ค่า tagIds[0].id ไว้ใน hashtagId
            const hashtagId = tagIds[0].id;

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: เพิ่มข้อมูลลงตาราง post_hashtags ในคอลัมน์ post_id, hashtag_id; ค่า postId, hashtagId
            await connection.execute(
                `INSERT INTO post_hashtags (
            post_id,
            hashtag_id
         )
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE
            hashtag_id = VALUES(hashtag_id)`,
                [
                    postId,
                    hashtagId
                ]
            );
        }

        // Read the newly created post.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
        // CRUD: อ่านคอลัมน์ id, content, createdAt, updatedAt จากตาราง posts; เงื่อนไข id = ?; ค่า postId
        const [posts] = await connection.execute(
            `SELECT
          CAST(id AS CHAR) AS id,
          content,
          DATE_FORMAT(
            created_at,
            '%Y-%m-%dT%H:%i:%sZ'
          ) AS createdAt,
          DATE_FORMAT(
            updated_at,
            '%Y-%m-%dT%H:%i:%sZ'
          ) AS updatedAt
       FROM posts
       WHERE id = ?`,
            [postId]
        );

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [mediaRows]
        // CRUD: อ่านคอลัมน์ id, postId, fileKey, mimeType, sortOrder, createdAt จากตาราง post_media; เงื่อนไข post_id = ?; ค่า postId
        const [mediaRows] =
            await connection.execute(
                `SELECT
                    CAST(id AS CHAR) AS id,
                    CAST(post_id AS CHAR) AS postId,
                    file_key AS fileKey,
                    mime_type AS mimeType,
                    sort_order AS sortOrder,
                    DATE_FORMAT(
                        created_at,
                        '%Y-%m-%dT%H:%i:%sZ'
                    ) AS createdAt
                FROM post_media
                WHERE post_id = ?
                ORDER BY sort_order, id`,
                [postId]
            );

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [hashtagRows]
        // CRUD: อ่านคอลัมน์ name จากตาราง hashtags, post_hashtags; เงื่อนไข ph.post_id = ?; ค่า postId
        const [hashtagRows] =
            await connection.execute(
                `SELECT h.name
         FROM hashtags AS h
         INNER JOIN post_hashtags AS ph
            ON ph.hashtag_id = h.id
         WHERE ph.post_id = ?
         ORDER BY h.name`,
                [postId]
            );

        // เก็บ ออบเจ็กต์ที่รวม id, content, author, media, hashtags, likeCount และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน responsePost
        responsePost = {
            id: posts[0].id,
            content: posts[0].content,

            author: authors[0],

            media: mediaRows.map(item => ({
                id: item.id,
                postId: item.postId,

                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder,
                createdAt: item.createdAt
            })),

            hashtags: hashtagRows.map(
                row => row.name
            ),

            likeCount: 0,
            commentCount: 0,
            isLikedByMe: false,

            createdAt: posts[0].createdAt,
            updatedAt: posts[0].updatedAt
        };

        // เก็บ true ไว้ใน commitAttempted
        commitAttempted = true;

        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();

    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(
            () => { }
        );

        // ถ้า commitAttempted เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!commitAttempted) {
            // เรียก cleanupFiles() เพื่อลบไฟล์ชั่วคราวหรือไฟล์ที่ต้องเก็บกวาด ก่อนทำคำสั่งถัดไป
            await cleanupFiles(writtenFiles);
        } else {
            // เรียก console.error() โดยส่ง “Post commit outcome requires review.”
            console.error(
                'Post commit outcome requires review.'
            );
        }

        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;

    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }

    // ส่งค่าใน responsePost กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return responsePost;
}

// Check visibility before serving a post image.
// หารูปโพสต์ที่ผู้ใช้ปัจจุบันมีสิทธิ์เปิด
async function findVisiblePostImage(filename) {
  // ค่าที่รับมา: filename

    // ถ้า typeof filename ไม่เท่ากับ “string” หรือ /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.webp$/i .test(filename) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof filename !== 'string' ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.webp$/i
            .test(filename)
    ) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id จากตาราง post_media, posts, users; เงื่อนไข pm.file_key = ? AND p.deleted_at IS NULL AND ...; ค่า FILE_KEY_PREFIX + filename
    const [rows] = await pool.execute(
        `SELECT pm.id
     FROM post_media AS pm
     INNER JOIN posts AS p
        ON p.id = pm.post_id
     INNER JOIN users AS u
        ON u.id = p.user_id
     WHERE pm.file_key = ?
       AND p.deleted_at IS NULL
       AND p.moderation_status = 'visible'
       AND u.is_active = 1
     LIMIT 1`,
        [FILE_KEY_PREFIX + filename]
    );

    // ถ้า rows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (rows.length === 0) {
        // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return null;
    }

    // ส่ง รวมข้อความใน path โดยคั่นด้วย POST_MEDIA_DIR กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return path.join(
        POST_MEDIA_DIR,
        filename
    );
}

// อ่านโพสต์พร้อมข้อมูลที่ผู้ใช้มีสิทธิ์เห็น
async function getPostDetail(postId, viewerId = null) {
  // ค่าที่รับมา: postId = รหัสโพสต์ / viewerId

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();

    // เก็บ ค่าที่เลือกตามเงื่อนไข viewerId เท่ากับ null ไว้ใน currentViewerId
    const currentViewerId =
        viewerId === null ? null : String(viewerId);

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, content, authorId, username, displayName, avatarUrl... จากตาราง posts, users, profiles; เงื่อนไข p.id = ? AND p.deleted_at IS NULL AND p.moder...; ค่า currentViewerId, currentViewerId, currentViewerId, curr...
        const [rows] = await connection.execute(
            `SELECT
                CAST(p.id AS CHAR) AS id,
                p.content,

                CAST(u.id AS CHAR) AS authorId,
                u.username,
                pr.display_name AS displayName,
                pr.avatar_url AS avatarUrl,
                pr.education_type AS educationType,

                (
                    SELECT COUNT(*)
                    FROM post_likes AS pl
                    WHERE pl.post_id = p.id
                ) AS likeCount,

                (
                    SELECT COUNT(*)
                    FROM comments AS c
                    INNER JOIN users AS cu
                        ON cu.id = c.user_id
                    WHERE c.post_id = p.id
                      AND c.deleted_at IS NULL
                      AND c.moderation_status = 'visible'
                      AND cu.is_active = 1
                ) AS commentCount,

                CASE
                    WHEN ? IS NULL THEN NULL
                    ELSE EXISTS (
                        SELECT 1
                        FROM post_likes AS pl
                        WHERE pl.post_id = p.id
                          AND pl.user_id = ?
                    )
                END AS isLikedByMe,

                CASE
                    WHEN ? IS NULL THEN NULL
                    ELSE EXISTS (
                        SELECT 1 FROM comments AS mine
                        WHERE mine.post_id = p.id AND mine.user_id = ?
                          AND mine.deleted_at IS NULL
                          AND mine.moderation_status = 'visible'
                    )
                END AS isCommentedByMe,

                DATE_FORMAT(
                    p.created_at,
                    '%Y-%m-%dT%H:%i:%sZ'
                ) AS createdAt,

                DATE_FORMAT(
                    p.updated_at,
                    '%Y-%m-%dT%H:%i:%sZ'
                ) AS updatedAt

             FROM posts AS p

             INNER JOIN users AS u
                ON u.id = p.user_id

             INNER JOIN profiles AS pr
                ON pr.user_id = u.id

             WHERE p.id = ?
               AND p.deleted_at IS NULL
               AND p.moderation_status = 'visible'
               AND u.is_active = 1

             LIMIT 1`,
            [
                currentViewerId,
                currentViewerId,
                currentViewerId,
                currentViewerId,
                String(postId)
            ]
        );

        // ถ้า rows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (rows.length === 0) {
            // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
            await connection.commit();
            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }

        // เก็บ ค่า rows[0] ไว้ใน post
        const post = rows[0];

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [mediaRows]
        // CRUD: อ่านคอลัมน์ id, postId, fileKey, mimeType, sortOrder, createdAt จากตาราง post_media; เงื่อนไข post_id = ?; ค่า String(postId)
        const [mediaRows] =
            await connection.execute(
                `SELECT
                    CAST(id AS CHAR) AS id,
                    CAST(post_id AS CHAR) AS postId,
                    file_key AS fileKey,
                    mime_type AS mimeType,
                    sort_order AS sortOrder,
                    DATE_FORMAT(
                        created_at,
                        '%Y-%m-%dT%H:%i:%sZ'
                    ) AS createdAt
                FROM post_media
                WHERE post_id = ?
                ORDER BY sort_order, id`,
                [String(postId)]
            );

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [hashtagRows]
        // CRUD: อ่านคอลัมน์ name จากตาราง hashtags, post_hashtags; เงื่อนไข ph.post_id = ?; ค่า String(postId)
        const [hashtagRows] =
            await connection.execute(
                `SELECT h.name
                 FROM hashtags AS h

                 INNER JOIN post_hashtags AS ph
                    ON ph.hashtag_id = h.id

                 WHERE ph.post_id = ?
                 ORDER BY h.name`,
                [String(postId)]
            );

        // เก็บ ออบเจ็กต์ที่รวม id, content, author, media, hashtags, likeCount และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน result
        const result = {
            id: post.id,
            content: post.content,

            author: {
                id: post.authorId,
                username: post.username,
                displayName: post.displayName,
                avatarUrl: post.avatarUrl,
                educationType: post.educationType
            },

            media: mediaRows.map(item => ({
                id: item.id,
                postId: item.postId,

                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder,
                createdAt: item.createdAt
            })),

            hashtags: hashtagRows.map(
                item => item.name
            ),

            likeCount: Number(post.likeCount),

            isCommentedByMe: post.isCommentedByMe === null ? null : Number(post.isCommentedByMe) === 1,

            commentCount: Number(post.commentCount),

            isLikedByMe:
                post.isLikedByMe === null
                    ? null
                    : Number(post.isLikedByMe) === 1,

            createdAt: post.createdAt,
            updatedAt: post.updatedAt
        };

        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();

        // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return result;

    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => { });
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;

    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

// อ่านโพสต์สำหรับฟีตตามตัวกรองและหน้าที่ต้องการ
async function getFeed(options, viewerId = null) {
  // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน / viewerId

    // เก็บค่าจาก options ไว้ใน { limit, cursor, hashtag, keyword = null, authorId = null }
    const {
        limit,
        cursor,
        hashtag,
        keyword = null,
        authorId = null
    } = options;

    // เก็บ ค่าที่เลือกตามเงื่อนไข viewerId เท่ากับ null ไว้ใน currentViewerId
    const currentViewerId =
        viewerId === null
            ? null
            : String(viewerId);

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน conditions
    const conditions = [
        'p.deleted_at IS NULL',
        "p.moderation_status = 'visible'",
        'u.is_active = 1'
    ];

    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน params
    const params = [
        currentViewerId,
        currentViewerId,
        currentViewerId,
        currentViewerId
    ];

    // Filter by hashtag.
    // ถ้า hashtag ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (hashtag !== null) {
        // เพิ่ม ` EXISTS ( SELECT 1 FROM post_hashtags AS ph INNER JOIN hashtags AS h ON h.id = ph.hashtag_id W ต่อท้ายรายการ conditions
        conditions.push(`
            EXISTS (
                SELECT 1
                FROM post_hashtags AS ph
                INNER JOIN hashtags AS h
                    ON h.id = ph.hashtag_id
                WHERE ph.post_id = p.id
                  AND h.name = ?
            )
        `);

        // เพิ่ม hashtag ต่อท้ายรายการ params
        params.push(hashtag);
    }

    // ถ้า keyword ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (keyword !== null) {
        // เพิ่ม “p.content LIKE ? ESCAPE '!'” ต่อท้ายรายการ conditions
        conditions.push("p.content LIKE ? ESCAPE '!'");
        // เพิ่ม `%${escapeLikePattern(keyword)}%` ต่อท้ายรายการ params
        params.push(`%${escapeLikePattern(keyword)}%`);
    }

    // ถ้า authorId ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (authorId !== null) {
        // เพิ่ม “p.user_id = ?” ต่อท้ายรายการ conditions
        conditions.push('p.user_id = ?');
        // เพิ่ม String(authorId) ต่อท้ายรายการ params
        params.push(String(authorId));
    }

    // Stable cursor pagination.
    // ถ้า cursor ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor !== null) {
        // เรียก cursor.createdAt .replace('T', ' ').replace() โดยส่ง “Z”, “” แล้วเก็บผลไว้ใน cursorDate
        const cursorDate = cursor.createdAt
            .replace('T', ' ')
            .replace('Z', '');

        // เพิ่ม ` ( p.created_at < ? OR ( p.created_at = ? AND p.id < ? ) ) ` ต่อท้ายรายการ conditions
        conditions.push(`
            (
                p.created_at < ?
                OR (
                    p.created_at = ?
                    AND p.id < ?
                )
            )
        `);

        // เพิ่ม cursorDate, cursorDate, cursor.id ต่อท้ายรายการ params
        params.push(
            cursorDate,
            cursorDate,
            cursor.id
        );
    }

    // Fetch one extra row to detect next page.
    // เพิ่ม limit + 1 ต่อท้ายรายการ params
    params.push(limit + 1);

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน connection
    const connection = await pool.getConnection();

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: อ่านคอลัมน์ CAST(p.id AS CHAR) AS id, p.content, CAST(u.id AS CHAR) AS authorId, u.username, pr.display_name AS displayName, pr.avatar_url AS avatarUrl, pr.education_type AS educationType, ( SELECT COUNT(*) จากตาราง post_likes, comments, users ฯลฯ โดยกรองด้วย pl.post_id = p.id ) AS likeCount, ( SELECT COUNT(*) FROM comments AS c INNER JOIN users AS cu ON cu.id = c.user_id WHERE c.post_id = p.id AND c.deleted_at IS NULL AND c.moderation_status = 'visible' AND cu.is_active = 1 ) AS commentCount, CASE WHEN ? IS NULL THEN NULL ELSE EXISTS ( SELECT 1 FROM post_likes AS pl WHERE pl.post_id = p.id AND pl.user_id = ? ) END AS isLikedByMe, CASE WHEN ? IS NULL THEN NULL ELSE EXISTS ( SELECT 1 FROM comments AS mine WHERE mine.post_id = p.id AND mine.user_id = ? AND mine.deleted_at IS NULL AND mine.moderation_status = 'visible' ) END AS isCommentedByMe, DATE_FORMAT( p.created_at, '%Y-%m-%dT%H:%i:%sZ' ) AS createdAt, DATE_FORMAT(
        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );

        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // QUERY 1: Posts, authors and counters.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, content, authorId, username, displayName, avatarUrl... จากตาราง posts, users, profiles; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า params
        const [rows] = await connection.execute(
            `SELECT
                CAST(p.id AS CHAR) AS id,
                p.content,

                CAST(u.id AS CHAR) AS authorId,
                u.username,
                pr.display_name AS displayName,
                pr.avatar_url AS avatarUrl,
                pr.education_type AS educationType,

                (
                    SELECT COUNT(*)
                    FROM post_likes AS pl
                    WHERE pl.post_id = p.id
                ) AS likeCount,

                (
                    SELECT COUNT(*)
                    FROM comments AS c
                    INNER JOIN users AS cu
                        ON cu.id = c.user_id
                    WHERE c.post_id = p.id
                      AND c.deleted_at IS NULL
                      AND c.moderation_status = 'visible'
                      AND cu.is_active = 1
                ) AS commentCount,

                CASE
                    WHEN ? IS NULL THEN NULL
                    ELSE EXISTS (
                        SELECT 1
                        FROM post_likes AS pl
                        WHERE pl.post_id = p.id
                          AND pl.user_id = ?
                    )
                END AS isLikedByMe,

                CASE
                    WHEN ? IS NULL THEN NULL
                    ELSE EXISTS (
                        SELECT 1 FROM comments AS mine
                        WHERE mine.post_id = p.id AND mine.user_id = ?
                          AND mine.deleted_at IS NULL
                          AND mine.moderation_status = 'visible'
                    )
                END AS isCommentedByMe,

                DATE_FORMAT(
                    p.created_at,
                    '%Y-%m-%dT%H:%i:%sZ'
                ) AS createdAt,

                DATE_FORMAT(
                    p.updated_at,
                    '%Y-%m-%dT%H:%i:%sZ'
                ) AS updatedAt

             FROM posts AS p

             INNER JOIN users AS u
                ON u.id = p.user_id

             INNER JOIN profiles AS pr
                ON pr.user_id = u.id

             WHERE ${conditions.join(' AND ')}

             ORDER BY
                p.created_at DESC,
                p.id DESC

             LIMIT ?`,
            params
        );

        // เก็บ rows.length > limit ไว้ใน hasMore
        const hasMore = rows.length > limit;

        // เก็บ คัดลอกข้อมูลบางช่วงจาก rows โดยไม่ลบต้นฉบับ ไว้ใน pageRows
        const pageRows = rows.slice(0, limit);

        // ถ้า pageRows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (pageRows.length === 0) {
            // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
            await connection.commit();

            // ส่ง ออบเจ็กต์ที่รวม posts, nextCursor, hasMore กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                posts: [],
                nextCursor: null,
                hasMore: false
            };
        }

        // แปลงแต่ละรายการใน pageRows แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน postIds
        const postIds = pageRows.map(
            post => post.id
        );

        // รวมข้อความใน postIds .map(() => '?') โดยคั่นด้วย “, ” แล้วเก็บไว้ใน placeholders
        const placeholders = postIds
            .map(() => '?')
            .join(', ');

        // QUERY 2: All images in this page.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [mediaRows]
        // CRUD: อ่านคอลัมน์ id, postId, fileKey, mimeType, sortOrder, createdAt จากตาราง post_media; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า postIds
        const [mediaRows] =
            await connection.execute(
                `SELECT
                    CAST(id AS CHAR) AS id,
                    CAST(post_id AS CHAR) AS postId,
                    file_key AS fileKey,
                    mime_type AS mimeType,
                    sort_order AS sortOrder,
                    DATE_FORMAT(
                        created_at,
                        '%Y-%m-%dT%H:%i:%sZ'
                    ) AS createdAt

                 FROM post_media

                 WHERE post_id IN (${placeholders})

                 ORDER BY
                    post_id,
                    sort_order,
                    id`,
                postIds
            );

        // QUERY 3: All hashtags in this page.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [hashtagRows]
        // CRUD: อ่านคอลัมน์ postId, name จากตาราง post_hashtags, hashtags; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า postIds
        const [hashtagRows] =
            await connection.execute(
                `SELECT
                    CAST(ph.post_id AS CHAR) AS postId,
                    h.name

                 FROM post_hashtags AS ph

                 INNER JOIN hashtags AS h
                    ON h.id = ph.hashtag_id

                 WHERE ph.post_id IN (${placeholders})

                 ORDER BY
                    ph.post_id,
                    h.name`,
                postIds
            );

        // Group media by post ID.
        // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน mediaMap
        const mediaMap = new Map();

        // อ่าน mediaRows ทีละรายการแล้วทำคำสั่งในลูป
        for (const item of mediaRows) {
            // ถ้า mediaMap.has(item.postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!mediaMap.has(item.postId)) {
                // เรียก mediaMap.set() โดยส่ง item.postId, []
                mediaMap.set(item.postId, []);
            }

            // เพิ่ม { id: item.id, postId: item.postId, url: MEDIA_URL_PREFIX + path.basename(item.fileKey), mimeTy ต่อท้ายรายการ mediaMap.get(item.postId)
            mediaMap.get(item.postId).push({
                id: item.id,
                postId: item.postId,

                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder,
                createdAt: item.createdAt
            });
        }

        // Group hashtags by post ID.
        // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน hashtagMap
        const hashtagMap = new Map();

        // อ่าน hashtagRows ทีละรายการแล้วทำคำสั่งในลูป
        for (const item of hashtagRows) {
            // ถ้า hashtagMap.has(item.postId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!hashtagMap.has(item.postId)) {
                // เรียก hashtagMap.set() โดยส่ง item.postId, []
                hashtagMap.set(item.postId, []);
            }

            // เพิ่ม item.name ต่อท้ายรายการ hashtagMap.get(item.postId)
            hashtagMap.get(item.postId).push(
                item.name
            );
        }

        // Assemble the API response.
        // แปลงแต่ละรายการใน pageRows แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน posts
        const posts = pageRows.map(post => ({
            id: post.id,

            content: post.content,

            author: {
                id: post.authorId,
                username: post.username,
                displayName: post.displayName,
                avatarUrl: post.avatarUrl,
                educationType: post.educationType
            },

            media: mediaMap.get(post.id) || [],

            hashtags: hashtagMap.get(post.id) || [],

            likeCount: Number(post.likeCount),

            commentCount: Number(post.commentCount),

            isLikedByMe:
                post.isLikedByMe === null
                    ? null
                    : Number(post.isLikedByMe) === 1,

            isCommentedByMe: post.isCommentedByMe === null ? null : Number(post.isCommentedByMe) === 1,

            createdAt: post.createdAt,

            updatedAt: post.updatedAt
        }));

        // เก็บ ค่า posts[posts.length - 1] ไว้ใน lastPost
        const lastPost =
            posts[posts.length - 1];

        // เก็บ ค่าที่เลือกตามเงื่อนไข hasMore เป็นจริงหรือมีค่า ไว้ใน nextCursor
        const nextCursor = hasMore
            ? encodeFeedCursor(lastPost, hashtag, keyword, authorId)
            : null;

        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();

        // ส่ง ออบเจ็กต์ที่รวม posts, nextCursor, hasMore กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            posts,
            nextCursor,
            hasMore
        };

    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => { } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => { });

        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;

    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

// บันทึกการเปลี่ยนโพสต์ภายใน transaction เดียวกัน
async function withPostWriteTransaction(
    userId,
    sessionVersion,
    operation
) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / operation = ชื่อขั้นตอนที่กำลังทำ

  // รวมการแก้ข้อมูลที่เกี่ยวข้องไว้ใน transaction เพื่อไม่ให้โพสต์ค้างอยู่ในสถานะบันทึกไม่ครบ

    const connection = await pool.getConnection();

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await connection.beginTransaction();

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [users]
        // CRUD: อ่านคอลัมน์ is_active, session_version จากตาราง users; เงื่อนไข id = ?; ค่า String(userId)
        const [users] = await connection.execute(
            `SELECT
                is_active,
                session_version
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
            Number(user.session_version) !==
            Number(sessionVersion)
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw createError(
                401,
                'Account or session is unavailable.'
            );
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

// ล็อกโพสต์ที่เป็นของผู้ใช้ก่อนแก้ไข
async function lockOwnedPost(
    connection,
    userId,
    postId
) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / userId = รหัสผู้ใช้ / postId = รหัสโพสต์

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, userId, content, moderation_status, deleted_at จากตาราง posts; เงื่อนไข id = ?; ค่า String(postId)
    const [rows] = await connection.execute(
        `SELECT
            CAST(id AS CHAR) AS id,
            CAST(user_id AS CHAR) AS userId,
            content,
            moderation_status,
            deleted_at
         FROM posts
         WHERE id = ?
         FOR UPDATE`,
        [String(postId)]
    );

    // เก็บ ค่า rows[0] ไว้ใน post
    const post = rows[0];

    // ถ้า post เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!post) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createError(
            404,
            'Post not found.'
        );
    }

    // ถ้า post.userId ไม่เท่ากับ String(userId) ให้ทำคำสั่งในเงื่อนไขนี้
    if (post.userId !== String(userId)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createError(
            403,
            'You are not the post owner.'
        );
    }

    // ส่งค่าใน post กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return post;
}

// บันทึกสถานะถูกใจโดยไม่เพิ่มรายการซ้ำ
async function setPostLike(
    userId,
    sessionVersion,
    postId,
    isLiked
) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / postId = รหัสโพสต์ / isLiked

    // ส่ง เรียก withPostWriteTransaction() เพื่อบันทึกการเปลี่ยนโพสต์ภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withPostWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
            // CRUD: อ่านคอลัมน์ id จากตาราง posts, users; เงื่อนไข p.id = ? AND p.moderation_status = 'visible' ...; ค่า String(postId)
            const [posts] = await connection.execute(
                `SELECT p.id
                 FROM posts AS p
                 INNER JOIN users AS author
                    ON author.id = p.user_id
                 WHERE p.id = ?
                   AND p.moderation_status = 'visible'
                   AND p.deleted_at IS NULL
                   AND author.is_active = 1
                 FOR UPDATE`,
                [String(postId)]
            );

            // ถ้า posts.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
            if (posts.length === 0) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(404, 'Post not found or unavailable.');
            }

            // ถ้า isLiked เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (isLiked) {
                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: เพิ่มข้อมูลลงตาราง post_likes ในคอลัมน์ post_id, user_id; ค่า String(postId), String(userId)
                await connection.execute(
                    `INSERT INTO post_likes (post_id, user_id)
                     VALUES (?, ?)
                     ON DUPLICATE KEY UPDATE post_id = VALUES(post_id)`,
                    [String(postId), String(userId)]
                );
            } else {
                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: ลบข้อมูลจากตาราง post_likes; กรอง post_id = ? AND user_id = ?; ค่า String(postId), String(userId)
                await connection.execute(
                    `DELETE FROM post_likes
                     WHERE post_id = ? AND user_id = ?`,
                    [String(postId), String(userId)]
                );
            }

            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [counts]
            // CRUD: อ่านคอลัมน์ likeCount จากตาราง post_likes; เงื่อนไข post_id = ?; ค่า String(postId)
            const [counts] = await connection.execute(
                `SELECT COUNT(*) AS likeCount
                 FROM post_likes
                 WHERE post_id = ?`,
                [String(postId)]
            );

            // ส่ง เรียก Number() โดยส่ง counts[0].likeCount กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return Number(counts[0].likeCount);
        }
    );
}

// ปรับแฮชแท็กที่ผูกกับโพสต์ให้ตรงกับเนื้อหาล่าสุด
async function synchronizePostHashtags(
    connection,
    postId,
    hashtags
) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / postId = รหัสโพสต์ / hashtags

    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
    // CRUD: ลบข้อมูลจากตาราง post_hashtags; กรอง post_id = ?; ค่า String(postId)
    await connection.execute(
        `DELETE FROM post_hashtags
         WHERE post_id = ?`,
        [String(postId)]
    );

    // เก็บ เรียงลำดับ [...new Set(hashtags)] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน sortedHashtags
    const sortedHashtags =
        [...new Set(hashtags)].sort();

    // อ่าน sortedHashtags ทีละรายการแล้วทำคำสั่งในลูป
    for (const tag of sortedHashtags) {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: เพิ่มข้อมูลลงตาราง hashtags ในคอลัมน์ name; ค่า tag
        await connection.execute(
            `INSERT INTO hashtags (name)
             VALUES (?)
             ON DUPLICATE KEY UPDATE
                id = LAST_INSERT_ID(id)`,
            [tag]
        );

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
        const [rows] = await connection.query(
            `SELECT
                CAST(LAST_INSERT_ID() AS CHAR) AS id`
        );

        // เก็บ ค่า rows[0].id ไว้ใน hashtagId
        const hashtagId = rows[0].id;

        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: เพิ่มข้อมูลลงตาราง post_hashtags ในคอลัมน์ post_id, hashtag_id; ค่า String(postId), hashtagId
        await connection.execute(
            `INSERT INTO post_hashtags (
                post_id,
                hashtag_id
             )
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE
                hashtag_id = VALUES(hashtag_id)`,
            [
                String(postId),
                hashtagId
            ]
        );
    }

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ name จากตาราง hashtags, post_hashtags; เงื่อนไข ph.post_id = ?; ค่า String(postId)
    const [rows] = await connection.execute(
        `SELECT h.name
         FROM hashtags AS h
         INNER JOIN post_hashtags AS ph
            ON ph.hashtag_id = h.id
         WHERE ph.post_id = ?
         ORDER BY h.name`,
        [String(postId)]
    );

    // ส่ง แปลงแต่ละรายการใน rows แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows.map(row => row.name);
}

// บันทึกข้อมูลโพสต์ที่แก้ไข
async function updatePost(
    userId,
    sessionVersion,
    postId,
    data
) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / postId = รหัสโพสต์ / data = ข้อมูลที่จะนำไปใช้

    // ส่ง เรียก withPostWriteTransaction() เพื่อบันทึกการเปลี่ยนโพสต์ภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withPostWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            // รอเรียก lockOwnedPost() เพื่อล็อกโพสต์ที่เป็นของผู้ใช้ก่อนแก้ไข แล้วเก็บผลไว้ใน post
            const post = await lockOwnedPost(
                connection,
                userId,
                postId
            );

            // ถ้า post.deleted_at ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
            if (post.deleted_at !== null) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(
                    404,
                    'Post not found or unavailable.'
                );
            }

            // ถ้า post.moderation_status ไม่เท่ากับ “visible” ให้ทำคำสั่งในเงื่อนไขนี้
            if (post.moderation_status !== 'visible') {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(
                    409,
                    'Hidden posts cannot be edited.'
                );
            }

            // ถ้า data.content เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
            if (data.content === null) {
                // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [mediaRows]
                // CRUD: อ่านคอลัมน์ id จากตาราง post_media; เงื่อนไข post_id = ?; ค่า String(postId)
                const [mediaRows] =
                    await connection.execute(
                        `SELECT id
                         FROM post_media
                         WHERE post_id = ?
                         LIMIT 1`,
                        [String(postId)]
                    );

                // ถ้า mediaRows.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
                if (mediaRows.length === 0) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw createError(
                        422,
                        'Post must contain text or images.'
                    );
                }
            }

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง posts; กำหนด content = ?, updated_at = CURRENT_TIMESTAMP(); กรอง id = ?; ค่า data.content, String(postId)
            await connection.execute(
                `UPDATE posts
                 SET
                    content = ?,
                    updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ?`,
                [
                    data.content,
                    String(postId)
                ]
            );

            // รอเรียก synchronizePostHashtags() เพื่อปรับแฮชแท็กที่ผูกกับโพสต์ให้ตรงกับเนื้อหาล่าสุด แล้วเก็บผลไว้ใน hashtags
            const hashtags =
                await synchronizePostHashtags(
                    connection,
                    postId,
                    data.hashtags
                );

            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
            // CRUD: อ่านคอลัมน์ id, content, updatedAt จากตาราง posts; เงื่อนไข id = ?; ค่า String(postId)
            const [rows] = await connection.execute(
                `SELECT
                    CAST(id AS CHAR) AS id,
                    content,
                    DATE_FORMAT(
                        updated_at,
                        '%Y-%m-%dT%H:%i:%sZ'
                    ) AS updatedAt
                 FROM posts
                 WHERE id = ?`,
                [String(postId)]
            );

            // ส่ง ออบเจ็กต์ที่รวม id, content, hashtags, updatedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return {
                id: rows[0].id,
                content: rows[0].content,
                hashtags,
                updatedAt: rows[0].updatedAt
            };
        }
    );
}

// ลบโพสต์หลังตรวจว่าเป็นเจ้าของและยังแก้ได้
async function deletePost(
    userId,
    sessionVersion,
    postId
) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / postId = รหัสโพสต์

    // ส่ง เรียก withPostWriteTransaction() เพื่อบันทึกการเปลี่ยนโพสต์ภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withPostWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            // รอเรียก lockOwnedPost() เพื่อล็อกโพสต์ที่เป็นของผู้ใช้ก่อนแก้ไข แล้วเก็บผลไว้ใน post
            const post = await lockOwnedPost(
                connection,
                userId,
                postId
            );

            // Repeated deletion is a no-op.
            // ถ้า post.deleted_at ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
            if (post.deleted_at !== null) {
                // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return null;
            }

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง posts; กำหนด deleted_at = UTC_TIMESTAMP(), updated_at = CURRENT_TIME...; กรอง id = ? AND deleted_at IS NULL; ค่า String(postId)
            await connection.execute(
                `UPDATE posts
                 SET
                    deleted_at = UTC_TIMESTAMP(),
                    updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ?
                   AND deleted_at IS NULL`,
                [String(postId)]
            );

            // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return null;
        }
    );
}

// ตรวจสิทธิ์ก่อนเพิ่มหรือลบรูปในโพสต์
function ensurePostMediaEditable(post) {
  // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ถ้า post.deleted_at ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (post.deleted_at !== null) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createError(
            404,
            'Post not found or unavailable.'
        );
    }

    // ถ้า post.moderation_status ไม่เท่ากับ “visible” ให้ทำคำสั่งในเงื่อนไขนี้
    if (post.moderation_status !== 'visible') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createError(
            409,
            'Hidden posts cannot be edited.'
        );
    }
}

// เพิ่มรูปเข้าโพสต์พร้อมกำหนดลำดับ
async function addPostMedia(
    userId,
    sessionVersion,
    postId,
    file
) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / postId = รหัสโพสต์ / file = ไฟล์ที่เลือก

    // รอเรียก preparePostImage() โดยส่ง file และรอให้เสร็จ แล้วเก็บผลไว้ใน buffer
    const buffer =
        await preparePostImage(file);

    // เรียก generatePostImageKey() แล้วเก็บผลไว้ใน fileKey
    const fileKey =
        generatePostImageKey();

    // เก็บ false ไว้ใน fileWritten
    let fileWritten = false;
    // เก็บ false ไว้ใน operationCompleted
    let operationCompleted = false;

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // ส่ง ผลจาก เรียก withPostWriteTransaction() เพื่อบันทึกการเปลี่ยนโพสต์ภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return await withPostWriteTransaction(
            userId,
            sessionVersion,

            async connection => {
                // รอเรียก lockOwnedPost() เพื่อล็อกโพสต์ที่เป็นของผู้ใช้ก่อนแก้ไข แล้วเก็บผลไว้ใน post
                const post = await lockOwnedPost(
                    connection,
                    userId,
                    postId
                );

                // เรียก ensurePostMediaEditable() เพื่อตรวจสิทธิ์ก่อนเพิ่มหรือลบรูปในโพสต์
                ensurePostMediaEditable(post);

                // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [countRows]
                // CRUD: อ่านคอลัมน์ imageCount, maxOrder จากตาราง post_media; เงื่อนไข post_id = ?; ค่า String(postId)
                const [countRows] =
                    await connection.execute(
                        `SELECT
                            COUNT(*) AS imageCount,
                            COALESCE(
                                MAX(sort_order),
                                -1
                            ) AS maxOrder
                         FROM post_media
                         WHERE post_id = ?`,
                        [String(postId)]
                    );

                // เรียก Number() โดยส่ง countRows[0].imageCount แล้วเก็บผลไว้ใน imageCount
                const imageCount = Number(
                    countRows[0].imageCount
                );

                // ถ้า imageCount ไม่น้อยกว่า 4 ให้ทำคำสั่งในเงื่อนไขนี้
                if (imageCount >= 4) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw createError(
                        409,
                        'Maximum 4 images per post.'
                    );
                }

                // เก็บ Number(countRows[0].maxOrder) + 1 ไว้ใน sortOrder
                const sortOrder =
                    Number(countRows[0].maxOrder) + 1;

                // เรียก savePreparedPostImage() โดยส่ง fileKey, buffer และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
                await savePreparedPostImage(
                    fileKey,
                    buffer
                );

                // เก็บ true ไว้ใน fileWritten
                fileWritten = true;

                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: เพิ่มข้อมูลลงตาราง post_media ในคอลัมน์ post_id, file_key, mime_type, sort_order; ค่า String(postId), fileKey, 'image/webp', sortOrder
                await connection.execute(
                    `INSERT INTO post_media (
                        post_id,
                        file_key,
                        mime_type,
                        sort_order
                     )
                     VALUES (?, ?, ?, ?)`,
                    [
                        String(postId),
                        fileKey,
                        'image/webp',
                        sortOrder
                    ]
                );

                // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [idRows]
                // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
                const [idRows] =
                    await connection.query(
                        `SELECT CAST(
                            LAST_INSERT_ID() AS CHAR
                         ) AS id`
                    );

                // เก็บ ค่า idRows[0].id ไว้ใน mediaId
                const mediaId = idRows[0].id;

                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: แก้ไขตาราง posts; กำหนด updated_at = CURRENT_TIMESTAMP(); กรอง id = ?; ค่า String(postId)
                await connection.execute(
                    `UPDATE posts
                     SET updated_at = CURRENT_TIMESTAMP()
                     WHERE id = ?`,
                    [String(postId)]
                );

                // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
                // CRUD: อ่านคอลัมน์ id, postId, fileKey, mimeType, sortOrder, createdAt จากตาราง post_media; เงื่อนไข id = ? AND post_id = ?; ค่า mediaId, String(postId)
                const [rows] =
                    await connection.execute(
                        `SELECT
                            CAST(id AS CHAR) AS id,

                            CAST(post_id AS CHAR)
                                AS postId,

                            file_key AS fileKey,
                            mime_type AS mimeType,
                            sort_order AS sortOrder,

                            DATE_FORMAT(
                                created_at,
                                '%Y-%m-%dT%H:%i:%sZ'
                            ) AS createdAt

                         FROM post_media
                         WHERE id = ?
                           AND post_id = ?`,
                        [
                            mediaId,
                            String(postId)
                        ]
                    );

                // เก็บ ค่า rows[0] ไว้ใน media
                const media = rows[0];

                // เก็บ ออบเจ็กต์ที่รวม id, postId, url, mimeType, sortOrder, createdAt ไว้ใน result
                const result = {
                    id: media.id,
                    postId: media.postId,
                    url: postImageUrl(media.fileKey),
                    mimeType: media.mimeType,
                    sortOrder: media.sortOrder,
                    createdAt: media.createdAt
                };

                // เก็บ true ไว้ใน operationCompleted
                operationCompleted = true;

                // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return result;
            }
        );

    } catch (error) {
        // ถ้า fileWritten เป็นจริงหรือมีค่า และ operationCompleted เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (fileWritten && !operationCompleted) {
            // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
            try {
                // เรียก removePostImage() โดยส่ง fileKey และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
                await removePostImage(fileKey);
            } catch {
                // เรียก console.error() โดยส่ง “Post image cleanup required:”, fileKey
                console.error(
                    'Post image cleanup required:',
                    fileKey
                );
            }

        } else if (fileWritten) {
            // Commit outcome may be uncertain.
            // Keep the file for reconciliation.
            // เรียก console.error() โดยส่ง “Post image reconciliation required:”, fileKey
            console.error(
                'Post image reconciliation required:',
                fileKey
            );
        }

        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// ลบรูปออกจากโพสต์และเก็บกวาดไฟล์ที่ไม่ใช้
async function deletePostMedia(
    userId,
    sessionVersion,
    postId,
    mediaId
) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / postId = รหัสโพสต์ / mediaId

    // รอเรียก withPostWriteTransaction() เพื่อบันทึกการเปลี่ยนโพสต์ภายใน transaction เดียวกัน แล้วเก็บผลไว้ใน fileKey
    const fileKey =
        await withPostWriteTransaction(
            userId,
            sessionVersion,

            async connection => {
                // รอเรียก lockOwnedPost() เพื่อล็อกโพสต์ที่เป็นของผู้ใช้ก่อนแก้ไข แล้วเก็บผลไว้ใน post
                const post = await lockOwnedPost(
                    connection,
                    userId,
                    postId
                );

                // เรียก ensurePostMediaEditable() เพื่อตรวจสิทธิ์ก่อนเพิ่มหรือลบรูปในโพสต์
                ensurePostMediaEditable(post);

                // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [mediaRows]
                // CRUD: อ่านคอลัมน์ id, fileKey, sortOrder จากตาราง post_media; เงื่อนไข post_id = ?; ค่า String(postId)
                const [mediaRows] =
                    await connection.execute(
                        `SELECT
                            CAST(id AS CHAR) AS id,
                            file_key AS fileKey,
                            sort_order AS sortOrder

                         FROM post_media
                         WHERE post_id = ?

                         ORDER BY sort_order, id

                         FOR UPDATE`,
                        [String(postId)]
                    );

                // หาตัวแรกใน mediaRows ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน target
                const target = mediaRows.find(
                    media =>
                        media.id === String(mediaId)
                );

                // ถ้า target เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
                if (!target) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw createError(
                        404,
                        'Post media not found.'
                    );
                }

                // เก็บ ผลตรวจเงื่อนไข typeof post.content เท่ากับ “string” และ post.content.trim().length มากกว่า 0 ไว้ใน hasText
                const hasText =
                    typeof post.content === 'string' &&
                    post.content.trim().length > 0;

                // ถ้า hasText เป็นค่าว่างหรือ false และ mediaRows.length ไม่เกิน 1 ให้ทำคำสั่งในเงื่อนไขนี้
                if (
                    !hasText &&
                    mediaRows.length <= 1
                ) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw createError(
                        409,
                        'Post must contain text or images.'
                    );
                }

                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: ลบข้อมูลจากตาราง post_media; กรอง id = ? AND post_id = ?; ค่า String(mediaId), String(postId)
                await connection.execute(
                    `DELETE FROM post_media
                     WHERE id = ?
                       AND post_id = ?`,
                    [
                        String(mediaId),
                        String(postId)
                    ]
                );

                // คัดรายการใน mediaRows ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน remaining
                const remaining = mediaRows.filter(
                    media =>
                        media.id !== String(mediaId)
                );

                // Reorder remaining images.
                // ทำขั้นตอนในลูปซ้ำขณะที่ i น้อยกว่า remaining.length
                for (
                    // เก็บ 0 ไว้ใน i
                    let i = 0;
                    i < remaining.length;
                    i++
                ) {
                    // ถ้า Number( remaining[i].sortOrder ) ไม่เท่ากับ i ให้ทำคำสั่งในเงื่อนไขนี้
                    if (
                        Number(
                            remaining[i].sortOrder
                        ) !== i
                    ) {
                        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                        // CRUD: แก้ไขตาราง post_media; กำหนด sort_order = ?; กรอง id = ? AND post_id = ?; ค่า i, remaining[i].id, String(postId)
                        await connection.execute(
                            `UPDATE post_media
                             SET sort_order = ?
                             WHERE id = ?
                               AND post_id = ?`,
                            [
                                i,
                                remaining[i].id,
                                String(postId)
                            ]
                        );
                    }
                }

                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: แก้ไขตาราง posts; กำหนด updated_at = CURRENT_TIMESTAMP(); กรอง id = ?; ค่า String(postId)
                await connection.execute(
                    `UPDATE posts
                     SET updated_at = CURRENT_TIMESTAMP()
                     WHERE id = ?`,
                    [String(postId)]
                );

                // ส่ง ค่า target.fileKey กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return target.fileKey;
            }
        );

    // Remove the physical file only after commit.
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ referenceCount จากตาราง post_media; เงื่อนไข file_key = ?; ค่า fileKey
        const [rows] = await pool.execute(
            `SELECT COUNT(*) AS referenceCount
             FROM post_media
             WHERE file_key = ?`,
            [fileKey]
        );

        // ถ้า Number(rows[0].referenceCount) เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            Number(rows[0].referenceCount) === 0
        ) {
            // เรียก removePostImage() โดยส่ง fileKey และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await removePostImage(fileKey);
        }

    } catch {
        // เรียก console.error() โดยส่ง “Post image cleanup required:”, fileKey
        console.error(
            'Post image cleanup required:',
            fileKey
        );
    }

    // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return null;
}

module.exports = {
    createPost,
    findVisiblePostImage,
    getPostDetail,
    getFeed,
    updatePost,
    deletePost,
    addPostMedia,
    deletePostMedia,
    setPostLike
};
