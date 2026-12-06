const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { validateUsersSearchQuery } = require('../backend/src/validators/search.validator');

const root = path.resolve(__dirname, '..');
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function loadBrowserFile(file, window) {
  vm.runInNewContext(source(file), { window, URL, URLSearchParams, Map, Set, Promise, String, Number, TypeError, Error, Object, Array, RegExp, CustomEvent: window.CustomEvent });
}

test('University API uses public v1 routes, supported filters, and string IDs', async () => {
  const calls = [];
  const window = { UniGoApi: { request: async (url) => {
    calls.push(url);
    if (url.startsWith('/api/v1/universities?')) return { success: true, data: { items: [{ id: 19, name_th: 'มหาวิทยาลัยทดสอบ', name_en: 'Test University', short_name: 'TU', type: 'public', province: 'กรุงเทพมหานคร' }], pagination: { page: 2, limit: 10, total: 11, totalPages: 2 } } };
    if (url === '/api/v1/universities/19') return { success: true, data: { id: 19, name_th: 'มหาวิทยาลัยทดสอบ', faculty_count: 1, program_count: 1 } };
    return { success: true, data: { university: { id: 19, name_th: 'มหาวิทยาลัยทดสอบ' }, faculties: [{ id: 8, university_id: 19, name_th: 'คณะวิทยาศาสตร์', programs: [{ id: 44, faculty_id: 8, name_th: 'วิทยาการคอมพิวเตอร์', degree_level: 'ปริญญาตรี', admissions: [{ id: 2, academic_year: 2569, tcas_round: 1, round_name: 'Portfolio', quota_seats: 20, min_gpax: '3.00', required_exams: 'TGAT', criteria_summary: 'เกณฑ์จริง', application_url: 'https://example.test/apply' }] }] }] } };
  } } };
  loadBrowserFile('frontend/assets/js/university-api.js', window);
  const list = await window.UniGoUniversityApi.list({ q: 'ไทย', type: 'public', province: 'กรุงเทพมหานคร', page: 2, limit: 10 });
  assert.equal(new URL(calls[0], 'http://local').pathname, '/api/v1/universities');
  assert.equal(new URL(calls[0], 'http://local').searchParams.get('q'), 'ไทย');
  assert.equal(new URL(calls[0], 'http://local').searchParams.get('type'), 'public');
  assert.equal(list.items[0].id, '19');
  assert.equal(list.pagination.page, 2);
  const detail = await window.UniGoUniversityApi.get('19');
  assert.equal(calls[1], '/api/v1/universities/19');
  assert.equal(detail.id, '19');
  const programs = await window.UniGoUniversityApi.programs('19', { facultyId: '8', q: 'วิทยาการ' });
  assert.match(calls[2], /^\/api\/v1\/universities\/19\/programs\?/);
  assert.equal(new URL(calls[2], 'http://local').searchParams.get('faculty_id'), '8');
  assert.equal(programs.faculties[0].programs[0].id, '44');
  assert.equal(programs.faculties[0].programs[0].admissions[0].criteriaSummary, 'เกณฑ์จริง');
});

test('University catalog is built from API pages and actual program endpoints', async () => {
  const calls = [];
  const window = { UniGoApi: { request: async (url) => {
    calls.push(url);
    if (url.startsWith('/api/v1/universities?')) {
      const page = Number(new URL(url, 'http://local').searchParams.get('page'));
      return { success: true, data: { items: page === 1 ? [{ id: 1, name_th: 'หนึ่ง' }] : [{ id: 2, name_th: 'สอง' }], pagination: { page, totalPages: 2 } } };
    }
    const id = url.match(/universities\/(\d+)\/programs/)[1];
    return { success: true, data: { university: { id, name_th: `มหาวิทยาลัย ${id}` }, faculties: [{ id: `10${id}`, university_id: id, name_th: `คณะ ${id}`, programs: [] }] } };
  } } };
  loadBrowserFile('frontend/assets/js/university-api.js', window);
  const catalog = await window.UniGoUniversityApi.loadCatalog();
  assert.deepEqual(Array.from(catalog.universities, (item) => item.id), ['1', '2']);
  assert.deepEqual(Array.from(catalog.faculties, (item) => item.university.id), ['1', '2']);
  assert.equal(calls.filter((url) => url.includes('/programs')).length, 2);
});

test('Exam adapter uses v1 category, keyword, pagination and detail routes only', async () => {
  const calls = [];
  const window = { UniGoApi: { request: async (url) => {
    calls.push(url);
    if (url === '/api/v1/exams/9007199254740993') return { success: true, data: { id: '9007199254740993', category_id: 3, category_slug: 'tgat', title: 'ข้อสอบจริง', subject: 'ภาษาไทย', exam_year: 2569, summary: 'รายละเอียดจริง', file_url: 'https://example.test/exam.pdf', answer_key_url: null } };
    return { success: true, data: { categories: [{ id: 3, slug: 'tgat', name: 'TGAT' }], items: [{ id: '9007199254740993', category_id: 3, title: 'ข้อสอบจริง', exam_year: 2569 }], pagination: { page: 2, limit: 10, total: 11, totalPages: 2 } } };
  } } };
  loadBrowserFile('frontend/assets/js/exam-service.js', window);
  const result = await window.UniGoExamService.listExams({ category: 'tgat', q: 'ภาษาไทย', page: 2, limit: 10 });
  const query = new URL(calls[0], 'http://local');
  assert.equal(query.pathname, '/api/v1/exams');
  assert.equal(query.searchParams.get('category'), 'tgat');
  assert.equal(query.searchParams.get('q'), 'ภาษาไทย');
  assert.equal(query.searchParams.get('page'), '2');
  assert.equal(result.items[0].id, '9007199254740993');
  assert.equal(result.pagination.totalPages, 2);
  const detail = await window.UniGoExamService.getExam('9007199254740993');
  assert.equal(detail.id, '9007199254740993');
  assert.equal(calls[1], '/api/v1/exams/9007199254740993');
  assert.equal(window.UniGoExamService.addExam, undefined);
  assert.equal(window.UniGoExamService.deleteExam, undefined);
});

test('University and Exam API errors stay errors instead of displaying fallback catalogs', async () => {
  const failure = () => { const error = new Error('API unavailable'); error.status = 503; throw error; };
  const universityWindow = { UniGoApi: { request: async () => failure() } };
  loadBrowserFile('frontend/assets/js/university-api.js', universityWindow);
  await assert.rejects(universityWindow.UniGoUniversityApi.list(), (error) => error.message === 'API unavailable'
    && error.status === 503 && error.method === 'GET' && error.path === '/api/v1/universities');
  const examWindow = { UniGoApi: { request: async () => failure() } };
  loadBrowserFile('frontend/assets/js/exam-service.js', examWindow);
  await assert.rejects(examWindow.UniGoExamService.listExams(), (error) => error.message === 'API unavailable'
    && error.status === 503 && error.method === 'GET' && error.path === '/api/v1/exams');
});

class FakeSocket {
  constructor(behavior = {}) { this.behavior = behavior; this.connected = false; this.events = new Map(); this.emitted = []; }
  on(name, handler) { const rows = this.events.get(name) || []; rows.push(handler); this.events.set(name, rows); return this; }
  off(name, handler) { this.events.set(name, (this.events.get(name) || []).filter((item) => item !== handler)); return this; }
  fire(name, ...args) { (this.events.get(name) || []).slice().forEach((handler) => handler(...args)); }
  timeout() { return this; }
  connect() { this.connected = true; queueMicrotask(() => this.fire('connect')); }
  disconnect() { const wasConnected = this.connected; this.connected = false; if (wasConnected) this.fire('disconnect', 'client disconnect'); }
  removeAllListeners() { this.events.clear(); }
  emit(name, payload, callback) {
    this.emitted.push({ name, payload });
    if (name === 'chat:join') queueMicrotask(() => callback(null, this.behavior.rejectJoin
      ? { success: false, error: { code: 'FORBIDDEN', message: 'not a member' } }
      : { success: true, data: { roomId: String(payload.roomId), channel: `room:${payload.roomId}` } }));
    if (name === 'chat:send') queueMicrotask(() => {
      if (this.behavior.sendTimeout) return callback(new Error('timeout'));
      if (this.behavior.rejectSend) return callback(null, { success: false, error: { code: 'FORBIDDEN', message: 'not allowed' } });
      const message = { id: '9007199254741001', room_id: payload.roomId, sender_id: '7', sender_name: 'A', content: payload.content, created_at: '2026-12-07T10:00:00Z' };
      callback(null, { success: true, data: message });
      this.fire('chat:message', message);
    });
    return this;
  }
}

function loadChatBackend(config = {}) {
  const calls = [];
  const events = new Map();
  const sockets = [];
  const authChecks = [];
  let profileId = '7';
  const window = {
    location: { origin: 'http://localhost:3111' },
    URLSearchParams, setTimeout, clearTimeout,
    CustomEvent: class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
    dispatchEvent(event) { (events.get(event.type) || []).forEach((fn) => fn(event)); },
    addEventListener(name, fn) { const list = events.get(name) || []; list.push(fn); events.set(name, list); },
    UniGoApi: { request: async (url, requestOptions = {}) => {
      calls.push({ url, options: requestOptions });
      if (url === '/api/v1/chat/rooms' && requestOptions.method === 'POST') {
        if (requestOptions.json?.roomType === 'group') return { success: true, data: { room: { id: '13', room_type: 'group', name: requestOptions.json.name, participants: [{ user_id: '7', username: 'a', display_name: 'A' }, { user_id: '9007199254740993', username: 'b', display_name: 'B' }] } } };
        return { success: true, data: { room: { id: '12', room_type: 'direct', participants: [{ user_id: '7', username: 'a', display_name: 'A' }, { user_id: '9007199254740993', username: 'b', display_name: 'B' }] } } };
      }
      if (url === '/api/v1/chat/rooms') return { success: true, data: { rooms: [{ id: 12, room_type: 'direct', updated_at: '2026-12-07T10:00:00Z', participants: [{ user_id: '7', username: 'a', display_name: 'A' }, { user_id: '9007199254740993', username: 'b', display_name: 'B', avatar_url: '/b.png' }], last_message: { id: '19', room_id: 12, sender_id: '9007199254740993', sender_name: 'B', content: 'hi', created_at: '2026-12-07T09:00:00Z' } }] } };
      if (url.startsWith('/api/v1/users/search?')) {
        if (config.searchFailure) { const error = new Error('search failed'); error.status = config.searchFailure; throw error; }
        return { success: true, data: { users: [{ id: '7', username: 'a' }, { id: '9007199254740993', username: 'b', displayName: 'B', avatarUrl: '/b.png' }] } };
      }
      if (url.startsWith('/api/v1/chat/rooms/12/messages?')) {
        if (config.historyForbidden) { const error = new Error('room membership required'); error.status = 403; throw error; }
        return { success: true, data: { roomId: 12, messages: [{ id: '9007199254741001', room_id: 12, sender_id: '7', sender_name: 'A', content: 'hello', created_at: '2026-12-07T10:00:00Z' }], pagination: { page: Number(new URL(url, 'http://local').searchParams.get('page')), limit: 100, total: 101, totalPages: 2 } } };
      }
      throw new Error(`Unexpected API request ${url}`);
    } },
    UniGoProfileStore: { getVerifiedCurrentProfile: () => ({ userId: profileId, displayName: 'A', avatarUrl: '' }), getVerifiedCurrentUserId: () => profileId, isCurrentAccountVerified: (id) => String(id) === profileId },
    UniGoAuth: { getCurrentAccount: async (options = {}) => {
      authChecks.push(options);
      if (options.force && Object.prototype.hasOwnProperty.call(config, 'forcedAuthAccount')) return config.forcedAuthAccount;
      return { user: { id: profileId, username: 'a', role: 'user' }, profile: { userId: profileId, username: 'a', displayName: 'A' } };
    } },
    io() { const socket = new FakeSocket(config.socketBehavior); sockets.push(socket); return socket; },
  };
  loadBrowserFile('frontend/assets/js/social-api.js', window);
  loadBrowserFile('frontend/assets/js/chat/chat-backend-api.js', window);
  return { window, calls, sockets, authChecks, setProfileId: (id) => { profileId = id; } };
}

test('Chat REST adapter uses verified session identity, public user search and BIGINT string IDs', async () => {
  const { window, calls } = loadChatBackend();
  const backend = window.UniGoChatBackend;
  assert.equal((await backend.getCurrentUser()).id, '7');
  const rooms = await backend.listChats({ userId: '7' });
  assert.equal(rooms[0].id, '12');
  assert.equal(rooms[0].friend.id, '9007199254740993');
  assert.equal(rooms[0].lastMessage.senderId, '9007199254740993');
  const users = await backend.searchCurrentUserFriends({ userId: '7', query: 'ไทย' });
  assert.deepEqual(Array.from(users, (user) => user.id), ['9007199254740993']);
  const searchUrl = new URL(calls.find((call) => call.url.startsWith('/api/v1/users/search?')).url, 'http://local');
  assert.equal(searchUrl.pathname, '/api/v1/users/search');
  assert.equal(searchUrl.searchParams.get('q'), 'ไทย');
  assert.equal(searchUrl.searchParams.get('limit'), '20');
  assert.deepEqual([...searchUrl.searchParams.keys()].sort(), ['limit', 'q']);
  const supportedQuery = Object.fromEntries(searchUrl.searchParams.entries());
  assert.equal(validateUsersSearchQuery(supportedQuery).valid, true);
  assert.equal(validateUsersSearchQuery({ ...supportedQuery, utm_source: 'chatgpt.com' }).status, 400);
  const room = await backend.openDirectChat({ userId: '7', friendId: '9007199254740993' });
  const post = calls.find((call) => call.options.method === 'POST');
  assert.equal(post.url, '/api/v1/chat/rooms');
  assert.equal(post.options.json.targetUserId, '9007199254740993');
  assert.equal('senderId' in post.options.json, false);
  assert.equal(room.id, '12');
  const history = await backend.getMessagesPage({ chatId: '12', page: 1, limit: 100 });
  assert.equal(history.messages[0].senderId, '7');
  assert.equal(history.pagination.totalPages, 2);
});

test('Chat user-search errors retain safe method, route, and HTTP status diagnostics', async () => {
  const { window } = loadChatBackend({ searchFailure: 429 });
  await assert.rejects(window.UniGoChatBackend.searchCurrentUserFriends({ userId: '7', query: 'ไทย' }), (error) => {
    assert.equal(error.status, 429);
    assert.equal(error.method, 'GET');
    assert.equal(error.path, '/api/v1/users/search');
    return true;
  });
});

test('Chat group creation uses the real participant contract and removes duplicates/self', async () => {
  const { window, calls } = loadChatBackend();
  const room = await window.UniGoChatBackend.createGroupChat({ userId: '7', name: 'ทีมอ่านหนังสือ', participantIds: ['7', '9007199254740993', '9007199254740993'] });
  const post = calls.find((call) => call.options.method === 'POST');
  assert.equal(room.id, '13');
  assert.equal(room.type, 'group');
  assert.equal(room.displayName, 'ทีมอ่านหนังสือ');
  assert.deepEqual(Array.from(post.options.json.participantIds), ['9007199254740993']);
  assert.equal(post.options.json.roomType, 'group');
  assert.equal(post.options.json.name, 'ทีมอ่านหนังสือ');
});

test('Chat socket joins before sending, uses acknowledgements, and maps persisted broadcast IDs', async () => {
  const { window, sockets } = loadChatBackend();
  const backend = window.UniGoChatBackend;
  const received = [];
  const unsubscribe = backend.subscribeToChat({ chatId: '12', onMessage: (message) => received.push(message) });
  await unsubscribe.ready;
  assert.equal(sockets[0].emitted[0].name, 'chat:join');
  assert.equal(backend.canSend('12'), true);
  const response = await backend.sendMessage({ chatId: '12', text: 'สวัสดี' });
  assert.equal(response.confirmed, true);
  assert.equal(response.message.id, '9007199254741001');
  assert.equal(response.message.chatId, '12');
  assert.equal(received.length, 1);
  assert.equal(received[0].senderId, '7');
  assert.equal(sockets[0].emitted[1].name, 'chat:send');
  assert.deepEqual(Object.keys(sockets[0].emitted[1].payload).sort(), ['content', 'roomId']);
  unsubscribe();
  assert.equal(backend.canSend('12'), false);
});

test('Chat account switch disconnects the prior socket and clears its room authorization', async () => {
  const { window, sockets, setProfileId } = loadChatBackend();
  const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: () => {} });
  await unsubscribe.ready;
  setProfileId('8');
  window.dispatchEvent(new window.CustomEvent('unigo-account-state-change', { detail: { status: 'authenticated', user: { id: '8' } } }));
  assert.equal(sockets[0].connected, false);
  assert.equal(window.UniGoChatBackend.canSend('12'), false);
});

test('Chat logout disconnects and clears the active socket room', async () => {
  const { window, sockets, setProfileId } = loadChatBackend();
  const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: () => {} });
  await unsubscribe.ready;
  setProfileId('');
  window.dispatchEvent(new window.CustomEvent('unigo-account-state-change', { detail: { status: 'guest', user: null } }));
  assert.equal(sockets[0].connected, false);
  assert.equal(window.UniGoChatBackend.canSend('12'), false);
});

test('Server-driven disconnect does not reconnect after authoritative session revocation', async () => {
  const { window, sockets, authChecks } = loadChatBackend({ forcedAuthAccount: null });
  const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: () => {} });
  await unsubscribe.ready;
  sockets[0].connected = false;
  sockets[0].fire('disconnect', 'io server disconnect');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(authChecks.some((options) => options.force === true && options.allowGuest === true), true);
  assert.equal(sockets[0].connected, false);
  assert.equal(window.UniGoChatBackend.canSend('12'), false);
  unsubscribe();
});

test('Server-driven disconnect reconnects only after same-account session revalidation and rejoins', async () => {
  const { window, sockets, calls } = loadChatBackend();
  const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: () => {} });
  await unsubscribe.ready;
  const socket = sockets[0];
  socket.connected = false;
  socket.fire('disconnect', 'io server disconnect');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(socket.connected, true);
  assert.equal(socket.emitted.filter((item) => item.name === 'chat:join').length, 2);
  assert.equal(calls.filter((call) => call.url.startsWith('/api/v1/chat/rooms/12/messages?')).length, 1);
  assert.equal(window.UniGoChatBackend.canSend('12'), true);
  unsubscribe();
});

test('Chat rejects an unauthorized room join and does not enable send', async () => {
  const { window } = loadChatBackend({ socketBehavior: { rejectJoin: true } });
  const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: () => {} });
  await assert.rejects(unsubscribe.ready, (error) => error.code === 'FORBIDDEN');
  assert.equal(window.UniGoChatBackend.canSend('12'), false);
  unsubscribe();
});

test('Chat send rejection and acknowledgement timeout do not retry or spoof sender identity', async () => {
  for (const behavior of [{ rejectSend: true }, { sendTimeout: true }]) {
    const { window, sockets } = loadChatBackend({ socketBehavior: behavior });
    const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: () => {} });
    await unsubscribe.ready;
    await assert.rejects(window.UniGoChatBackend.sendMessage({ chatId: '12', text: 'no retry' }));
    const sends = sockets[0].emitted.filter((item) => item.name === 'chat:send');
    assert.equal(sends.length, 1);
    assert.deepEqual(Object.keys(sends[0].payload).sort(), ['content', 'roomId']);
    unsubscribe();
  }
});

test('Chat reconnect rejoins the active room and reconciles latest server history', async () => {
  const { window, sockets, calls } = loadChatBackend();
  const received = [];
  const unsubscribe = window.UniGoChatBackend.subscribeToChat({ chatId: '12', onMessage: (message) => received.push(message) });
  await unsubscribe.ready;
  const socket = sockets[0];
  socket.connected = false; socket.fire('disconnect', 'transport close');
  socket.connected = true; socket.fire('connect');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(socket.emitted.filter((item) => item.name === 'chat:join').length, 2);
  assert.equal(calls.filter((call) => call.url.startsWith('/api/v1/chat/rooms/12/messages?')).length, 1);
  assert.equal(received.some((message) => message.id === '9007199254741001'), true);
  unsubscribe();
});

test('Chat message history preserves membership errors from the real API', async () => {
  const { window } = loadChatBackend({ historyForbidden: true });
  await assert.rejects(window.UniGoChatBackend.getMessagesPage({ chatId: '12', page: 1, limit: 100 }), (error) => error.status === 403);
});

test('Feature pages use real adapters and do not load local University or legacy Exam catalogs', () => {
  const university = source('frontend/university.html');
  const exams = source('frontend/Exam Library.html');
  const chat = source('frontend/Live Chat.html');
  assert.match(university, /university-api\.js/);
  assert.match(university, /university-live\.js/);
  assert.doesNotMatch(university, /university-data\.js|university-programs\.js|university-metadata\.js/);
  assert.match(exams, /exam-live\.js/);
  assert.doesNotMatch(source('frontend/assets/js/exam-service.js'), /\/api\/exams(?:\/|['"`])/);
  assert.match(chat, /\/socket\.io\/socket\.io\.js/);
  assert.match(chat, /chat-backend-api\.js/);
  assert.match(chat, /maxlength="2000"/);
  assert.match(source('frontend/assets/js/chat/chat-messages.js'), /state\.messageIds\.has\(String\(message\.id\)\)/);
});
