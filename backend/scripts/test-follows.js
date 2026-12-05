'use strict';

// Follow integration suite; run through test-follows.ps1 for a secure prompt.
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
app.use(express.json());
app.use(session({
    name: 'unigo.follows.test.sid',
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
app.use('/api/v1/users', require('../src/routes/user.routes'));
app.use('/api/v1/profiles', require('../src/routes/profile.routes'));

const fixture = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const ids = [];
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
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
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
    const username = `f_${fixture}_${label}`;
    const [result] = await pool.execute(
        `INSERT INTO users (username, email, password_hash, role, is_active)
         VALUES (?, ?, ?, 'user', ?)`,
        [username, `${username}@example.invalid`, 'test-only-no-login', active]
    );
    const id = String(result.insertId);
    ids.push(id);
    const [rows] = await pool.execute(
        'SELECT session_version FROM users WHERE id = ?', [id]
    );
    const version = Number(rows[0].session_version);
    await pool.execute(
        `INSERT INTO profiles (user_id, first_name, last_name, display_name, contact_visibility)
         VALUES (?, 'Follow', ?, ?, 'private')`,
        [id, label, `Public ${label}`]
    );
    return { id, version };
}

async function seedFollow(followerId, followingId, createdAt) {
    await pool.execute(
        'INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        [followerId, followingId, createdAt]
    );
}

async function cleanupFixtures() {
    if (cleaned) return;
    if (ids.length) {
        const marks = ids.map(() => '?').join(',');
        await pool.execute(
            `DELETE FROM follows
             WHERE follower_id IN (${marks}) OR following_id IN (${marks})`,
            [...ids, ...ids]
        );
        await pool.execute(
            `DELETE FROM profiles WHERE user_id IN (${marks})`, ids
        );
        await pool.execute(
            `DELETE FROM users WHERE id IN (${marks})`, ids
        );
    }
    cleaned = true;
}

async function activeFollowerCount(userId) {
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM follows AS f
         INNER JOIN users AS u ON u.id = f.follower_id
         WHERE f.following_id = ? AND u.is_active = 1`,
        [userId]
    );
    return Number(rows[0].total);
}

async function activeFollowingCount(userId) {
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM follows AS f
         INNER JOIN users AS u ON u.id = f.following_id
         WHERE f.follower_id = ? AND u.is_active = 1`,
        [userId]
    );
    return Number(rows[0].total);
}

test('Follow succeeds with contract response', async () => {
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
        success: true,
        message: 'User followed successfully.',
        data: { userId: users.target.id, isFollowing: true, followerCount: 3 }
    });
});

test('Duplicate Follow is idempotent', async () => {
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.followerCount, 3);
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS total FROM follows WHERE follower_id = ? AND following_id = ?',
        [users.actorA.id, users.target.id]
    );
    assert.equal(Number(rows[0].total), 1);
});

test('Unfollow succeeds and returns updated counter', async () => {
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'DELETE', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
        success: true,
        message: 'User unfollowed successfully.',
        data: { userId: users.target.id, isFollowing: false, followerCount: 2 }
    });
});

test('Repeated Unfollow is idempotent', async () => {
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'DELETE', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.followerCount, 2);
});

test('Self-follow returns 409', async () => {
    const r = await request(`/api/v1/users/${users.actorA.id}/follow`, 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 409);
});

test('Invalid user IDs return 400', async () => {
    const invalid = await request('/api/v1/users/nope/follow', 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    const overflow = await request('/api/v1/users/18446744073709551616/followers');
    assert.equal(invalid.status, 400);
    assert.equal(overflow.status, 400);
});

test('Nonexistent target returns 404', async () => {
    const r = await request('/api/v1/users/18446744073709551615/follow', 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 404);
});

test('Inactive target returns 404 and cannot be followed', async () => {
    const r = await request(`/api/v1/users/${users.inactive.id}/follow`, 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    const list = await request(`/api/v1/users/${users.inactive.id}/followers`);
    const following = await request(`/api/v1/users/${users.inactive.id}/following`);
    const summary = await request(`/api/v1/users/${users.inactive.id}/follow-summary`);
    assert.equal(r.status, 404);
    assert.equal(list.status, 404);
    assert.equal(following.status, 404);
    assert.equal(summary.status, 404);
});

test('Inactive requester is rejected by authentication middleware', async () => {
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', users.cookieInactive, {
        headers: users.csrfHeaders
    });
    assert.equal(r.status, 401);
});

test('Unauthenticated mutations return 401', async () => {
    const follow = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', '', {
        headers: users.csrfHeaders
    });
    const unfollow = await request(`/api/v1/users/${users.target.id}/follow`, 'DELETE', '', {
        headers: users.csrfHeaders
    });
    assert.deepEqual([follow.status, unfollow.status], [401, 401]);
});

test('Missing CSRF header rejects both mutations', async () => {
    const follow = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', users.cookieA);
    const unfollow = await request(`/api/v1/users/${users.target.id}/follow`, 'DELETE', users.cookieA);
    assert.deepEqual([follow.status, unfollow.status], [403, 403]);
});

test('Invalid Origin returns 403', async () => {
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', users.cookieA, {
        headers: { ...users.csrfHeaders, Origin: `https://${fixture}.invalid.example` }
    });
    assert.equal(r.status, 403);
});

test('Client userId and role cannot override session identity', async () => {
    const r = await request(`/api/v1/users/${users.targetTwo.id}/follow`, 'PUT', users.cookieA, {
        headers: { ...users.csrfHeaders, 'Content-Type': 'application/json' },
        body: { userId: users.actorB.id, role: 'admin' }
    });
    assert.equal(r.status, 200);
    const [rows] = await pool.execute(
        'SELECT CAST(follower_id AS CHAR) AS followerId FROM follows WHERE following_id = ? AND follower_id IN (?, ?)',
        [users.targetTwo.id, users.actorA.id, users.actorB.id]
    );
    assert.deepEqual(rows.map(row => row.followerId), [users.actorA.id]);
});

test('Concurrent same-user Follow creates one relationship', async () => {
    const targetId = users.targetTwo.id;
    const results = await Promise.all(Array.from({ length: 12 }, () =>
        request(`/api/v1/users/${targetId}/follow`, 'PUT', users.cookieA, {
            headers: users.csrfHeaders
        })
    ));
    assert.ok(results.every(result => result.status === 200));
    const [rows] = await pool.execute(
        'SELECT COUNT(*) AS total FROM follows WHERE follower_id = ? AND following_id = ?',
        [users.actorA.id, targetId]
    );
    assert.equal(Number(rows[0].total), 1);
});

test('Concurrent reciprocal Follow completes without duplicate rows', async () => {
    const results = await Promise.all([
        request(`/api/v1/users/${users.actorB.id}/follow`, 'PUT', users.cookieA, { headers: users.csrfHeaders }),
        request(`/api/v1/users/${users.actorA.id}/follow`, 'PUT', users.cookieB, { headers: users.csrfHeaders })
    ]);
    assert.deepEqual(results.map(result => result.status), [200, 200]);
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM follows
         WHERE (follower_id = ? AND following_id = ?)
            OR (follower_id = ? AND following_id = ?)`,
        [users.actorA.id, users.actorB.id, users.actorB.id, users.actorA.id]
    );
    assert.equal(Number(rows[0].total), 2);
});

test('List Followers returns public account fields', async () => {
    const r = await request(`/api/v1/users/${users.targetTwo.id}/followers`);
    assert.equal(r.status, 200);
    assert.equal(r.body.message, 'Followers retrieved successfully.');
    assert.ok(r.body.data.followers.some(item => item.user.id === users.actorA.id));
    assert.ok(!JSON.stringify(r.body).includes('@example.invalid'));
    for (const item of r.body.data.followers) {
        assert.deepEqual(Object.keys(item.user), ['id', 'username', 'displayName', 'avatarUrl']);
        assert.equal(typeof item.user.id, 'string');
        assert.ok(item.followedAt.endsWith('Z'));
    }
});

test('List Following returns directional relationships', async () => {
    const r = await request(`/api/v1/users/${users.actorA.id}/following`);
    assert.equal(r.status, 200);
    const idsInList = r.body.data.following.map(item => item.user.id);
    assert.ok(idsInList.includes(users.targetTwo.id));
    assert.ok(idsInList.includes(users.actorB.id));
});

test('Both lists paginate in descending stable order', async () => {
    for (const { path, listKey, targetId, direction } of [
        {
            path: `/api/v1/users/${users.target.id}/followers`,
            listKey: 'followers', targetId: users.target.id, direction: 'followers'
        },
        {
            path: `/api/v1/users/${users.actorA.id}/following`,
            listKey: 'following', targetId: users.actorA.id, direction: 'following'
        }
    ]) {
        const first = await request(`${path}?limit=1`);
        assert.equal(first.status, 200);
        assert.equal(first.body.data[listKey].length, 1);
        const actual = [...first.body.data[listKey]];
        let cursor = first.body.data.nextCursor;
        let hasMore = first.body.data.hasMore;
        while (hasMore) {
            assert.ok(cursor);
            const next = await request(`${path}?limit=1&cursor=${encodeURIComponent(cursor)}`);
            assert.equal(next.status, 200);
            actual.push(...next.body.data[listKey]);
            cursor = next.body.data.nextCursor;
            hasMore = next.body.data.hasMore;
        }
        for (let index = 1; index < actual.length; index++) {
            assert.ok(actual[index - 1].followedAt >= actual[index].followedAt);
        }
        const relationshipId = direction === 'followers' ? 'follower_id' : 'following_id';
        const [expected] = await pool.execute(
            `SELECT CAST(f.${relationshipId} AS CHAR) AS id
             FROM follows AS f
             INNER JOIN users AS related ON related.id = f.${relationshipId}
             WHERE f.${direction === 'followers' ? 'following_id' : 'follower_id'} = ?
               AND related.is_active = 1
             ORDER BY f.created_at DESC, f.${relationshipId} DESC`,
            [targetId]
        );
        assert.deepEqual(actual.map(item => item.user.id), expected.map(row => row.id));
    }
});

test('Follow Summary returns authenticated, guest and self states', async () => {
    const signedIn = await request(`/api/v1/users/${users.targetTwo.id}/follow-summary`, 'GET', users.cookieA);
    const guest = await request(`/api/v1/users/${users.targetTwo.id}/follow-summary`);
    const self = await request(`/api/v1/users/${users.actorA.id}/follow-summary`, 'GET', users.cookieA);
    assert.equal(signedIn.status, 200);
    assert.equal(signedIn.body.data.isFollowing, true);
    assert.equal(guest.body.data.isFollowing, null);
    assert.equal(self.body.data.isFollowing, false);
});

test('Profile remains public and Follow Summary counts match active rows', async () => {
    const profile = await request(`/api/v1/profiles/${users.targetTwo.id}`);
    const summary = await request(`/api/v1/users/${users.targetTwo.id}/follow-summary`);
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.profile.userId, users.targetTwo.id);
    assert.ok(!Object.hasOwn(profile.body.data.profile, 'email'));
    assert.equal(summary.body.data.followerCount, await activeFollowerCount(users.targetTwo.id));
    assert.equal(summary.body.data.followingCount, await activeFollowingCount(users.targetTwo.id));
});

test('Guest can read public lists and inactive accounts are omitted', async () => {
    const followers = await request(`/api/v1/users/${users.target.id}/followers`);
    const following = await request(`/api/v1/users/${users.actorB.id}/following`);
    assert.equal(followers.status, 200);
    assert.equal(followers.body.data.followers.some(item => item.user.id === users.inactive.id), false);
    assert.equal(following.body.data.following.some(item => item.user.id === users.inactive.id), false);
});

test('Session version revocation returns 401', async () => {
    await pool.execute('UPDATE users SET session_version = session_version + 1 WHERE id = ?', [users.actorA.id]);
    const r = await request(`/api/v1/users/${users.target.id}/follow`, 'PUT', users.cookieA, {
        headers: users.csrfHeaders
    });
    await pool.execute('UPDATE users SET session_version = ? WHERE id = ?', [users.actorA.version, users.actorA.id]);
    assert.equal(r.status, 401);
});

test('Database PK and counts agree with relationship rows', async () => {
    const [pk] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ?
           AND TABLE_NAME = 'follows'
           AND INDEX_NAME = 'PRIMARY'`,
        [DB_NAME]
    );

    assert.equal(Number(pk[0].total), 2);

    const targetId = users.targetTwo.id;

    const [summary] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM follows
         WHERE follower_id = ?
           AND following_id = ?`,
        [users.actorA.id, targetId]
    );

    assert.equal(Number(summary[0].total), 1);

    const response = await request(
        `/api/v1/users/${targetId}/follow-summary`
    );

    assert.equal(response.status, 200);

    assert.equal(
        response.body.data.followerCount,
        await activeFollowerCount(targetId)
    );

    assert.equal(
        response.body.data.followingCount,
        await activeFollowingCount(targetId)
    );
});
test('Fixture cleanup removes only generated users and their relationships', async () => {
    await cleanupFixtures();
    for (const id of ids) {
        const [userRows] = await pool.execute('SELECT COUNT(*) AS total FROM users WHERE id = ?', [id]);
        const [followRows] = await pool.execute(
            'SELECT COUNT(*) AS total FROM follows WHERE follower_id = ? OR following_id = ?',
            [id, id]
        );
        assert.equal(Number(userRows[0].total), 0);
        assert.equal(Number(followRows[0].total), 0);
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
    users.actorC = await addUser('actor_c');
    users.target = await addUser('target');
    users.targetTwo = await addUser('target_two');
    users.inactive = await addUser('inactive', 0);
    users.inactiveRequester = await addUser('inactive_req', 0);

    await seedFollow(users.actorB.id, users.target.id, '2026-01-01 00:00:00');
    await seedFollow(users.actorC.id, users.target.id, '2026-01-02 00:00:00');
    await seedFollow(users.inactive.id, users.target.id, '2026-01-03 00:00:00');
    await seedFollow(users.actorB.id, users.inactive.id, '2026-01-04 00:00:00');
    await seedFollow(users.target.id, users.actorC.id, '2026-01-05 00:00:00');

    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
    });
    address = `http://127.0.0.1:${server.address().port}`;
    users.cookieA = await createSession(users.actorA);
    users.cookieB = await createSession(users.actorB);
    users.cookieInactive = await createSession(users.inactiveRequester);
    users.csrfHeaders = { 'X-UniGO-CSRF': '1' };
}

async function main() {
    try {
        await setup();
        for (const item of tests) {
            await item.run();
            testsPassed++;
            console.log(`PASS ${testsPassed}/${tests.length}: ${item.name}`);
        }
        console.log(`ALL ${testsPassed} FOLLOW TESTS PASSED`);
    } catch (error) {
        console.error(`FOLLOW TESTS STOPPED after ${testsPassed}/${tests.length}:`, error.message);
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
