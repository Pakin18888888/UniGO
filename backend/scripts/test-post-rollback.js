'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const ROOT = path.resolve(__dirname, '..');
const TEST_DB = 'unigo_mariadb_test';
const TEST_USER = 'unigo_media_test';
const ERROR_MARKER = 'UNIGO_TEST_FORCED_FAILURE';

async function main() {
    const password = process.env.UNIGO_TEST_DB_PASSWORD;
    const imagePath = process.env.UNIGO_TEST_IMAGE;

    if (!password || !imagePath) {
        throw new Error('Missing test configuration.');
    }

    const image = {
        buffer: fs.readFileSync(imagePath),
        mimetype: 'image/png'
    };

    const pool = mysql.createPool({
        host: '127.0.0.1',
        port: 3306,
        user: TEST_USER,
        password,
        database: TEST_DB,
        connectionLimit: 2,
        charset: 'utf8mb4'
    });

    let tempRoot;
    let userId;
    let fixtureId;
    let failure = null;
    let completed = false;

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
            `${TEST_USER}@127.0.0.1`
        );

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

        // Remove only the fixtures created by this test.
        await pool.execute(
            'DELETE FROM post_media WHERE post_id = ?',
            [fixtureId]
        );

        await pool.execute(
            'DELETE FROM posts WHERE id = ? AND user_id = ?',
            [fixtureId, userId]
        );

        await pool.execute(
            'DELETE FROM profiles WHERE user_id = ?',
            [userId]
        );

        await pool.execute(
            'DELETE FROM users WHERE id = ?',
            [userId]
        );

        completed = true;

        console.log('PASS: Test fixtures cleaned');
        console.log('');
        console.log('ALL POST ROLLBACK TESTS PASSED');

    } finally {
        await pool.end();

        if (completed && tempRoot) {
            fs.rmSync(tempRoot, {
                recursive: true,
                force: true
            });

        } else if (tempRoot) {
            console.error('Test evidence retained:', tempRoot);
        }
    }
}

main().catch(error => {
    console.error('ROLLBACK TEST FAILED:', error.message);
    process.exitCode = 1;
});