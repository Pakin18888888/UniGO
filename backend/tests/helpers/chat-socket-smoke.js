'use strict';

const http = require('node:http');
const mysql = require('mysql2/promise');
const { io } = require('socket.io-client');

const origin = process.env.CHAT_TEST_ORIGIN;
const roomId = process.env.CHAT_TEST_ROOM_ID;
const fixtures = JSON.parse(process.env.CHAT_TEST_FIXTURES || '[]');
const byLabel = Object.fromEntries(fixtures.map(fixture => [fixture.label, fixture]));
const timeoutMs = 5000;

let passed = 0;
let failed = 0;
let db;
const sockets = [];
const originalStates = new Map();

function report(name, success, detail) {
  if (success) {
    passed += 1;
    process.stdout.write('CHAT_CASE|PASS|' + name + '\n');
  } else {
    failed += 1;
    process.stdout.write('CHAT_CASE|FAIL|' + name + '\n');
    if (detail) process.stderr.write('Chat test detail: ' + detail + '\n');
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function safeDiagnosticCode(error) {
  const code = String(error?.code || error?.name || 'ERROR');
  return /^[A-Z0-9_]+$/i.test(code) ? code : 'ERROR';
}

function trace(scenario, event, startedAt = Date.now(), detail = '') {
  const safeDetail = String(detail).replace(/[|\r\n]/g, ' ').slice(0, 160);
  process.stdout.write('CHAT_TRACE|time=' + new Date().toISOString() +
    '|elapsedMs=' + Math.max(0, Date.now() - startedAt) +
    '|scenario=' + scenario + '|event=' + event +
    (safeDetail ? '|detail=' + safeDetail : '') + '\n');
}

function connectSocket(cookie, scenario) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    trace(scenario, 'connection-started', startedAt);
    const socket = io(origin, {
      transports: ['websocket'],
      reconnection: false,
      timeout: timeoutMs,
      extraHeaders: { Cookie: cookie }
    });
    const timer = setTimeout(() => {
      trace(scenario, 'connection-timeout', startedAt, 'connected=' + socket.connected);
      socket.close();
      reject(new Error('Socket connection timed out'));
    }, timeoutMs + 1000);
    socket.once('connect', () => {
      clearTimeout(timer);
      sockets.push(socket);
      trace(scenario, 'connection-established', startedAt, 'connected=' + socket.connected);
      socket.on('disconnect', reason => trace(scenario, 'disconnect', Date.now(), 'reason=' + String(reason || 'unknown')));
      resolve(socket);
    });
    socket.once('connect_error', error => {
      clearTimeout(timer);
      trace(scenario, 'connection-error', startedAt, 'code=' + safeDiagnosticCode(error));
      socket.close();
      reject(error);
    });
  });
}

function waitForError(socket, code, trigger, scenario) {
  assert(socket && socket.connected, scenario + ': socket is disconnected before event');
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const timer = setTimeout(() => {
      socket.off('chat:error', handler);
      reject(new Error('Expected chat:error ' + code));
    }, timeoutMs);
    const handler = error => {
      clearTimeout(timer);
      trace(scenario, 'chat:error-received', startedAt, 'code=' + String(error?.code || 'unknown'));
      resolve(error && error.code === code);
    };
    socket.once('chat:error', handler);
    trace(scenario, 'event-emitted', startedAt);
    trigger();
  });
}

function emitAck(socket, event, payload, scenario) {
  assert(socket && socket.connected, scenario + ': socket is disconnected before ' + event);
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    let settled = false;
    const onError = error => {
      const code = safeDiagnosticCode(error);
      trace(scenario, 'chat:error-received', startedAt, 'code=' + code);
      process.stderr.write('CHAT_DIAG|' + scenario + '|event=' + event + '|stage=chat-error|errorCode=' + code + '\n');
    };
    socket.on('chat:error', onError);
    const timer = setTimeout(() => {
      settled = true;
      trace(scenario, 'acknowledgement-timeout', startedAt, 'connected=' + socket.connected);
      process.stderr.write('CHAT_DIAG|' + scenario + '|event=' + event +
        '|stage=acknowledgement-timeout|connected=' + socket.connected + '\n');
      const cleanupTimer = setTimeout(() => socket.off('chat:error', onError), timeoutMs);
      cleanupTimer.unref?.();
      reject(new Error(event + ' acknowledgement timed out (' + scenario + ')'));
    }, timeoutMs);
    trace(scenario, event + '-emitted', startedAt, 'ackCallback=true|connected=' + socket.connected);
    socket.emit(event, payload, acknowledgement => {
      clearTimeout(timer);
      socket.off('chat:error', onError);
      trace(scenario, settled ? 'late-acknowledgement-received' : 'acknowledgement-received', startedAt,
        'success=' + Boolean(acknowledgement?.success) + '|errorCode=' + String(acknowledgement?.error?.code || 'none'));
      resolve(acknowledgement);
    });
  });
}

function waitForDisconnect(socket, trigger, scenario) {
  if (!socket.connected) return Promise.resolve(true);
  return new Promise(resolve => {
    const startedAt = Date.now();
    const timer = setTimeout(() => {
      socket.off('disconnect', handler);
      trace(scenario, 'disconnect-timeout', startedAt);
      resolve(false);
    }, timeoutMs);
    const handler = reason => {
      clearTimeout(timer);
      trace(scenario, 'disconnect-received', startedAt, 'reason=' + String(reason || 'unknown'));
      resolve(true);
    };
    socket.once('disconnect', handler);
    trigger();
  });
}

function waitForNoMessage(socket, content, duration) {
  return new Promise(resolve => {
    let received = false;
    const handler = message => {
      if (message && message.content === content) received = true;
    };
    socket.on('chat:message', handler);
    setTimeout(() => {
      socket.off('chat:message', handler);
      resolve(!received);
    }, duration);
  });
}

function expectReconnectRejected(cookie) {
  return new Promise(resolve => {
    const socket = io(origin, {
      transports: ['websocket'],
      reconnection: false,
      timeout: timeoutMs,
      extraHeaders: { Cookie: cookie }
    });
    let settled = false;
    let unauthorized = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.close();
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), timeoutMs + 1500);
    socket.once('connect_error', () => finish(false));
    socket.once('chat:error', error => {
      unauthorized = Boolean(error && error.code === 'UNAUTHORIZED');
    });
    socket.once('disconnect', reason => {
      if (reason === 'io server disconnect' && unauthorized) finish(true);
    });
    socket.once('connect', () => {
      setTimeout(() => {
        if (!settled && !socket.connected) finish(true);
      }, 500);
    });
  });
}

function postLogout(cookie) {
  return new Promise((resolve, reject) => {
    const request = http.request(new URL('/api/v1/auth/logout', origin), {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: origin,
        'X-UniGO-CSRF': '1'
      }
    }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('Logout request timed out')));
    request.on('error', reject);
    request.end();
  });
}

function postJson(path, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const request = http.request(new URL(path, origin), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
    }, response => {
      let responseBody = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { responseBody += chunk; });
      response.on('end', () => {
        try {
          resolve({
            status: response.statusCode,
            body: JSON.parse(responseBody),
            setCookies: response.headers['set-cookie'] || []
          });
        } catch (error) { reject(error); }
      });
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('Chat login request timed out')));
    request.on('error', reject);
    request.end(body);
  });
}

async function loginFixtureAgain(fixture, scenario) {
  const password = process.env.CHAT_TEST_PASSWORD;
  assert(typeof password === 'string' && password.length > 0,
    'Fresh fixture login password is unavailable');
  const startedAt = Date.now();
  const response = await postJson('/api/v1/auth/login', {
    identifier: fixture.username,
    password
  });
  const cookieLine = response.setCookies.find(value => /^unigo\.sid=/i.test(value));
  const cookie = cookieLine ? cookieLine.split(';', 1)[0] : '';
  const userId = response.body?.data?.user?.id;
  trace(scenario, 'login-response', startedAt,
    'status=' + response.status + '|identityMatches=' + (String(userId) === String(fixture.id)) +
    '|sessionCookiePresent=' + Boolean(cookie));
  assert(response.status === 200 && response.body?.success === true &&
    String(userId) === String(fixture.id) && cookie,
  'Fresh authenticated login failed for the tracked fixture');
  return { cookie, userId: String(userId) };
}

function apiStatus(path, cookie) {
  return new Promise((resolve, reject) => {
    const request = http.request(new URL(path, origin), {
      method: 'GET',
      headers: { Cookie: cookie }
    }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('Chat API request timed out')));
    request.on('error', reject);
    request.end();
  });
}

function apiJson(path, cookie) {
  return new Promise((resolve, reject) => {
    const request = http.request(new URL(path, origin), {
      method: 'GET',
      headers: { Cookie: cookie }
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => {
        try { resolve({ status: response.statusCode, body: JSON.parse(body) }); }
        catch (error) { reject(error); }
      });
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('Chat history request timed out')));
    request.on('error', reject);
    request.end();
  });
}

async function safeCase(name, operation) {
  try {
    const detail = await operation();
    report(name, true);
    return detail;
  } catch (error) {
    report(name, false, error.message);
    return null;
  }
}

async function inspectPersistedMessage(room, content, expectedSenderId) {
  try {
    const [rows] = await db.execute(
      'SELECT CAST(id AS CHAR) AS id, CAST(sender_id AS CHAR) AS sender_id FROM chat_messages WHERE room_id = ? AND content = ?',
      [String(room), content]
    );
    return {
      count: rows.length,
      id: rows.length === 1 ? String(rows[0].id) : null,
      senderMatches: rows.length === 1 && String(rows[0].sender_id) === String(expectedSenderId),
      errorCode: ''
    };
  } catch (error) {
    return { count: -1, id: null, senderMatches: false, errorCode: safeDiagnosticCode(error) };
  }
}

function reportSendDiagnostics(scenario, acknowledgement, failure, persisted) {
  if (failure || !acknowledgement || !acknowledgement.success || persisted.errorCode || persisted.count !== 1) {
    process.stderr.write('CHAT_DIAG|' + scenario + '|stage=' +
      (persisted.count === 1 && (failure || !acknowledgement) ? 'acknowledgement-after-persistence' : 'acknowledgement-or-persistence') +
      '|ack=' + Boolean(acknowledgement) + '|ackSuccess=' + Boolean(acknowledgement?.success) +
      '|errorCode=' + String(acknowledgement?.error?.code || 'none') +
      '|persistedRows=' + persisted.count + '|senderMatchesSession=' + persisted.senderMatches +
      '|persistenceCheck=' + (persisted.errorCode || 'ok') +
      '|ackFailure=' + (failure ? 'timeout-or-transport' : 'none') + '\n');
  }
}

function validateIsolatedConfig() {
  const env = process.env;
  assert(env.UNIGO_ISOLATED_TEST === '1', 'Isolated test mode required');
  assert(['unigo_integration_test', 'unigo_account_test'].includes(env.APP_DB_NAME),
    'Refusing non-allowlisted test database');
  assert(env.APP_DB_USER && !/^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$/i.test(env.APP_DB_USER),
    'Dedicated runtime account required');
  assert(env.APP_DB_NAME !== 'unigo_account_test' || env.APP_DB_USER === 'unigo_media_test',
    'Account-test database requires unigo_media_test');
  const url = new URL(origin);
  assert(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.origin === origin &&
    url.port === String(env.APP_PORT), 'Refusing non-isolated API origin');
}

async function verifyDatabaseAndFixtures() {
  validateIsolatedConfig();
  db = await mysql.createConnection({
    host: process.env.APP_DB_HOST,
    port: Number(process.env.APP_DB_PORT),
    user: process.env.APP_DB_USER,
    password: process.env.APP_DB_PASSWORD,
    database: process.env.APP_DB_NAME
  });
  const [[identity]] = await db.query(
    "SELECT DATABASE() AS db, CURRENT_USER() AS account, SUBSTRING_INDEX(CURRENT_USER(),'@',1) AS account_user, VERSION() AS version"
  );
  assert(identity.db === process.env.APP_DB_NAME, 'Test database identity mismatch');
  assert(identity.account_user === process.env.APP_DB_USER, 'Runtime database account identity mismatch');
  assert(/mariadb/i.test(identity.version), 'Expected MariaDB runtime');
  assert(fixtures.length === 3, 'Expected exactly three tracked user fixtures');
  const ids = fixtures.map(fixture => String(fixture.id));
  assert(ids.every(id => /^[1-9]\d{0,19}$/.test(id)), 'Invalid fixture user ID');
  assert(new Set(ids).size === 3, 'Fixture user IDs are not unique');
  const [rows] = await db.query(
    'SELECT CAST(id AS CHAR) AS id, is_active, session_version FROM users WHERE id IN (?, ?, ?)',
    ids
  );
  assert(rows.length === 3 && rows.every(row => Number(row.is_active) === 1),
    'A temporary test user is missing or inactive');
  for (const row of rows) originalStates.set(String(row.id), {
    is_active: Number(row.is_active),
    session_version: String(row.session_version)
  });
  return identity;
}

async function changeUserState(userId, changes) {
  const original = originalStates.get(String(userId));
  assert(original, 'User state is not tracked');
  let result;
  if (changes.is_active === 0) {
    [result] = await db.execute(
      'UPDATE users SET is_active = 0, session_version = session_version + 1 WHERE id = ?',
      [String(userId)]
    );
  } else if (changes.revoke === true) {
    [result] = await db.execute(
      'UPDATE users SET session_version = session_version + 1 WHERE id = ?',
      [String(userId)]
    );
  }
  assert(result && result.affectedRows === 1, 'Temporary account state update did not match one fixture');
}

async function reactivateWithRevokedSession(userId) {
  const original = originalStates.get(String(userId));
  assert(original, 'User state is not tracked');
  const revokedVersion = (BigInt(original.session_version) + 1n).toString();
  const [result] = await db.execute(
    'UPDATE users SET is_active = 1 WHERE id = ? AND session_version = ?',
    [String(userId), revokedVersion]
  );
  assert(result.affectedRows === 1, 'Suspended test account could not be reactivated with the revoked version');
}

async function restoreUserState(userId) {
  const original = originalStates.get(String(userId));
  if (!original) return;
  const [beforeRows] = await db.execute(
    'SELECT CAST(session_version AS CHAR) AS session_version FROM users WHERE id = ?',
    [String(userId)]
  );
  assert(beforeRows.length === 1, 'Temporary account state row is missing');
  const currentSessionVersion = String(beforeRows[0].session_version);
  await db.execute(
    'UPDATE users SET is_active = ? WHERE id = ?',
    [original.is_active, String(userId)]
  );
  const [rows] = await db.execute(
    'SELECT is_active, CAST(session_version AS CHAR) AS session_version FROM users WHERE id = ?',
    [String(userId)]
  );
  assert(rows.length === 1 && Number(rows[0].is_active) === original.is_active &&
    String(rows[0].session_version) === currentSessionVersion,
  'Temporary account active status was not restored while preserving session revocation');
}

async function restoreAllStates() {
  if (!db) return;
  for (const userId of originalStates.keys()) await restoreUserState(userId);
}

async function run() {
  assert(origin && roomId, 'Missing isolated API or room configuration');
  trace('full', 'driver-started', Date.now(), 'source=' + __filename);
  const identity = await verifyDatabaseAndFixtures();
  process.stdout.write('Verified isolated database ' + identity.db + ', MariaDB ' + identity.version.split('-')[0] + '\n');
  const a = byLabel.A;
  const b = byLabel.B;
  const c = byLabel.C;
  assert(a && b && c, 'Missing account fixture cookies');

  const socketA = await connectSocket(a.cookie, 'full:connect:A');
  const socketB = await connectSocket(b.cookie, 'full:connect:B');
  const socketC = await connectSocket(c.cookie, 'full:connect:C');
  report('Three real authenticated sessions connect to Socket.IO', true);

  let memberAJoined = false;
  let memberBJoined = false;
  await safeCase('Member A can join the fixture room', async () => {
    const ack = await emitAck(socketA, 'chat:join', { roomId: String(roomId) }, 'full:join:A');
    assert(ack && ack.success, 'Member A join rejected');
    memberAJoined = true;
  });
  await safeCase('Member B can join the fixture room', async () => {
    const ack = await emitAck(socketB, 'chat:join', { roomId: String(roomId) }, 'full:join:B');
    assert(ack && ack.success, 'Member B join rejected');
    memberBJoined = true;
  });
  await safeCase('Nonmember C cannot join the fixture room', async () => {
    const denied = await waitForError(socketC, 'FORBIDDEN', () => {
      socketC.emit('chat:join', { roomId: String(roomId) });
    }, 'full:nonmember-join:C');
    assert(denied, 'Nonmember join was not denied');
  });
  await safeCase('Nonmember C cannot send to the fixture room', async () => {
    const denied = await waitForError(socketC, 'FORBIDDEN', () => {
      socketC.emit('chat:send', { roomId: String(roomId), content: 'unauthorized-test' });
    }, 'full:nonmember-send:C');
    assert(denied, 'Nonmember send was not denied');
  });

  let sentMessage = null;
  {
    const content = 'integration-' + process.env.CHAT_TEST_RUN_ID + '-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    let messageA = null;
    let messageB = null;
    let messageCReceived = false;
    let sendErrorCode = '';
    const onSendError = error => { sendErrorCode = String(error?.code || 'UNKNOWN'); };
    socketA.on('chat:error', onSendError);
    const fromA = new Promise(resolve => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      socketA.once('chat:message', message => { clearTimeout(timer); resolve(message); });
    });
    const fromB = new Promise(resolve => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      socketB.once('chat:message', message => { clearTimeout(timer); resolve(message); });
    });
    const fromC = waitForNoMessage(socketC, content, 1400).then(received => {
      messageCReceived = !received;
      return received;
    });

    // Emit exactly once. If its acknowledgement times out, inspect the unique
    // content fixture and received events; never retry a possibly persisted send.
    let ack = null;
    let ackFailure = '';
    try {
      assert(socketA.connected && memberAJoined, 'Member A must be connected and joined before valid send');
      assert(socketB.connected && memberBJoined, 'Member B must be connected and joined before valid send');
      ack = await emitAck(socketA, 'chat:send', {
        roomId: String(roomId),
        content,
        senderId: c.id,
        userId: c.id
      }, 'full:initial-valid-message');
    } catch (error) {
      ackFailure = error.message;
    }
    if (ack && ack.success === false && ack.error && ack.error.code) {
      sendErrorCode = String(ack.error.code);
    }

    let rows = [];
    let persistenceErrorCode = '';
    try {
      [rows] = await db.execute(
        'SELECT CAST(id AS CHAR) AS id, CAST(sender_id AS CHAR) AS sender_id, content FROM chat_messages WHERE room_id = ? AND content = ?',
        [String(roomId), content]
      );
    } catch (error) {
      persistenceErrorCode = safeDiagnosticCode(error);
    }
    [messageA, messageB] = await Promise.all([fromA, fromB]);
    const nonmemberExcluded = await fromC;
    socketA.off('chat:error', onSendError);
    const persistedRow = rows.length === 1 ? rows[0] : null;
    if (persistedRow) sentMessage = { id: persistedRow.id, content };

    const sendFlowFailed = ackFailure || !ack || !ack.success || sendErrorCode ||
      persistenceErrorCode || rows.length !== 1 || !messageA || !messageB || !nonmemberExcluded;
    if (sendFlowFailed) {
      const stage = !socketA.connected ? 'socket-connection' : !memberAJoined ? 'room-join' :
        persistenceErrorCode ? 'database-persistence-verification' :
          sendErrorCode ? (rows.length === 1 ? 'post-persistence-error-or-broadcast' : 'event-error-before-persistence') :
            rows.length !== 1 ? 'event-handler-or-database-persistence' :
              ackFailure || !ack || !ack.success ? 'acknowledgement-after-persistence' :
                !messageA || !messageB ? 'broadcast' : 'recipient-authorization';
      process.stderr.write('CHAT_DIAG|send|stage=' + stage +
        '|connected=' + socketA.connected + '|joined=' + memberAJoined +
        '|ack=' + Boolean(ack) + '|ackSuccess=' + Boolean(ack && ack.success) + '|errorCode=' + (sendErrorCode || 'none') +
        '|persistedRows=' + rows.length + '|persistenceCheck=' + (persistenceErrorCode || 'ok') +
        '|memberAReceived=' + Boolean(messageA) + '|memberBReceived=' + Boolean(messageB) +
        '|nonmemberReceived=' + messageCReceived + '\n');
    }

    await safeCase('chat:send acknowledgement confirms persistence', async () => {
      assert(ack && ack.success && ack.data && ack.data.id && persistedRow &&
        String(ack.data.id) === String(persistedRow.id),
      'chat:send acknowledgement missing, unsuccessful, or does not identify the persisted message' +
        (ackFailure ? ': ' + ackFailure : ''));
    });
    await safeCase('chat:send persists exactly one message for the unique fixture content', async () => {
      assert(!persistenceErrorCode && rows.length === 1 && persistedRow.content === content,
        'Message persistence count/content mismatch' + (persistenceErrorCode ? ' (' + persistenceErrorCode + ')' : ''));
    });
    await safeCase('chat:send ignores spoofed sender IDs', async () => {
      assert(persistedRow && String(persistedRow.sender_id) === String(a.id),
        'Database sender differs from the authenticated session');
    });
    await safeCase('Authorized members A and B receive the persisted message', async () => {
      assert(messageA && messageB, 'A room member did not receive the persisted message');
      assert(String(messageA.sender_id) === String(a.id) && String(messageB.sender_id) === String(a.id),
        'Broadcast sender identity was not derived from the session');
      assert(messageA.content === content && messageB.content === content,
        'Broadcast message did not match persisted fixture content');
    });
    await safeCase('Nonmember C does not receive the protected message', async () => {
      assert(nonmemberExcluded, 'Nonmember received a protected room message');
    });

    let history = null;
    let historyErrorCode = '';
    if (persistedRow) {
      try { history = await apiJson('/api/v1/chat/rooms/' + String(roomId) + '/messages?limit=100', a.cookie); }
      catch (error) { historyErrorCode = safeDiagnosticCode(error); }
    }
    await safeCase('Persisted socket message appears in authenticated REST history', async () => {
      assert(history && history.status === 200 && history.body.success === true &&
        history.body.data.messages.some(item => String(item.id) === String(persistedRow?.id) &&
          item.content === content && String(item.sender_id) === String(a.id)),
      'Persisted socket message missing from REST history' + (historyErrorCode ? ' (' + historyErrorCode + ')' : ''));
    });
    if (!history || history.status !== 200 || !history.body?.data?.messages?.some(item => String(item.id) === String(persistedRow?.id))) {
      process.stderr.write('CHAT_DIAG|send|stage=rest-history|historyStatus=' + (history?.status || 0) +
        '|historyError=' + (historyErrorCode || 'none') + '|persisted=' + Boolean(persistedRow) + '\n');
    }
  }

  await safeCase('Oversized socket message is rejected', async () => {
    const denied = await waitForError(socketA, 'INVALID_INPUT', () => {
      socketA.emit('chat:send', { roomId: String(roomId), content: 'x'.repeat(2001) });
    }, 'full:oversized-send:A');
    assert(denied, 'Oversized message was not rejected');
  });

  await safeCase('Session-version revocation blocks message receipt and disconnects active socket', async () => {
    assert(socketA.connected && memberAJoined, 'Member A socket was not connected and joined before revocation');
    assert(socketB.connected && memberBJoined, 'Member B socket was not connected and joined before revocation send');
    await changeUserState(a.id, { revoke: true });
    const content = 'after-revoke-' + process.env.CHAT_TEST_RUN_ID;
    const fromA = waitForNoMessage(socketA, content, 1400);
    let ack = null;
    let ackFailure = '';
    try {
      ack = await emitAck(socketB, 'chat:send', {
        roomId: String(roomId), content, senderId: a.id
      }, 'full:session-revocation-send:B');
    } catch (error) { ackFailure = error.message; }
    const persisted = await inspectPersistedMessage(roomId, content, b.id);
    reportSendDiagnostics('full:session-revocation-send:B', ack, ackFailure, persisted);
    assert(ack && ack.success, 'Active member could not send during revocation test');
    assert(await fromA, 'Revoked account received a protected room message');
    assert(!socketA.connected, 'Revoked socket remained connected');
  });
  await safeCase('Revoked session cannot reconnect', async () => {
    const denied = await expectReconnectRejected(a.cookie);
    assert(denied, 'Stale session reconnected');
  });
  await safeCase('Session-version revoked account is denied by Chat REST API (401)', async () => {
    const status = await apiStatus('/api/v1/chat/rooms', a.cookie);
    assert(status === 401, 'Revoked account retained Chat REST access');
  });
  await restoreUserState(a.id);

  let suspensionSender = null;
  await safeCase('Fresh A login creates a new active session after revocation', async () => {
    const freshSession = await loginFixtureAgain(a, 'full:suspension-fresh-login:A');
    const freshSocket = await connectSocket(freshSession.cookie, 'full:suspension-connect:A');
    assert(freshSocket.connected, 'Fresh A socket did not connect');
    const joined = await emitAck(freshSocket, 'chat:join', { roomId: String(roomId) }, 'full:suspension-join:A');
    assert(joined && joined.success && String(joined.data?.roomId) === String(roomId),
      'Fresh A socket could not join the fixture room');
    suspensionSender = { cookie: freshSession.cookie, socket: freshSocket };
  });
  await safeCase('Fresh A login does not revive the old revoked session', async () => {
    assert(await expectReconnectRejected(a.cookie), 'Old revoked A session reconnected after fresh login');
    assert(await apiStatus('/api/v1/chat/rooms', a.cookie) === 401,
      'Old revoked A session regained Chat REST access after fresh login');
  });
  await safeCase('Fresh A and B sockets are connected room members before suspension', async () => {
    assert(suspensionSender && suspensionSender.socket.connected,
      'Fresh authorized A sender socket is not connected');
    assert(socketB.connected && memberBJoined,
      'B recipient socket is not connected and joined to the fixture room');
  });

  await safeCase('Suspension blocks message receipt and disconnects active room member', async () => {
    assert(suspensionSender && suspensionSender.socket.connected,
      'Fresh authorized A sender socket is not connected before suspension');
    assert(socketB.connected && memberBJoined,
      'B recipient socket is not connected and joined before suspension');
    await changeUserState(b.id, { is_active: 0 });
    const content = 'after-suspend-' + process.env.CHAT_TEST_RUN_ID + '-' + Date.now();
    const fromB = waitForNoMessage(socketB, content, 1400);
    let ack = null;
    let ackFailure = '';
    try {
      ack = await emitAck(suspensionSender.socket, 'chat:send', {
        roomId: String(roomId), content, senderId: b.id
      }, 'full:suspended-recipient-send:A-fresh');
    } catch (error) { ackFailure = error.message; }
    const persisted = await inspectPersistedMessage(roomId, content, a.id);
    reportSendDiagnostics('full:suspended-recipient-send:A-fresh', ack, ackFailure, persisted);
    const recipientExcluded = await fromB;
    assert(ack && ack.success && ack.data?.id, 'Fresh active member could not send during suspension test');
    assert(persisted.count === 1 && persisted.senderMatches && persisted.id === String(ack.data.id),
      'Suspension acknowledgement did not match exactly one persisted message from A');
    assert(recipientExcluded, 'Suspended account received a protected room message');
    assert(!socketB.connected, 'Suspended socket remained connected');
  });
  await safeCase('Suspended fixture is reactivated while retaining revoked session version', async () => {
    await reactivateWithRevokedSession(b.id);
  });
  await safeCase('Reactivated account with revoked session version cannot reconnect', async () => {
    const denied = await expectReconnectRejected(b.cookie);
    assert(denied, 'Reactivated account with stale session reconnected');
  });
  await safeCase('Suspended account is denied by Chat REST API (401)', async () => {
    const status = await apiStatus('/api/v1/chat/rooms', b.cookie);
    assert(status === 401, 'Suspended account retained Chat REST access');
  });
  await restoreUserState(b.id);

  await safeCase('Logout invalidates a socket that was already connected', async () => {
    assert(socketC.connected, 'Account C socket was not connected before logout');
    assert(c.id && c.cookie, 'Account C logout fixture identity or session is missing');
    const [stateRows] = await db.execute(
      'SELECT is_active, CAST(session_version AS CHAR) AS session_version FROM users WHERE id = ?',
      [String(c.id)]
    );
    const originalC = originalStates.get(String(c.id));
    assert(stateRows.length === 1 && Number(stateRows[0].is_active) === 1 && originalC &&
      String(stateRows[0].session_version) === originalC.session_version,
    'Account C logout fixture is not in its original active session state');
    const status = await postLogout(c.cookie);
    assert(status === 200, 'Real logout API did not return HTTP 200');
    const disconnected = await waitForDisconnect(socketC, () => {
      socketC.emit('chat:join', { roomId: String(roomId) });
    }, 'full:logout-connected-C');
    assert(disconnected, 'Logged-out socket remained authorized');
  });
  await safeCase('Logged-out session cannot reconnect', async () => {
    const denied = await expectReconnectRejected(c.cookie);
    assert(denied, 'Logged-out session reconnected');
  });

  await safeCase('Fixture message remains queryable in isolated database', async () => {
    assert(sentMessage, 'No message fixture was sent');
    const [rows] = await db.execute(
      'SELECT CAST(id AS CHAR) AS id, CAST(sender_id AS CHAR) AS sender_id, content FROM chat_messages WHERE id = ? AND room_id = ?',
      [sentMessage.id, String(roomId)]
    );
    assert(rows.length === 1 && rows[0].content === sentMessage.content &&
      String(rows[0].sender_id) === String(a.id), 'Persisted fixture message does not match');
  });
}

async function runFocused() {
  assert(origin && roomId, 'Missing isolated API or room configuration');
  trace('focused', 'driver-started', Date.now(), 'source=' + __filename);
  const identity = await verifyDatabaseAndFixtures();
  process.stdout.write('Verified isolated database ' + identity.db + ', MariaDB ' + identity.version.split('-')[0] + '\n');
  const a = byLabel.A;
  const b = byLabel.B;
  const c = byLabel.C;
  assert(a && b && c, 'Missing account fixture cookies');

  const socketA = await connectSocket(a.cookie, 'focused:connect:A');
  const socketB = await connectSocket(b.cookie, 'focused:connect:B');
  const socketC = await connectSocket(c.cookie, 'focused:connect:C');
  report('Focused A/B/C authenticated Socket.IO connections established',
    socketA.connected && socketB.connected && socketC.connected);

  const joinA = await safeCase('Focused A joins A+B fixture room', async () => {
    const ack = await emitAck(socketA, 'chat:join', { roomId: String(roomId) }, 'focused:join:A');
    assert(ack && ack.success, 'A room join acknowledgement rejected');
    return ack;
  });
  const joinB = await safeCase('Focused B joins A+B fixture room', async () => {
    const ack = await emitAck(socketB, 'chat:join', { roomId: String(roomId) }, 'focused:join:B');
    assert(ack && ack.success, 'B room join acknowledgement rejected');
    return ack;
  });
  if (!joinA || !joinB) {
    report('Focused send prerequisites (both member joins)', false);
    return;
  }

  const content = 'focused-' + process.env.CHAT_TEST_RUN_ID + '-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  let messageA = null;
  let messageB = null;
  let errorCode = '';
  const fromA = new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    socketA.once('chat:message', message => { clearTimeout(timer); resolve(message); });
  });
  const fromB = new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    socketB.once('chat:message', message => { clearTimeout(timer); resolve(message); });
  });
  const fromC = waitForNoMessage(socketC, content, 1400);
  let acknowledgement = null;
  let acknowledgementFailure = '';
  try {
    acknowledgement = await emitAck(socketA, 'chat:send', {
      roomId: String(roomId), content, senderId: c.id, userId: c.id
    }, 'focused:single-valid-send');
    errorCode = String(acknowledgement?.error?.code || '');
  } catch (error) {
    acknowledgementFailure = error.message;
  }

  let rows = [];
  let persistenceCode = '';
  try {
    [rows] = await db.execute(
      'SELECT CAST(id AS CHAR) AS id, CAST(sender_id AS CHAR) AS sender_id, content FROM chat_messages WHERE room_id = ? AND content = ?',
      [String(roomId), content]
    );
  } catch (error) {
    persistenceCode = safeDiagnosticCode(error);
  }
  [messageA, messageB] = await Promise.all([fromA, fromB]);
  const nonmemberExcluded = await fromC;
  const row = rows.length === 1 ? rows[0] : null;

  if (acknowledgementFailure || !acknowledgement?.success || persistenceCode || rows.length !== 1 || !messageA || !messageB || !nonmemberExcluded) {
    const stage = !socketA.connected ? 'socket-connection' : !row ? 'database-persistence-or-handler' :
      acknowledgementFailure || !acknowledgement?.success ? 'acknowledgement' :
        !messageA || !messageB ? 'broadcast' : !nonmemberExcluded ? 'recipient-authorization' : 'unknown';
    process.stderr.write('CHAT_DIAG|focused-send|stage=' + stage +
      '|ack=' + Boolean(acknowledgement) + '|ackSuccess=' + Boolean(acknowledgement?.success) +
      '|errorCode=' + (errorCode || 'none') + '|persistedRows=' + rows.length +
      '|persistenceCheck=' + (persistenceCode || 'ok') + '|memberAReceived=' + Boolean(messageA) +
      '|memberBReceived=' + Boolean(messageB) + '|nonmemberReceived=' + !nonmemberExcluded +
      '|ackFailure=' + (acknowledgementFailure ? 'timeout-or-transport' : 'none') + '\n');
  }

  await safeCase('Focused chat:send acknowledgement identifies persisted message', async () => {
    assert(acknowledgement && acknowledgement.success && acknowledgement.data?.id && row &&
      String(acknowledgement.data.id) === String(row.id),
    'Focused acknowledgement missing or inconsistent' + (acknowledgementFailure ? ': ' + acknowledgementFailure : ''));
  });
  await safeCase('Focused send persists exactly one message', async () => {
    assert(!persistenceCode && rows.length === 1 && row.content === content,
      'Focused persistence mismatch' + (persistenceCode ? ' (' + persistenceCode + ')' : ''));
  });
  await safeCase('Focused send derives sender from A session', async () => {
    assert(row && String(row.sender_id) === String(a.id), 'Persisted sender does not match A session');
  });
  await safeCase('Focused broadcast reaches members A and B', async () => {
    assert(messageA && messageB && String(messageA.sender_id) === String(a.id) &&
      String(messageB.sender_id) === String(a.id) && messageA.content === content && messageB.content === content,
    'Authorized member broadcast missing or inconsistent');
  });
  await safeCase('Focused broadcast excludes nonmember C', async () => {
    assert(nonmemberExcluded, 'Nonmember C received the focused message');
  });
}

async function runGuest() {
  assert(origin, 'Missing isolated API origin');
  trace('guest', 'driver-started', Date.now(), 'source=' + __filename);
  const socket = io(origin, {
    transports: ['websocket'],
    reconnection: false,
    timeout: timeoutMs
  });
  const rejected = await new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), timeoutMs + 1500);
    socket.once('chat:error', error => {
      if (!error || error.code !== 'UNAUTHORIZED') return;
      socket.once('disconnect', reason => {
        clearTimeout(timer);
        resolve(reason === 'io server disconnect');
      });
    });
    socket.once('connect_error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
  socket.close();
  report('Guest Socket.IO connection rejected', rejected);
  if (!rejected) process.exitCode = 1;
}

(async () => {
  let fatal = null;
  try {
    validateIsolatedConfig();
    if (process.argv[2] === 'guest') await runGuest();
    else if (process.argv[2] === 'focused') await runFocused();
    else await run();
  } catch (error) {
    fatal = error;
    process.stderr.write('Chat socket test setup failed: ' + error.message + '\n');
  } finally {
    if (db) {
      for (const userId of originalStates.keys()) {
        try {
          await restoreUserState(userId);
          report('Temporary account ' + userId + ' active status restored with session version preserved', true);
        } catch (error) {
          report('Temporary account state restored', false, error.message);
        }
      }
    }
    for (const socket of sockets) socket.close();
    if (db) {
      try { await db.end(); }
      catch (error) { report('Isolated DB connection closed', false, error.message); }
    }
    process.stdout.write('CHAT_TOTAL|' + passed + '|' + failed + '\n');
  }
  if (fatal || failed > 0) process.exitCode = 1;
})();
