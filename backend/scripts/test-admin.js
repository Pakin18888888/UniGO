'use strict';

// Targeted Admin API integration suite. Writes only uniquely identified fixtures in unigo_mariadb_test.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const session = require('express-session');
const http = require('node:http');

const password = process.env.UNIGO_TEST_DB_PASSWORD;
if (!password) throw new Error('Test database password is required; run test-admin.ps1.');
const pool = mysql.createPool({ host: '127.0.0.1', port: 3306, user: 'unigo_media_test', password, database: 'unigo_mariadb_test', connectionLimit: 8, charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: true });
const databasePath = require.resolve('../src/config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: { pool } };

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(session({ name: 'unigo.admin-test.sid', secret: crypto.randomBytes(48).toString('hex'), resave: false, saveUninitialized: false }));
app.post('/__test/session/:userId/:version', (req, res) => {
    req.session.userId = req.params.userId;
    req.session.sessionVersion = Number(req.params.version);
    req.session.save(e => e ? res.status(500).end() : res.status(204).end());
});
app.use('/api/v1/admin', require('../src/routes/admin.routes'));
app.use('/api/v1/posts', require('../src/routes/post.routes'));

const token = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const users = {};
const userIds = [];
const postIds = [];
const reportIds = [];
const tests = [];
let server;
let baseUrl;
let cleanupDone = false;

function test(name, run) { tests.push({ name, run }); }
function assertId(label, value) {
    assert.equal(typeof value, 'string', `${label} must remain a string.`);
    assert.match(value, /^[1-9][0-9]{0,19}$/, `${label} must be BIGINT UNSIGNED.`);
    assert(BigInt(value) <= 18446744073709551615n, `${label} is out of range.`);
}
async function execute(label, sql, params = []) {
    assert(Array.isArray(params), `${label} bind params must be an array.`);
    assert.equal(params.findIndex(v => v === undefined), -1, `${label} contains an undefined SQL bind.`);
    return pool.execute(sql, params);
}
async function insertId(label, sql, params) {
    await execute(label, sql, params);
    const [rows] = await pool.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    assertId(`${label} ID`, rows[0]?.id);
    return rows[0].id;
}
async function addUser(name, role = 'user', active = 1) {
    const username = `adm_${token}_${name}`;
    const id = await insertId('User fixture', 'INSERT INTO users (username,email,password_hash,role,is_active) VALUES (?,?,?, ?,?)', [username, `${username}@example.invalid`, 'fixture-not-a-credential', role, active]);
    userIds.push(id);
    await execute('Profile fixture', 'INSERT INTO profiles (user_id,first_name,last_name,display_name) VALUES (?,?,?,?)', [id, `First${name}`, `Last${name}`, `Display ${name}`]);
    const [rows] = await execute('User version lookup', 'SELECT session_version version FROM users WHERE id = ?', [id]);
    return { id, version: Number(rows[0].version), username };
}
async function addPost(owner, content, status = 'visible', deletedAt = null) {
    const id = await insertId('Post fixture', 'INSERT INTO posts (user_id,content,moderation_status,deleted_at) VALUES (?,?,?,?)', [owner, content, status, deletedAt]);
    postIds.push(id);
    return id;
}
async function addReport(post, reporter, status = 'pending') {
    const id = await insertId('Report fixture', "INSERT INTO post_reports (post_id,reporter_id,reason,description,status) VALUES (?,?,'spam',?,?)", [post, reporter, `fixture ${token}`, status]);
    reportIds.push(id);
    return id;
}
async function makeSession(user) {
    assert(server?.listening, 'HTTP server must listen before creating sessions.');
    assert.equal(typeof baseUrl, 'string', 'baseUrl must exist before creating sessions.');
    assertId('Session user ID', user?.id);
    assert(Number.isInteger(user.version), 'Session version must be initialized.');
    const r = await fetch(`${baseUrl}/__test/session/${user.id}/${user.version}`, { method: 'POST' });
    assert.equal(r.status, 204);
    const cookie = r.headers.get('set-cookie');
    assert(cookie, 'Test session cookie was not issued.');
    return cookie.split(';')[0];
}
async function request(path, { method = 'GET', cookie, body, headers = {} } = {}) {
    const r = await fetch(baseUrl + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    let data = null; try { data = await r.json(); } catch { /* body may be empty */ }
    return { status: r.status, body: data, headers: r.headers };
}
async function cleanupFixtures() {
    if (cleanupDone) return;
    const ids = a => a.map(() => '?').join(',');
    if (userIds.length || postIds.length || reportIds.length) {
        const clauses = [];
        const params = [];
        if (userIds.length) { clauses.push(`actor_user_id IN (${ids(userIds)})`); params.push(...userIds); }
        if (postIds.length) { clauses.push(`target_type = 'post' AND target_id IN (${ids(postIds)})`); params.push(...postIds); }
        if (reportIds.length) { clauses.push(`target_type = 'report' AND target_id IN (${ids(reportIds)})`); params.push(...reportIds); }
        if (clauses.length) await execute('Fixture audit cleanup', `DELETE FROM admin_audit_logs WHERE ${clauses.join(' OR ')}`, params);
    }
    if (reportIds.length) await execute('Report cleanup', `DELETE FROM post_reports WHERE id IN (${ids(reportIds)})`, reportIds);
    if (postIds.length) {
        const marks = ids(postIds);
        for (const table of ['comments', 'post_likes', 'post_media', 'post_hashtags']) await execute(`${table} cleanup`, `DELETE FROM ${table} WHERE post_id IN (${marks})`, postIds);
        await execute('Post cleanup', `DELETE FROM posts WHERE id IN (${marks})`, postIds);
    }
    if (userIds.length) {
        const marks = ids(userIds);
        await execute('Profile cleanup', `DELETE FROM profiles WHERE user_id IN (${marks})`, userIds);
        await execute('User cleanup', `DELETE FROM users WHERE id IN (${marks})`, userIds);
        const [rows] = await execute('User cleanup verification', `SELECT COUNT(*) total FROM users WHERE id IN (${marks})`, userIds);
        assert.equal(Number(rows[0].total), 0);
    }
    if (postIds.length) {
        const [rows] = await execute('Post cleanup verification', `SELECT COUNT(*) total FROM posts WHERE id IN (${ids(postIds)})`, postIds);
        assert.equal(Number(rows[0].total), 0);
    }
    if (reportIds.length) {
        const [rows] = await execute('Report cleanup verification', `SELECT COUNT(*) total FROM post_reports WHERE id IN (${ids(reportIds)})`, reportIds);
        assert.equal(Number(rows[0].total), 0);
    }
    if (userIds.length || postIds.length || reportIds.length) {
        const clauses = [];
        const params = [];
        if (userIds.length) { clauses.push(`actor_user_id IN (${ids(userIds)})`); params.push(...userIds); }
        if (postIds.length) { clauses.push(`target_type = 'post' AND target_id IN (${ids(postIds)})`); params.push(...postIds); }
        if (reportIds.length) { clauses.push(`target_type = 'report' AND target_id IN (${ids(reportIds)})`); params.push(...reportIds); }
        const [rows] = await execute('Audit cleanup verification', `SELECT COUNT(*) total FROM admin_audit_logs WHERE ${clauses.join(' OR ')}`, params);
        assert.equal(Number(rows[0].total), 0);
    }
    cleanupDone = true;
}

async function setup() {
    const [identity] = await pool.query('SELECT DATABASE() AS dbName, CURRENT_USER() AS dbUser');
    assert.equal(identity[0]?.dbName, 'unigo_mariadb_test', 'Refusing to create fixtures outside the test database.');
    assert.match(identity[0]?.dbUser || '', /^unigo_media_test@/i, 'Refusing to run with an unexpected database account.');
    users.admin = await addUser('admin', 'admin');
    users.normal = await addUser('normal');
    users.target = await addUser('target');
    users.reporter = await addUser('reporter');
    users.inactiveAdmin = await addUser('inactive_admin', 'admin', 0);
    users.owner = await addUser('owner');
    users.posts = {
        linked: await addPost(users.owner.id, `Admin linked moderation ${token}`),
        dismiss: await addPost(users.owner.id, `Admin dismiss ${token}`),
        action: await addPost(users.owner.id, `Admin existing action ${token}`, 'hidden'),
        restore: await addPost(users.owner.id, `Admin restore ${token}`, 'hidden'),
        softDelete: await addPost(users.owner.id, `Admin soft deleted ${token}`, 'hidden', new Date().toISOString().slice(0, 19).replace('T', ' ')),
        concurrent: await addPost(users.owner.id, `Admin concurrent review ${token}`),
        auditFailure: await addPost(users.owner.id, `Admin forced audit failure ${token}`)
    };
    users.reports = {
        linked: await addReport(users.posts.linked, users.reporter.id),
        dismiss: await addReport(users.posts.dismiss, users.reporter.id),
        action: await addReport(users.posts.action, users.reporter.id),
        concurrent: await addReport(users.posts.concurrent, users.reporter.id),
        auditFailure: await addReport(users.posts.auditFailure, users.reporter.id)
    };
    const [base] = await pool.query(`SELECT
      (SELECT COUNT(*) FROM users WHERE is_active=1) activeUsers,
      (SELECT COUNT(*) FROM posts p JOIN users u ON u.id=p.user_id WHERE p.moderation_status='visible' AND p.deleted_at IS NULL AND u.is_active=1) visiblePosts,
      (SELECT COUNT(*) FROM post_reports WHERE status='pending') pendingReports,
      (SELECT COUNT(*) FROM portfolios p JOIN users u ON u.id=p.user_id WHERE p.visibility='public' AND p.deleted_at IS NULL AND u.is_active=1) publicPortfolios`);
    users.dashboardExpected = Object.fromEntries(Object.entries(base[0]).map(([k, v]) => [k, Number(v)]));
    server = http.createServer(app);
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    users.cookies = {
        admin: await makeSession(users.admin), normal: await makeSession(users.normal),
        inactiveAdmin: await makeSession(users.inactiveAdmin), target: await makeSession(users.target)
    };
}

test('Guest receives 401 and response is no-store', async () => { const r = await request('/api/v1/admin/dashboard/summary'); assert.equal(r.status, 401); assert.equal(r.headers.get('cache-control'), 'no-store'); });
test('Authenticated non-admin receives 403', async () => { assert.equal((await request('/api/v1/admin/dashboard/summary', { cookie: users.cookies.normal })).status, 403); });
test('Inactive admin is denied', async () => { assert.equal((await request('/api/v1/admin/dashboard/summary', { cookie: users.cookies.inactiveAdmin })).status, 401); });
test('Client role and userId cannot override session identity', async () => { const r = await request('/api/v1/admin/dashboard/summary?role=admin&userId=1', { cookie: users.cookies.normal }); assert.equal(r.status, 403); });
test('Admin dashboard aggregates match test database state', async () => { const r = await request('/api/v1/admin/dashboard/summary', { cookie: users.cookies.admin }); assert.equal(r.status, 200); for (const [k, v] of Object.entries(users.dashboardExpected)) assert.equal(r.body.data[k], v); assert.match(r.body.data.generatedAt, /^\d{4}-\d\d-\d\dT.*Z$/); });
test('Admin report list supports status and stable cursor pagination', async () => { const a = await request('/api/v1/admin/reports?status=pending&limit=1', { cookie: users.cookies.admin }); assert.equal(a.status, 200); assert.equal(a.body.data.reports.length, 1); assert(a.body.data.nextCursor); const b = await request(`/api/v1/admin/reports?status=pending&limit=1&cursor=${a.body.data.nextCursor}`, { cookie: users.cookies.admin }); assert.equal(b.status, 200); assert.notEqual(a.body.data.reports[0].id, b.body.data.reports[0].id); assert.equal((await request('/api/v1/admin/reports?status=invalid', { cookie: users.cookies.admin })).status, 400); });
test('Admin report detail includes reporter identity only for Admin', async () => { const r = await request(`/api/v1/admin/reports/${users.reports.dismiss}`, { cookie: users.cookies.admin }); assert.equal(r.status, 200); assert.equal(r.body.data.report.reporter.id, users.reporter.id); assert.equal((await request(`/api/v1/admin/reports/${users.reports.dismiss}`)).status, 401); });
test('Invalid and nonexistent report IDs return contract errors', async () => { assert.equal((await request('/api/v1/admin/reports/01', { cookie: users.cookies.admin })).status, 400); assert.equal((await request('/api/v1/admin/reports/18446744073709551615', { cookie: users.cookies.admin })).status, 404); });
test('Dismiss pending report sets reviewer and writes audit atomically', async () => { const r = await request(`/api/v1/admin/reports/${users.reports.dismiss}/dismiss`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Reviewed by integration fixture.' } }); assert.equal(r.status, 200); assert.equal(r.body.data.report.status, 'dismissed'); assert.equal(r.body.data.report.reviewedBy, users.admin.id); });
test('Repeated dismiss conflicts and cannot overwrite review', async () => { const r = await request(`/api/v1/admin/reports/${users.reports.dismiss}/dismiss`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Second review.' } }); assert.equal(r.status, 409); });
test('Missing CSRF and invalid Origin block mutations', async () => { const path = `/api/v1/admin/posts/${users.posts.restore}/restore`; assert.equal((await request(path, { method: 'POST', cookie: users.cookies.admin, body: { adminNote: 'restore' } })).status, 403); assert.equal((await request(path, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1', Origin: 'https://invalid.example' }, body: { adminNote: 'restore' } })).status, 403); });
test('Admin can inspect visible, hidden and retained deleted posts', async () => { for (const postId of Object.values(users.posts)) { const r = await request(`/api/v1/admin/posts/${postId}`, { cookie: users.cookies.admin }); assert.equal(r.status, 200); assert.equal(r.body.data.post.id, postId); } });
test('Invalid post ID is rejected before database lookup', async () => { assert.equal((await request('/api/v1/admin/posts/0', { cookie: users.cookies.admin })).status, 400); });
test('Hide post with linked report updates both and creates audit events', async () => { const r = await request(`/api/v1/admin/posts/${users.posts.linked}/hide`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { reportId: users.reports.linked, adminNote: 'Violation confirmed.' } }); assert.equal(r.status, 200); assert.equal(r.body.data.post.moderationStatus, 'hidden'); assert.equal(r.body.data.report.status, 'action_taken'); });
test('Hidden post is excluded from public Feed and Details', async () => { const feed = await request('/api/v1/posts'); assert.equal(feed.status, 200); assert(!feed.body.data.posts.some(p => p.id === users.posts.linked)); assert.equal((await request(`/api/v1/posts/${users.posts.linked}`)).status, 404); });
test('Hide rejects soft-deleted post without changing deleted_at', async () => { const r = await request(`/api/v1/admin/posts/${users.posts.softDelete}/hide`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'should conflict' } }); assert.equal(r.status, 409); const [rows] = await execute('Soft delete consistency', 'SELECT deleted_at FROM posts WHERE id = ?', [users.posts.softDelete]); assert(rows[0].deleted_at); });
test('Restore hidden non-deleted post preserves status rules and audits', async () => { const r = await request(`/api/v1/admin/posts/${users.posts.restore}/restore`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Decision reviewed.' } }); assert.equal(r.status, 200); assert.equal(r.body.data.post.moderationStatus, 'visible'); });
test('Restore never republishes owner-deleted post', async () => { const r = await request(`/api/v1/admin/posts/${users.posts.softDelete}/restore`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'attempt' } }); assert.equal(r.status, 409); });
test('Action-taken finalizes only pending report for an already hidden post', async () => { const r = await request(`/api/v1/admin/reports/${users.reports.action}/action-taken`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Previously hidden.' } }); assert.equal(r.status, 200); assert.equal(r.body.data.report.status, 'action_taken'); });
test('Action-taken rejects report while its post remains visible', async () => { const r = await request(`/api/v1/admin/reports/${users.reports.concurrent}/action-taken`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Not hidden.' } }); assert.equal(r.status, 409); });
test('Concurrent review permits one terminal report transition', async () => { const path = `/api/v1/admin/reports/${users.reports.concurrent}/dismiss`; const send = () => request(path, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Concurrent review.' } }); const rs = await Promise.all([send(), send()]); assert.deepEqual(rs.map(x => x.status).sort(), [200, 409]); });
test('User list filters, paginates and omits sensitive columns', async () => { const r = await request(`/api/v1/admin/users?query=${encodeURIComponent(`adm_${token}`)}&limit=2`, { cookie: users.cookies.admin }); assert.equal(r.status, 200); assert.equal(r.body.data.users.length, 2); assert(r.body.data.nextCursor); for (const u of r.body.data.users) { assertId('Admin user list id', u.id); assert(!('email' in u)); assert(!('sessionVersion' in u)); assert(!('password_hash' in u)); } });
test('User details return approved administrative fields only', async () => { const r = await request(`/api/v1/admin/users/${users.target.id}`, { cookie: users.cookies.admin }); assert.equal(r.status, 200); assert.equal(r.body.data.user.id, users.target.id); assert(!('email' in r.body.data.user)); });
test('User filters reject invalid values and IDs', async () => { assert.equal((await request('/api/v1/admin/users?status=unknown', { cookie: users.cookies.admin })).status, 400); assert.equal((await request('/api/v1/admin/users/nope', { cookie: users.cookies.admin })).status, 400); });
test('Admin cannot self-suspend or manage another Admin', async () => { for (const id of [users.admin.id, users.inactiveAdmin.id]) { const r = await request(`/api/v1/admin/users/${id}/deactivate`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { reasonCode: 'other' } }); assert.equal(r.status, 403); } });
test('Client role/status override and invalid reasons are rejected', async () => { const path = `/api/v1/admin/users/${users.target.id}/deactivate`; assert.equal((await request(path, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { reasonCode: 'other', role: 'admin', isActive: true } })).status, 400); assert.equal((await request(path, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { reasonCode: 'invalid' } })).status, 422); });
test('Deactivate revokes session and reactivate requires a new session', async () => { const targetPath = `/api/v1/admin/users/${users.target.id}`; const deact = await request(`${targetPath}/deactivate`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { reasonCode: 'security_concern', adminNote: 'Fixture check.' } }); assert.equal(deact.status, 200); assert.equal((await request('/api/v1/admin/dashboard/summary', { cookie: users.cookies.target })).status, 401); const react = await request(`${targetPath}/reactivate`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { reasonCode: 'review_cleared' } }); assert.equal(react.status, 200); assert.equal((await request('/api/v1/admin/dashboard/summary', { cookie: users.cookies.target })).status, 401); });
test('Audit logs filter and detail expose actor and sanitized metadata', async () => { const list = await request('/api/v1/admin/audit-logs?action=post.hide&targetType=post&result=success&limit=50', { cookie: users.cookies.admin }); assert.equal(list.status, 200); const own = list.body.data.logs.find(x => x.targetId === users.posts.linked); assert(own); assert.equal(own.actor.id, users.admin.id); const detail = await request(`/api/v1/admin/audit-logs/${own.id}`, { cookie: users.cookies.admin }); assert.equal(detail.status, 200); assert.equal(detail.body.data.log.actor.id, users.admin.id); assert.equal(detail.body.data.log.requestId.length, 36); assert(!JSON.stringify(detail.body).includes('fixture-not-a-credential')); });
test('Audit filters reject unsupported actions and invalid date windows', async () => { assert.equal((await request('/api/v1/admin/audit-logs?action=unknown', { cookie: users.cookies.admin })).status, 400); assert.equal((await request('/api/v1/admin/audit-logs?startDate=2026-01-01T00:00:00Z&endDate=2026-05-01T00:00:00Z', { cookie: users.cookies.admin })).status, 400); });
test('Audit insert failure rolls back a report mutation', async () => { const original = pool.getConnection.bind(pool); pool.getConnection = async () => { const c = await original(); const run = c.execute.bind(c); c.execute = (sql, params) => { if (/^\s*INSERT INTO admin_audit_logs/i.test(sql)) return Promise.reject(new Error('forced test audit failure')); return run(sql, params); }; return c; }; try { const r = await request(`/api/v1/admin/reports/${users.reports.auditFailure}/dismiss`, { method: 'POST', cookie: users.cookies.admin, headers: { 'X-UniGO-CSRF': '1' }, body: { adminNote: 'Must rollback.' } }); assert.equal(r.status, 500); const [rows] = await execute('Audit rollback verification', 'SELECT status FROM post_reports WHERE id = ?', [users.reports.auditFailure]); assert.equal(rows[0].status, 'pending'); } finally { pool.getConnection = original; } });
test('Admin audit log pagination resumes without overlap', async () => { const first = await request('/api/v1/admin/audit-logs?limit=1', { cookie: users.cookies.admin }); assert.equal(first.status, 200); assert(first.body.data.nextCursor); const second = await request(`/api/v1/admin/audit-logs?limit=1&cursor=${first.body.data.nextCursor}`, { cookie: users.cookies.admin }); assert.equal(second.status, 200); assert.notEqual(first.body.data.logs[0].id, second.body.data.logs[0].id); });
test('Revoked admin session is rejected on the next protected request', async () => { await execute('Revoke fixture admin session', 'UPDATE users SET session_version = session_version + 1 WHERE id = ?', [users.admin.id]); assert.equal((await request('/api/v1/admin/dashboard/summary', { cookie: users.cookies.admin })).status, 401); });

async function main() {
    let passed = 0;
    try {
        await setup();
        for (const { name, run } of tests) {
            await run(); passed++; console.log(`PASS ${passed}/${tests.length}: ${name}`);
        }
        console.log(`PASS: ${passed}/${tests.length} Admin integration cases.`);
    } catch (e) {
        console.error(`FAIL after ${passed}/${tests.length}: ${e.stack || e.message}`);
        process.exitCode = 1;
    } finally {
        try { await cleanupFixtures(); }
        catch (e) { console.error(`FIXTURE CLEANUP FAILED: ${e.stack || e.message}`); process.exitCode = 1; }
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        await pool.end();
    }
}
main();
