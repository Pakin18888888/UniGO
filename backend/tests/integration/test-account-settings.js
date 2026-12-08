'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const { io } = require('socket.io-client');
const { pool: runtimePool } = require('../../src/config/database');
const { resetPassword } = require('../../src/services/password-reset.service');

const expectedDatabase = process.env.UNIGO_ACCOUNT_TEST_DATABASE || 'unigo_integration_test';
assertTest(['unigo_integration_test', 'unigo_account_test'].includes(expectedDatabase), 'Database is not allowlisted');
const baseUrl = process.env.UNIGO_ACCOUNT_TEST_BASE_URL || 'http://127.0.0.1:3112';
const origin = new URL(baseUrl).origin;
const resultRows = [];
const fixtureRows = [];
const roomIds = new Set();
const avatarFiles = new Set();
let db;
let dbIdentity;
let accountA;
let accountB;
let cookieA;
let cookieB;
let roomId;
let socketA;
let socketB;

function assertTest(condition, message) {
  if (!condition) throw new Error(message);
}

async function test(name, run) {
  try {
    await run();
    resultRows.push({ name, ok: true });
    process.stdout.write(`PASS ${name}\n`);
    return true;
  } catch (error) {
    resultRows.push({ name, ok: false });
    process.stdout.write(`FAIL ${name}: ${String(error?.message || 'test failed').slice(0, 240)}\n`);
    return false;
  }
}

function dbConfig() {
  const required = ['APP_DB_HOST', 'APP_DB_PORT', 'APP_DB_USER', 'APP_DB_PASSWORD', 'APP_DB_NAME'];
  for (const key of required) assertTest(process.env[key], `Missing isolated setting ${key}`);
  assertTest(process.env.UNIGO_ISOLATED_TEST === '1', 'UNIGO_ISOLATED_TEST=1 is required');
  assertTest(process.env.APP_DB_NAME === expectedDatabase && ['unigo_integration_test','unigo_account_test'].includes(expectedDatabase), 'Refusing non-allowlisted isolated database');
  assertTest(!/^(root|unigo_app)$/i.test(process.env.APP_DB_USER), 'Dedicated isolated runtime account required');
  return {
    host: process.env.APP_DB_HOST,
    port: Number(process.env.APP_DB_PORT),
    user: process.env.APP_DB_USER,
    password: process.env.APP_DB_PASSWORD,
    database: expectedDatabase,
    charset: 'utf8mb4',
  };
}

async function verifyDatabase() {
  db ||= await mysql.createConnection(dbConfig());
  const [[identity]] = await db.query('SELECT DATABASE() AS databaseName, CURRENT_USER() AS accountName, VERSION() AS version');
  assertTest(identity.databaseName === expectedDatabase, 'Connected database name does not match isolated target');
  assertTest(/mariadb/i.test(identity.version), 'Isolated MariaDB server required');
  assertTest(String(identity.accountName).split('@')[0].toLowerCase() === process.env.APP_DB_USER.toLowerCase(), 'Connected account does not match prompted account');
  const [[counts]] = await db.query(`
    SELECT
      (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE') AS tableCount,
      (SELECT COUNT(*) FROM schema_migrations) AS migrationCount
  `);
  assertTest(Number(counts.tableCount) === 26 && Number(counts.migrationCount) === 25, 'Integrated isolated schema identity mismatch');
  dbIdentity = { databaseName: identity.databaseName, accountName: identity.accountName };
  return identity;
}

function request(route, options = {}) {
  const target = new URL(route, baseUrl);
  const method = String(options.method || 'GET').toUpperCase();
  const headers = { Accept: 'application/json' };
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.origin !== false) headers.Origin = options.origin || origin;
  if (options.csrf) headers['X-UniGO-CSRF'] = '1';
  let body;
  if (options.multipart) {
    body = options.multipart.body;
    headers['Content-Type'] = `multipart/form-data; boundary=${options.multipart.boundary}`;
  } else if (options.json !== undefined && method !== 'GET' && method !== 'HEAD') {
    body = Buffer.from(JSON.stringify(options.json));
    headers['Content-Type'] = 'application/json';
  }
  if (body) headers['Content-Length'] = String(body.length);

  return new Promise((resolve, reject) => {
    const req = http.request(target, { method, headers, timeout: 15000 }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let payload = null;
        try { if (text) payload = JSON.parse(text); } catch { /* status is still retained for diagnostics */ }
        resolve({ status: res.statusCode || 0, payload, headers: res.headers });
      });
    });
    req.on('timeout', () => req.destroy(new Error('HTTP request timed out')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function sessionCookie(headers) {
  const values = headers['set-cookie'] || [];
  const cookie = values.find(value => /^unigo\.sid=/i.test(value || ''));
  return cookie ? cookie.split(';', 1)[0] : '';
}

async function login(identifier, password) {
  const response = await request('/api/v1/auth/login', {
    method: 'POST', json: { identifier, password }, csrf: true,
  });
  if (response.status === 200) {
    const cookie = sessionCookie(response.headers);
    assertTest(cookie, 'Login response did not issue a session cookie');
    return { response, cookie };
  }
  return { response, cookie: '' };
}

function randomId() { return crypto.randomBytes(7).toString('hex'); }

function socketConnect(cookie) {
  return new Promise((resolve, reject) => {
    const socket = io(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 8000,
      extraHeaders: { Cookie: cookie, Origin: origin },
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Socket connection timed out'));
    }, 10000);
    socket.once('connect', () => { clearTimeout(timer); resolve(socket); });
    socket.once('connect_error', error => { clearTimeout(timer); socket.close(); reject(new Error(`Socket connect rejected: ${error.message}`)); });
  });
}

function socketAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) return reject(new Error('Socket is not connected'));
    socket.timeout(5000).emit(event, payload, (error, result) => {
      if (error) return reject(new Error(`${event} acknowledgement timed out`));
      resolve(result);
    });
  });
}

function waitForDisconnect(socket, timeout = 5000) {
  if (!socket?.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('disconnect', onDisconnect);
      reject(new Error('Expected socket disconnect did not occur'));
    }, timeout);
    function onDisconnect() { clearTimeout(timer); resolve(); }
    socket.once('disconnect', onDisconnect);
  });
}

function makeMultipart(boundary, filename, mime, bytes) {
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="avatar"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`),
    bytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { boundary, body };
}

async function cleanup() {
  const failures = [];
  for (const socket of [socketA, socketB]) {
    try { socket?.disconnect(); }
    catch (error) { failures.push(`socket close: ${error.message}`); }
  }
  const deletedUserIds = new Set();
  let transactionOpen = false;
  try {
    if (db && dbIdentity) {
      const [[identity]] = await db.query('SELECT DATABASE() AS databaseName, CURRENT_USER() AS accountName');
      assertTest(identity.databaseName === expectedDatabase && identity.accountName === dbIdentity.accountName,
        'Cleanup refused: isolated DB identity changed');
      await db.beginTransaction();
      transactionOpen = true;
      try {
        if (accountA?.id && accountB?.id) {
          const [pairRooms] = await db.execute(
            `SELECT r.id FROM chat_rooms r
             WHERE r.direct_key = ?
               AND EXISTS (SELECT 1 FROM chat_participants a WHERE a.room_id = r.id AND a.user_id = ?)
               AND EXISTS (SELECT 1 FROM chat_participants b WHERE b.room_id = r.id AND b.user_id = ?)
             FOR UPDATE`,
            [[accountA.id, accountB.id].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1).join(':').replace(/^0+(?=\d)/, ''), accountA.id, accountB.id]
          );
          pairRooms.forEach(row => roomIds.add(String(row.id)));
        }
        const expectedDirectKey = accountA?.id && accountB?.id
          ? [accountA.id, accountB.id].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1).join(':').replace(/^0+(?=\d)/, '')
          : null;
        for (const id of roomIds) {
          const [rooms] = await db.execute(
            `SELECT CAST(r.id AS CHAR) AS id, CAST(r.created_by AS CHAR) AS createdBy, r.direct_key
             FROM chat_rooms r
             WHERE r.id = ? AND r.room_type = 'direct' AND r.direct_key = ? AND (r.created_by IN (?, ?) OR EXISTS (
               SELECT 1 FROM chat_participants cp WHERE cp.room_id = r.id AND cp.user_id IN (?, ?)
             )) FOR UPDATE`,
            [id, expectedDirectKey || '', accountA?.id || '0', accountB?.id || '0', accountA?.id || '0', accountB?.id || '0']
          );
          if (rooms.length === 1) {
            const [members] = await db.execute(
              'SELECT CAST(user_id AS CHAR) AS userId FROM chat_participants WHERE room_id = ? FOR UPDATE',
              [String(id)]
            );
            const allowedIds = new Set([accountA?.id, accountB?.id].filter(Boolean).map(String));
            assertTest(members.length > 0 && members.every(member => allowedIds.has(member.userId)) &&
              (rooms[0].createdBy === null || allowedIds.has(rooms[0].createdBy)),
              'Cleanup refused: direct room contains a non-fixture participant');
            await db.execute('DELETE FROM chat_messages WHERE room_id = ?', [String(id)]);
            await db.execute('DELETE FROM chat_participants WHERE room_id = ?', [String(id)]);
            await db.execute('DELETE FROM chat_rooms WHERE id = ?', [String(id)]);
          }
        }
        for (const fixture of fixtureRows.filter(row => row.created || row.creationAttempted)) {
          const [rows] = await db.execute(
            'SELECT CAST(id AS CHAR) AS id, username, email FROM users WHERE username = ? OR email = ? FOR UPDATE',
            [fixture.username, fixture.email]
          );
          assertTest(rows.length <= 1, 'Cleanup refused: fixture identity is not unique');
          if (rows.length === 1) {
            const row = rows[0];
            assertTest(fixture.allowedUsernames.has(row.username) && row.email === fixture.email &&
              (!fixture.id || row.id === fixture.id), 'Cleanup refused: row is not the exact created fixture');
            deletedUserIds.add(row.id);
            await db.execute(`DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.userId')) = ?`, [row.id]);
            await db.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [row.id]);
            await db.execute('DELETE FROM profiles WHERE user_id = ?', [row.id]);
            await db.execute('DELETE FROM users WHERE id = ? AND username = ? AND email = ?', [row.id, fixture.username, fixture.email]);
          }
        }
        await db.commit();
        transactionOpen = false;
        for (const fixture of fixtureRows.filter(row => row.created || row.creationAttempted)) {
          const usernames = [...fixture.allowedUsernames];
          const placeholders = usernames.map(() => '?').join(', ');
          const [remaining] = await db.execute(
            `SELECT id FROM users WHERE username IN (${placeholders}) OR email = ?`,
            [...usernames, fixture.email]
          );
          assertTest(remaining.length === 0, 'Cleanup verification found a remaining test account');
        }
        for (const userId of deletedUserIds) {
          const checks = [
            ['profiles', 'SELECT COUNT(*) AS total FROM profiles WHERE user_id = ?'],
            ['password_reset_tokens', 'SELECT COUNT(*) AS total FROM password_reset_tokens WHERE user_id = ?'],
            ['sessions', `SELECT COUNT(*) AS total FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.userId')) = ?`],
            ['chat_participants', 'SELECT COUNT(*) AS total FROM chat_participants WHERE user_id = ?'],
            ['chat_messages', 'SELECT COUNT(*) AS total FROM chat_messages WHERE sender_id = ?'],
            ['chat_rooms', 'SELECT COUNT(*) AS total FROM chat_rooms WHERE created_by = ?'],
          ];
          for (const [table, sql] of checks) {
            const [[row]] = await db.execute(sql, [userId]);
            assertTest(Number(row.total) === 0, `Cleanup verification found a fixture reference in ${table}`);
          }
        }
        for (const id of roomIds) {
          for (const [table, sql] of [
            ['chat_messages', 'SELECT COUNT(*) AS total FROM chat_messages WHERE room_id = ?'],
            ['chat_participants', 'SELECT COUNT(*) AS total FROM chat_participants WHERE room_id = ?'],
            ['chat_rooms', 'SELECT COUNT(*) AS total FROM chat_rooms WHERE id = ?'],
          ]) {
            const [[row]] = await db.execute(sql, [String(id)]);
            assertTest(Number(row.total) === 0, `Cleanup verification found a fixture room reference in ${table}`);
          }
        }
      } catch (error) {
        if (transactionOpen) {
          try { await db.rollback(); }
          catch (rollbackError) { failures.push(`database rollback: ${rollbackError.message}`); }
          transactionOpen = false;
        }
        throw error;
      }
    }
  } catch (error) {
    failures.push(`database cleanup: ${error.message}`);
  }

  const avatarDir = process.env.UNIGO_TEST_AVATAR_DIR
    ? path.resolve(process.env.UNIGO_TEST_AVATAR_DIR)
    : path.resolve(__dirname, '../../uploads/avatars');
  for (const filename of avatarFiles) {
    if (!/^[a-f0-9-]{36}\.webp$/i.test(filename)) {
      failures.push('avatar cleanup refused: filename was not a generated UUID');
      continue;
    }
    try {
      await fs.unlink(path.join(avatarDir, filename));
    } catch (error) {
      if (error.code !== 'ENOENT') failures.push(`avatar cleanup ${filename}: ${error.message}`);
    }
  }
  if (failures.length) throw new Error(failures.join(' | '));
}

async function run() {
  await verifyDatabase();
  if (process.argv.includes('--preflight-only')) {
    process.stdout.write('PASS isolated DB identity and integrated schema preflight\n');
    return;
  }

  const suffix = randomId();
  const passwordA = `Test-A-${randomId()}!`;
  const passwordB = `Test-B-${randomId()}!`;
  accountA = { username: `ta${suffix}`, email: `ta${suffix}@example.test`, password: passwordA };
  accountB = { username: `tb${suffix}`, email: `tb${suffix}@example.test`, password: passwordB };
  for (const fixture of [accountA, accountB]) {
    fixture.allowedUsernames = new Set([fixture.username]);
    const [existing] = await db.execute('SELECT id FROM users WHERE username = ? OR email = ?', [fixture.username, fixture.email]);
    assertTest(existing.length === 0, 'Generated test identifier already exists; refusing to use or clean it');
  }
  fixtureRows.push(accountA, accountB);

  await test('Register two temporary fixtures through the real API', async () => {
    for (const [index, account] of [accountA, accountB].entries()) {
      account.creationAttempted = true;
      const response = await request('/api/v1/auth/register', {
        method: 'POST', csrf: true,
        json: { firstName: 'Settings', lastName: `Fixture${index + 1}`, username: account.username,
          email: account.email, password: account.password, confirmPassword: account.password, acceptTerms: true },
      });
      if (response.status === 409) account.creationAttempted = false;
      if (response.status === 201) account.created = true;
      assertTest(response.status === 201 && response.payload?.data?.user, `Fixture ${index + 1} registration failed (${response.status})`);
      account.id = response.payload.data.user.id;
      assertTest(typeof account.id === 'string', 'Fixture ID was not serialized as a string');
    }
  });
  if (!accountA.id || !accountB.id) return;

  await test('Login and verify server session identity for both fixtures', async () => {
    const a = await login(accountA.username, accountA.password);
    const b = await login(accountB.username, accountB.password);
    assertTest(a.response.status === 200 && b.response.status === 200, 'Fixture login failed');
    cookieA = a.cookie;
    cookieB = b.cookie;
    for (const [cookie, expectedId] of [[cookieA, accountA.id], [cookieB, accountB.id]]) {
      const me = await request('/api/v1/auth/me', { cookie });
      assertTest(me.status === 200 && me.payload?.data?.user?.id === expectedId, 'Session identity did not match fixture');
      assertTest(me.payload.data.user.role === 'user', 'Temporary fixture unexpectedly has elevated role');
    }
  });
  if (!cookieA || !cookieB) return;

  await test('Username mutation requires CSRF and rejects an invalid Origin without changing session', async () => {
    const noCsrf = await request('/api/v1/auth/username', { method: 'PATCH', cookie: cookieA, json: { currentPassword: accountA.password, newUsername: `nx${suffix}` } });
    const badOrigin = await request('/api/v1/auth/username', { method: 'PATCH', cookie: cookieA, csrf: true, origin: 'https://invalid.example', json: { currentPassword: accountA.password, newUsername: `nx${suffix}` } });
    const me = await request('/api/v1/auth/me', { cookie: cookieA });
    assertTest(noCsrf.status === 403 && badOrigin.status === 403, `CSRF/Origin statuses were ${noCsrf.status}/${badOrigin.status}`);
    assertTest(me.status === 200 && me.payload.data.user.username === accountA.username, 'Rejected mutations changed the active session/account');
  });

  await test('Username mutation rejects client userId and role overrides', async () => {
    for (const override of [{ userId: accountB.id }, { role: 'admin' }]) {
      const response = await request('/api/v1/auth/username', {
        method: 'PATCH', cookie: cookieA, csrf: true,
        json: { currentPassword: accountA.password, newUsername: `nx${suffix}`, ...override },
      });
      assertTest(response.status === 400, `Protected-field request returned ${response.status}`);
    }
  });

  await test('Username change rejects a wrong current password', async () => {
    const response = await request('/api/v1/auth/username', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: 'Wrong-Current-Password!', newUsername: `nx${suffix}` },
    });
    assertTest(response.status === 403 && response.payload?.error?.code === 'CURRENT_PASSWORD_INVALID', 'Wrong current password was not rejected');
  });

  await test('Username change enforces unique database username', async () => {
    const response = await request('/api/v1/auth/username', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: accountA.password, newUsername: accountB.username },
    });
    assertTest(response.status === 409 && response.payload?.error?.code === 'USERNAME_ALREADY_EXISTS', 'Duplicate username did not return 409');
  });

  const oldUsernameA = accountA.username;
  const newUsernameA = `na${suffix}`;
  const [usernameCollision] = await db.execute('SELECT id FROM users WHERE username = ?', [newUsernameA]);
  assertTest(usernameCollision.length === 0, 'Generated replacement username already exists; refusing to change or clean another account');
  accountA.allowedUsernames.add(newUsernameA);
  await test('Username change preserves BIGINT identity and refreshes the authoritative session', async () => {
    const response = await request('/api/v1/auth/username', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: accountA.password, newUsername: ` ${newUsernameA} ` },
    });
    assertTest(response.status === 200 && response.payload?.data?.user?.id === accountA.id && response.payload.data.user.username === newUsernameA,
      'Username response did not confirm the same account ID and normalized username');
    accountA.username = newUsernameA;
    const me = await request('/api/v1/auth/me', { cookie: cookieA });
    assertTest(me.status === 200 && me.payload.data.user.username === newUsernameA, 'Current session did not expose the updated username');
  });

  await test('Username mutation applies the configured five-request rate limit', async () => {
    const response = await request('/api/v1/auth/username', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: accountA.password, newUsername: `nx${suffix}` },
    });
    assertTest(response.status === 429, `Expected username rate limit 429, received ${response.status}`);
  });

  await test('New username can log in and the old username cannot', async () => {
    const oldLogin = await login(oldUsernameA, accountA.password);
    const newLogin = await login(newUsernameA, accountA.password);
    assertTest(oldLogin.response.status === 401, 'Old username still authenticated');
    assertTest(newLogin.response.status === 200 && newLogin.response.payload?.data?.user?.id === accountA.id, 'New username login failed');
    accountA.extraCookie = newLogin.cookie;
  });

  await test('Profile rejects role/userId overrides and contact visibility persists privately', async () => {
    const protectedResponse = await request('/api/v1/profiles/me', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { contactVisibility: 'public', userId: accountB.id, role: 'admin' },
    });
    assertTest(protectedResponse.status === 400, 'Profile accepted protected identity fields');
    const saved = await request('/api/v1/profiles/me', {
      method: 'PATCH', cookie: cookieA, csrf: true, json: { contactVisibility: 'followers' },
    });
    const profile = await request('/api/v1/profiles/me', { cookie: cookieA });
    assertTest(saved.status === 200 && profile.status === 200 && profile.payload?.data?.profile?.contactVisibility === 'followers', 'Contact visibility did not persist');
    const publicProfile = await request(`/api/v1/profiles/${accountA.id}`, { cookie: cookieB });
    assertTest(publicProfile.status === 200 && !Object.hasOwn(publicProfile.payload.data.profile, 'email') && !Object.hasOwn(publicProfile.payload.data.profile, 'contactVisibility'),
      'Public profile exposed private contact fields');
  });

  await test('Avatar upload validates image bytes and owner deletion is isolated', async () => {
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#2378d4' } }).png().toBuffer();
    const boundary = `unigo${randomId()}`;
    const upload = await request('/api/v1/profiles/me/avatar', {
      method: 'POST', cookie: cookieA, csrf: true,
      multipart: makeMultipart(boundary, 'test.png', 'image/png', png),
    });
    const avatarUrl = upload.payload?.data?.avatarUrl;
    if (typeof avatarUrl === 'string' && avatarUrl.startsWith('/uploads/avatars/')) {
      avatarFiles.add(avatarUrl.slice('/uploads/avatars/'.length));
    }
    assertTest(upload.status === 200 && /^\/uploads\/avatars\/[a-f0-9-]{36}\.webp$/i.test(avatarUrl || ''), 'Valid fixture avatar upload failed');
    const corrupt = await request('/api/v1/profiles/me/avatar', {
      method: 'POST', cookie: cookieA, csrf: true,
      multipart: makeMultipart(`unigo${randomId()}`, 'corrupt.png', 'image/png', Buffer.from('not-an-image')),
    });
    assertTest(corrupt.status === 415 || corrupt.status === 422, `Corrupt image returned ${corrupt.status}`);
    const deleteB = await request('/api/v1/profiles/me/avatar', { method: 'DELETE', cookie: cookieB, csrf: true });
    const profileA = await request('/api/v1/profiles/me', { cookie: cookieA });
    assertTest(deleteB.status === 200 && profileA.payload?.data?.profile?.avatarUrl === avatarUrl,
      'Account B deletion affected Account A avatar');
    const deleteA = await request('/api/v1/profiles/me/avatar', { method: 'DELETE', cookie: cookieA, csrf: true });
    assertTest(deleteA.status === 200 && deleteA.payload?.data?.avatarUrl === null, 'Owner avatar deletion failed');
  });

  await test('Direct chat room fixture is created once and both users are members', async () => {
    const first = await request('/api/v1/chat/rooms', { method: 'POST', cookie: cookieA, csrf: true, json: { targetUserId: accountB.id } });
    const second = await request('/api/v1/chat/rooms', { method: 'POST', cookie: cookieB, csrf: true, json: { targetUserId: accountA.id } });
    assertTest([200, 201].includes(first.status) && [200, 201].includes(second.status), 'Direct room creation/reuse failed');
    roomId = String(first.payload?.data?.room?.id || '');
    const secondId = String(second.payload?.data?.room?.id || '');
    assertTest(roomId && roomId === secondId, 'Direct room was not reused');
    roomIds.add(roomId);
    const [[counts]] = await db.execute('SELECT COUNT(*) AS total FROM chat_participants WHERE room_id = ? AND user_id IN (?, ?)', [roomId, accountA.id, accountB.id]);
    assertTest(Number(counts.total) === 2, 'Fixture room membership does not match A/B');
  });

  if (roomId) {
    await test('Authenticated sockets join the authorized test room', async () => {
      socketA = await socketConnect(cookieA);
      socketB = await socketConnect(cookieB);
      const joinedA = await socketAck(socketA, 'chat:join', { roomId });
      const joinedB = await socketAck(socketB, 'chat:join', { roomId });
      assertTest(joinedA?.success === true && joinedB?.success === true, 'One or both room joins were rejected');
    });
  }

  await test('Password change rejects wrong current password and client overrides', async () => {
    const noCsrf = await request('/api/v1/auth/password', {
      method: 'PATCH', cookie: cookieA,
      json: { currentPassword: accountA.password, newPassword: 'Next-Secure-Password1!', confirmPassword: 'Next-Secure-Password1!' },
    });
    const badOrigin = await request('/api/v1/auth/password', {
      method: 'PATCH', cookie: cookieA, csrf: true, origin: 'https://invalid.example',
      json: { currentPassword: accountA.password, newPassword: 'Next-Secure-Password1!', confirmPassword: 'Next-Secure-Password1!' },
    });
    assertTest(noCsrf.status === 403 && badOrigin.status === 403, 'Password mutation did not enforce CSRF and Origin');
    const wrong = await request('/api/v1/auth/password', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: 'Wrong-Current-Password!', newPassword: 'Next-Secure-Password1!', confirmPassword: 'Next-Secure-Password1!' },
    });
    const override = await request('/api/v1/auth/password', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: accountA.password, newPassword: 'Next-Secure-Password1!', confirmPassword: 'Next-Secure-Password1!', userId: accountB.id, role: 'admin' },
    });
    assertTest(wrong.status === 403 && override.status === 400, `Expected wrong-password/override rejection, got ${wrong.status}/${override.status}`);
  });

  const oldPasswordA = accountA.password;
  const newPasswordA = `New-A-${randomId()}!`;
  await test('Password change revokes sessions atomically and allows only the new password', async () => {
    const oldVersion = await db.execute('SELECT session_version FROM users WHERE id = ?', [accountA.id]);
    const response = await request('/api/v1/auth/password', {
      method: 'PATCH', cookie: cookieA, csrf: true,
      json: { currentPassword: oldPasswordA, newPassword: newPasswordA, confirmPassword: newPasswordA },
    });
    assertTest(response.status === 200 && response.payload?.success === true, `Password change failed (${response.status})`);
    accountA.password = newPasswordA;
    const [[after]] = await db.execute('SELECT session_version FROM users WHERE id = ?', [accountA.id]);
    assertTest(Number(after.session_version) === Number(oldVersion[0][0].session_version) + 1, 'session_version was not incremented exactly once');
    for (const cookie of [cookieA, accountA.extraCookie].filter(Boolean)) {
      const me = await request('/api/v1/auth/me', { cookie });
      assertTest(me.status === 401, 'Pre-change session remained authorized');
    }
    const oldLogin = await login(accountA.username, oldPasswordA);
    const newLogin = await login(accountA.username, newPasswordA);
    assertTest(oldLogin.response.status === 401, 'Old password still authenticated');
    assertTest(newLogin.response.status === 200 && newLogin.response.payload?.data?.user?.id === accountA.id, 'New password login failed');
    accountA.latestCookie = newLogin.cookie;
  });

  if (socketA?.connected) {
    await test('Password revocation blocks an already connected Socket.IO session', async () => {
      const [[before]] = await db.execute('SELECT COUNT(*) AS total FROM chat_messages WHERE room_id = ?', [roomId]);
      const disconnected = waitForDisconnect(socketA);
      try { await socketAck(socketA, 'chat:send', { roomId, content: 'must-not-persist-after-password-change' }); } catch { /* revoked sockets may be disconnected before acknowledgement */ }
      await disconnected;
      const [[after]] = await db.execute('SELECT COUNT(*) AS total FROM chat_messages WHERE room_id = ?', [roomId]);
      assertTest(Number(after.total) === Number(before.total), 'Revoked socket persisted a message');
    });
  }

  await test('Logout rejects missing CSRF and invalid Origin, then destroys the session', async () => {
    const missing = await request('/api/v1/auth/logout', { method: 'POST', cookie: cookieB });
    const invalid = await request('/api/v1/auth/logout', { method: 'POST', cookie: cookieB, csrf: true, origin: 'https://invalid.example' });
    const stillValid = await request('/api/v1/auth/me', { cookie: cookieB });
    assertTest(missing.status === 403 && invalid.status === 403 && stillValid.status === 200, 'Rejected logout changed session or CSRF checks failed');
    const loggedOut = await request('/api/v1/auth/logout', { method: 'POST', cookie: cookieB, csrf: true });
    const me = await request('/api/v1/auth/me', { cookie: cookieB });
    assertTest(loggedOut.status === 200 && me.status === 401, 'Valid logout did not invalidate the session');
  });

  if (socketB?.connected) {
    await test('Logout revokes connected Socket.IO authorization before persistence', async () => {
      const [[before]] = await db.execute('SELECT COUNT(*) AS total FROM chat_messages WHERE room_id = ?', [roomId]);
      const disconnected = waitForDisconnect(socketB);
      try { await socketAck(socketB, 'chat:send', { roomId, content: 'must-not-persist-after-logout' }); } catch { /* disconnect can precede acknowledgement */ }
      await disconnected;
      const [[after]] = await db.execute('SELECT COUNT(*) AS total FROM chat_messages WHERE room_id = ?', [roomId]);
      assertTest(Number(after.total) === Number(before.total), 'Logged-out socket persisted a message');
    });
  }

  await test('Forgot password response does not enumerate registered email', async () => {
    const known = await request('/api/v1/auth/forgot-password', { method: 'POST', csrf: true, json: { email: accountB.email } });
    const unknown = await request('/api/v1/auth/forgot-password', { method: 'POST', csrf: true, json: { email: `missing-${suffix}@example.test` } });
    assertTest(known.status === 200 && unknown.status === 200 && known.payload?.message === unknown.payload?.message,
      'Forgot password response differed for registered and unknown addresses');
  });

  await test('Invalid and expired reset tokens are rejected', async () => {
    const invalid = await request('/api/v1/auth/reset-password', { method: 'POST', csrf: true,
      json: { token: '0'.repeat(64), newPassword: 'Reset-Password-1!', confirmPassword: 'Reset-Password-1!' } });
    const expiredToken = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(expiredToken).digest('hex');
    await db.execute('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE))', [accountB.id, hash]);
    const expired = await resetPassword(expiredToken, 'Reset-Password-1!');
    assertTest(invalid.status === 400 && expired === false, 'Invalid/expired reset token was accepted');
  });

  await test('Valid reset token is single-use and revokes previous sessions', async () => {
    const bLogin = await login(accountB.username, passwordB);
    assertTest(bLogin.response.status === 200, 'Could not establish B reset fixture session');
    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    await db.execute('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE))', [accountB.id, tokenHash]);
    const nextPassword = `Reset-B-${randomId()}!`;
    const reset = await request('/api/v1/auth/reset-password', { method: 'POST', csrf: true,
      json: { token: resetToken, newPassword: nextPassword, confirmPassword: nextPassword } });
    const reused = await request('/api/v1/auth/reset-password', { method: 'POST', csrf: true,
      json: { token: resetToken, newPassword: nextPassword, confirmPassword: nextPassword } });
    const oldSession = await request('/api/v1/auth/me', { cookie: bLogin.cookie });
    const oldPasswordLogin = await login(accountB.username, passwordB);
    const newPasswordLogin = await login(accountB.username, nextPassword);
    assertTest(reset.status === 200 && reused.status === 400 && oldSession.status === 401,
      'Reset token reuse or previous session invalidation failed');
    assertTest(oldPasswordLogin.response.status === 401 && newPasswordLogin.response.status === 200,
      'Reset did not replace the password as expected');
  });
}

async function main() {
  let fatal = null;
  try { await run(); }
  catch (error) {
    fatal = error;
    resultRows.push({ name: 'Test runner execution', ok: false });
    process.stdout.write(`FAIL Test runner execution: ${String(error?.message || 'test runner failed').slice(0, 240)}\n`);
  } finally {
    try { await cleanup(); }
    catch (error) {
      fatal ||= error;
      resultRows.push({ name: 'Fixture cleanup', ok: false });
      process.stdout.write(`FAIL Fixture cleanup: ${String(error?.message || 'cleanup failed').slice(0, 240)}\n`);
      for (const fixture of fixtureRows.filter(row => row.created || row.creationAttempted)) {
        process.stdout.write(`ACCOUNT_SETTINGS_CLEANUP_FIXTURE|id=${fixture.id || 'unavailable'}|username=${fixture.username}|email=${fixture.email}\n`);
      }
    }
    if (!resultRows.some(row => row.name === 'Fixture cleanup')) {
      resultRows.push({ name: 'Fixture cleanup', ok: true });
      process.stdout.write('PASS Fixture cleanup\n');
    }
    if (db) await db.end().catch(() => {});
    await runtimePool.end().catch(() => {});
  }
  const passed = resultRows.filter(row => row.ok).length;
  const failed = resultRows.length - passed;
  process.stdout.write(`ACCOUNT_SETTINGS_TOTAL|${passed}|${failed}|${resultRows.length}\n`);
  if (fatal || failed) process.exitCode = 1;
}

main();
