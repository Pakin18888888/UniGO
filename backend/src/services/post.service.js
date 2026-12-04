'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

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

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function detectFormat(buffer) {
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return 'jpeg';
    }

    if (
        buffer.subarray(0, 8).toString('hex') ===
        '89504e470d0a1a0a'
    ) {
        return 'png';
    }

    if (
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
        return 'webp';
    }

    return null;
}

async function processPostImage(buffer) {
    const format = detectFormat(buffer);

    if (!format) {
        throw createError(
            415,
            'Unsupported image format.'
        );
    }

    try {
        const image = sharp(buffer, {
            failOn: 'warning',
            limitInputPixels: 16000000
        });

        const metadata = await image.metadata();

        if (
            metadata.format !== format ||
            (metadata.pages || 1) > 1
        ) {
            throw new Error('Invalid image.');
        }

        return await image
            .rotate()
            .resize({
                width: 1600,
                height: 1600,
                fit: 'inside',
                withoutEnlargement: true
            })
            .webp({
                quality: 85
            })
            .toBuffer();

    } catch {
        throw createError(
            422,
            'Invalid or damaged image.'
        );
    }
}

async function cleanupFiles(files) {
    for (const filePath of files) {
        try {
            await fs.unlink(filePath);
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error(
                    'Post media cleanup failed:',
                    error.code
                );
            }
        }
    }
}

async function createPost(userId, data, files) {
    const processedImages = [];

    // Validate and process every image first.
    for (const file of files) {
        const buffer = await processPostImage(
            file.buffer
        );

        processedImages.push(buffer);
    }

    if (processedImages.length > 0) {
        await fs.mkdir(POST_MEDIA_DIR, {
            recursive: true
        });
    }

    const connection = await pool.getConnection();

    const writtenFiles = [];

    let commitAttempted = false;
    let responsePost = null;

    try {
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        await connection.beginTransaction();

        // Verify the active account.
        const [authors] = await connection.execute(
            `SELECT
          CAST(u.id AS CHAR) AS id,
          u.username,
          p.display_name AS displayName,
          p.avatar_url AS avatarUrl
       FROM users AS u
       INNER JOIN profiles AS p
          ON p.user_id = u.id
       WHERE u.id = ?
         AND u.is_active = 1
       FOR UPDATE`,
            [String(userId)]
        );

        if (authors.length === 0) {
            throw createError(
                401,
                'Account is unavailable.'
            );
        }

        // Create the post.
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

        const [postIds] = await connection.query(
            `SELECT
          CAST(LAST_INSERT_ID() AS CHAR) AS id`
        );

        const postId = postIds[0].id;

        // Save image files and media records.
        for (
            let index = 0;
            index < processedImages.length;
            index++
        ) {
            const filename = `${randomUUID()}.webp`;

            const filePath = path.join(
                POST_MEDIA_DIR,
                filename
            );

            const fileKey =
                FILE_KEY_PREFIX + filename;

            const handle = await fs.open(
                filePath,
                'wx'
            );

            writtenFiles.push(filePath);

            try {
                await handle.writeFile(
                    processedImages[index]
                );
            } finally {
                await handle.close();
            }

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
        const sortedHashtags =
            [...data.hashtags].sort();

        for (const tag of sortedHashtags) {
            await connection.execute(
                `INSERT INTO hashtags (name)
         VALUES (?)
         ON DUPLICATE KEY UPDATE
            id = LAST_INSERT_ID(id)`,
                [tag]
            );

            const [tagIds] = await connection.query(
                `SELECT
            CAST(LAST_INSERT_ID() AS CHAR) AS id`
            );

            const hashtagId = tagIds[0].id;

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

        const [mediaRows] =
            await connection.execute(
                `SELECT
            CAST(id AS CHAR) AS id,
            file_key AS fileKey,
            mime_type AS mimeType,
            sort_order AS sortOrder
         FROM post_media
         WHERE post_id = ?
         ORDER BY sort_order, id`,
                [postId]
            );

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

        responsePost = {
            id: posts[0].id,
            content: posts[0].content,

            author: authors[0],

            media: mediaRows.map(item => ({
                id: item.id,

                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder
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

        commitAttempted = true;

        await connection.commit();

    } catch (error) {
        await connection.rollback().catch(
            () => { }
        );

        if (!commitAttempted) {
            await cleanupFiles(writtenFiles);
        } else {
            console.error(
                'Post commit outcome requires review.'
            );
        }

        throw error;

    } finally {
        connection.release();
    }

    return responsePost;
}

// Check visibility before serving a post image.
async function findVisiblePostImage(filename) {
    if (
        typeof filename !== 'string' ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.webp$/i
            .test(filename)
    ) {
        return null;
    }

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

    if (rows.length === 0) {
        return null;
    }

    return path.join(
        POST_MEDIA_DIR,
        filename
    );
}

async function getPostDetail(postId, viewerId = null) {
    const connection = await pool.getConnection();

    const currentViewerId =
        viewerId === null ? null : String(viewerId);

    try {
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                CAST(p.id AS CHAR) AS id,
                p.content,

                CAST(u.id AS CHAR) AS authorId,
                u.username,
                pr.display_name AS displayName,
                pr.avatar_url AS avatarUrl,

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
                String(postId)
            ]
        );

        if (rows.length === 0) {
            await connection.commit();
            return null;
        }

        const post = rows[0];

        const [mediaRows] =
            await connection.execute(
                `SELECT
                    CAST(id AS CHAR) AS id,
                    file_key AS fileKey,
                    mime_type AS mimeType,
                    sort_order AS sortOrder
                 FROM post_media
                 WHERE post_id = ?
                 ORDER BY sort_order, id`,
                [String(postId)]
            );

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

        const result = {
            id: post.id,
            content: post.content,

            author: {
                id: post.authorId,
                username: post.username,
                displayName: post.displayName,
                avatarUrl: post.avatarUrl
            },

            media: mediaRows.map(item => ({
                id: item.id,
                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder
            })),

            hashtags: hashtagRows.map(
                item => item.name
            ),

            likeCount: Number(post.likeCount),

            commentCount: Number(post.commentCount),

            isLikedByMe:
                post.isLikedByMe === null
                    ? null
                    : Number(post.isLikedByMe) === 1,

            createdAt: post.createdAt,
            updatedAt: post.updatedAt
        };

        await connection.commit();

        return result;

    } catch (error) {
        await connection.rollback().catch(() => { });
        throw error;

    } finally {
        connection.release();
    }
}

async function getFeed(options, viewerId = null) {
    const {
        limit,
        cursor,
        hashtag
    } = options;

    const currentViewerId =
        viewerId === null
            ? null
            : String(viewerId);

    const conditions = [
        'p.deleted_at IS NULL',
        "p.moderation_status = 'visible'",
        'u.is_active = 1'
    ];

    const params = [
        currentViewerId,
        currentViewerId
    ];

    // Filter by hashtag.
    if (hashtag !== null) {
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

        params.push(hashtag);
    }

    // Stable cursor pagination.
    if (cursor !== null) {
        const cursorDate = cursor.createdAt
            .replace('T', ' ')
            .replace('Z', '');

        conditions.push(`
            (
                p.created_at < ?
                OR (
                    p.created_at = ?
                    AND p.id < ?
                )
            )
        `);

        params.push(
            cursorDate,
            cursorDate,
            cursor.id
        );
    }

    // Fetch one extra row to detect next page.
    params.push(limit + 1);

    const connection = await pool.getConnection();

    try {
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );

        await connection.beginTransaction();

        // QUERY 1: Posts, authors and counters.
        const [rows] = await connection.execute(
            `SELECT
                CAST(p.id AS CHAR) AS id,
                p.content,

                CAST(u.id AS CHAR) AS authorId,
                u.username,
                pr.display_name AS displayName,
                pr.avatar_url AS avatarUrl,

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

        const hasMore = rows.length > limit;

        const pageRows = rows.slice(0, limit);

        if (pageRows.length === 0) {
            await connection.commit();

            return {
                posts: [],
                nextCursor: null,
                hasMore: false
            };
        }

        const postIds = pageRows.map(
            post => post.id
        );

        const placeholders = postIds
            .map(() => '?')
            .join(', ');

        // QUERY 2: All images in this page.
        const [mediaRows] =
            await connection.execute(
                `SELECT
                    CAST(id AS CHAR) AS id,
                    CAST(post_id AS CHAR) AS postId,
                    file_key AS fileKey,
                    mime_type AS mimeType,
                    sort_order AS sortOrder

                 FROM post_media

                 WHERE post_id IN (${placeholders})

                 ORDER BY
                    post_id,
                    sort_order,
                    id`,
                postIds
            );

        // QUERY 3: All hashtags in this page.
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
        const mediaMap = new Map();

        for (const item of mediaRows) {
            if (!mediaMap.has(item.postId)) {
                mediaMap.set(item.postId, []);
            }

            mediaMap.get(item.postId).push({
                id: item.id,

                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder
            });
        }

        // Group hashtags by post ID.
        const hashtagMap = new Map();

        for (const item of hashtagRows) {
            if (!hashtagMap.has(item.postId)) {
                hashtagMap.set(item.postId, []);
            }

            hashtagMap.get(item.postId).push(
                item.name
            );
        }

        // Assemble the API response.
        const posts = pageRows.map(post => ({
            id: post.id,

            content: post.content,

            author: {
                id: post.authorId,
                username: post.username,
                displayName: post.displayName,
                avatarUrl: post.avatarUrl
            },

            media: mediaMap.get(post.id) || [],

            hashtags: hashtagMap.get(post.id) || [],

            likeCount: Number(post.likeCount),

            commentCount: Number(post.commentCount),

            isLikedByMe:
                post.isLikedByMe === null
                    ? null
                    : Number(post.isLikedByMe) === 1,

            createdAt: post.createdAt,

            updatedAt: post.updatedAt
        }));

        const lastPost =
            posts[posts.length - 1];

        const nextCursor = hasMore
            ? encodeFeedCursor(lastPost, hashtag)
            : null;

        await connection.commit();

        return {
            posts,
            nextCursor,
            hasMore
        };

    } catch (error) {
        await connection.rollback().catch(() => { });

        throw error;

    } finally {
        connection.release();
    }
}

async function withPostWriteTransaction(
    userId,
    sessionVersion,
    operation
) {
    const connection = await pool.getConnection();

    try {
        await connection.query(
            "SET time_zone = '+00:00'"
        );

        await connection.beginTransaction();

        const [users] = await connection.execute(
            `SELECT
                is_active,
                session_version
             FROM users
             WHERE id = ?
             FOR UPDATE`,
            [String(userId)]
        );

        const user = users[0];

        if (
            !user ||
            Number(user.is_active) !== 1 ||
            Number(user.session_version) !==
            Number(sessionVersion)
        ) {
            throw createError(
                401,
                'Account or session is unavailable.'
            );
        }

        const result = await operation(connection);

        await connection.commit();

        return result;

    } catch (error) {
        try {
            await connection.rollback();
        } catch {
            connection.destroy();
        }

        throw error;

    } finally {
        connection.release();
    }
}

async function lockOwnedPost(
    connection,
    userId,
    postId
) {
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

    const post = rows[0];

    if (!post) {
        throw createError(
            404,
            'Post not found.'
        );
    }

    if (post.userId !== String(userId)) {
        throw createError(
            403,
            'You are not the post owner.'
        );
    }

    return post;
}

async function synchronizePostHashtags(
    connection,
    postId,
    hashtags
) {
    await connection.execute(
        `DELETE FROM post_hashtags
         WHERE post_id = ?`,
        [String(postId)]
    );

    const sortedHashtags =
        [...new Set(hashtags)].sort();

    for (const tag of sortedHashtags) {
        await connection.execute(
            `INSERT INTO hashtags (name)
             VALUES (?)
             ON DUPLICATE KEY UPDATE
                id = LAST_INSERT_ID(id)`,
            [tag]
        );

        const [rows] = await connection.query(
            `SELECT
                CAST(LAST_INSERT_ID() AS CHAR) AS id`
        );

        const hashtagId = rows[0].id;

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

    const [rows] = await connection.execute(
        `SELECT h.name
         FROM hashtags AS h
         INNER JOIN post_hashtags AS ph
            ON ph.hashtag_id = h.id
         WHERE ph.post_id = ?
         ORDER BY h.name`,
        [String(postId)]
    );

    return rows.map(row => row.name);
}

async function updatePost(
    userId,
    sessionVersion,
    postId,
    data
) {
    return withPostWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            const post = await lockOwnedPost(
                connection,
                userId,
                postId
            );

            if (post.deleted_at !== null) {
                throw createError(
                    404,
                    'Post not found or unavailable.'
                );
            }

            if (post.moderation_status !== 'visible') {
                throw createError(
                    409,
                    'Hidden posts cannot be edited.'
                );
            }

            if (data.content === null) {
                const [mediaRows] =
                    await connection.execute(
                        `SELECT id
                         FROM post_media
                         WHERE post_id = ?
                         LIMIT 1`,
                        [String(postId)]
                    );

                if (mediaRows.length === 0) {
                    throw createError(
                        422,
                        'Post must contain text or images.'
                    );
                }
            }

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

            const hashtags =
                await synchronizePostHashtags(
                    connection,
                    postId,
                    data.hashtags
                );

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

            return {
                id: rows[0].id,
                content: rows[0].content,
                hashtags,
                updatedAt: rows[0].updatedAt
            };
        }
    );
}

async function deletePost(
    userId,
    sessionVersion,
    postId
) {
    return withPostWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
            const post = await lockOwnedPost(
                connection,
                userId,
                postId
            );

            // Repeated deletion is a no-op.
            if (post.deleted_at !== null) {
                return null;
            }

            await connection.execute(
                `UPDATE posts
                 SET
                    deleted_at = UTC_TIMESTAMP(),
                    updated_at = CURRENT_TIMESTAMP()
                 WHERE id = ?
                   AND deleted_at IS NULL`,
                [String(postId)]
            );

            return null;
        }
    );
}

module.exports = {
    createPost,
    findVisiblePostImage,
    getPostDetail,
    getFeed,
    updatePost,
    deletePost
};