'use strict';

// Comment API integration tests. The PowerShell runner provides the
// test database password through a process-local environment variable.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const session = require('express-session');

const DB_NAME = 'unigo_mariadb_test';
const DB_USER = 'unigo_media_test';
const password = process.env.UNIGO_TEST_DB_PASSWORD;
if (!password) throw new Error('Test database password is required.');

const pool = mysql.createPool({
    host: '127.0.0.1',
    port: 3306,
    user: DB_USER,
    password,
    database: DB_NAME,
    connectionLimit: 8,
    charset: 'utf8mb4'
});

const databasePath = require.resolve('../src/config/database');
require.cache[databasePath] = {
    id: databasePath,
    filename: databasePath,
    loaded: true,
    exports: { pool }
};

const app = express();
app.use(express.json());
app.use(session({
    name: 'unigo.comments.test.sid',
    secret: crypto.randomBytes(48).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax' }
}));
app.post('/__test/session/:userId/:version', (req, res) => {
    req.session.userId = req.params.userId;
    req.session.sessionVersion = Number(req.params.version);
    req.session.save(error => error
        ? res.status(500).end()
        : res.status(204).end());
});
app.use('/api/v1/posts', require('../src/routes/post.routes'));
app.use('/api/v1/comments', require('../src/routes/comment.routes'));

const fixture = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const ids = { users: [], posts: [], comments: [] };
const users = {};
const tests = [];
let server;
let address;
let testsPassed = 0;
let cleaned = false;

function test(name, run) {
    tests.push({ name, run });
}

async function request(path, method = 'GET', cookie = '', options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(address + path, {
        method,
        headers,
        body: options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
        redirect: 'manual'
    });
    let body = null;
    try { body = await response.json(); } catch { /* empty body */ }
    return { status: response.status, body };
}

async function createSession(user) {
    const response = await fetch(
        `${address}/__test/session/${user.id}/${user.version}`,
        { method: 'POST' }
    );
    assert.equal(response.status, 204);
    return response.headers.get('set-cookie').split(';')[0];
}

async function addUser(label, active = 1) {
    const username = `c_${fixture}_${label}`;
    const [result] = await pool.execute(
        `INSERT INTO users (username, email, password_hash, role, is_active)
         VALUES (?, ?, ?, 'user', ?)`,
        [username, `${username}@example.invalid`, 'test-only-no-login', active]
    );
    const id = String(result.insertId);
    ids.users.push(id);
    const [rows] = await pool.execute(
        'SELECT session_version FROM users WHERE id = ?', [id]
    );
    const version = Number(rows[0].session_version);
    await pool.execute(
        'INSERT INTO profiles (user_id, first_name, last_name) VALUES (?, ?, ?)',
        [id, 'Comment', label]
    );
    return { id, version };
}

async function addPost(ownerId, status = 'visible', deletedAt = null) {
    const [result] = await pool.execute(
        `INSERT INTO posts (user_id, content, moderation_status, deleted_at)
         VALUES (?, ?, ?, ?)`,
        [ownerId, `Comment fixture ${fixture}`, status, deletedAt]
    );
    const id = String(result.insertId);
    ids.posts.push(id);
    return id;
}

async function addComment(postId, userId, content, options = {}) {
    const createdAt = options.createdAt || '2026-01-01 00:00:00';
    const [result] = await pool.execute(
        `INSERT INTO comments
            (post_id, user_id, content, moderation_status, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [postId, userId, content, options.status || 'visible', options.deletedAt || null, createdAt, createdAt]
    );
    const id = String(result.insertId);
    ids.comments.push(id);
    return id;
}

async function cleanupFixtures() {
    if (cleaned) return;
    for (const commentId of ids.comments) {
        await pool.execute('DELETE FROM comments WHERE id = ?', [commentId]);
    }
    for (const postId of ids.posts) {
        await pool.execute('DELETE FROM comments WHERE post_id = ?', [postId]);
        await pool.execute('DELETE FROM post_likes WHERE post_id = ?', [postId]);
        await pool.execute('DELETE FROM post_media WHERE post_id = ?', [postId]);
        await pool.execute('DELETE FROM post_hashtags WHERE post_id = ?', [postId]);
        await pool.execute('DELETE FROM posts WHERE id = ?', [postId]);
    }
    for (const userId of ids.users) {
        await pool.execute('DELETE FROM profiles WHERE user_id = ?', [userId]);
        await pool.execute('DELETE FROM users WHERE id = ?', [userId]);
    }
    cleaned = true;
}

async function visibleCount(postId) {
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM comments AS c
         INNER JOIN users AS u ON u.id = c.user_id
         WHERE c.post_id = ?
           AND c.deleted_at IS NULL
           AND c.moderation_status = 'visible'
           AND u.is_active = 1`,
        [postId]
    );
    return Number(rows[0].total);
}

test('List Comments returns public fields in contract shape', async () => {
    const r = await request(`/api/v1/posts/${users.postId}/comments`);
    assert.equal(r.status, 200);
    assert.equal(r.body.message, 'Comments retrieved successfully.');
    assert.equal(r.body.data.comments.length, 2);
    const comment = r.body.data.comments[0];
    assert.equal(typeof comment.id, 'string');
    assert.equal(comment.postId, users.postId);
    assert.deepEqual(Object.keys(comment.author), ['id', 'username', 'displayName', 'avatarUrl']);
    assert.ok(comment.createdAt.endsWith('Z'));
    assert.ok(comment.updatedAt.endsWith('Z'));
});

test('Create Comment returns 201 and session owner', async () => {
    const r = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: '  A new comment  ' }
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.message, 'Comment created successfully.');
    assert.equal(r.body.data.comment.content, 'A new comment');
    assert.equal(r.body.data.comment.author.id, users.actorA.id);
    assert.equal(typeof r.body.data.comment.id, 'string');
    users.createdComment = r.body.data.comment.id;
    ids.comments.push(users.createdComment);
});

test('Update own Comment returns 200 and preserves postId', async () => {
    const r = await request(`/api/v1/comments/${users.createdComment}`, 'PATCH', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'Updated text' }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.message, 'Comment updated successfully.');
    assert.equal(r.body.data.comment.content, 'Updated text');
    assert.equal(r.body.data.comment.postId, users.postId);
});

test('Other user cannot Update Comment', async () => {
    const r = await request(`/api/v1/comments/${users.createdComment}`, 'PATCH', users.cookieB, {
        headers: users.jsonHeaders,
        body: { content: 'Unauthorized edit' }
    });
    assert.equal(r.status, 403);
});

test('Other user cannot Delete Comment', async () => {
    const r = await request(`/api/v1/comments/${users.createdComment}`, 'DELETE', users.cookieB, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 403);
});

test('Empty and whitespace-only content return 422', async () => {
    for (const content of ['', '  \t\n ']) {
        const r = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
            headers: users.jsonHeaders,
            body: { content }
        });
        assert.equal(r.status, 422);
    }
});

test('Content over 2000 characters returns 422', async () => {
    const r = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'x'.repeat(2001) }
    });
    assert.equal(r.status, 422);
});

test('Invalid postId and commentId return 400', async () => {
    const post = await request('/api/v1/posts/not-an-id/comments', 'GET');
    const comment = await request('/api/v1/comments/not-an-id', 'DELETE', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(post.status, 400);
    assert.equal(comment.status, 400);
    const invalidLimit = await request(`/api/v1/posts/${users.postId}/comments?limit=51`);
    const invalidCursor = await request(`/api/v1/posts/${users.postId}/comments?cursor=not-a-cursor`);
    assert.equal(invalidLimit.status, 400);
    assert.equal(invalidCursor.status, 400);
});

test('Nonexistent post and comment return 404', async () => {
    const post = await request('/api/v1/posts/18446744073709551615/comments');
    const comment = await request('/api/v1/comments/18446744073709551615', 'PATCH', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'not found' }
    });
    const remove = await request('/api/v1/comments/18446744073709551615', 'DELETE', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(post.status, 404);
    assert.equal(comment.status, 404);
    assert.equal(remove.status, 404);
});

test('Hidden post is unavailable to List and Create', async () => {
    const list = await request(`/api/v1/posts/${users.hiddenPost}/comments`);
    const create = await request(`/api/v1/posts/${users.hiddenPost}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'not allowed' }
    });
    assert.equal(list.status, 404);
    assert.equal(create.status, 404);
});

test('Soft-deleted post is unavailable to List and Create', async () => {
    const list = await request(`/api/v1/posts/${users.deletedPost}/comments`);
    const create = await request(`/api/v1/posts/${users.deletedPost}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'not allowed' }
    });
    assert.equal(list.status, 404);
    assert.equal(create.status, 404);
});

test('Post with inactive author is unavailable', async () => {
    const list = await request(`/api/v1/posts/${users.inactiveOwnerPost}/comments`);
    const create = await request(`/api/v1/posts/${users.inactiveOwnerPost}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'not allowed' }
    });
    assert.equal(list.status, 404);
    assert.equal(create.status, 404);
});

test('Unauthenticated Create, Update and Delete return 401', async () => {
    const create = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', '', {
        headers: users.jsonHeaders,
        body: { content: 'guest write' }
    });
    const update = await request(`/api/v1/comments/${users.seedOne}`, 'PATCH', '', {
        headers: users.jsonHeaders,
        body: { content: 'guest edit' }
    });
    const remove = await request(`/api/v1/comments/${users.seedOne}`, 'DELETE', '', {
        headers: users.csrfHeaders
    });
    assert.deepEqual([create.status, update.status, remove.status], [401, 401, 401]);
});

test('Missing CSRF header returns 403 for mutations', async () => {
    const create = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: { 'Content-Type': 'application/json' },
        body: { content: 'no csrf' }
    });
    const update = await request(`/api/v1/comments/${users.seedOne}`, 'PATCH', users.cookieA, {
        headers: { 'Content-Type': 'application/json' },
        body: { content: 'no csrf' }
    });
    const remove = await request(`/api/v1/comments/${users.seedOne}`, 'DELETE', users.cookieA);
    assert.deepEqual([create.status, update.status, remove.status], [403, 403, 403]);
});

test('Invalid Origin returns 403', async () => {
    const origin = `https://${fixture}.invalid.example`;
    const r = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: { ...users.jsonHeaders, Origin: origin },
        body: { content: 'bad origin' }
    });
    assert.equal(r.status, 403);
});

test('Protected userId and role fields cannot change identity', async () => {
    const r = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'identity test', userId: users.actorB.id, role: 'admin' }
    });
    assert.equal(r.status, 400);
    const allowed = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'session identity test' }
    });
    assert.equal(allowed.status, 201);
    const id = allowed.body.data.comment.id;
    ids.comments.push(id);
    const [rows] = await pool.execute('SELECT CAST(user_id AS CHAR) AS userId FROM comments WHERE id = ?', [id]);
    assert.equal(rows[0].userId, users.actorA.id);
});

test('Comment pagination is stable and ordered ASC', async () => {
    const first = await request(`/api/v1/posts/${users.postId}/comments?limit=2`);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.comments.length, 2);
    assert.equal(first.body.data.hasMore, true);
    assert.ok(first.body.data.nextCursor);
    const actual = [...first.body.data.comments];
    let cursor = first.body.data.nextCursor;
    let hasMore = first.body.data.hasMore;
    while (hasMore) {
        const page = await request(`/api/v1/posts/${users.postId}/comments?limit=2&cursor=${encodeURIComponent(cursor)}`);
        assert.equal(page.status, 200);
        actual.push(...page.body.data.comments);
        cursor = page.body.data.nextCursor;
        hasMore = page.body.data.hasMore;
        if (hasMore) assert.ok(cursor);
    }
    const [expected] = await pool.execute(
        `SELECT CAST(c.id AS CHAR) AS id
         FROM comments AS c
         INNER JOIN users AS u ON u.id = c.user_id
         WHERE c.post_id = ? AND c.moderation_status = 'visible'
           AND c.deleted_at IS NULL AND u.is_active = 1
         ORDER BY c.created_at ASC, c.id ASC`,
        [users.postId]
    );
    assert.deepEqual(actual.map(comment => comment.id), expected.map(row => row.id));
});

test('Feed and Post Details commentCount match visible stored comments', async () => {
    const expected = await visibleCount(users.postId);
    const feed = await request('/api/v1/posts?limit=50');
    const item = feed.body.data.posts.find(post => post.id === users.postId);
    assert.ok(item);
    assert.equal(item.commentCount, expected);
    const details = await request(`/api/v1/posts/${users.postId}`);
    assert.equal(details.body.data.post.commentCount, expected);
});

test('Guest sees only visible comments from active authors', async () => {
    const r = await request(`/api/v1/posts/${users.postId}/comments`, 'GET');
    assert.equal(r.status, 200);
    const returnedIds = r.body.data.comments.map(comment => comment.id);
    assert.ok(returnedIds.includes(users.seedOne));
    assert.ok(returnedIds.includes(users.seedTwo));
    assert.ok(!returnedIds.includes(users.seedHidden));
    assert.ok(!returnedIds.includes(users.seedDeleted));
    assert.ok(!returnedIds.includes(users.seedInactiveAuthor));
});

test('Update on hidden, deleted or inactive-author parent returns 409', async () => {
    for (const commentId of [users.hiddenParentComment, users.deletedParentComment, users.inactiveParentComment]) {
        const r = await request(`/api/v1/comments/${commentId}`, 'PATCH', users.cookieA, {
            headers: users.jsonHeaders,
            body: { content: 'cannot update' }
        });
        assert.equal(r.status, 409);
    }
});

test('Delete Comment soft-deletes and is repeatable for owner', async () => {
    const first = await request(`/api/v1/comments/${users.createdComment}`, 'DELETE', users.cookieA, {
        headers: users.csrfHeaders
    });
    const second = await request(`/api/v1/comments/${users.createdComment}`, 'DELETE', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(first.status, 200);
    assert.deepEqual(first.body, { success: true, message: 'Comment deleted successfully.', data: null });
    const updateDeleted = await request(`/api/v1/comments/${users.createdComment}`, 'PATCH', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'cannot update deleted comment' }
    });
    assert.equal(updateDeleted.status, 404);
    assert.equal(second.status, 200);
    const [rows] = await pool.execute('SELECT deleted_at FROM comments WHERE id = ?', [users.createdComment]);
    assert.ok(rows[0].deleted_at);
});

test('Session version revocation returns 401', async () => {
    await pool.execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [users.actorA.id]);
    const r = await request(`/api/v1/posts/${users.postId}/comments`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { content: 'revoked session' }
    });
    await pool.execute('UPDATE users SET session_version = ? WHERE id = ?', [users.actorA.version, users.actorA.id]);
    assert.equal(r.status, 401);
});

test('Fixture cleanup removes only records created by this runner', async () => {
    await cleanupFixtures();
    for (const commentId of ids.comments) {
        const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM comments WHERE id = ?', [commentId]);
        assert.equal(Number(rows[0].total), 0);
    }
    for (const postId of ids.posts) {
        const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM posts WHERE id = ?', [postId]);
        assert.equal(Number(rows[0].total), 0);
    }
    for (const userId of ids.users) {
        const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM users WHERE id = ?', [userId]);
        assert.equal(Number(rows[0].total), 0);
    }
});

async function setup() {
    const [identity] = await pool.query(
        'SELECT DATABASE() AS db, CURRENT_USER() AS account'
    );
    assert.equal(identity[0].db, DB_NAME, 'Refusing to run outside the test database.');
    assert.equal(identity[0].account, `${DB_USER}@127.0.0.1`);

    users.actorA = await addUser('actor_a');
    users.actorB = await addUser('actor_b');
    users.author = await addUser('post_author');
    users.inactiveAuthor = await addUser('inactive_author', 0);
    users.postId = await addPost(users.author.id);
    users.hiddenPost = await addPost(users.author.id, 'hidden');
    users.deletedPost = await addPost(users.author.id, 'visible', new Date());
    users.inactiveOwnerPost = await addPost(users.inactiveAuthor.id);
    users.hiddenParent = await addPost(users.author.id, 'hidden');

    users.seedOne = await addComment(users.postId, users.actorA.id, 'older visible', {
        createdAt: '2026-01-01 00:00:00'
    });
    users.seedTwo = await addComment(users.postId, users.actorB.id, 'newer visible', {
        createdAt: '2026-01-02 00:00:00'
    });
    users.seedHidden = await addComment(users.postId, users.actorA.id, 'hidden comment', {
        status: 'hidden', createdAt: '2026-01-03 00:00:00'
    });
    users.seedDeleted = await addComment(users.postId, users.actorA.id, 'deleted comment', {
        deletedAt: new Date(), createdAt: '2026-01-04 00:00:00'
    });
    users.seedInactiveAuthor = await addComment(users.postId, users.inactiveAuthor.id, 'inactive author', {
        createdAt: '2026-01-05 00:00:00'
    });
    users.hiddenParentComment = await addComment(users.hiddenParent, users.actorA.id, 'hidden parent comment');
    users.deletedParentComment = await addComment(users.deletedPost, users.actorA.id, 'deleted parent comment');
    users.inactiveParentComment = await addComment(users.inactiveOwnerPost, users.actorA.id, 'inactive author parent comment');

    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    address = `http://127.0.0.1:${server.address().port}`;
    users.cookieA = await createSession(users.actorA);
    users.cookieB = await createSession(users.actorB);
    users.jsonHeaders = { 'Content-Type': 'application/json', 'X-UniGO-CSRF': '1' };
    users.csrfHeaders = { 'X-UniGO-CSRF': '1' };
}

async function main() {
    try {
        await setup();
        for (const [index, item] of tests.entries()) {
            await item.run();
            testsPassed++;
            console.log(`PASS ${testsPassed}/${tests.length}: ${item.name}`);
        }
        console.log(`ALL ${testsPassed} COMMENT TESTS PASSED`);
    } catch (error) {
        console.error(`COMMENT TESTS STOPPED after ${testsPassed}/${tests.length}:`, error.message);
        process.exitCode = 1;
    } finally {
        try {
            await cleanupFixtures();
        } catch (error) {
            console.error('Fixture cleanup failed; inspect only this run’s test fixtures:', error.code || error.message);
            process.exitCode = 1;
        }
        if (server) await new Promise(resolve => server.close(resolve));
        await pool.end();
    }
}

main();
