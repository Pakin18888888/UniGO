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

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function cleanupFiles(fileKeys) {
    for (const fileKey of fileKeys) {
        try {
            await removePostImage(fileKey);

        } catch (error) {
            console.error(
                'Post media cleanup failed:',
                error.code || error.message
            );
        }
    }
}

async function createPost(userId, data, files) {
    const processedImages = [];

    // Validate and process every image first.
    for (const file of files) {
        const buffer = await preparePostImage(file);

        processedImages.push(buffer);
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
            const fileKey = generatePostImageKey();

            await savePreparedPostImage(
                fileKey,
                processedImages[index]
            );

            writtenFiles.push(fileKey);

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

        if (rows.length === 0) {
            await connection.commit();
            return null;
        }

        const post = rows[0];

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
        hashtag,
        keyword = null,
        authorId = null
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
        currentViewerId,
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

    if (keyword !== null) {
        conditions.push("p.content LIKE ? ESCAPE '!'");
        params.push(`%${escapeLikePattern(keyword)}%`);
    }

    if (authorId !== null) {
        conditions.push('p.user_id = ?');
        params.push(String(authorId));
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
                postId: item.postId,

                url: MEDIA_URL_PREFIX +
                    path.basename(item.fileKey),

                mimeType: item.mimeType,
                sortOrder: item.sortOrder,
                createdAt: item.createdAt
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

        const lastPost =
            posts[posts.length - 1];

        const nextCursor = hasMore
            ? encodeFeedCursor(lastPost, hashtag, keyword, authorId)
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

async function setPostLike(
    userId,
    sessionVersion,
    postId,
    isLiked
) {
    return withPostWriteTransaction(
        userId,
        sessionVersion,
        async connection => {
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

            if (posts.length === 0) {
                throw createError(404, 'Post not found or unavailable.');
            }

            if (isLiked) {
                await connection.execute(
                    `INSERT INTO post_likes (post_id, user_id)
                     VALUES (?, ?)
                     ON DUPLICATE KEY UPDATE post_id = VALUES(post_id)`,
                    [String(postId), String(userId)]
                );
            } else {
                await connection.execute(
                    `DELETE FROM post_likes
                     WHERE post_id = ? AND user_id = ?`,
                    [String(postId), String(userId)]
                );
            }

            const [counts] = await connection.execute(
                `SELECT COUNT(*) AS likeCount
                 FROM post_likes
                 WHERE post_id = ?`,
                [String(postId)]
            );

            return Number(counts[0].likeCount);
        }
    );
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

function ensurePostMediaEditable(post) {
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
}

async function addPostMedia(
    userId,
    sessionVersion,
    postId,
    file
) {
    const buffer =
        await preparePostImage(file);

    const fileKey =
        generatePostImageKey();

    let fileWritten = false;
    let operationCompleted = false;

    try {
        return await withPostWriteTransaction(
            userId,
            sessionVersion,

            async connection => {
                const post = await lockOwnedPost(
                    connection,
                    userId,
                    postId
                );

                ensurePostMediaEditable(post);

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

                const imageCount = Number(
                    countRows[0].imageCount
                );

                if (imageCount >= 4) {
                    throw createError(
                        409,
                        'Maximum 4 images per post.'
                    );
                }

                const sortOrder =
                    Number(countRows[0].maxOrder) + 1;

                await savePreparedPostImage(
                    fileKey,
                    buffer
                );

                fileWritten = true;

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

                const [idRows] =
                    await connection.query(
                        `SELECT CAST(
                            LAST_INSERT_ID() AS CHAR
                         ) AS id`
                    );

                const mediaId = idRows[0].id;

                await connection.execute(
                    `UPDATE posts
                     SET updated_at = CURRENT_TIMESTAMP()
                     WHERE id = ?`,
                    [String(postId)]
                );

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

                const media = rows[0];

                const result = {
                    id: media.id,
                    postId: media.postId,
                    url: postImageUrl(media.fileKey),
                    mimeType: media.mimeType,
                    sortOrder: media.sortOrder,
                    createdAt: media.createdAt
                };

                operationCompleted = true;

                return result;
            }
        );

    } catch (error) {
        if (fileWritten && !operationCompleted) {
            try {
                await removePostImage(fileKey);
            } catch {
                console.error(
                    'Post image cleanup required:',
                    fileKey
                );
            }

        } else if (fileWritten) {
            // Commit outcome may be uncertain.
            // Keep the file for reconciliation.
            console.error(
                'Post image reconciliation required:',
                fileKey
            );
        }

        throw error;
    }
}

async function deletePostMedia(
    userId,
    sessionVersion,
    postId,
    mediaId
) {
    const fileKey =
        await withPostWriteTransaction(
            userId,
            sessionVersion,

            async connection => {
                const post = await lockOwnedPost(
                    connection,
                    userId,
                    postId
                );

                ensurePostMediaEditable(post);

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

                const target = mediaRows.find(
                    media =>
                        media.id === String(mediaId)
                );

                if (!target) {
                    throw createError(
                        404,
                        'Post media not found.'
                    );
                }

                const hasText =
                    typeof post.content === 'string' &&
                    post.content.trim().length > 0;

                if (
                    !hasText &&
                    mediaRows.length <= 1
                ) {
                    throw createError(
                        409,
                        'Post must contain text or images.'
                    );
                }

                await connection.execute(
                    `DELETE FROM post_media
                     WHERE id = ?
                       AND post_id = ?`,
                    [
                        String(mediaId),
                        String(postId)
                    ]
                );

                const remaining = mediaRows.filter(
                    media =>
                        media.id !== String(mediaId)
                );

                // Reorder remaining images.
                for (
                    let i = 0;
                    i < remaining.length;
                    i++
                ) {
                    if (
                        Number(
                            remaining[i].sortOrder
                        ) !== i
                    ) {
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

                await connection.execute(
                    `UPDATE posts
                     SET updated_at = CURRENT_TIMESTAMP()
                     WHERE id = ?`,
                    [String(postId)]
                );

                return target.fileKey;
            }
        );

    // Remove the physical file only after commit.
    try {
        const [rows] = await pool.execute(
            `SELECT COUNT(*) AS referenceCount
             FROM post_media
             WHERE file_key = ?`,
            [fileKey]
        );

        if (
            Number(rows[0].referenceCount) === 0
        ) {
            await removePostImage(fileKey);
        }

    } catch {
        console.error(
            'Post image cleanup required:',
            fileKey
        );
    }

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
