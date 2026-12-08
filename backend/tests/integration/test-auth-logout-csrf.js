'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');

const baseUrl = process.env.UNIGO_AUTH_TEST_BASE_URL || 'http://127.0.0.1:3111';
const expectedDatabase = process.env.UNIGO_ACCOUNT_TEST_DATABASE || 'unigo_integration_test';
assert(['unigo_integration_test','unigo_account_test'].includes(expectedDatabase), 'Database is not allowlisted');
const origin = new URL(baseUrl).origin;
const results = [];
let connection;
let identity;
let fixtureUsername;
let fixtureEmail;
let fixtureUserId;
let fixtureSessionId;
let sessionCookie;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function logPass(name) {
  results.push({ name, ok: true });
  process.stdout.write(`PASS ${name}\n`);
}

function logFail(name, error) {
  const message = error && error.message ? error.message : 'Unexpected failure';
  results.push({ name, ok: false });
  process.stdout.write(`FAIL ${name}: ${message.slice(0, 240)}\n`);
}

async function test(name, fn) {
  try {
    await fn();
    logPass(name);
    return true;
  } catch (error) {
    logFail(name, error);
    return false;
  }
}

async function request(path, options = {}) {
  const target = new URL(path, baseUrl);
  const method = String(options.method || 'GET').toUpperCase();
  const headers = { Accept: 'application/json' };
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.origin) headers.Origin = options.origin;
  if (options.csrf) headers['X-UniGO-CSRF'] = '1';

  const canHaveBody = method !== 'GET' && method !== 'HEAD';
  const body = canHaveBody && options.body !== undefined
    ? JSON.stringify(options.body)
    : undefined;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = Buffer.byteLength(body);
  }

  return new Promise((resolve, reject) => {
    const req = http.request(target, { method, headers, timeout: 12000 }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => {
        let json = null;
        if (text) {
          try { json = JSON.parse(text); }
          catch { return reject(new Error(`Response was not JSON (HTTP ${res.statusCode || 0})`)); }
        }
        const setCookies = res.headers['set-cookie'] || [];
        resolve({ status: res.statusCode || 0, body: json, setCookies });
      });
    });
    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function mysqlConfig() {
  const required = ['APP_DB_HOST', 'APP_DB_PORT', 'APP_DB_USER', 'APP_DB_PASSWORD', 'APP_DB_NAME'];
  for (const key of required) assert(process.env[key], `Missing isolated database setting: ${key}`);
  assert(process.env.UNIGO_ISOLATED_TEST === '1', 'Isolated test mode is required');
  assert(process.env.APP_DB_NAME === expectedDatabase && ['unigo_integration_test','unigo_account_test'].includes(expectedDatabase), 'Refusing non-allowlisted isolated database');
  assert(!/^(root|unigo_app)$/i.test(process.env.APP_DB_USER), 'Dedicated non-production database account required');
  return {
    host: process.env.APP_DB_HOST,
    port: Number(process.env.APP_DB_PORT),
    user: process.env.APP_DB_USER,
    password: process.env.APP_DB_PASSWORD,
    database: expectedDatabase,
    charset: 'utf8mb4'
  };
}

async function verifyDatabase() {
  if (!connection) connection = await mysql.createConnection(mysqlConfig());
  const [[row]] = await connection.query(
    'SELECT DATABASE() AS databaseName, CURRENT_USER() AS accountName, VERSION() AS version'
  );
  assert(row.databaseName === expectedDatabase, 'Connected database identity mismatch');
  assert(/mariadb/i.test(row.version), 'MariaDB is required for this isolated test');
  const actualUser = String(row.accountName).split('@')[0];
  assert(actualUser.toLowerCase() === process.env.APP_DB_USER.toLowerCase(), 'Connected database account mismatch');

  const [[tableCount]] = await connection.query(
    "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'"
  );
  const [[migrationCount]] = await connection.query('SELECT COUNT(*) AS total FROM schema_migrations');
  assert(Number(tableCount.total) === 26 && Number(migrationCount.total) === 25,
    'Integrated test schema identity check failed');
  const [required] = await connection.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('users','profiles','sessions','schema_migrations')"
  );
  const names = new Set(required.map(item => item.table_name));
  for (const name of ['users', 'profiles', 'sessions', 'schema_migrations']) {
    assert(names.has(name), `Required isolated table missing: ${name}`);
  }
  identity = { databaseName: row.databaseName, accountName: row.accountName };
  return row;
}

function extractSessionId(cookie) {
  if (!cookie) return null;
  const pair = cookie.split(';', 1)[0];
  const value = decodeURIComponent(pair.slice(pair.indexOf('=') + 1));
  const match = /^s:([^.]*)\./.exec(value);
  return match ? match[1] : null;
}

async function cleanupFixtures() {
  if (!connection || !identity || !fixtureUsername || !fixtureEmail) return;
  const [[row]] = await connection.query(
    'SELECT DATABASE() AS databaseName, CURRENT_USER() AS accountName'
  );
  assert(row.databaseName === expectedDatabase, 'Cleanup database identity mismatch');
  assert(row.accountName === identity.accountName, 'Cleanup database account changed');

  await connection.beginTransaction();
  try {
    const [users] = await connection.execute(
      'SELECT id, username, email FROM users WHERE username = ? OR email = ? FOR UPDATE',
      [fixtureUsername, fixtureEmail]
    );
    assert(users.length <= 1, 'Unique test fixture identity was not unique; refusing cleanup');
    if (users.length === 1) {
      const user = users[0];
      assert(user.username === fixtureUsername && user.email === fixtureEmail,
        'Database row did not match the exact test fixture identity; refusing cleanup');
      fixtureUserId = String(user.id);
      await connection.execute(
        `DELETE FROM sessions
         WHERE session_id = ?
            OR JSON_UNQUOTE(JSON_EXTRACT(data, '$.userId')) = ?`,
        [fixtureSessionId || '', fixtureUserId]
      );
      await connection.execute('DELETE FROM profiles WHERE user_id = ?', [fixtureUserId]);
      const [deleted] = await connection.execute(
        'DELETE FROM users WHERE id = ? AND username = ? AND email = ?',
        [fixtureUserId, fixtureUsername, fixtureEmail]
      );
      assert(deleted.affectedRows === 1, 'Exact test fixture user was not removed');
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }

  const [remaining] = await connection.execute(
    'SELECT id FROM users WHERE username = ? OR email = ?',
    [fixtureUsername, fixtureEmail]
  );
  assert(remaining.length === 0, 'Test fixture cleanup verification failed');
}

async function runSuite() {
  const preflight = await verifyDatabase();
  if (process.argv.includes('--preflight-only')) {
    process.stdout.write(`PASS isolated DB identity; MariaDB ${String(preflight.version).split('-')[0]}\n`);
    return;
  }

  const suffix = `${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}`;
  fixtureUsername = `ut_logout_${suffix}`.slice(0, 30);
  fixtureEmail = `${fixtureUsername}@example.test`;
  const password = `T-${crypto.randomBytes(24).toString('base64url')}-9!`;

  let response;
  const registerOk = await test('Register temporary isolated account', async () => {
    response = await request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        firstName: 'Logout', lastName: 'Security', username: fixtureUsername,
        email: fixtureEmail, password, confirmPassword: password, acceptTerms: true
      }
    });
    assert(response.status === 201, `Expected HTTP 201, received ${response.status}`);
    const user = response.body?.data?.user;
    assert(response.body?.success === true && user, 'Register response shape mismatch');
    assert(typeof user.id === 'string' && user.username === fixtureUsername && user.email === fixtureEmail,
      'Register response user fields mismatch');
    assert(!Object.prototype.hasOwnProperty.call(user, 'role'), 'Register response unexpectedly exposes role');
    fixtureUserId = user.id;
  });
  if (!registerOk) return;

  const loginOk = await test('Login and obtain an authenticated session', async () => {
    response = await request('/api/v1/auth/login', {
      method: 'POST', body: { identifier: fixtureUsername, password }
    });
    assert(response.status === 200, `Expected HTTP 200, received ${response.status}`);
    const user = response.body?.data?.user;
    assert(response.body?.success === true && String(user?.id) === fixtureUserId,
      'Login identity did not match the created fixture');
    const setCookie = response.setCookies.find(value => /^unigo\.sid=/i.test(value));
    assert(setCookie, 'Login did not issue the session cookie');
    sessionCookie = setCookie.split(';', 1)[0];
    fixtureSessionId = extractSessionId(sessionCookie);
    assert(fixtureSessionId, 'Session cookie could not be safely mapped to its test session row');
  });
  if (!loginOk) return;

  await test('Unauthenticated versioned logout is denied', async () => {
    const result = await request('/api/v1/auth/logout', { method: 'POST', csrf: true, origin });
    assert(result.status === 401, `Expected HTTP 401, received ${result.status}`);
  });

  await test('Unauthenticated legacy logout is denied', async () => {
    const result = await request('/api/auth/logout', { method: 'POST', csrf: true, origin });
    assert(result.status === 401, `Expected HTTP 401, received ${result.status}`);
  });

  await test('Versioned logout without CSRF is rejected', async () => {
    const result = await request('/api/v1/auth/logout', { method: 'POST', cookie: sessionCookie, origin });
    assert(result.status === 403, `Expected HTTP 403, received ${result.status}`);
  });

  await test('Versioned logout with invalid Origin is rejected', async () => {
    const result = await request('/api/v1/auth/logout', {
      method: 'POST', cookie: sessionCookie, csrf: true, origin: 'https://invalid-origin.example'
    });
    assert(result.status === 403, `Expected HTTP 403, received ${result.status}`);
  });

  await test('Rejected versioned logout preserves the session', async () => {
    const result = await request('/api/v1/auth/me', { cookie: sessionCookie });
    assert(result.status === 200, `Expected HTTP 200, received ${result.status}`);
    assert(String(result.body?.data?.user?.id) === fixtureUserId, 'Session identity changed after rejected logout');
  });

  await test('Legacy logout without CSRF is rejected', async () => {
    const result = await request('/api/auth/logout', { method: 'POST', cookie: sessionCookie, origin });
    assert(result.status === 403, `Expected HTTP 403, received ${result.status}`);
  });

  await test('Legacy logout with invalid Origin is rejected', async () => {
    const result = await request('/api/auth/logout', {
      method: 'POST', cookie: sessionCookie, csrf: true, origin: 'https://invalid-origin.example'
    });
    assert(result.status === 403, `Expected HTTP 403, received ${result.status}`);
  });

  await test('Rejected legacy logout preserves the session', async () => {
    const result = await request('/api/auth/me', { cookie: sessionCookie });
    assert(result.status === 200, `Expected HTTP 200, received ${result.status}`);
    assert(String(result.body?.data?.user?.id) === fixtureUserId, 'Session identity changed after rejected legacy logout');
  });

  await test('Authenticated versioned logout succeeds with CSRF', async () => {
    const result = await request('/api/v1/auth/logout', {
      method: 'POST', cookie: sessionCookie, csrf: true, origin
    });
    assert(result.status === 200, `Expected HTTP 200, received ${result.status}`);
    assert(result.body?.success === true && typeof result.body?.message === 'string', 'Logout response shape mismatch');
    assert(!Object.prototype.hasOwnProperty.call(result.body, 'data'), 'Logout response must not contain a data field');
  });

  await test('Logged-out session cannot access /auth/me', async () => {
    const result = await request('/api/v1/auth/me', { cookie: sessionCookie });
    assert(result.status === 401, `Expected HTTP 401, received ${result.status}`);
  });

  await test('Legacy logout rejects the destroyed session', async () => {
    const result = await request('/api/auth/logout', {
      method: 'POST', cookie: sessionCookie, csrf: true, origin
    });
    assert(result.status === 401, `Expected HTTP 401, received ${result.status}`);
  });
}

async function main() {
  let fatal = null;
  try {
    await runSuite();
  } catch (error) {
    fatal = error;
    logFail('Test runner execution', error);
  } finally {
    if (connection && identity && fixtureUsername && fixtureEmail) {
      await test('Cleanup only the temporary authentication fixture', cleanupFixtures);
    }
    if (connection) {
      try { await connection.end(); }
      catch (error) { logFail('Close isolated DB connection', error); }
    }
  }

  const passed = results.filter(item => item.ok).length;
  const failed = results.length - passed;
  process.stdout.write(`AUTH_LOGOUT_TOTAL|${passed}|${failed}|${results.length}\n`);
  if (fatal || failed > 0) process.exitCode = 1;
}

main();
