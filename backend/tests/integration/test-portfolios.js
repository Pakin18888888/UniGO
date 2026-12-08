'use strict';

// Isolated Portfolio Hub integration tests. Run through test-portfolios.ps1.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mysql = require('mysql2/promise');
const express = require('express');
const session = require('express-session');
const sharp = require('sharp');

const { DB_NAME, DB_USER, connectionOptions } = require('../helpers/test-db-config');

if (process.env.UNIGO_ISOLATED_TEST === '1'
    && (!['unigo_integration_test', 'unigo_account_test'].includes(DB_NAME) || process.env.APP_DB_NAME !== DB_NAME)) {
    throw new Error('Isolated Portfolio tests require matching allowlisted database targets.');
}
if (DB_NAME === 'unigo_account_test' &&
    (process.env.UNIGO_ISOLATED_TEST !== '1' || process.env.APP_DB_NAME !== DB_NAME)) {
    throw new Error('Account-test Portfolio requires explicit isolated mode and matching APP_DB_NAME.');
}

const fixture = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const testStorageDir = path.join(os.tmpdir(), `unigo-portfolio-${fixture}`);
process.env.NODE_ENV = 'test';
process.env.UNIGO_PORTFOLIO_TEST_DIR = testStorageDir;

const pool = mysql.createPool({ ...connectionOptions, connectionLimit: 8 });
const databasePath = require.resolve('../../src/config/database');
require.cache[databasePath] = { id: databasePath, filename: databasePath, loaded: true, exports: { pool } };

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(session({ name: 'unigo.portfolios.test.sid', secret: crypto.randomBytes(48).toString('hex'), resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax' } }));
app.post('/__test/session/:userId/:version', (req, res) => {
    req.session.userId = req.params.userId;
    req.session.sessionVersion = Number(req.params.version);
    req.session.save(error => error ? res.status(500).end() : res.status(204).end());
});
app.use('/api/v1/users', require('../../src/routes/user.routes'));
app.use('/api/v1/portfolios', require('../../src/routes/portfolio.routes'));
app.get('/uploads/portfolio/:filename', require('../../src/middleware/optional-auth').optionalAuth, require('../../src/controllers/portfolio.controller').serveImage);

const users = {};
const userIds = [];
const portfolioIds = [];
const itemIds = [];
const tests = [];
let server;
let baseUrl;
let passed = 0;
let fixturesCleaned = false;
let pngBuffer;

function test(name, run) { tests.push({ name, run }); }
function assertId(label, id) {
    assert.equal(typeof id, 'string', `${label} must be a string.`);
    assert.match(id, /^[1-9][0-9]{0,19}$/, `${label} must be a valid BIGINT UNSIGNED string.`);
    assert(BigInt(id) <= 18446744073709551615n, `${label} exceeds BIGINT UNSIGNED.`);
}
function assertBinds(label, values) {
    assert(Array.isArray(values), `${label} binds must be an array.`);
    const index = values.findIndex(value => value === undefined);
    assert.equal(index, -1, `${label} contains undefined bind at index ${index}.`);
}
async function executeFixture(connection, label, sql, values) {
    assertBinds(label, values);
    return connection.execute(sql, values);
}
async function insertFixture(sql, values, targetIds, label) {
    assertBinds(label, values);
    const connection = await pool.getConnection();
    try {
        await connection.execute(sql, values);
        const [rows] = await connection.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
        const id = rows[0]?.id;
        assertId(label, id);
        targetIds.push(id);
        return id;
    } finally { connection.release(); }
}
async function request(url, { method = 'GET', cookie = '', body, headers = {}, csrf = true } = {}) {
    assert(server?.listening && baseUrl, 'Test server must be listening and baseUrl assigned before HTTP requests.');
    const requestHeaders = { ...headers };
    if (cookie) requestHeaders.Cookie = cookie;
    if (csrf && !['GET', 'HEAD'].includes(method)) requestHeaders['X-UniGO-CSRF'] = '1';
    if (body !== undefined && !(body instanceof FormData)) requestHeaders['Content-Type'] = 'application/json';
    const response = await fetch(baseUrl + url, { method, headers: requestHeaders, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body), redirect: 'manual' });
    let data = null;
    try { data = await response.json(); } catch { /* non-JSON file response */ }
    return { status: response.status, body: data, response };
}
async function createSession(user) {
    assert(server?.listening && baseUrl, 'Start the test server and assign its URL before creating sessions.');
    assertId('Session user ID', user?.id);
    assert(Number.isInteger(user.version), 'Session version must be initialized.');
    const response = await fetch(`${baseUrl}/__test/session/${user.id}/${user.version}`, { method: 'POST' });
    assert.equal(response.status, 204);
    const cookie = response.headers.get('set-cookie');
    assert(cookie, 'Test session response must set a cookie.');
    return cookie.split(';')[0];
}
async function addUser(label, active = 1) {
    const username = `p_${fixture}_${label}`;
    const id = await insertFixture(
        `INSERT INTO users (username, email, password_hash, role, is_active)
         VALUES (?, ?, 'portfolio-test-no-login', 'user', ?)`,
        [username, `${username}@example.invalid`, active], userIds, `User ${label} ID`
    );
    const connection = await pool.getConnection();
    try {
        await executeFixture(connection, `Profile ${label}`, 'INSERT INTO profiles (user_id, first_name, last_name, display_name) VALUES (?, ?, ?, ?)', [id, `First${label}`, `Last${label}`, `Portfolio ${label}`]);
        const [rows] = await executeFixture(connection, `User ${label} session version`, 'SELECT session_version AS version FROM users WHERE id = ?', [id]);
        assert.equal(rows.length, 1);
        return { id, version: Number(rows[0].version) };
    } finally { connection.release(); }
}
async function cleanupFixtures() {
    if (fixturesCleaned) return;
    if (userIds.length) {
        const marks = userIds.map(() => '?').join(',');
        const [ownedPortfolios] = await pool.execute(`SELECT CAST(id AS CHAR) AS id FROM portfolios WHERE user_id IN (${marks})`, userIds);
        for (const row of ownedPortfolios) if (!portfolioIds.includes(row.id)) portfolioIds.push(row.id);
    }
    if (portfolioIds.length) {
        const marks = portfolioIds.map(() => '?').join(',');
        const [ownedItems] = await pool.execute(`SELECT CAST(id AS CHAR) AS id FROM portfolio_items WHERE portfolio_id IN (${marks})`, portfolioIds);
        for (const row of ownedItems) if (!itemIds.includes(row.id)) itemIds.push(row.id);
    }
    if (itemIds.length) {
        const marks = itemIds.map(() => '?').join(',');
        await pool.execute(`DELETE FROM portfolio_items WHERE id IN (${marks})`, itemIds);
    }
    if (portfolioIds.length) {
        const marks = portfolioIds.map(() => '?').join(',');
        await pool.execute(`DELETE FROM portfolios WHERE id IN (${marks})`, portfolioIds);
    }
    if (userIds.length) {
        const marks = userIds.map(() => '?').join(',');
        await pool.execute(`DELETE FROM profiles WHERE user_id IN (${marks})`, userIds);
        await pool.execute(`DELETE FROM users WHERE id IN (${marks})`, userIds);
    }
    const counts = await Promise.all([
        userIds.length ? pool.execute(`SELECT COUNT(*) AS n FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`, userIds) : [[{ n: 0 }]],
        portfolioIds.length ? pool.execute(`SELECT COUNT(*) AS n FROM portfolios WHERE id IN (${portfolioIds.map(() => '?').join(',')})`, portfolioIds) : [[{ n: 0 }]],
        itemIds.length ? pool.execute(`SELECT COUNT(*) AS n FROM portfolio_items WHERE id IN (${itemIds.map(() => '?').join(',')})`, itemIds) : [[{ n: 0 }]]
    ]);
    for (const result of counts) assert.equal(Number(result[0][0].n), 0, 'Fixture cleanup left rows behind.');
    await fs.rm(testStorageDir, { recursive: true, force: true });
    fixturesCleaned = true;
}
async function addPortfolio(user, data = {}) {
    const result = await request('/api/v1/portfolios', { method: 'POST', cookie: user.cookie, body: { title: `Portfolio ${fixture}`, ...data } });
    if (result.status === 201) {
        const id = result.body.data.portfolio.id;
        assertId('Portfolio fixture ID', id);
        portfolioIds.push(id);
        user.portfolioId = id;
    }
    return result;
}
async function addItem(user, title, extra = {}) {
    const result = await request('/api/v1/portfolios/me/items', { method: 'POST', cookie: user.cookie, body: { itemType: 'project', title, ...extra } });
    if (result.status === 201) {
        const id = result.body.data.item.id;
        assertId('Portfolio item fixture ID', id);
        itemIds.push(id);
    }
    return result;
}
async function imageRequest(itemId, userCookie, buffer = pngBuffer, mime = 'image/png', { csrf = true, origin } = {}) {
    const form = new FormData();
    form.append('image', new Blob([buffer], { type: mime }), 'client-filename.png');
    return request(`/api/v1/portfolios/me/items/${itemId}/image`, { method: 'PUT', cookie: userCookie, body: form, csrf, headers: origin ? { Origin: origin } : {} });
}

test('GET my portfolio returns 404 when no portfolio exists', async () => {
    assert.equal((await request('/api/v1/portfolios/me', { cookie: users.noPortfolio.cookie })).status, 404);
});
test('Create Portfolio uses private default and returns string IDs', async () => {
    const r = await addPortfolio(users.owner);
    assert.equal(r.status, 201);
    assertId('Portfolio ID', r.body.data.portfolio.id);
    assert.equal(r.body.data.portfolio.userId, users.owner.id);
    assert.equal(r.body.data.portfolio.visibility, 'private');
});
test('Duplicate portfolio create is rejected without duplicate rows', async () => {
    assert.equal((await addPortfolio(users.owner)).status, 409);
    const [rows] = await pool.execute('SELECT COUNT(*) AS n FROM portfolios WHERE user_id = ?', [users.owner.id]);
    assert.equal(Number(rows[0].n), 1);
});
test('GET my portfolio returns owner data including deletion field', async () => {
    const r = await request('/api/v1/portfolios/me', { cookie: users.owner.cookie });
    assert.equal(r.status, 200);
    assertId('Returned portfolio ID', r.body.data.portfolio.id);
    assert.equal(r.body.data.portfolio.deletedAt, null);
});
test('Private portfolio is not public to Guest or another account', async () => {
    assert.equal((await request(`/api/v1/users/${users.owner.id}/portfolio`)).status, 404);
    assert.equal((await request(`/api/v1/users/${users.owner.id}/portfolio`, { cookie: users.other.cookie })).status, 404);
});
test('Portfolio rejects unknown/protected fields, empty title and invalid visibility', async () => {
    assert.equal((await request('/api/v1/portfolios', { method: 'POST', cookie: users.noPortfolio.cookie, body: { title: 'Bad', userId: users.other.id, role: 'admin' } })).status, 400);
    assert.equal((await request('/api/v1/portfolios', { method: 'POST', cookie: users.noPortfolio.cookie, body: { title: '  ' } })).status, 422);
    assert.equal((await request('/api/v1/portfolios', { method: 'POST', cookie: users.noPortfolio.cookie, body: { title: 'Valid', visibility: 'secret' } })).status, 422);
    assert.equal((await request('/api/v1/portfolios', { method: 'POST', cookie: users.noPortfolio.cookie, body: { title: 'x'.repeat(151) } })).status, 422);
});
test('Owner updates portfolio while non-owner sees only own missing resource', async () => {
    const updated = await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: { title: `Updated ${fixture}`, summary: 'ภาษาไทย and English', visibility: 'public' } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.portfolio.visibility, 'public');
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.other.cookie, body: { title: 'Spoof' } })).status, 404);
});
test('Public portfolio detail exposes public fields only to Guest', async () => {
    const r = await request(`/api/v1/users/${users.owner.id}/portfolio`);
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.body.data.portfolio).sort(), ['createdAt', 'id', 'summary', 'title', 'updatedAt', 'userId', 'visibility'].sort());
    assert.equal(r.body.data.portfolio.visibility, 'public');
});
test('Public portfolio rejects invalid and unavailable users', async () => {
    assert.equal((await request('/api/v1/users/0/portfolio')).status, 400);
    assert.equal((await request('/api/v1/users/18446744073709551616/portfolio')).status, 400);
    assert.equal((await request(`/api/v1/users/${users.inactive.id}/portfolio`)).status, 404);
    assert.equal((await request(`/api/v1/users/${users.inactive.id}/portfolio/items`)).status, 404);
});
test('Public portfolio directory returns only safe active public rows with a cover preview', async () => {
    const r = await request('/api/v1/portfolios?limit=50');
    assert.equal(r.status, 200);
    const result = r.body.data;
    assert(Array.isArray(result.portfolios));
    const listed = result.portfolios.find(item => item.id === users.directoryPublic.portfolioId);
    assert(listed, 'The public fixture portfolio should be discoverable.');
    assertId('Directory portfolio ID', listed.id);
    assertId('Directory user ID', listed.userId);
    assert.equal(listed.visibility, 'public');
    assert.equal(listed.coverUrl, users.directoryPublic.imageUrl);
    assert.deepEqual(Object.keys(listed).sort(), ['createdAt', 'coverUrl', 'id', 'owner', 'summary', 'title', 'userId', 'visibility'].sort());
    assert.deepEqual(Object.keys(listed.owner).sort(), ['avatarUrl', 'displayName', 'id', 'username'].sort());
    assert(!Object.hasOwn(listed.owner, 'email'));
    assert(!Object.hasOwn(listed.owner, 'role'));
    assert(!Object.hasOwn(listed, 'imageKey'));
    const ids = result.portfolios.map(item => item.id);
    assert(!ids.includes(users.directoryPrivate.portfolioId), 'Private portfolio must not be listed.');
    assert(!ids.includes(users.inactivePortfolio), 'Inactive owner portfolio must not be listed.');
    const removedItem = await request(`/api/v1/portfolios/me/items/${users.directoryPublic.deletedItem}`, { method: 'DELETE', cookie: users.directoryPublic.cookie });
    assert.equal(removedItem.status, 200);
    assert.equal((await request(users.directoryPublic.deletedItemImageUrl)).status, 404);
    const itemList = await request(`/api/v1/users/${users.directoryPublic.id}/portfolio/items`);
    assert.equal(itemList.status, 200);
    assert(itemList.body.data.items.some(item => item.id === users.directoryPublic.firstItem));
    assert(!itemList.body.data.items.some(item => item.id === users.directoryPublic.deletedItem));
    assert(itemList.body.data.items.every(item => !Object.hasOwn(item, 'imageKey') && !Object.hasOwn(item, 'deletedAt')));
});
test('Public portfolio directory validates bounded pagination and uses a stable cursor', async () => {
    for (const query of ['limit=0', 'limit=51', 'limit=1.5', 'limit=1%20OR%201%3D1', 'cursor=invalid', 'limit=2&unknown=x']) {
        assert.equal((await request(`/api/v1/portfolios?${query}`)).status, 400, `Query ${query} should be rejected.`);
    }
    const first = await request('/api/v1/portfolios?limit=1');
    assert.equal(first.status, 200);
    assert.equal(first.body.data.portfolios.length, 1);
    assert.equal(typeof first.body.data.portfolios[0].id, 'string');
    assert.equal(first.body.data.hasMore, true);
    assert.equal(typeof first.body.data.nextCursor, 'string');
    const second = await request(`/api/v1/portfolios?limit=1&cursor=${encodeURIComponent(first.body.data.nextCursor)}`);
    assert.equal(second.status, 200);
    assert.equal(second.body.data.portfolios.length, 1);
    assert.notEqual(second.body.data.portfolios[0].id, first.body.data.portfolios[0].id);
});
test('Portfolio visibility changes refresh public detail, directory, item and image access', async () => {
    const user = users.directoryPrivate;
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio`)).status, 404);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio/items`)).status, 404);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio`, { cookie: users.other.cookie })).status, 404);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio/items`, { cookie: users.other.cookie })).status, 404);
    assert.equal((await request(user.imageUrl)).status, 404);
    assert.equal((await request(user.imageUrl, { cookie: users.other.cookie })).status, 404);
    const ownerPrivateImage = await request(user.imageUrl, { cookie: user.cookie });
    assert.equal(ownerPrivateImage.status, 200);
    assert.equal(ownerPrivateImage.response.headers.get('cache-control'), 'private, no-store');

    const publicResult = await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: user.cookie, body: { visibility: 'public' } });
    assert.equal(publicResult.status, 200);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio`)).status, 200);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio/items`)).status, 200);
    const publicImage = await request(user.imageUrl);
    assert.equal(publicImage.status, 200);
    assert.equal(publicImage.response.headers.get('cache-control'), 'private, no-store');
    assert.equal((await request(user.imageUrl, { cookie: users.other.cookie })).status, 200);
    assert((await request('/api/v1/portfolios?limit=50')).body.data.portfolios.some(item => item.id === user.portfolioId));

    const privateResult = await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: user.cookie, body: { visibility: 'private' } });
    assert.equal(privateResult.status, 200);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio`)).status, 404);
    assert.equal((await request(`/api/v1/users/${user.id}/portfolio/items`)).status, 404);
    assert.equal((await request('/api/v1/portfolios?limit=50')).body.data.portfolios.some(item => item.id === user.portfolioId), false);
    assert.equal((await request(user.imageUrl)).status, 404);
    assert.equal((await request(user.imageUrl, { cookie: users.other.cookie })).status, 404);
    assert.equal((await request(user.imageUrl, { cookie: user.cookie })).status, 200);
});
test('Deleted portfolios and inactive owners disappear from the public directory and image route', async () => {
    const deleted = await request('/api/v1/portfolios/me', { method: 'DELETE', cookie: users.directoryDeleted.cookie });
    assert.equal(deleted.status, 200);
    const list = await request('/api/v1/portfolios?limit=50');
    assert.equal(list.status, 200);
    assert(!list.body.data.portfolios.some(item => item.id === users.directoryDeleted.portfolioId));
    assert.equal((await request(`/api/v1/users/${users.directoryDeleted.id}/portfolio`)).status, 404);
    assert.equal((await request(`/api/v1/users/${users.directoryDeleted.id}/portfolio/items`)).status, 404);
    assert.equal((await request(users.directoryDeleted.imageUrl)).status, 404);

    await pool.execute('UPDATE users SET is_active = 0 WHERE id = ?', [users.directoryPublic.id]);
    try {
        const inactive = await request('/api/v1/portfolios?limit=50');
        assert.equal(inactive.status, 200);
        assert(!inactive.body.data.portfolios.some(item => item.id === users.directoryPublic.portfolioId));
        assert.equal((await request(`/api/v1/users/${users.directoryPublic.id}/portfolio`)).status, 404);
        assert.equal((await request(`/api/v1/users/${users.directoryPublic.id}/portfolio/items`)).status, 404);
        assert.equal((await request(users.directoryPublic.imageUrl)).status, 404);
    } finally {
        await pool.execute('UPDATE users SET is_active = 1 WHERE id = ?', [users.directoryPublic.id]);
    }
});
test('Update validates fields and unknown protected keys', async () => {
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: {} })).status, 400);
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: { userId: users.other.id } })).status, 400);
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: { title: null } })).status, 422);
});
test('Create item validates item type, title, URL and protected fields', async () => {
    assert.equal((await addItem(users.owner, 'bad', { itemType: 'unknown' })).status, 422);
    assert.equal((await addItem(users.owner, '  ')).status, 422);
    assert.equal((await addItem(users.owner, 'bad', { externalUrl: 'javascript:alert(1)' })).status, 422);
    assert.equal((await request('/api/v1/portfolios/me/items', { method: 'POST', cookie: users.owner.cookie, body: { itemType: 'project', title: 'Spoof', portfolioId: '1' } })).status, 400);
});
test('Create and list owner portfolio items in stable order', async () => {
    const first = await addItem(users.owner, `First ${fixture}`, { description: 'ภาษาไทย / English', externalUrl: 'https://example.invalid/a' });
    const second = await addItem(users.owner, `Second ${fixture}`);
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assertId('Item ID', first.body.data.item.id);
    assert.equal(first.body.data.item.imageUrl, null);
    users.firstItem = first.body.data.item.id;
    users.secondItem = second.body.data.item.id;
    const list = await request('/api/v1/portfolios/me/items', { cookie: users.owner.cookie });
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.data.items.map(item => item.id), [users.firstItem, users.secondItem]);
});
test('Portfolio item IDs cannot cross portfolio ownership boundaries', async () => {
    const portfolio = await addPortfolio(users.other);
    assert.equal(portfolio.status, 201);
    const foreign = await addItem(users.other, `Foreign ${fixture}`);
    assert.equal(foreign.status, 201);
    users.otherItem = foreign.body.data.item.id;
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.otherItem}`, { method: 'PATCH', cookie: users.owner.cookie, body: { title: 'Hijack' } })).status, 404);
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.otherItem}`, { method: 'DELETE', cookie: users.owner.cookie })).status, 404);
    assert.equal((await request('/api/v1/portfolios/me/items/order', { method: 'PUT', cookie: users.owner.cookie, body: { itemIds: [users.firstItem, users.secondItem, users.otherItem] } })).status, 409);
});
test('Public item list returns only public safe fields', async () => {
    const r = await request(`/api/v1/users/${users.owner.id}/portfolio/items`);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.items.length, 2);
    assert(!Object.hasOwn(r.body.data.items[0], 'portfolioId'));
    assert(!Object.hasOwn(r.body.data.items[0], 'deletedAt'));
    assert(!Object.hasOwn(r.body.data.items[0], 'imageKey'));
});
test('Item update verifies owner, parent relationship and editable fields', async () => {
    const r = await request(`/api/v1/portfolios/me/items/${users.firstItem}`, { method: 'PATCH', cookie: users.owner.cookie, body: { title: 'Updated project', description: null, externalUrl: null } });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.item.description, null);
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.firstItem}`, { method: 'PATCH', cookie: users.other.cookie, body: { title: 'Unauthorized' } })).status, 404);
    assert.equal((await request('/api/v1/portfolios/me/items/not-an-id', { method: 'PATCH', cookie: users.owner.cookie, body: { title: 'Invalid' } })).status, 400);
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.firstItem}`, { method: 'PATCH', cookie: users.owner.cookie, body: { imageKey: 'spoof' } })).status, 400);
});
test('Reorder requires the full active set and updates stable order transactionally', async () => {
    const r = await request('/api/v1/portfolios/me/items/order', { method: 'PUT', cookie: users.owner.cookie, body: { itemIds: [users.secondItem, users.firstItem] } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.itemIds, [users.secondItem, users.firstItem]);
    const list = await request('/api/v1/portfolios/me/items', { cookie: users.owner.cookie });
    assert.deepEqual(list.body.data.items.map(item => item.id), [users.secondItem, users.firstItem]);
    assert.equal((await request('/api/v1/portfolios/me/items/order', { method: 'PUT', cookie: users.owner.cookie, body: { itemIds: [users.firstItem, users.firstItem] } })).status, 400);
    assert.equal((await request('/api/v1/portfolios/me/items/order', { method: 'PUT', cookie: users.owner.cookie, body: { itemIds: [users.firstItem] } })).status, 409);
});
test('Concurrent item creation serializes ownership and produces distinct rows', async () => {
    const pair = await Promise.all([addItem(users.owner, `Concurrent A ${fixture}`), addItem(users.owner, `Concurrent B ${fixture}`)]);
    assert(pair.every(r => r.status === 201));
    assert.notEqual(pair[0].body.data.item.id, pair[1].body.data.item.id);
});
test('Portfolio item image upload validates content and is private to owner', async () => {
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: { visibility: 'private' } })).status, 200);
    assert.equal((await request(`/api/v1/users/${users.owner.id}/portfolio/items`)).status, 404);
    const valid = await imageRequest(users.firstItem, users.owner.cookie);
    assert.equal(valid.status, 200);
    assert.match(valid.body.data.imageUrl, /^\/uploads\/portfolio\/[0-9a-f-]+\.webp$/i);
    users.imageUrl = valid.body.data.imageUrl;
    const guest = await request(users.imageUrl);
    assert.equal(guest.status, 404);
    const owner = await request(users.imageUrl, { cookie: users.owner.cookie });
    assert.equal(owner.status, 200);
    assert.match(owner.response.headers.get('content-type'), /^image\/webp/);
});
test('Image endpoint rejects missing CSRF, invalid Origin, unsupported and corrupt files', async () => {
    assert.equal((await imageRequest(users.firstItem, users.owner.cookie, pngBuffer, 'image/png', { csrf: false })).status, 403);
    assert.equal((await imageRequest(users.firstItem, users.owner.cookie, pngBuffer, 'image/png', { origin: 'https://invalid.example' })).status, 403);
    assert.equal((await imageRequest(users.firstItem, users.owner.cookie, pngBuffer, 'image/jpeg')).status, 415);
    assert.equal((await imageRequest(users.firstItem, users.owner.cookie, Buffer.from('not an image'), 'image/png')).status, 422);
    const missing = await request(`/api/v1/portfolios/me/items/${users.firstItem}/image`, { method: 'PUT', cookie: users.owner.cookie, body: new FormData() });
    assert.equal(missing.status, 400);
    const large = await imageRequest(users.firstItem, users.owner.cookie, Buffer.alloc(5 * 1024 * 1024 + 1));
    assert.equal(large.status, 413);
    assert.equal((await request(users.imageUrl, { cookie: users.owner.cookie })).status, 200);
});
test('Image delete removes the reference and stored file', async () => {
    const filePath = path.join(testStorageDir, path.basename(users.imageUrl));
    const r = await request(`/api/v1/portfolios/me/items/${users.firstItem}/image`, { method: 'DELETE', cookie: users.owner.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.imageUrl, null);
    await assert.rejects(fs.access(filePath), { code: 'ENOENT' });
});
test('Item delete soft-deletes, hides publicly and owner can include deleted', async () => {
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.firstItem}`, { method: 'DELETE', cookie: users.owner.cookie })).status, 200);
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.firstItem}`, { method: 'DELETE', cookie: users.owner.cookie })).status, 200);
    const active = await request('/api/v1/portfolios/me/items', { cookie: users.owner.cookie });
    assert(!active.body.data.items.some(item => item.id === users.firstItem));
    const all = await request('/api/v1/portfolios/me/items?includeDeleted=true', { cookie: users.owner.cookie });
    assert(all.body.data.items.some(item => item.id === users.firstItem && item.deletedAt));
    assert.equal((await request('/api/v1/portfolios/me/items?includeDeleted=yes', { cookie: users.owner.cookie })).status, 400);
});
test('Item restore preserves ID and rejects active/non-owned items', async () => {
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.secondItem}/restore`, { method: 'POST', cookie: users.owner.cookie })).status, 409);
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.firstItem}/restore`, { method: 'POST', cookie: users.other.cookie })).status, 404);
    const r = await request(`/api/v1/portfolios/me/items/${users.firstItem}/restore`, { method: 'POST', cookie: users.owner.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.item.id, users.firstItem);
});
test('Portfolio delete soft-deletes, hides public resources and retains items', async () => {
    assert.equal((await request('/api/v1/portfolios/me', { method: 'DELETE', cookie: users.owner.cookie })).status, 200);
    assert.equal((await request('/api/v1/portfolios/me', { method: 'DELETE', cookie: users.owner.cookie })).status, 200);
    assert.equal((await addPortfolio(users.owner)).status, 409);
    assert.equal((await addItem(users.owner, 'Blocked while portfolio deleted')).status, 409);
    assert.equal((await request(`/api/v1/portfolios/me/items/${users.firstItem}`, { method: 'PATCH', cookie: users.owner.cookie, body: { title: 'Blocked' } })).status, 409);
    assert.equal((await request(`/api/v1/users/${users.owner.id}/portfolio`)).status, 404);
    assert.equal((await request(`/api/v1/users/${users.owner.id}/portfolio/items`)).status, 404);
    assert.equal((await request('/api/v1/portfolios/me/items', { cookie: users.owner.cookie })).status, 404);
    const mine = await request('/api/v1/portfolios/me', { cookie: users.owner.cookie });
    assert(mine.body.data.portfolio.deletedAt);
    const [items] = await pool.execute('SELECT COUNT(*) AS n FROM portfolio_items WHERE portfolio_id = (SELECT id FROM portfolios WHERE user_id = ?)', [users.owner.id]);
    assert(Number(items[0].n) >= 4);
});
test('Restore portfolio retains ID/items and resets visibility to private', async () => {
    const r = await request('/api/v1/portfolios/me/restore', { method: 'POST', cookie: users.owner.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.portfolio.id, users.owner.portfolioId);
    assert.equal(r.body.data.portfolio.visibility, 'private');
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, deleted_at AS deletedAt, visibility
         FROM portfolios WHERE user_id = ?`,
        [users.owner.id]
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, users.owner.portfolioId);
    assert.equal(rows[0].deletedAt, null);
    assert.equal(rows[0].visibility, 'private');
    assert.equal((await request(`/api/v1/users/${users.owner.id}/portfolio`)).status, 404);
    assert.equal((await request('/api/v1/portfolios/me/items', { cookie: users.owner.cookie })).status, 200);
});
test('Portfolio restore rejects a portfolio that is not deleted', async () => {
    assert.equal((await request('/api/v1/portfolios/me/restore', { method: 'POST', cookie: users.owner.cookie })).status, 409);
});
test('Concurrent portfolio creates are serialized by the user lock', async () => {
    const pair = await Promise.all([addPortfolio(users.racer), addPortfolio(users.racer)]);
    assert.deepEqual(pair.map(r => r.status).sort(), [201, 409]);
});
test('Unauthenticated mutations and inactive/session-revoked users are rejected', async () => {
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', body: { title: 'Unauthenticated' } })).status, 401);
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: { title: 'Missing CSRF' }, csrf: false })).status, 403);
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.owner.cookie, body: { title: 'Invalid origin' }, headers: { Origin: 'https://invalid.example' } })).status, 403);
    await pool.execute('UPDATE users SET is_active = 0 WHERE id = ?', [users.inactive.id]);
    assert.equal((await request('/api/v1/portfolios', { method: 'POST', cookie: users.inactive.cookie, body: { title: 'Inactive' } })).status, 401);
    await pool.execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [users.other.id]);
    assert.equal((await request('/api/v1/portfolios/me', { method: 'PATCH', cookie: users.other.cookie, body: { title: 'Revoked' } })).status, 401);
});
test('Foreign key prevents deleting a user with a portfolio', async () => {
    await assert.rejects(pool.execute('DELETE FROM users WHERE id = ?', [users.owner.id]), error => error.code === 'ER_ROW_IS_REFERENCED_2');
});
test('Isolated item rate limit still returns HTTP 429 after 30 requests', async () => {
    const statuses = [];
    for (let index = 0; index < 31; index++) {
        const result = await request('/api/v1/portfolios/me/items', {
            method: 'POST',
            cookie: users.rateLimit.cookie,
            body: {}
        });
        statuses.push(result.status);
    }
    assert.deepEqual(statuses.slice(0, 30), Array(30).fill(422));
    assert.equal(statuses[30], 429);
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS itemCount FROM portfolio_items WHERE portfolio_id IN (SELECT id FROM portfolios WHERE user_id = ?)',
        [users.rateLimit.id]
    );
    assert.equal(Number(rows[0].itemCount), 0);
});
test('Database consistency and cleanup cover only fixtures from this run', async () => {
    const [rows] = await pool.execute(
        `SELECT (SELECT COUNT(*) FROM users WHERE id IN (${userIds.map(() => '?').join(',')})) AS users,
                (SELECT COUNT(*) FROM portfolios WHERE id IN (${portfolioIds.map(() => '?').join(',')})) AS portfolios,
                (SELECT COUNT(*) FROM portfolio_items WHERE id IN (${itemIds.map(() => '?').join(',')})) AS items`,
        [...userIds, ...portfolioIds, ...itemIds]
    );
    assert.equal(Number(rows[0].users), userIds.length);
    assert.equal(Number(rows[0].portfolios), portfolioIds.length);
    assert.equal(Number(rows[0].items), itemIds.length);
    await cleanupFixtures();
});

async function setup() {
    const [identity] = await pool.query('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
    assert.equal(identity[0].db, DB_NAME, 'Refusing to run outside the test database.');
    assert.equal(identity[0].account, `${DB_USER}@${connectionOptions.host}`);
    assert.match(String(identity[0].version), /^10\.11\.16-MariaDB/i, 'Portfolio tests require the verified MariaDB 10.11.16 runtime.');
    users.owner = await addUser('owner');
    users.other = await addUser('other');
    users.inactive = await addUser('inactive', 0);
    users.inactivePortfolio = await insertFixture(
        "INSERT INTO portfolios (user_id, title, visibility) VALUES (?, ?, 'public')",
        [users.inactive.id, `Inactive ${fixture}`], portfolioIds, 'Inactive account portfolio ID'
    );
    users.noPortfolio = await addUser('none');
    users.racer = await addUser('racer');
    users.directoryPublic = await addUser('directory-public');
    users.directoryPrivate = await addUser('directory-private');
    users.directoryDeleted = await addUser('directory-deleted');
    users.rateLimit = await addUser('rate-limit-probe');
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    assert(server.listening && new URL(baseUrl).port, 'Test server URL must be ready before creating sessions.');
    users.owner.cookie = await createSession(users.owner);
    users.other.cookie = await createSession(users.other);
    users.inactive.cookie = await createSession(users.inactive);
    users.noPortfolio.cookie = await createSession(users.noPortfolio);
    users.racer.cookie = await createSession(users.racer);
    users.directoryPublic.cookie = await createSession(users.directoryPublic);
    users.directoryPrivate.cookie = await createSession(users.directoryPrivate);
    users.directoryDeleted.cookie = await createSession(users.directoryDeleted);
    users.rateLimit.cookie = await createSession(users.rateLimit);
    pngBuffer = await sharp({ create: { width: 2, height: 2, channels: 4, background: { r: 25, g: 120, b: 210, alpha: 1 } } }).png().toBuffer();

    for (const [user, title, visibility] of [
        [users.directoryPublic, `Public directory ${fixture}`, 'public'],
        [users.directoryPrivate, `Private directory ${fixture}`, 'private'],
        [users.directoryDeleted, `Deleted directory ${fixture}`, 'public']
    ]) {
        const portfolio = await addPortfolio(user, { title, visibility });
        assert.equal(portfolio.status, 201, `Unable to create ${visibility} directory fixture.`);
    }
    const directoryFirstItem = await addItem(users.directoryPublic, `Directory cover ${fixture}`);
    const directoryDeletedItem = await addItem(users.directoryPublic, `Directory deleted item ${fixture}`);
    assert.equal(directoryFirstItem.status, 201);
    assert.equal(directoryDeletedItem.status, 201);
    users.directoryPublic.firstItem = directoryFirstItem.body.data.item.id;
    users.directoryPublic.deletedItem = directoryDeletedItem.body.data.item.id;
    const directoryPublicImage = await imageRequest(users.directoryPublic.firstItem, users.directoryPublic.cookie);
    assert.equal(directoryPublicImage.status, 200);
    users.directoryPublic.imageUrl = directoryPublicImage.body.data.imageUrl;
    const directoryDeletedItemImage = await imageRequest(users.directoryPublic.deletedItem, users.directoryPublic.cookie);
    assert.equal(directoryDeletedItemImage.status, 200);
    users.directoryPublic.deletedItemImageUrl = directoryDeletedItemImage.body.data.imageUrl;
    const privateItem = await addItem(users.directoryPrivate, `Private directory item ${fixture}`);
    assert.equal(privateItem.status, 201);
    users.directoryPrivate.itemId = privateItem.body.data.item.id;
    const directoryPrivateImage = await imageRequest(users.directoryPrivate.itemId, users.directoryPrivate.cookie);
    assert.equal(directoryPrivateImage.status, 200);
    users.directoryPrivate.imageUrl = directoryPrivateImage.body.data.imageUrl;
    assert.match(users.directoryPublic.imageUrl, /^\/uploads\/portfolio\/[0-9a-f-]+\.webp$/i);
    assert.match(users.directoryPrivate.imageUrl, /^\/uploads\/portfolio\/[0-9a-f-]+\.webp$/i);

    const deletedPortfolioItem = await addItem(users.directoryDeleted, `Deleted directory image ${fixture}`);
    assert.equal(deletedPortfolioItem.status, 201);
    const deletedPortfolioImage = await imageRequest(deletedPortfolioItem.body.data.item.id, users.directoryDeleted.cookie);
    assert.equal(deletedPortfolioImage.status, 200);
    users.directoryDeleted.imageUrl = deletedPortfolioImage.body.data.imageUrl;
}

async function main() {
    try {
        await setup();
        for (const item of tests) {
            await item.run();
            passed++;
            console.log(`PASS ${passed}/${tests.length}: ${item.name}`);
        }
        console.log(`ALL ${passed} PORTFOLIO TESTS PASSED`);
    } catch (error) {
        console.error(`TESTS STOPPED after ${passed}/${tests.length}:`, error.stack || error.message);
        process.exitCode = 1;
    } finally {
        try { await cleanupFixtures(); }
        catch (error) { console.error('Portfolio fixture cleanup failed:', error.stack || error.message); process.exitCode = 1; }
        if (server) await new Promise(resolve => server.close(resolve));
        await pool.end();
        delete process.env.UNIGO_PORTFOLIO_TEST_DIR;
    }
}

main();
