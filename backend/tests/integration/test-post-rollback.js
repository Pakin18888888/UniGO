'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const ROOT = path.resolve(__dirname, '../..');
const { DB_NAME: TEST_DB, DB_USER: TEST_USER, connectionOptions } = require('../helpers/test-db-config');
const ERROR_MARKER = 'UNIGO_TEST_FORCED_FAILURE';

async function main() {
    const imagePath = process.env.UNIGO_TEST_IMAGE;

    if (!imagePath) {
        throw new Error('Missing test configuration.');
    }

    const image = {
        buffer: fs.readFileSync(imagePath),
        mimetype: 'image/png'
    };

    const pool = mysql.createPool({ ...connectionOptions, connectionLimit: 2 });

    let tempRoot;
    let userId;
    let fixtureId;
    let failure = null;
    let databaseVerified = false;
    let primaryError = null;

    const testName =
        'rollback_' + randomUUID().replace(/-/g, '').slice(0, 12);

    try {
        // Verify that this is the test database.
        const [dbRows] = await pool.query(
            `SELECT DATABASE() AS db,
                    CURRENT_USER() AS account`
        );

        assert.equal(dbRows[0].db, TEST_DB);

        assert.equal(
            dbRows[0].account,
            `${TEST_USER}@${connectionOptions.host}`
        );

        databaseVerified = true;
        console.log('Test database verified:', TEST_DB);

        // Create isolated source and storage directories.
        tempRoot = fs.mkdtempSync(
            path.join(ROOT, '.rollback-test-')
        );

        fs.cpSync(
            path.join(ROOT, 'src'),
            path.join(tempRoot, 'src'),
            { recursive: true }
        );

        const mediaDir = path.join(
            tempRoot,
            'uploads',
            'posts'
        );

        fs.mkdirSync(mediaDir, { recursive: true });

        // Use the real database connection,
        // but inject failures during selected SQL operations.
        const testPool = new Proxy(pool, {
            get(target, property) {
                if (property === 'getConnection') {
                    return async () => {
                        const connection =
                            await target.getConnection();

                        return new Proxy(connection, {
                            get(raw, key) {
                                if (key === 'execute') {
                                    return async (sql, params) => {
                                        const result =
                                            await raw.execute(sql, params);

                                        if (
                                            failure &&
                                            failure.pattern.test(sql)
                                        ) {
                                            failure.hits++;

                                            if (
                                                failure.hits ===
                                                failure.failAt
                                            ) {
                                                failure.filesAtError =
                                                    fs.readdirSync(mediaDir);

                                                await raw.query(
                                                    `SIGNAL SQLSTATE '45000'
                                                     SET MESSAGE_TEXT =
                                                     '${ERROR_MARKER}'`
                                                );
                                            }
                                        }

                                        return result;
                                    };
                                }

                                const value = raw[key];

                                return typeof value === 'function'
                                    ? value.bind(raw)
                                    : value;
                            }
                        });
                    };
                }

                const value = target[property];

                return typeof value === 'function'
                    ? value.bind(target)
                    : value;
            }
        });

        // Replace database configuration in this test
        // process only. The original file is not edited.
        const databasePath = require.resolve(
            path.join(
                tempRoot,
                'src/config/database.js'
            )
        );

        require.cache[databasePath] = {
            id: databasePath,
            filename: databasePath,
            loaded: true,
            exports: { pool: testPool }
        };

        const {
            createPost,
            addPostMedia
        } = require(
            path.join(
                tempRoot,
                'src/services/post.service.js'
            )
        );

        // Create a dedicated temporary test user.
        await pool.execute(
            `INSERT INTO users (
                username,
                email,
                password_hash,
                role,
                is_active
            )
            VALUES (?, ?, ?, 'user', 1)`,
            [
                testName,
                `${testName}@example.invalid`,
                bcrypt.hashSync(randomUUID(), 10)
            ]
        );

        const [users] = await pool.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    session_version
             FROM users
             WHERE username = ?`,
            [testName]
        );

        userId = users[0].id;
        const sessionVersion = users[0].session_version;

        await pool.execute(
            `INSERT INTO profiles (
                user_id,
                first_name,
                last_name
            )
            VALUES (?, ?, ?)`,
            [userId, 'Rollback', 'Test']
        );

        console.log('Test user created:', userId);

        // Existing post with one image.
        const fixture = await createPost(
            userId,
            {
                content: 'Rollback test fixture',
                hashtags: []
            },
            [image]
        );

        fixtureId = fixture.id;

        console.log('Fixture post created:', fixtureId);

        async function snapshot() {
            const counts = {};

            for (const table of [
                'posts',
                'post_media',
                'hashtags',
                'post_hashtags'
            ]) {
                const [rows] = await pool.query(
                    `SELECT COUNT(*) AS total FROM ${table}`
                );

                counts[table] = Number(rows[0].total);
            }

            return {
                counts,
                files: fs.readdirSync(mediaDir).sort()
            };
        }

        async function runCase(
            name,
            pattern,
            failAt,
            operation
        ) {
            const before = await snapshot();

            failure = {
                pattern,
                failAt,
                hits: 0,
                filesAtError: []
            };

            try {
                await assert.rejects(
                    operation,
                    error => error.message.includes(ERROR_MARKER)
                );

                assert.equal(failure.hits, failAt);

                assert.ok(
                    failure.filesAtError.length >
                    before.files.length,
                    'No new file existed when failure occurred.'
                );

                const after = await snapshot();

                assert.deepEqual(
                    after,
                    before,
                    'Database or storage changed after rollback.'
                );

                console.log(`PASS: ${name}`);

            } finally {
                failure = null;
            }
        }

        // TEST 1: Fail after inserting the first image.
        await runCase(
            'Create Post media rollback',
            /INSERT\s+INTO\s+post_media/i,
            1,
            () => createPost(
                userId,
                {
                    content: 'Media rollback test',
                    hashtags: []
                },
                [image]
            )
        );

        // TEST 2: Fail after inserting the second image.
        await runCase(
            'Multiple images rollback',
            /INSERT\s+INTO\s+post_media/i,
            2,
            () => createPost(
                userId,
                {
                    content: 'Multiple images rollback',
                    hashtags: []
                },
                [image, image]
            )
        );

        // TEST 3: Fail after inserting hashtag relation.
        await runCase(
            'Hashtag transaction rollback',
            /INSERT\s+INTO\s+post_hashtags/i,
            1,
            () => createPost(
                userId,
                {
                    content: `#${testName}`,
                    hashtags: [testName]
                },
                [image]
            )
        );

        // TEST 4: Fail while adding an image
        // to an existing post.
        await runCase(
            'Add Post Media rollback',
            /INSERT\s+INTO\s+post_media/i,
            1,
            () => addPostMedia(
                userId,
                sessionVersion,
                fixtureId,
                image
            )
        );

        const [mediaRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM post_media
             WHERE post_id = ?`,
            [fixtureId]
        );

        assert.equal(Number(mediaRows[0].total), 1);

        console.log('PASS: Original media preserved');

        await pool.query('SELECT 1');

        console.log('PASS: Database connection remains usable');

    } catch (error) {
        primaryError = error;
        throw error;
    } finally {
        let cleanupError = null;
        try {
            if (databaseVerified) {
                if (!userId) {
                    const [ownedUsers] = await pool.execute(
                        `SELECT CAST(id AS CHAR) AS id
                         FROM users
                         WHERE username = ? AND email = ?`,
                        [testName, `${testName}@example.invalid`]
                    );
                    userId = ownedUsers[0]?.id;
                }

                if (userId) {
                    const [ownedPosts] = await pool.execute(
                        'SELECT CAST(id AS CHAR) AS id FROM posts WHERE user_id = ?',
                        [userId]
                    );
                    const postIds = ownedPosts.map(row => row.id);

                    if (postIds.length) {
                        const marks = postIds.map(() => '?').join(', ');
                        for (const table of ['comments', 'post_likes', 'post_media', 'post_hashtags']) {
                            await pool.execute(
                                `DELETE FROM ${table} WHERE post_id IN (${marks})`,
                                postIds
                            );
                        }
                        await pool.execute(
                            `DELETE FROM posts WHERE user_id = ? AND id IN (${marks})`,
                            [userId, ...postIds]
                        );
                    }

                    await pool.execute(
                        `DELETE FROM hashtags
                         WHERE name = ?
                           AND NOT EXISTS (
                               SELECT 1 FROM post_hashtags WHERE hashtag_id = hashtags.id
                           )`,
                        [testName]
                    );
                    await pool.execute('DELETE FROM profiles WHERE user_id = ?', [userId]);
                    await pool.execute(
                        'DELETE FROM users WHERE id = ? AND username = ? AND email = ?',
                        [userId, testName, `${testName}@example.invalid`]
                    );
                }
            }
        } catch (error) {
            cleanupError = error;
            console.error('Fixture cleanup failed:', error.message);
        }

        try {
            await pool.end();
        } catch (error) {
            cleanupError = cleanupError || error;
            console.error('Database pool shutdown failed:', error.message);
        }

        if (tempRoot) {
            try {
                fs.rmSync(tempRoot, { recursive: true, force: true });
            } catch (error) {
                cleanupError = cleanupError || error;
                console.error('Temporary test directory cleanup failed:', error.message);
            }
        }

        if (!cleanupError && databaseVerified) {
            console.log('PASS: Test fixtures cleaned');
        }
        if (cleanupError && !primaryError) {
            throw cleanupError;
        }
    }

    console.log('');
    console.log('ALL POST ROLLBACK TESTS PASSED');
}

main().catch(error => {
    console.error('ROLLBACK TEST FAILED:', error.message);
    process.exitCode = 1;
});
