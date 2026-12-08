'use strict';

// Targeted tests for user search, Feed keyword search and My Reports.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const session = require('express-session');

const { DB_NAME, DB_USER, connectionOptions } = require('../helpers/test-db-config');
const pool = mysql.createPool({ ...connectionOptions, connectionLimit: 8 });
const databasePath = require.resolve('../../src/config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: { pool } };

const app = express();
app.use(express.json());
app.use(session({ name: 'unigo.social-completion.sid', secret: crypto.randomBytes(48).toString('hex'), resave: false, saveUninitialized: false }));
app.post('/__test/session/:userId/:version', (req, res) => {
    req.session.userId = req.params.userId;
    req.session.sessionVersion = Number(req.params.version);
    req.session.save(error => error ? res.status(500).end() : res.status(204).end());
});
app.use('/api/v1/users', require('../../src/routes/user.routes'));
app.use('/api/v1/posts', require('../../src/routes/post.routes'));
app.use('/api/v1/reports', require('../../src/routes/report.routes'));

const fixture = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const users = {};
const userIds = [];
const postIds = [];
const reportIds = [];
const tests = [];
let server;
let baseUrl;
let passed = 0;
let fixturesCleaned = false;

function test(name, run) { tests.push({ name, run }); }
function assertFixtureId(label, id) {
    assert.equal(typeof id, 'string', `${label} must be a string ID.`);
    assert.match(id, /^[1-9][0-9]{0,19}$/, `${label} must be a valid BIGINT UNSIGNED ID.`);
    assert(BigInt(id) <= 18446744073709551615n, `${label} exceeds BIGINT UNSIGNED.`);
}
async function fixtureExecute(label, sql, values) {
    assert(Array.isArray(values), `${label} SQL binds must be an array.`);
    const undefinedIndex = values.findIndex(value => value === undefined);
    assert.equal(undefinedIndex, -1, `${label} has undefined SQL bind at index ${undefinedIndex}.`);
    return pool.execute(sql, values);
}
async function insertId(sql, values) {
    await fixtureExecute('Fixture insert', sql, values);
    const [rows] = await pool.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    return rows[0].id;
}
async function request(path, { method = 'GET', cookie = '', body, headers = {} } = {}) {
    const response = await fetch(baseUrl + path, {
        method,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual'
    });
    let data = null;
    try { data = await response.json(); } catch { /* no response body */ }
    return { status: response.status, body: data };
}
async function makeSession(user) {
    assert(server?.listening, 'Test HTTP server must listen before session creation.');
    assert.equal(typeof baseUrl, 'string', 'Test base URL must be assigned before session creation.');
    assertFixtureId('Session user ID', user?.id);
    assert(Number.isInteger(user.version), 'Session version must be initialized.');
    const response = await fetch(`${baseUrl}/__test/session/${user.id}/${user.version}`, { method: 'POST' });
    assert.equal(response.status, 204);
    return response.headers.get('set-cookie').split(';')[0];
}
async function addUser(label, { active = 1, username, displayName } = {}) {
    const handle = username || `sc_${fixture}_${label}`;
    const id = await insertId(
        `INSERT INTO users (username, email, password_hash, role, is_active)
         VALUES (?, ?, 'test-only-no-login', 'user', ?)`,
        [handle, `${handle}@example.invalid`, active]
    );
    assertFixtureId('User fixture ID', id);
    userIds.push(id);
    await fixtureExecute('Profile fixture insert',
        'INSERT INTO profiles (user_id, first_name, last_name, display_name) VALUES (?, ?, ?, ?)',
        [id, `PrivateFirst${fixture}`, `PrivateLast${fixture}`, displayName]
    );
    const [rows] = await fixtureExecute('Fixture session version lookup', 'SELECT session_version AS version FROM users WHERE id = ?', [id]);
    return { id, version: Number(rows[0].version) };
}
async function addPost(ownerId, content, { status = 'visible', deletedAt = null } = {}) {
    const id = await insertId(
        'INSERT INTO posts (user_id, content, moderation_status, deleted_at) VALUES (?, ?, ?, ?)',
        [ownerId, content, status, deletedAt]
    );
    assertFixtureId('Post fixture ID', id);
    postIds.push(id);
    return id;
}
async function addReport(postId, reporterId, status = 'pending', adminNote = null, timestamp = null) {
    const id = await insertId(
        `INSERT INTO post_reports (post_id, reporter_id, reason, description, status, admin_note, created_at)
         VALUES (?, ?, 'spam', ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
        [postId, reporterId, `fixture ${fixture}`, status, adminNote, timestamp]
    );
    assertFixtureId('Report fixture ID', id);
    reportIds.push(id);
    return id;
}
async function cleanup() {
    if (fixturesCleaned) return;
    if (reportIds.length) await pool.execute(`DELETE FROM post_reports WHERE id IN (${reportIds.map(() => '?').join(',')})`, reportIds);
    if (postIds.length) {
        const marks = postIds.map(() => '?').join(',');
        await pool.execute(`DELETE FROM comments WHERE post_id IN (${marks})`, postIds);
        await pool.execute(`DELETE FROM post_likes WHERE post_id IN (${marks})`, postIds);
        await pool.execute(`DELETE FROM post_media WHERE post_id IN (${marks})`, postIds);
        await pool.execute(`DELETE FROM post_hashtags WHERE post_id IN (${marks})`, postIds);
        await pool.execute(`DELETE FROM posts WHERE id IN (${marks})`, postIds);
    }
    if (users.hashtag) await pool.execute('DELETE FROM hashtags WHERE name = ? AND NOT EXISTS (SELECT 1 FROM post_hashtags WHERE hashtag_id = hashtags.id)', [users.hashtag]);
    if (userIds.length) {
        const marks = userIds.map(() => '?').join(',');
        await pool.execute(`DELETE FROM profiles WHERE user_id IN (${marks})`, userIds);
        await pool.execute(`DELETE FROM users WHERE id IN (${marks})`, userIds);
    }
    const userCount = userIds.length ? (await pool.execute(`SELECT COUNT(*) AS total FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`, userIds))[0][0].total : 0;
    const postCount = postIds.length ? (await pool.execute(`SELECT COUNT(*) AS total FROM posts WHERE id IN (${postIds.map(() => '?').join(',')})`, postIds))[0][0].total : 0;
    const reportCount = reportIds.length ? (await pool.execute(`SELECT COUNT(*) AS total FROM post_reports WHERE id IN (${reportIds.map(() => '?').join(',')})`, reportIds))[0][0].total : 0;
    if (Number(userCount) || Number(postCount) || Number(reportCount)) throw new Error('Fixture cleanup verification failed.');
    fixturesCleaned = true;
}

test('Users Search returns Thai display-name matches to Guest', async () => {
    const r = await request(`/api/v1/users/search?q=${encodeURIComponent(fixture)}`);
    assert.equal(r.status, 200);
    assert(r.body.data.users.some(u => u.id === users.searchThai.id));
});
test('Users Search returns English username matches', async () => {
    const r = await request(`/api/v1/users/search?q=${encodeURIComponent(`sc_${fixture}`)}`);
    assert.equal(r.status, 200);
    assert(r.body.data.users.some(u => u.id === users.searchEn.id));
});
test('Users Search rejects empty, whitespace-only and overlong q', async () => {
    for (const q of ['', '   ', 'x'.repeat(101)]) assert.equal((await request(`/api/v1/users/search?q=${encodeURIComponent(q)}`)).status, 400);
});
test('Users Search returns an empty array for no match', async () => {
    const r = await request('/api/v1/users/search?q=zz_no_match_12345');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.users, []);
});
test('Users Search treats LIKE wildcards literally', async () => {
    const r = await request(`/api/v1/users/search?q=${encodeURIComponent(`wild_${fixture}`)}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.users.map(u => u.id), [users.wild.id]);
});
test('Users Search resists SQL injection and rejects malformed filters', async () => {
    assert.deepEqual((await request(`/api/v1/users/search?q=${encodeURIComponent("' OR 1=1 --")}`)).body.data.users, []);
    assert.equal((await request(`/api/v1/users/search?q=x&role=admin`)).status, 400);
});
test('Users Search pagination is stable and cursor resumes without overlap', async () => {
    const first = await request(`/api/v1/users/search?q=${fixture}&limit=1`);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.users.length, 1);
    assert(first.body.data.nextCursor);
    const second = await request(`/api/v1/users/search?q=${fixture}&limit=1&cursor=${first.body.data.nextCursor}`);
    assert.equal(second.status, 200);
    assert.notEqual(first.body.data.users[0].id, second.body.data.users[0].id);
    const ordered = [first.body.data.users[0], second.body.data.users[0]];
    assert(ordered[0].username.localeCompare(ordered[1].username) < 0 ||
        (ordered[0].username === ordered[1].username && BigInt(ordered[0].id) < BigInt(ordered[1].id)));
});
test('Users Search excludes inactive users', async () => {
    const r = await request(`/api/v1/users/search?q=${fixture}`);
    assert.equal(r.status, 200);
    assert(!r.body.data.users.some(u => u.id === users.inactive.id));
});
test('Users Search exposes public fields only and IDs as strings', async () => {
    const r = await request(`/api/v1/users/search?q=${fixture}`);
    const user = r.body.data.users.find(u => u.id === users.searchEn.id);
    assert.equal(typeof user.id, 'string');
    assert.deepEqual(Object.keys(user).sort(), ['avatarUrl', 'displayName', 'id', 'username']);
    assert(!JSON.stringify(user).includes('@example.invalid'));
});
test('Posts Search supports Thai and English content', async () => {
    for (const q of [`campus${fixture}`, `มหาวิทยาลัย${fixture}`]) {
        const r = await request(`/api/v1/posts?q=${encodeURIComponent(q)}`);
        assert.equal(r.status, 200);
        assert(r.body.data.posts.length > 0);
    }
});
test('Posts Search rejects empty, whitespace-only and overlong q', async () => {
    for (const q of ['', '  ', 'x'.repeat(101)]) assert.equal((await request(`/api/v1/posts?q=${encodeURIComponent(q)}`)).status, 400);
});
test('Posts Search returns no-match results as an empty Feed page', async () => {
    const r = await request('/api/v1/posts?q=zz_no_match_12345');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.posts, []);
    assert.equal(r.body.data.nextCursor, null);
});
test('Posts Search escapes LIKE wildcards and SQL input', async () => {
    const literal = await request(`/api/v1/posts?q=${encodeURIComponent(`literal_${fixture}`)}`);
    assert.deepEqual(literal.body.data.posts.map(p => p.id), [users.literalPost]);
    const injection = await request(`/api/v1/posts?q=${encodeURIComponent("' OR 1=1 --")}`);
    assert.deepEqual(injection.body.data.posts, []);
});
test('Posts Search pagination cursor is stable and bound to filters', async () => {
    const first = await request(`/api/v1/posts?q=campus${fixture}&limit=1`);
    assert.equal(first.status, 200);
    assert(first.body.data.nextCursor);
    const next = await request(`/api/v1/posts?q=campus${fixture}&limit=1&cursor=${first.body.data.nextCursor}`);
    assert.equal(next.status, 200);
    assert.notEqual(first.body.data.posts[0].id, next.body.data.posts[0]?.id);
    assert.equal((await request(`/api/v1/posts?q=other&cursor=${first.body.data.nextCursor}`)).status, 400);
});
test('Posts Search excludes hidden, deleted and inactive-owner posts', async () => {
    const r = await request(`/api/v1/posts?q=${fixture}visibility`);
    const ids = r.body.data.posts.map(p => p.id);
    assert.deepEqual(ids, [users.visiblePost]);
});
test('Feed combines keyword, author, hashtag, cursor and limit without changing response shape', async () => {
    const r = await request(`/api/v1/posts?q=campus${fixture}&authorId=${users.author.id}&hashtag=${users.hashtag}&limit=1`);
    assert.equal(r.status, 200);
    assert(r.body.data.posts.every(p => p.content.includes(`campus${fixture}`) && p.hashtags.includes(users.hashtag)));
    const post = r.body.data.posts[0];
    assert.deepEqual(Object.keys(post).sort(), ['author', 'commentCount', 'content', 'createdAt', 'hashtags', 'id', 'isLikedByMe', 'likeCount', 'media', 'updatedAt'].sort());
    assert(r.body.data.nextCursor);
    const next = await request(`/api/v1/posts?q=campus${fixture}&authorId=${users.author.id}&hashtag=${users.hashtag}&limit=1&cursor=${r.body.data.nextCursor}`);
    assert.equal(next.status, 200);
    assert.notEqual(next.body.data.posts[0].id, post.id);
    assert.equal((await request(`/api/v1/posts?q=campus${fixture}&authorId=${users.other.id}&hashtag=${users.hashtag}&cursor=${r.body.data.nextCursor}`)).status, 400);
});
test('Guest and authenticated Feed retain isLikedByMe contract', async () => {
    const guest = await request(`/api/v1/posts?q=campus${fixture}`);
    assert(guest.body.data.posts.every(p => p.isLikedByMe === null));
    const member = await request(`/api/v1/posts?q=campus${fixture}`, { cookie: users.cookie });
    assert(member.body.data.posts.every(p => typeof p.isLikedByMe === 'boolean'));
});
test('My Reports requires authentication', async () => {
    assert.equal((await request('/api/v1/reports/me')).status, 401);
});
test('My Reports returns only current user reports and excludes admin metadata', async () => {
    const r = await request('/api/v1/reports/me', { cookie: users.cookie });
    assert.equal(r.status, 200);
    assert.deepEqual(new Set(r.body.data.reports.map(x => x.id)), new Set(users.myReports));
    assert(!r.body.data.reports.some(x => x.id === users.otherReport));
    assert(r.body.data.reports.some(x => x.status === 'reviewed'));
    assert(r.body.data.reports.every(x => !Object.hasOwn(x, 'adminNote') && !Object.hasOwn(x, 'reviewedBy')));
});
test('My Reports pagination and ordering use createdAt DESC, id DESC', async () => {
    const first = await request('/api/v1/reports/me?limit=1', { cookie: users.cookie });
    assert.equal(first.status, 200);
    assert.equal(first.body.data.reports.length, 1);
    assert(first.body.data.nextCursor);
    const second = await request(`/api/v1/reports/me?limit=1&cursor=${first.body.data.nextCursor}`, { cookie: users.cookie });
    assert.equal(second.status, 200);
    assert.notEqual(first.body.data.reports[0].id, second.body.data.reports[0].id);
    const a = first.body.data.reports[0];
    const b = second.body.data.reports[0];
    assert(a.createdAt > b.createdAt || (a.createdAt === b.createdAt && BigInt(a.id) > BigInt(b.id)));
});
test('My Reports validates pagination and checks session version', async () => {
    assert.equal((await request('/api/v1/reports/me?limit=0', { cookie: users.cookie })).status, 400);
    assert.equal((await request('/api/v1/reports/me?limit=51', { cookie: users.cookie })).status, 400);
    assert.equal((await request('/api/v1/reports/me?cursor=invalid', { cookie: users.cookie })).status, 400);
    assert.equal((await request('/api/v1/reports/me?status=pending', { cookie: users.cookie })).status, 400);
    await pool.execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [users.reader.id]);
    assert.equal((await request('/api/v1/reports/me', { cookie: users.cookie })).status, 401);
});
test('Fixture database consistency and cleanup are scoped to created rows', async () => {
    const [rows] = await pool.execute(
        `SELECT (SELECT COUNT(*) FROM users WHERE id IN (${userIds.map(() => '?').join(',')})) AS users,
                (SELECT COUNT(*) FROM posts WHERE id IN (${postIds.map(() => '?').join(',')})) AS posts,
                (SELECT COUNT(*) FROM post_reports WHERE id IN (${reportIds.map(() => '?').join(',')})) AS reports`,
        [...userIds, ...postIds, ...reportIds]
    );
    assert.equal(Number(rows[0].users), userIds.length);
    assert.equal(Number(rows[0].posts), postIds.length);
    assert.equal(Number(rows[0].reports), reportIds.length);
    await cleanup();
});

async function setup() {
    const [identity] = await pool.query(
        'SELECT DATABASE() AS db, CURRENT_USER() AS account'
    );
    assert.equal(identity[0].db, DB_NAME, 'Refusing to run outside the test database.');
    assert.equal(identity[0].account, `${DB_USER}@${connectionOptions.host}`);

    users.searchEn = await addUser('search-en', { displayName: `English ${fixture}` });
    users.searchThai = await addUser('search-th', { displayName: `ทดสอบ${fixture}` });
    users.wild = await addUser('wild', { username: `wild_${fixture}`, displayName: 'Wildcard literal' });
    users.inactive = await addUser('inactive', { active: 0, displayName: `Inactive ${fixture}` });
    users.author = await addUser('author', { displayName: 'Post author' });
    users.reader = await addUser('reader', { displayName: 'Report reader' });
    users.other = await addUser('other', { displayName: 'Other reporter' });
    const [rr] = await fixtureExecute('Reader session version lookup', 'SELECT session_version AS version FROM users WHERE id = ?', [users.reader.id]);
    users.reader.version = Number(rr[0].version);

    users.visiblePost = await addPost(users.author.id, `campus${fixture} English visible ${fixture}visibility`);
    users.visiblePostTwo = await addPost(users.author.id, `campus${fixture} another English result`);
    users.thaiPost = await addPost(users.author.id, `มหาวิทยาลัย${fixture} เนื้อหาภาษาไทย`);
    users.literalPost = await addPost(users.author.id, `literal_${fixture} exact wildcard content`);
    users.hiddenPost = await addPost(users.author.id, `${fixture}visibility hidden`, { status: 'hidden' });
    users.deletedPost = await addPost(users.author.id, `${fixture}visibility deleted`, { deletedAt: new Date() });
    users.inactiveAuthor = await addUser('inactive-author', { active: 0, displayName: 'Inactive author' });
    users.inactiveOwnerPost = await addPost(users.inactiveAuthor.id, `${fixture}visibility inactive owner`);

    users.hashtag = `tag${fixture}`;
    await fixtureExecute('Hashtag fixture insert', 'INSERT INTO hashtags (name) VALUES (?)', [users.hashtag]);
    const [tagRows] = await fixtureExecute('Hashtag fixture lookup', 'SELECT CAST(id AS CHAR) AS id FROM hashtags WHERE name = ?', [users.hashtag]);
    assert.equal(tagRows.length, 1, 'Hashtag fixture must be present exactly once.');
    assertFixtureId('Hashtag fixture ID', tagRows[0].id);
    await fixtureExecute('Post hashtag fixture links', 'INSERT INTO post_hashtags (post_id, hashtag_id) VALUES (?, ?), (?, ?)', [users.visiblePost, tagRows[0].id, users.visiblePostTwo, tagRows[0].id]);

    users.myReports = [
        await addReport(users.visiblePost, users.reader.id, 'pending', 'internal-only', '2026-01-01 00:00:02'),
        await addReport(users.literalPost, users.reader.id, 'reviewed', 'another internal-only', '2026-01-01 00:00:01')
    ];
    users.otherReport = await addReport(users.visiblePost, users.other.id, 'pending', 'other note');

    for (const [label, user] of Object.entries(users)) {
        if (user && typeof user === 'object' && Object.hasOwn(user, 'version')) assertFixtureId(`${label} fixture user ID`, user.id);
    }
    for (const key of ['visiblePost', 'visiblePostTwo', 'thaiPost', 'literalPost', 'hiddenPost', 'deletedPost', 'inactiveOwnerPost']) assertFixtureId(`${key} fixture ID`, users[key]);
    for (const reportId of [...users.myReports, users.otherReport]) assertFixtureId('Report fixture ID', reportId);

    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    assert(server.listening, 'Test HTTP server must be listening before creating sessions.');
    assert(new URL(baseUrl).port, 'Test server URL must include its assigned port.');
    assert(Number.isInteger(users.reader.version), 'Reader session version must be initialized.');
    users.cookie = await makeSession(users.reader);
}

async function main() {
    try {
        await setup();
        for (const item of tests) {
            await item.run();
            passed++;
            console.log(`PASS ${passed}/${tests.length}: ${item.name}`);
        }
        console.log(`ALL ${passed} SOCIAL COMPLETION TESTS PASSED`);
    } catch (error) {
        console.error(`TESTS STOPPED after ${passed}/${tests.length}:`, error.stack || error.message);
        process.exitCode = 1;
    } finally {
        try { await cleanup(); }
        catch (error) { console.error('Fixture cleanup failed; inspect only fixtures created by this run:', error.stack || error.message); process.exitCode = 1; }
        if (server) await new Promise(resolve => server.close(resolve));
        await pool.end();
    }
}

main();
