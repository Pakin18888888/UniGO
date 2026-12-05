'use strict';

// Targeted integration test for post likes. Run through
// test-post-likes.ps1 so the test database password is never stored.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const session = require('express-session');

const DB_NAME = 'unigo_mariadb_test';
const password = process.env.UNIGO_TEST_DB_PASSWORD;
if (!password) throw new Error('Test database password is required.');

const pool = mysql.createPool({
    host: '127.0.0.1', port: 3306, user: 'unigo_media_test', password,
    database: DB_NAME, connectionLimit: 8, charset: 'utf8mb4'
});

const databasePath = require.resolve('../src/config/database');
require.cache[databasePath] = {
    id: databasePath, filename: databasePath, loaded: true,
    exports: { pool }
};

const app = express();
const sessionSecret = crypto.randomBytes(48).toString('hex');
app.use(express.json());
app.use(session({
    name: 'unigo.test.sid', secret: sessionSecret, resave: false,
    saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax' }
}));
app.post('/__test/session/:userId/:version', (req, res) => {
    req.session.userId = req.params.userId;
    req.session.sessionVersion = Number(req.params.version);
    req.session.save(error => error
        ? res.status(500).end()
        : res.status(204).end());
});
app.use('/api/v1/posts', require('../src/routes/post.routes'));

let server;
let address;
const fixture = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const ids = { users: [], posts: [] };
const versions = [];
let passed = 0;

async function check(name, fn) {
    await fn();
    passed++;
    console.log(`PASS ${passed}: ${name}`);
}

async function request(path, method = 'GET', cookie = '', options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(address + path, {
        method, headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        redirect: 'manual'
    });
    let body = null;
    try { body = await response.json(); } catch { /* empty response */ }
    return { status: response.status, body };
}

async function makeSession(user) {
    const response = await fetch(
        `${address}/__test/session/${user.id}/${user.version}`,
        { method: 'POST' }
    );
    assert.equal(response.status, 204);
    return response.headers.get('set-cookie').split(';')[0];
}

async function main() {
    const [identity] = await pool.query(
        'SELECT DATABASE() AS db, CURRENT_USER() AS account'
    );
    assert.equal(identity[0].db, DB_NAME, 'Refusing to run outside test database.');
    assert.equal(identity[0].account, 'unigo_media_test@127.0.0.1');

    const username = `like_${fixture}`;
    for (const [suffix, active] of [['a', 1], ['b', 1], ['author', 1], ['inactive', 0]]) {
        const [result] = await pool.execute(
            `INSERT INTO users (username, email, password_hash, role, is_active)
             VALUES (?, ?, ?, 'user', ?)`,
            [`${username}_${suffix}`, `${username}_${suffix}@example.invalid`, 'test-only-no-login', active]
        );
        const userId = String(result.insertId);
        ids.users.push(userId);
        const [userRows] = await pool.execute(
            'SELECT session_version FROM users WHERE id = ?', [userId]
        );
        const version = Number(userRows[0].session_version);
        versions.push(version);
        await pool.execute(
            'INSERT INTO profiles (user_id, first_name, last_name) VALUES (?, ?, ?)',
            [userId, 'Like', suffix]
        );
    }

    const [actorA, actorB, author, inactiveAuthor] = ids.users;
    const [versionA, versionB] = versions;
    async function makePost(owner, status = 'visible', deletedAt = null) {
        const [result] = await pool.execute(
            `INSERT INTO posts (user_id, content, moderation_status, deleted_at)
             VALUES (?, ?, ?, ?)`,
            [owner, `Like fixture ${fixture}`, status, deletedAt]
        );
        const postId = String(result.insertId);
        ids.posts.push(postId);
        return postId;
    }
    const visiblePost = await makePost(author);
    const hiddenPost = await makePost(author, 'hidden');
    const deletedPost = await makePost(author, 'visible', new Date());
    const inactiveOwnerPost = await makePost(inactiveAuthor);
    const appServer = await new Promise(resolve => {
        server = app.listen(0, '127.0.0.1', () => resolve(server));
    });
    address = `http://127.0.0.1:${appServer.address().port}`;
    const cookieA = await makeSession({ id: actorA, version: versionA });
    const cookieB = await makeSession({ id: actorB, version: versionB });
    const likePath = id => `/api/v1/posts/${id}/like`;
    const secureHeaders = { 'X-UniGO-CSRF': '1', 'Content-Type': 'application/json' };

    await check('Like succeeds with contract response', async () => {
        const r = await request(likePath(visiblePost), 'PUT', cookieA, { headers: secureHeaders });
        assert.equal(r.status, 200);
        assert.deepEqual(r.body, { success: true, message: 'Post liked successfully.', data: { postId: visiblePost, isLikedByMe: true, likeCount: 1 } });
    });
    await check('Repeated Like is idempotent', async () => {
        const r = await request(likePath(visiblePost), 'PUT', cookieA, { headers: secureHeaders });
        assert.equal(r.status, 200); assert.equal(r.body.data.likeCount, 1);
    });
    await check('Unlike succeeds', async () => {
        const r = await request(likePath(visiblePost), 'DELETE', cookieA, { headers: secureHeaders });
        assert.equal(r.status, 200); assert.equal(r.body.data.isLikedByMe, false); assert.equal(r.body.data.likeCount, 0);
    });
    await check('Repeated Unlike is idempotent', async () => {
        const r = await request(likePath(visiblePost), 'DELETE', cookieA, { headers: secureHeaders });
        assert.equal(r.status, 200); assert.equal(r.body.data.likeCount, 0);
    });
    await check('Two users can Like one post', async () => {
        await Promise.all([actorA, actorB].map((_, i) => request(likePath(visiblePost), 'PUT', i ? cookieB : cookieA, { headers: secureHeaders })));
        const [rows] = await pool.execute('SELECT COUNT(*) AS n FROM post_likes WHERE post_id = ?', [visiblePost]);
        assert.equal(Number(rows[0].n), 2);
    });
    await check('Concurrent Likes by one user create one row', async () => {
        await pool.execute('DELETE FROM post_likes WHERE post_id = ?', [visiblePost]);
        const results = await Promise.all(Array.from({ length: 12 }, () => request(likePath(visiblePost), 'PUT', cookieA, { headers: secureHeaders })));
        assert.ok(results.every(r => r.status === 200));
        const [rows] = await pool.execute('SELECT COUNT(*) AS n FROM post_likes WHERE post_id = ? AND user_id = ?', [visiblePost, actorA]);
        assert.equal(Number(rows[0].n), 1);
    });
    await check('Invalid post ID returns 400', async () => {
        const r = await request(likePath('18446744073709551616'), 'PUT', cookieA, { headers: secureHeaders }); assert.equal(r.status, 400);
    });
    await check('Nonexistent post returns 404', async () => {
        const r = await request(likePath('18446744073709551615'), 'PUT', cookieA, { headers: secureHeaders }); assert.equal(r.status, 404);
    });
    await check('Hidden post returns 404', async () => {
        const r = await request(likePath(hiddenPost), 'PUT', cookieA, { headers: secureHeaders }); assert.equal(r.status, 404);
    });
    await check('Soft-deleted post returns 404', async () => {
        const r = await request(likePath(deletedPost), 'PUT', cookieA, { headers: secureHeaders }); assert.equal(r.status, 404);
    });
    await check('Inactive author post returns 404', async () => {
        const r = await request(likePath(inactiveOwnerPost), 'PUT', cookieA, { headers: secureHeaders }); assert.equal(r.status, 404);
    });
    await check('Unauthenticated request returns 401', async () => {
        const r = await request(likePath(visiblePost), 'PUT', '', { headers: secureHeaders }); assert.equal(r.status, 401);
    });
    await check('Missing CSRF header returns 403', async () => {
        const r = await request(likePath(visiblePost), 'PUT', cookieA); assert.equal(r.status, 403);
    });
    await check('Invalid Origin returns 403', async () => {
        const r = await request(likePath(visiblePost), 'PUT', cookieA, { headers: { ...secureHeaders, Origin: 'https://invalid.example' } }); assert.equal(r.status, 403);
    });
    await check('Client userId and role do not override session identity', async () => {
        await pool.execute('DELETE FROM post_likes WHERE post_id = ?', [visiblePost]);
        const r = await request(likePath(visiblePost), 'PUT', cookieA, { headers: secureHeaders, body: { userId: actorB, role: 'admin' } });
        assert.equal(r.status, 200);
        const [rows] = await pool.execute('SELECT CAST(user_id AS CHAR) AS id FROM post_likes WHERE post_id = ?', [visiblePost]);
        assert.deepEqual(rows.map(row => row.id), [actorA]);
    });
    await check('Feed likeCount matches stored rows for guest', async () => {
        const r = await request('/api/v1/posts?limit=50'); assert.equal(r.status, 200);
        const post = r.body.data.posts.find(item => item.id === visiblePost); assert.ok(post);
        assert.equal(post.likeCount, 1); assert.equal(post.isLikedByMe, null);
    });
    await check('Post Details likeCount and guest state match rows', async () => {
        const r = await request(`/api/v1/posts/${visiblePost}`); assert.equal(r.status, 200);
        assert.equal(r.body.data.post.likeCount, 1); assert.equal(r.body.data.post.isLikedByMe, null);
    });
    await check('Feed and Details show per-user like state', async () => {
        await request(likePath(visiblePost), 'PUT', cookieB, { headers: secureHeaders });
        const feed = await request('/api/v1/posts?limit=50', 'GET', cookieB);
        const item = feed.body.data.posts.find(post => post.id === visiblePost);
        assert.equal(item.isLikedByMe, true); assert.equal(item.likeCount, 2);
        const detail = await request(`/api/v1/posts/${visiblePost}`, 'GET', cookieA);
        assert.equal(detail.body.data.post.isLikedByMe, true); assert.equal(detail.body.data.post.likeCount, 2);
        const notLiked = await request(`/api/v1/posts/${visiblePost}`, 'GET', await makeSession({ id: author, version: Number((await pool.query('SELECT session_version FROM users WHERE id=?', [author]))[0][0].session_version) }));
        assert.equal(notLiked.body.data.post.isLikedByMe, false);
    });
    await check('Composite primary key and database consistency hold', async () => {
        const [indexes] = await pool.execute(`SELECT COUNT(*) AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME='post_likes' AND INDEX_NAME='PRIMARY'`, [DB_NAME]);
        assert.equal(Number(indexes[0].n), 2);
        const [rows] = await pool.execute('SELECT COUNT(*) AS n FROM post_likes WHERE post_id=?', [visiblePost]);
        const detail = await request(`/api/v1/posts/${visiblePost}`);
        assert.equal(Number(rows[0].n), detail.body.data.post.likeCount);
    });
    await check('Session version changes revoke the session', async () => {
        await pool.execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [actorA]);
        const r = await request(likePath(visiblePost), 'PUT', cookieA, { headers: secureHeaders }); assert.equal(r.status, 401);
        await pool.execute('UPDATE users SET session_version = ? WHERE id = ?', [versionA, actorA]);
    });
    await check('Posts and Post Media tables remain queryable', async () => {
        const [rows] = await pool.execute(`SELECT (SELECT COUNT(*) FROM posts WHERE id=?) AS postRows, (SELECT COUNT(*) FROM post_media WHERE post_id=?) AS mediaRows`, [visiblePost, visiblePost]);
        assert.equal(Number(rows[0].postRows), 1); assert.equal(Number(rows[0].mediaRows), 0);
    });

    assert.equal(passed, 21);
    console.log('ALL 21 LIKE TESTS PASSED');
}

main().catch(error => {
    console.error('LIKE TEST FAILED:', error.message);
    process.exitCode = 1;
}).finally(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    try {
        if (ids.posts.length) {
            const placeholders = ids.posts.map(() => '?').join(',');
            await pool.execute(`DELETE FROM post_likes WHERE post_id IN (${placeholders})`, ids.posts);
            await pool.execute(`DELETE FROM post_media WHERE post_id IN (${placeholders})`, ids.posts);
            await pool.execute(`DELETE FROM post_hashtags WHERE post_id IN (${placeholders})`, ids.posts);
            await pool.execute(`DELETE FROM posts WHERE id IN (${placeholders})`, ids.posts);
        }
        for (const userId of ids.users) {
            await pool.execute('DELETE FROM profiles WHERE user_id = ?', [userId]);
            await pool.execute('DELETE FROM users WHERE id = ?', [userId]);
        }
    } catch (error) {
        console.error('Fixture cleanup failed; inspect test database:', error.code || error.message);
        process.exitCode = 1;
    }
    await pool.end();
});
