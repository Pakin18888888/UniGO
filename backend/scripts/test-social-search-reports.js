'use strict';

// Targeted integration tests for hashtag search and post reporting.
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
    host: '127.0.0.1', port: 3306, user: DB_USER, password,
    database: DB_NAME, connectionLimit: 8, charset: 'utf8mb4'
});

const databasePath = require.resolve('../src/config/database');
require.cache[databasePath] = {
    id: databasePath,
    filename: databasePath,
    loaded: true,
    exports: { pool }
};

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(session({
    name: 'unigo.search-reports.test.sid',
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
app.use('/api/v1/hashtags', require('../src/routes/hashtag.routes'));

const fixture = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const fixtures = { users: [], posts: [], hashtagNames: [] };
const users = {};
const tests = [];
let server;
let baseUrl;
let passed = 0;
let fixturesCleaned = false;

function test(name, run) {
    tests.push({ name, run });
}

async function insertAndReadId(sql, params) {
    const connection = await pool.getConnection();
    try {
        await connection.execute(sql, params);
        const [rows] = await connection.query(
            'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'
        );
        return rows[0].id;
    } finally {
        connection.release();
    }
}

async function request(path, method = 'GET', cookie = '', options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(baseUrl + path, {
        method,
        headers,
        body: options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
        redirect: 'manual'
    });
    let body = null;
    try { body = await response.json(); } catch { /* empty response */ }
    return { status: response.status, body };
}

async function requestForm(path, cookie, form) {
    const response = await fetch(baseUrl + path, {
        method: 'POST',
        headers: { Cookie: cookie, 'X-UniGO-CSRF': '1' },
        body: form,
        redirect: 'manual'
    });
    let body = null;
    try { body = await response.json(); } catch { /* empty response */ }
    return { status: response.status, body };
}

async function createSession(user) {
    const response = await fetch(
        `${baseUrl}/__test/session/${user.id}/${user.version}`,
        { method: 'POST' }
    );
    assert.equal(response.status, 204);
    return response.headers.get('set-cookie').split(';')[0];
}

async function addUser(label, active = 1) {
    const username = `sr_${fixture}_${label}`;
    const id = await insertAndReadId(
        `INSERT INTO users (username, email, password_hash, role, is_active)
         VALUES (?, ?, ?, 'user', ?)`,
        [username, `${username}@example.invalid`, 'test-only-no-login', active]
    );
    fixtures.users.push(id);
    const [rows] = await pool.execute(
        'SELECT session_version FROM users WHERE id = ?', [id]
    );
    const version = Number(rows[0].session_version);
    await pool.execute(
        `INSERT INTO profiles (user_id, first_name, last_name, display_name)
         VALUES (?, 'Search', ?, ?)`,
        [id, label, `Public ${label}`]
    );
    return { id, version };
}

async function addPost(ownerId, label, state = 'visible', deletedAt = null) {
    const id = await insertAndReadId(
        `INSERT INTO posts (user_id, content, moderation_status, deleted_at)
         VALUES (?, ?, ?, ?)`,
        [ownerId, `Search fixture ${fixture} ${label}`, state, deletedAt]
    );
    fixtures.posts.push(id);
    return id;
}

async function addHashtag(name, postIds = []) {
    await pool.execute('INSERT INTO hashtags (name) VALUES (?)', [name]);
    fixtures.hashtagNames.push(name);
    for (const postId of postIds) {
        await pool.execute(
            `INSERT INTO post_hashtags (post_id, hashtag_id)
             SELECT ?, id FROM hashtags WHERE name = ?`,
            [postId, name]
        );
    }
}

async function cleanupFixtures() {
    if (fixturesCleaned) return;
    if (fixtures.posts.length) {
        const marks = fixtures.posts.map(() => '?').join(',');
        await pool.execute(
            `DELETE FROM post_reports
             WHERE post_id IN (${marks})${fixtures.users.length
                ? ` OR reporter_id IN (${fixtures.users.map(() => '?').join(',')})`
                : ''}`,
            [...fixtures.posts, ...fixtures.users]
        );
        await pool.execute(`DELETE FROM comments WHERE post_id IN (${marks})`, fixtures.posts);
        await pool.execute(`DELETE FROM post_likes WHERE post_id IN (${marks})`, fixtures.posts);
        await pool.execute(`DELETE FROM post_media WHERE post_id IN (${marks})`, fixtures.posts);
        await pool.execute(`DELETE FROM post_hashtags WHERE post_id IN (${marks})`, fixtures.posts);
        await pool.execute(`DELETE FROM posts WHERE id IN (${marks})`, fixtures.posts);
    }
    for (const name of new Set(fixtures.hashtagNames)) {
        await pool.execute(
            `DELETE FROM hashtags
             WHERE name = ?
               AND NOT EXISTS (
                   SELECT 1 FROM post_hashtags AS ph
                   WHERE ph.hashtag_id = hashtags.id
               )`,
            [name]
        );
    }
    if (fixtures.users.length) {
        const marks = fixtures.users.map(() => '?').join(',');
        await pool.execute(
            `DELETE FROM follows
             WHERE follower_id IN (${marks}) OR following_id IN (${marks})`,
            [...fixtures.users, ...fixtures.users]
        );
        await pool.execute(`DELETE FROM profiles WHERE user_id IN (${marks})`, fixtures.users);
        await pool.execute(`DELETE FROM users WHERE id IN (${marks})`, fixtures.users);
    }
    fixturesCleaned = true;
}

test('Search Hashtags supports English prefix and case normalization', async () => {
    const r = await request(`/api/v1/hashtags?query=${encodeURIComponent(`#SeArCh${fixture}`)}&limit=20`);
    assert.equal(r.status, 200);
    const tags = r.body.data.hashtags;
    assert.ok(tags.some(tag => tag.name === users.tagEnglish));
    assert.ok(tags.some(tag => tag.name === users.tagEnglishTwo));
    assert.deepEqual(Object.keys(tags[0]).sort(), ['id', 'name', 'postCount']);
    assert.equal(typeof tags[0].id, 'string');
});

test('Search Hashtags supports Thai Unicode', async () => {
    const prefix = `ค้นหา${fixture.slice(0, 4)}`;
    const r = await request(`/api/v1/hashtags?query=${encodeURIComponent(`#${prefix}`)}`);
    assert.equal(r.status, 200);
    assert.ok(r.body.data.hashtags.some(tag => tag.name === users.tagThai));
    const decomposed = await request(`/api/v1/hashtags?query=${encodeURIComponent(`#${prefix.normalize('NFD')}`)}`);
    assert.equal(decomposed.status, 200);
    assert.ok(decomposed.body.data.hashtags.some(tag => tag.name === users.tagThai));
});

test('No-match search returns an empty list', async () => {
    const r = await request(`/api/v1/hashtags?query=absent${fixture}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.hashtags, []);
});

test('Empty, invalid and overlong search terms return contract errors', async () => {
    const missing = await request('/api/v1/hashtags');
    const empty = await request('/api/v1/hashtags?query=%20%20');
    const wildcard = await request('/api/v1/hashtags?query=%25');
    const injection = await request(`/api/v1/hashtags?query=${encodeURIComponent("x' OR 1=1 --")}`);
    const tooLong = await request(`/api/v1/hashtags?query=${'a'.repeat(51)}`);
    assert.equal(missing.status, 400);
    assert.deepEqual([empty.status, wildcard.status, injection.status, tooLong.status], [422, 422, 422, 422]);
});

test('Underscore is treated literally in LIKE prefix search', async () => {
    const r = await request(`/api/v1/hashtags?query=under_${fixture.slice(0, 4)}`);
    assert.equal(r.status, 200);
    const names = r.body.data.hashtags.map(tag => tag.name);
    assert.ok(names.includes(users.tagUnderscore));
    assert.ok(!names.includes(users.tagUnderscoreDecoy));
});

test('Hashtag search limit and ordering are bounded', async () => {
    const r = await request(`/api/v1/hashtags?query=search${fixture}&limit=1`);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.hashtags.length, 1);
    assert.equal(r.body.data.hashtags[0].name, users.tagEnglish);
    const invalid = await request(`/api/v1/hashtags?query=search${fixture}&limit=21`);
    assert.equal(invalid.status, 400);
});

test('Hashtag details normalize case and return public fields', async () => {
    const r = await request(`/api/v1/hashtags/${users.tagEnglish.toUpperCase()}`);
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.body.data.hashtag).sort(), ['id', 'name', 'postCount']);
    assert.equal(r.body.data.hashtag.name, users.tagEnglish);
    assert.equal(r.body.data.hashtag.postCount, 1);
    const thai = await request(`/api/v1/hashtags/${encodeURIComponent(users.tagThai.normalize('NFD'))}`);
    assert.equal(thai.status, 200);
    assert.equal(thai.body.data.hashtag.name, users.tagThai);
    assert.equal(thai.body.data.hashtag.postCount, 1);
});

test('Invalid or nonexistent hashtag details return 400 or 404', async () => {
    const invalid = await request(`/api/v1/hashtags/${encodeURIComponent('bad%tag')}`);
    const missing = await request(`/api/v1/hashtags/missing${fixture}`);
    assert.equal(invalid.status, 400);
    assert.equal(missing.status, 404);
});

test('Hashtag postCount excludes hidden, deleted and inactive-owner posts', async () => {
    const search = await request(`/api/v1/hashtags?query=${users.tagShared}`);
    const result = search.body.data.hashtags.find(tag => tag.name === users.tagShared);
    assert.ok(result);
    assert.equal(result.postCount, 2);
    const detail = await request(`/api/v1/hashtags/${users.tagShared}`);
    assert.equal(detail.body.data.hashtag.postCount, 2);
});

test('Hashtag search is public and consistent for guest and authenticated visitor', async () => {
    const guest = await request(`/api/v1/hashtags?query=${users.tagEnglish}`);
    const signedIn = await request(`/api/v1/hashtags?query=${users.tagEnglish}`, 'GET', users.cookieA);
    assert.equal(guest.status, 200);
    assert.deepEqual(signedIn.body, guest.body);
});

test('Existing hashtag Feed filter excludes unavailable posts and paginates', async () => {
    const [expectedRows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS id
         FROM posts AS p
         INNER JOIN users AS author ON author.id = p.user_id
         INNER JOIN post_hashtags AS ph ON ph.post_id = p.id
         INNER JOIN hashtags AS h ON h.id = ph.hashtag_id
         WHERE h.name = ? AND p.moderation_status = 'visible'
           AND p.deleted_at IS NULL AND author.is_active = 1
         ORDER BY p.created_at DESC, p.id DESC`,
        [users.tagShared]
    );
    const expected = expectedRows.map(row => row.id);
    const actual = [];
    let cursor;
    let hasMore = true;
    while (hasMore) {
        const suffix = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
        const r = await request(
            `/api/v1/posts?hashtag=${users.tagShared}&limit=1${suffix}`,
            'GET',
            users.cookieA
        );
        assert.equal(r.status, 200);
        actual.push(...r.body.data.posts);
        cursor = r.body.data.nextCursor;
        hasMore = r.body.data.hasMore;
    }
    assert.deepEqual(actual.map(post => post.id), expected);
    assert.equal(actual.find(post => post.id === users.publicEnglishPost).isLikedByMe, true);
    assert.equal(actual.find(post => post.id === users.publicThaiPost).isLikedByMe, false);
    assert.ok(actual.every(post => typeof post.commentCount === 'number'));
    const guest = await request(`/api/v1/posts?hashtag=${users.tagShared}&limit=20`);
    assert.deepEqual(guest.body.data.posts.map(post => post.id), expected);
    assert.ok(guest.body.data.posts.every(post => post.isLikedByMe === null));
    const thaiFeed = await request(
        `/api/v1/posts?hashtag=${encodeURIComponent(users.tagThai.normalize('NFD'))}&limit=20`
    );
    assert.equal(thaiFeed.status, 200);
    assert.deepEqual(thaiFeed.body.data.posts.map(post => post.id), [users.publicThaiPost]);
});

test('Post creation preserves hashtag normalization and duplicate prevention', async () => {
    const form = new FormData();
    const mixed = `Normtag${fixture}`;
    users.normalizedTag = `normtag${fixture}`;
    const [existingTags] = await pool.execute(
        'SELECT id FROM hashtags WHERE name = ?',
        [users.normalizedTag]
    );
    assert.equal(existingTags.length, 0, 'Random hashtag fixture already exists.');
    fixtures.hashtagNames.push(users.normalizedTag);
    form.append('content', `Repeated #${mixed} #${mixed.toLowerCase()} #${mixed.toUpperCase()}`);
    const r = await requestForm('/api/v1/posts', users.cookieA, form);
    assert.equal(r.status, 201);
    users.normalizedPostId = r.body.data.post.id;
    fixtures.posts.push(users.normalizedPostId);
    assert.deepEqual(r.body.data.post.hashtags, [users.normalizedTag]);
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM post_hashtags AS ph
         INNER JOIN hashtags AS h ON h.id = ph.hashtag_id
         WHERE ph.post_id = ? AND h.name = ?`,
        [users.normalizedPostId, users.normalizedTag]
    );
    assert.equal(Number(rows[0].total), 1);
});

test('Post creation extracts and normalizes Thai hashtags', async () => {
    const thaiTag = `ค้นหา${fixture}สร้าง`;
    const [existing] = await pool.execute(
        'SELECT id FROM hashtags WHERE name = ?', [thaiTag]
    );
    assert.equal(existing.length, 0, 'Random Thai hashtag fixture already exists.');
    fixtures.hashtagNames.push(thaiTag);
    const form = new FormData();
    form.append(
        'content',
        `Thai #${thaiTag} #${thaiTag.normalize('NFD')}`
    );
    const r = await requestForm('/api/v1/posts', users.cookieA, form);
    assert.equal(r.status, 201);
    fixtures.posts.push(r.body.data.post.id);
    assert.equal(r.body.data.post.hashtags.filter(name => name === thaiTag).length, 1);
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM post_hashtags AS ph
         INNER JOIN hashtags AS h ON h.id = ph.hashtag_id
         WHERE ph.post_id = ? AND h.name = ?`,
        [r.body.data.post.id, thaiTag]
    );
    assert.equal(Number(rows[0].total), 1);
});

test('Report Post succeeds with pending-only public response', async () => {
    const r = await request(`/api/v1/posts/${users.publicEnglishPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { reason: 'spam', description: 'Repeated promotional content.' }
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.message, 'Post report submitted successfully.');
    assert.deepEqual(r.body.data.report.reason, 'spam');
    assert.equal(r.body.data.report.status, 'pending');
    assert.equal(r.body.data.report.postId, users.publicEnglishPost);
    assert.equal(typeof r.body.data.report.id, 'string');
    assert.ok(r.body.data.report.createdAt.endsWith('Z'));
    assert.ok(!Object.hasOwn(r.body.data.report, 'reporterId'));
    assert.ok(!Object.hasOwn(r.body.data.report, 'admin_note'));
});

test('Invalid reason, description type and length return 422', async () => {
    const invalidReason = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: "spam' OR 1=1 --" }
    });
    const invalidType = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'other', description: 5 }
    });
    const tooLong = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'other', description: 'x'.repeat(1001) }
    });
    assert.deepEqual([invalidReason.status, invalidType.status, tooLong.status], [422, 422, 422]);
});

test('Invalid and nonexistent report post IDs return 400 and 404', async () => {
    const invalid = await request('/api/v1/posts/not-an-id/reports', 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'spam' }
    });
    const missing = await request('/api/v1/posts/18446744073709551615/reports', 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'spam' }
    });
    assert.deepEqual([invalid.status, missing.status], [400, 404]);
});

test('Hidden, deleted and inactive-owner posts cannot be reported', async () => {
    for (const postId of [users.hiddenPost, users.deletedPost, users.inactiveOwnerPost]) {
        const r = await request(`/api/v1/posts/${postId}/reports`, 'POST', users.cookieA, {
            headers: users.jsonHeaders, body: { reason: 'spam' }
        });
        assert.equal(r.status, 404);
    }
});

test('Users cannot report their own posts', async () => {
    const r = await request(`/api/v1/posts/${users.ownPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'other' }
    });
    assert.equal(r.status, 403);
});

test('Duplicate report returns 409 and preserves one row', async () => {
    const r = await request(`/api/v1/posts/${users.publicEnglishPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'harassment' }
    });
    assert.equal(r.status, 409);
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS total FROM post_reports WHERE post_id = ? AND reporter_id = ?',
        [users.publicEnglishPost, users.actorA.id]
    );
    assert.equal(Number(rows[0].total), 1);
});

test('Concurrent duplicate report creates one row and returns one conflict', async () => {
    const path = `/api/v1/posts/${users.publicThaiPost}/reports`;
    const results = await Promise.all([
        request(path, 'POST', users.cookieB, { headers: users.jsonHeaders, body: { reason: 'inappropriate' } }),
        request(path, 'POST', users.cookieB, { headers: users.jsonHeaders, body: { reason: 'inappropriate' } })
    ]);
    assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS total FROM post_reports WHERE post_id = ? AND reporter_id = ?',
        [users.publicThaiPost, users.actorB.id]
    );
    assert.equal(Number(rows[0].total), 1);
});

test('Reciprocal reports complete with deterministic user lock order', async () => {
    const results = await Promise.all([
        request(`/api/v1/posts/${users.actorBPost}/reports`, 'POST', users.cookieA, {
            headers: users.jsonHeaders, body: { reason: 'spam' }
        }),
        request(`/api/v1/posts/${users.actorAPost}/reports`, 'POST', users.cookieB, {
            headers: users.jsonHeaders, body: { reason: 'other' }
        })
    ]);
    assert.deepEqual(results.map(result => result.status), [201, 201]);
});

test('Unauthenticated report request returns 401', async () => {
    const r = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', '', {
        headers: users.jsonHeaders, body: { reason: 'other' }
    });
    assert.equal(r.status, 401);
});

test('Missing CSRF and invalid Origin are rejected', async () => {
    const missing = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: { 'Content-Type': 'application/json' }, body: { reason: 'other' }
    });
    const origin = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: { ...users.jsonHeaders, Origin: `https://${fixture}.invalid.example` },
        body: { reason: 'other' }
    });
    assert.deepEqual([missing.status, origin.status], [403, 403]);
});

test('Client reporterId and status cannot alter report identity or state', async () => {
    const r = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders,
        body: { reason: 'other', reporterId: users.actorB.id, status: 'dismissed' }
    });
    assert.equal(r.status, 400);
    const [actorA] = await pool.execute(
        'SELECT status FROM post_reports WHERE post_id = ? AND reporter_id = ?',
        [users.publicEnglishPost, users.actorA.id]
    );
    const [actorB] = await pool.execute(
        'SELECT COUNT(*) AS total FROM post_reports WHERE post_id = ? AND reporter_id = ?',
        [users.publicThaiPost, users.actorB.id]
    );
    assert.equal(actorA[0].status, 'pending');
    assert.equal(Number(actorB[0].total), 1);
    const [spoofed] = await pool.execute(
        'SELECT COUNT(*) AS total FROM post_reports WHERE post_id = ? AND reporter_id = ?',
        [users.publicThaiPost, users.actorA.id]
    );
    assert.equal(Number(spoofed[0].total), 0);
});

test('Inactive reporter and revoked session are rejected', async () => {
    const inactive = await request(`/api/v1/posts/${users.publicEnglishPost}/reports`, 'POST', users.cookieInactive, {
        headers: users.jsonHeaders, body: { reason: 'other' }
    });
    await pool.execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [users.actorA.id]);
    const revoked = await request(`/api/v1/posts/${users.publicThaiPost}/reports`, 'POST', users.cookieA, {
        headers: users.jsonHeaders, body: { reason: 'other' }
    });
    await pool.execute('UPDATE users SET session_version = ? WHERE id = ?', [users.actorA.version, users.actorA.id]);
    assert.deepEqual([inactive.status, revoked.status], [401, 401]);
});

test('Report unique key and database state are consistent', async () => {
    const [unique] = await pool.execute(
        `SELECT COUNT(*) AS total FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'post_reports'
           AND INDEX_NAME = 'uq_post_reports_post_id_reporter_id'`,
        [DB_NAME]
    );
    assert.equal(Number(unique[0].total), 2);
    const [states] = await pool.execute(
        `SELECT COUNT(*) AS total FROM post_reports
         WHERE (post_id = ? AND reporter_id = ? AND status = 'pending')
            OR (post_id = ? AND reporter_id = ? AND status = 'pending')`,
        [users.publicEnglishPost, users.actorA.id, users.publicThaiPost, users.actorB.id]
    );
    assert.equal(Number(states[0].total), 2);
});

test('Cleanup removes only this run’s report, post, hashtag and user fixtures', async () => {
    await cleanupFixtures();
    for (const postId of fixtures.posts) {
        const [posts] = await pool.execute('SELECT COUNT(*) AS total FROM posts WHERE id = ?', [postId]);
        const [reports] = await pool.execute('SELECT COUNT(*) AS total FROM post_reports WHERE post_id = ?', [postId]);
        assert.equal(Number(posts[0].total), 0);
        assert.equal(Number(reports[0].total), 0);
    }
    for (const userId of fixtures.users) {
        const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM users WHERE id = ?', [userId]);
        assert.equal(Number(rows[0].total), 0);
    }
    for (const name of new Set(fixtures.hashtagNames)) {
        const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM hashtags WHERE name = ?', [name]);
        assert.equal(Number(rows[0].total), 0);
    }
});

async function setup() {
    const [identity] = await pool.query(
        'SELECT DATABASE() AS db, CURRENT_USER() AS account'
    );
    assert.equal(identity[0].db, DB_NAME, 'Refusing to run outside the test database.');
    assert.equal(identity[0].account, `${DB_USER}@127.0.0.1`);

    users.actorA = await addUser('reporter_a');
    users.actorB = await addUser('reporter_b');
    users.author = await addUser('author');
    users.inactiveAuthor = await addUser('inactive_author', 0);
    users.inactiveReporter = await addUser('inactive_req', 0);

    users.publicEnglishPost = await addPost(users.author.id, 'english');
    users.publicThaiPost = await addPost(users.author.id, 'thai');
    users.hiddenPost = await addPost(users.author.id, 'hidden', 'hidden');
    users.deletedPost = await addPost(users.author.id, 'deleted', 'visible', new Date());
    users.inactiveOwnerPost = await addPost(users.inactiveAuthor.id, 'inactive-owner');
    users.ownPost = await addPost(users.actorA.id, 'self');
    users.actorAPost = await addPost(users.actorA.id, 'actor-a-owner');
    users.actorBPost = await addPost(users.actorB.id, 'actor-b-owner');

    users.tagEnglish = `search${fixture}a`;
    users.tagEnglishTwo = `search${fixture}z`;
    users.tagThai = `ค้นหา${fixture}`;
    users.tagShared = `shared${fixture}`;
    users.tagUnderscore = `under_${fixture}`;
    users.tagUnderscoreDecoy = `underX${fixture}`;
    await addHashtag(users.tagEnglish, [users.publicEnglishPost]);
    await addHashtag(users.tagEnglishTwo, [users.publicEnglishPost]);
    await addHashtag(users.tagThai, [users.publicThaiPost]);
    await addHashtag(users.tagShared, [
        users.publicEnglishPost,
        users.publicThaiPost,
        users.hiddenPost,
        users.deletedPost,
        users.inactiveOwnerPost
    ]);
    await addHashtag(users.tagUnderscore, [users.publicEnglishPost]);
    await addHashtag(users.tagUnderscoreDecoy, [users.publicThaiPost]);
    await pool.execute(
        'INSERT INTO post_likes (post_id, user_id) VALUES (?, ?)',
        [users.publicEnglishPost, users.actorA.id]
    );

    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    users.cookieA = await createSession(users.actorA);
    users.cookieB = await createSession(users.actorB);
    users.cookieInactive = await createSession(users.inactiveReporter);
    users.jsonHeaders = {
        'Content-Type': 'application/json',
        'X-UniGO-CSRF': '1'
    };
}

async function main() {
    try {
        await setup();
        for (const item of tests) {
            await item.run();
            passed++;
            console.log(`PASS ${passed}/${tests.length}: ${item.name}`);
        }
        console.log(`ALL ${passed} SOCIAL SEARCH/REPORT TESTS PASSED`);
    } catch (error) {
        console.error(`TESTS STOPPED after ${passed}/${tests.length}:`, error.message);
        process.exitCode = 1;
    } finally {
        try {
            await cleanupFixtures();
        } catch (error) {
            console.error('Fixture cleanup failed; inspect only this run’s fixtures:', error.code || error.message);
            process.exitCode = 1;
        }
        if (server) await new Promise(resolve => server.close(resolve));
        await pool.end();
    }
}

main();
