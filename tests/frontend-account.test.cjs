const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'frontend');

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

function response(status, payload) {
  return { status, ok: status >= 200 && status < 300, async json() { return payload; } };
}

function indexedDBMemory() {
  const databases = new Map();
  return { open(name) {
    const request = {};
    queueMicrotask(() => {
      const fresh = !databases.has(name);
      if (fresh) databases.set(name, new Map());
      const stores = databases.get(name);
      request.result = {
        objectStoreNames: { contains: key => stores.has(key) }, close() {},
        createObjectStore(key, options) { stores.set(key, { records: new Map(), keyPath: options.keyPath }); return { createIndex() {} }; },
        transaction(key) {
          const transaction = {};
          const store = stores.get(key);
          transaction.objectStore = () => ({
            getAll() { const result = {}; queueMicrotask(() => { result.result = [...store.records.values()]; result.onsuccess?.(); }); return result; },
            get(id) { const result = {}; queueMicrotask(() => { result.result = store.records.get(id); result.onsuccess?.(); }); return result; },
            put(value) { store.records.set(value[store.keyPath], value); queueMicrotask(() => transaction.oncomplete?.()); },
            delete(id) { store.records.delete(id); queueMicrotask(() => transaction.oncomplete?.()); },
          });
          return transaction;
        },
      };
      if (fresh) request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  } };
}

function environment(fetchImpl = async () => response(404, { success: false, message: 'not found' }), options = {}) {
  const localStorage = options.localStorage || storage();
  const sessionStorage = options.sessionStorage || storage();
  const listeners = new Map();
  const window = {
    location: { origin: 'http://localhost:3000', href: 'http://localhost:3000/frontend/index.html' },
    dispatchEvent(event) { for (const handler of listeners.get(event.type) || []) handler(event); },
    addEventListener(type, handler) { const entries = listeners.get(type) || []; entries.push(handler); listeners.set(type, entries); },
  };
  const document = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => ({}) };
  const context = vm.createContext({
    window, localStorage, sessionStorage, fetch: fetchImpl, URL, URLSearchParams, FormData, Blob,
    indexedDB: indexedDBMemory(),
    document,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    console,
  });
  const load = file => vm.runInContext(fs.readFileSync(path.join(root, 'assets/js', file), 'utf8'), context, { filename: file });
  load('profile-store.js');
  load('api-client.js');
  load('auth-service.js');
  load('account-service.js');
  return { context, window, localStorage, sessionStorage, listeners, document, load, account: window.UniGoAccount, auth: window.UniGoAuth, store: window.UniGoProfileStore };
}

const serverUser = { id: '42', username: 'jan', email: 'jan@example.com', role: 'user', profile: { displayName: 'แจน' } };
const serverProfile = { userId: '42', firstName: 'จารว', lastName: 'ทดสอบ', displayName: 'แจน', avatarUrl: null, bio: '', educationType: null, onboardingCompletedAt: null };

function uiNode() {
  const node = {
    children: [], dataset: {}, attributes: {}, classList: { toggle() {}, add() {}, remove() {} },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; this.textContent = ''; },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase())] = String(value);
    },
    addEventListener() {}, focus() {},
    querySelectorAll(selector) { return selector === '[data-menu-action]' ? this.children.filter(child => child.dataset.menuAction) : []; },
  };
  return node;
}

function installNavigationDom(env, avatarSlots = [], nameSlots = []) {
  const nodes = new Map([
    ['.navigation', uiNode()], ['.menu-area .menu-toggle', uiNode()],
    ['.menu-area .settings-menu', Object.assign(uiNode(), { hidden: true })],
    ['.menu-area', uiNode()],
  ]);
  env.document.body = uiNode();
  env.document.createElement = () => uiNode();
  env.document.querySelector = selector => {
    if (selector === '[data-account-load-status]') return nodes.get('.menu-area').children.find(child => child.dataset.accountLoadStatus) || null;
    return nodes.get(selector) || null;
  };
  env.document.querySelectorAll = selector => {
    if (selector === '[data-current-user-avatar]') return avatarSlots;
    if (selector === '[data-current-user-name]') return nameSlots;
    return [];
  };
  env.document.addEventListener = () => {};
  env.window.UniGoRoutes = {
    home: 'Social Community.html', portfolio: 'Portfolio.html', university: 'university.html',
    exams: 'Exam Library.html', chat: 'Live Chat.html', profile: 'profile.html',
    settings: 'profile.html?action=settings', login: 'index.html',
  };
  env.window.location.pathname = '/frontend/Social Community.html';
}

async function submitLogin({ role = 'user', loginRole = role, profile = serverProfile, next = '', loginPayload, authPayload, profilePayload } = {}) {
  const calls = [];
  const user = { ...serverUser, role };
  const { context, window, load } = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/login')) return response(200, loginPayload || { success: true, data: { user: { ...user, role: loginRole } } });
    if (url.endsWith('/auth/me')) return response(200, authPayload || { success: true, data: { user } });
    if (url.endsWith('/profiles/me') && profilePayload) return response(200, profilePayload);
    if (url.endsWith('/profiles/me') && profile) return response(200, { success: true, data: { profile: { ...profile, userId: user.id } } });
    return response(404, { success: false });
  });

  const listeners = new Map();
  const input = value => ({
    value, textContent: '', hidden: false,
    addEventListener(type, handler) { listeners.set(`${value}:${type}`, handler); },
    setAttribute() {}, removeAttribute() {}, focus() {},
  });
  const identifier = input('jan');
  const password = input('test-password');
  const identifierError = input('identifier-error');
  const passwordError = input('password-error');
  const status = input('status');
  const submit = { disabled: false, textContent: '' };
  const form = { querySelector: () => submit, addEventListener(type, handler) { listeners.set(`form:${type}`, handler); } };
  context.document = { querySelector(selector) {
    return {
      '#login-form': form,
      '#login-identifier': identifier,
      '#login-password': password,
      '#login-identifier-error': identifierError,
      '#login-password-error': passwordError,
      '#login-status': status,
    }[selector] || null;
  } };
  window.location.search = next ? `?next=${encodeURIComponent(next)}` : '';
  let destination = null;
  window.location.replace = value => { destination = value; };
  load('login.js');
  await listeners.get('form:submit')({ preventDefault() {} });
  return { calls, destination, status };
}

test('Shared API client uses same-origin sessions, JSON, CSRF and never sends GET/HEAD bodies', async () => {
  const calls = [];
  const { window } = environment(async (url, init) => { calls.push({ url, init }); return response(200, { success: true, data: {} }); });
  await window.UniGoApi.request('/api/v1/auth/login', { method: 'post', json: { identifier: 'jan', password: 'do-not-store' } });
  await window.UniGoApi.request('/api/v1/auth/me', { method: 'get', json: { ignored: true } });
  await window.UniGoApi.request('/api/v1/auth/me', { method: 'HEAD', body: { ignored: true } });
  assert.equal(calls[0].url, '/api/v1/auth/login');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'same-origin');
  assert.equal(calls[0].init.headers['X-UniGO-CSRF'], '1');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { identifier: 'jan', password: 'do-not-store' });
  assert.equal(Object.hasOwn(calls[1].init, 'body'), false);
  assert.equal(Object.hasOwn(calls[2].init, 'body'), false);
  await assert.rejects(window.UniGoApi.request('https://evil.example/api/v1/auth/me'), /same-origin/);
});

test('FormData is sent unchanged without a JSON content type', async () => {
  let received;
  const { window } = environment(async (_url, init) => { received = init; return response(200, { success: true }); });
  const form = new FormData();
  form.append('file', new Blob(['test'], { type: 'text/plain' }), 'test.txt');
  await window.UniGoApi.request('/api/v1/profiles/me/avatar', { method: 'POST', body: form, headers: { 'Content-Type': 'application/json' } });
  assert.equal(received.body, form);
  assert.equal(received.headers['Content-Type'], undefined);
  assert.equal(received.headers['X-UniGO-CSRF'], '1');
});

test('Register sends nickname and verifies the new server session before onboarding', async () => {
  const calls = [];
  const { account, localStorage, sessionStorage } = environment(async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/register')) return response(201, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: serverProfile } });
    return response(404, { success: false });
  });
  await account.register({ firstName: 'จารว', lastName: 'ทดสอบ', username: 'jan', email: 'jan@example.com',
    password: 'new-secret', confirmPassword: 'new-secret', acceptTerms: true, nickname: 'แจน' });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, '/api/v1/auth/register');
  assert.equal(calls[1].url, '/api/v1/auth/me');
  assert.equal(calls[2].url, '/api/v1/profiles/me');
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    firstName: 'จารว', lastName: 'ทดสอบ', username: 'jan', email: 'jan@example.com',
    nickname: 'แจน', password: 'new-secret', confirmPassword: 'new-secret', acceptTerms: true,
  });
  assert.equal(calls[0].init.headers['X-UniGO-CSRF'], '1');
  assert.equal(sessionStorage.getItem('unigo-preview-session'), null);
});

test('Register reports a Thai error when the new session belongs to another account', async () => {
  const { account } = environment(async url => {
    if (url.endsWith('/auth/register')) return response(201, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: { ...serverUser, id: '43' } } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: { ...serverProfile, userId: '43' } } });
    return response(404, { success: false });
  });
  await assert.rejects(account.register({ firstName: 'จารว', lastName: 'ทดสอบ', nickname: 'แจน',
    username: 'jan', email: 'jan@example.com', password: 'new-secret', confirmPassword: 'new-secret', acceptTerms: true }),
  /บัญชีที่เข้าสู่ระบบไม่ตรงกับบัญชีที่เพิ่งสมัคร/);
});

test('Login is verified by /auth/me and /profiles/me before onboarding status is returned', async () => {
  const calls = [];
  const { account, store, localStorage } = environment(async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/login')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: serverProfile } });
    return response(404, { success: false });
  });
  const accountState = await account.login('jan', 'login-secret');
  assert.deepEqual(calls.map(call => call.url), ['/api/v1/auth/login', '/api/v1/auth/me', '/api/v1/profiles/me']);
  assert.deepEqual(JSON.parse(calls[0].init.body), { identifier: 'jan', password: 'login-secret' });
  assert.equal(accountState.user.id, '42');
  assert.equal(accountState.user.role, 'user');
  assert.equal(accountState.onboardingComplete, false);
  assert.equal(store.currentUserId, '42');
  assert.equal(store.getState().profile.role, '');
  assert.equal(store.getState().registered, false);
  assert.ok(!/login-secret|"password"|"token"|session-secret/i.test(localStorage.getItem('unigo-profile-v1')));
});

test('Login invalidates an in-flight guest check and ignores its later null result', async () => {
  let resolveGuestRequest;
  const guestRequest = new Promise(resolve => { resolveGuestRequest = resolve; });
  const calls = [];
  let authMeRequests = 0;
  const { auth, store } = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/login')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) {
      authMeRequests += 1;
      return authMeRequests === 1 ? guestRequest : response(200, { success: true, data: { user: serverUser } });
    }
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: serverProfile } });
    return response(404, { success: false });
  });

  const oldGuestCheck = auth.getCurrentAccount({ allowGuest: true });
  await new Promise(resolve => setImmediate(resolve));
  const loginPromise = auth.login({ identifier: 'jan', password: 'valid-secret' });
  const account = await loginPromise;
  assert.equal(account.user.id, '42');
  resolveGuestRequest(response(401, { success: false, message: 'guest' }));
  assert.equal(await oldGuestCheck, null);
  assert.equal(store.currentUserId, '42');
  assert.equal(auth.currentUser.id, '42');
  assert.deepEqual(calls, ['/api/v1/auth/me', '/api/v1/auth/login', '/api/v1/auth/me', '/api/v1/profiles/me']);
});

test('Null or malformed login/session/profile responses show controlled Thai errors and never redirect', async () => {
  const malformedLogin = await submitLogin({ loginPayload: { success: true, data: { user: null } } });
  assert.equal(malformedLogin.destination, null);
  assert.match(malformedLogin.status.textContent, /เข้าสู่ระบบไม่สำเร็จ/);
  const malformedSession = await submitLogin({ authPayload: { success: true, data: { user: null } } });
  assert.equal(malformedSession.destination, null);
  assert.match(malformedSession.status.textContent, /ตรวจสอบ session หรือโปรไฟล์ไม่สำเร็จ/);
  const malformedProfile = await submitLogin({ profilePayload: { success: true, data: { profile: null } } });
  assert.equal(malformedProfile.destination, null);
  assert.match(malformedProfile.status.textContent, /ตรวจสอบ session หรือโปรไฟล์ไม่สำเร็จ/);
});

test('Admin with incomplete onboarding reaches Admin from /auth/me without profile request or next override', async () => {
  const result = await submitLogin({ role: 'admin', loginRole: 'user', profile: null, next: '/frontend/onboarding.html' });
  assert.deepEqual(result.calls, ['/api/v1/auth/login', '/api/v1/auth/me']);
  assert.equal(result.destination, '/frontend/admin.html');
});

test('Ordinary user with incomplete onboarding is sent to onboarding', async () => {
  const result = await submitLogin({ role: 'user', profile: { ...serverProfile, onboardingCompletedAt: null } });
  assert.deepEqual(result.calls, ['/api/v1/auth/login', '/api/v1/auth/me', '/api/v1/profiles/me']);
  assert.equal(result.destination, '/frontend/onboarding.html');
});

test('Completed ordinary user is sent to the existing Social Feed', async () => {
  const result = await submitLogin({ role: 'user', profile: { ...serverProfile, onboardingCompletedAt: '2026-01-01T00:00:00Z' } });
  assert.equal(result.destination, '/frontend/Social%20Community.html');
});

test('Ordinary user cannot use a safe next redirect to enter Admin; backend Admin routes stay protected', async () => {
  const result = await submitLogin({
    role: 'user',
    loginRole: 'admin',
    profile: { ...serverProfile, onboardingCompletedAt: '2026-01-01T00:00:00Z' },
    next: '/frontend/admin.html',
  });
  assert.equal(result.destination, '/frontend/Social%20Community.html');
  const adminRoutes = fs.readFileSync(path.join(__dirname, '..', 'backend/src/routes/admin.routes.js'), 'utf8');
  assert.match(adminRoutes, /router\.use\(requireAuth,\s*requireAdmin\)/);
});

test('Admin visiting onboarding is redirected after /auth/me without requiring /profiles/me', async () => {
  const calls = [];
  const user = { ...serverUser, role: 'admin' };
  const { context, window, load } = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user } });
    return response(404, { success: false });
  });
  const body = { dataset: { authRequired: 'account' }, classList: { add() {}, remove() {} } };
  context.document = { body };
  window.location.pathname = '/frontend/onboarding.html';
  let destination = null;
  window.location.replace = value => { destination = value; };
  load('auth-guard.js');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['/api/v1/auth/me']);
  assert.equal(destination, '/frontend/admin.html');
});

test('Completed ordinary accounts cannot return to onboarding', async () => {
  const calls = [];
  const { context, load } = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: { ...serverProfile, onboardingCompletedAt: '2026-01-01T00:00:00Z' } } });
    return response(404, {});
  });
  let destination = null;
  context.document.body = { dataset: { authRequired: 'account' }, classList: { add() {}, remove() {} } };
  context.window.location.pathname = '/frontend/onboarding.html';
  context.window.location.replace = value => { destination = value; };
  load('auth-guard.js');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(destination, '/frontend/Social%20Community.html');
  assert.deepEqual(calls, ['/api/v1/auth/me', '/api/v1/profiles/me']);
});

test('Profile updates use the authenticated Profile API and preserve BIGINT IDs as strings', async () => {
  const calls = [];
  const updated = { ...serverProfile, displayName: 'แจนใหม่', bio: 'bio', onboardingCompletedAt: null };
  const { auth, store } = environment(async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me') && init.method === 'PATCH') return response(200, { success: true, data: { profile: updated } });
    return response(404, {});
  });
  const result = await auth.updateMyProfile({ displayName: 'แจนใหม่', bio: 'bio' });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, '/api/v1/profiles/me');
  assert.equal(calls[1].init.method, 'PATCH');
  assert.equal(calls[1].init.headers['X-UniGO-CSRF'], '1');
  assert.deepEqual(JSON.parse(calls[1].init.body), { displayName: 'แจนใหม่', bio: 'bio' });
  assert.equal(result.userId, '42');
  assert.equal(store.currentUserId, '42');
});

test('Onboarding sends only supported education fields and requires server completion confirmation', async () => {
  const calls = [];
  const complete = { userId: '42', educationType: 'general', age: 30, schoolName: 'วิทยาลัย', onboardingCompletedAt: '2026-01-01T00:00:00Z' };
  const completedProfile = { ...serverProfile, educationType: 'general', age: 30, schoolName: 'วิทยาลัย', onboardingCompletedAt: complete.onboardingCompletedAt };
  const { auth, store } = environment(async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me/onboarding')) return response(200, { success: true, data: { profile: complete } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: completedProfile } });
    return response(404, {});
  });
  const body = { educationType: 'general', age: 30, schoolName: 'วิทยาลัย' };
  const account = await auth.completeOnboarding(body);
  const put = calls.find(call => call.url.endsWith('/profiles/me/onboarding'));
  assert.equal(put.init.method, 'PUT');
  assert.equal(put.init.headers['X-UniGO-CSRF'], '1');
  assert.deepEqual(JSON.parse(put.init.body), body);
  assert.equal(account.onboardingComplete, true);
  assert.equal(store.currentUserId, '42');
});

test('Avatar uses real multipart endpoints; Forgot and Reset use the documented password API fields', async () => {
  const calls = [];
  const completedProfile = { ...serverProfile, avatarUrl: '/uploads/avatars/test.webp' };
  const { auth, account } = environment(async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/profiles/me/avatar') && init.method === 'POST') return response(200, { success: true, data: { avatarUrl: completedProfile.avatarUrl } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: completedProfile } });
    if (url.endsWith('/auth/forgot-password') || url.endsWith('/auth/reset-password')) return response(200, { success: true });
    return response(404, {});
  });
  const image = new Blob(['image-bytes'], { type: 'image/png' });
  await auth.uploadAvatar(image);
  const upload = calls.find(call => call.url.endsWith('/profiles/me/avatar'));
  assert.equal(upload.init.method, 'POST');
  assert.equal(upload.init.headers['X-UniGO-CSRF'], '1');
  assert.equal(upload.init.headers['Content-Type'], undefined);
  assert.ok(upload.init.body instanceof FormData);
  await account.request('requestPasswordReset', { email: 'test@example.com' });
  await account.request('resetPassword', { token: 'a'.repeat(64), newPassword: 'safe-password', confirmPassword: 'safe-password' });
  assert.deepEqual(JSON.parse(calls.find(call => call.url.endsWith('/auth/forgot-password')).init.body), { email: 'test@example.com' });
  assert.deepEqual(JSON.parse(calls.find(call => call.url.endsWith('/auth/reset-password')).init.body), {
    token: 'a'.repeat(64), newPassword: 'safe-password', confirmPassword: 'safe-password',
  });
});

test('General education is not an authorization role and Profile mutations require CSRF', () => {
  const { validateOnboarding } = require('../backend/src/validators/profile.validator');
  const accepted = validateOnboarding({ educationType: 'general', age: 30, schoolName: 'วิทยาลัย' });
  assert.equal(accepted.valid, true);
  const withoutAge = validateOnboarding({ educationType: 'general', schoolName: 'วิทยาลัย' });
  assert.equal(withoutAge.valid, true);
  assert.equal(withoutAge.data.age, null);
  assert.equal(accepted.data.role, undefined);
  assert.equal(validateOnboarding({ educationType: 'general', age: 30, role: 'admin' }).valid, false);
  const routes = fs.readFileSync(path.join(__dirname, '..', 'backend/src/routes/profile.routes.js'), 'utf8');
  assert.match(routes, /router\.patch\('\/me', requireAuth, requirePostCsrf, updateMe\)/);
  assert.match(routes, /requireAuth,\s*requirePostCsrf,\s*onboarding/);
  assert.match(routes, /requireAuth,\s*requirePostCsrf,\s*uploadAvatar/);
  assert.match(routes, /requireAuth,\s*requirePostCsrf,\s*deleteMyAvatar/);
});

test('Edit Profile maps supported display, education and avatar fields to the real APIs', () => {
  const editor = fs.readFileSync(path.join(root, 'assets/js/profile/edit-profile.js'), 'utf8');
  assert.match(editor, /updateMyProfile\(/);
  assert.match(editor, /completeOnboarding\(/);
  assert.match(editor, /uploadAvatar\(/);
  assert.match(editor, /deleteAvatar\(/);
  assert.doesNotMatch(editor, /UniGoAccount\.saveProfile/);
  const html = fs.readFileSync(path.join(root, 'profile.html'), 'utf8');
  assert.match(html, /id="edit-profile-age"/);
  assert.match(html, /id="edit-school-name"/);
  assert.match(html, /id="edit-university-year"/);
  assert.match(html, /id="edit-general-status"/);
});

test('Login rejects a session whose server identity differs from the login response', async () => {
  const { account, store } = environment(async url => {
    if (url.endsWith('/auth/login')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: { ...serverUser, id: '43' } } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: { ...serverProfile, userId: '43' } } });
    return response(404, {});
  });
  await assert.rejects(account.login('jan', 'secret'), /does not match/);
  assert.equal(store.currentUserId, '');
});

test('next redirects allow only known same-origin app pages and reject login loops', () => {
  const { auth } = environment();
  assert.equal(auth.safeFrontendTarget('/frontend/admin.html?tab=users'), '/frontend/admin.html?tab=users');
  assert.equal(auth.safeFrontendTarget('/frontend/index.html?next=/frontend/admin.html'), null);
  assert.equal(auth.safeFrontendTarget('https://evil.example/frontend/admin.html'), null);
  assert.equal(auth.safeFrontendTarget('/frontend/%2e%2e/backend/.env.app'), null);
});

test('401 from /auth/me clears the display identity cache without clearing preferences', async () => {
  const { auth, store } = environment(async () => response(401, { success: false, message: 'unauthorized' }));
  store.saveState({ ...store.getState(), profile: { ...store.getState().profile, userId: '42', email: 'jan@example.com' }, preferences: { ...store.getState().preferences, showConnections: false } });
  await assert.rejects(auth.getCurrentUser(), error => error.status === 401 && error.cachedUserId === '42');
  assert.equal(store.currentUserId, '');
  assert.equal(store.getState().profile.email, '');
  assert.equal(store.getState().preferences.showConnections, false);
});

test('Logout calls the real endpoint, sends CSRF, and clears only identity cache', async () => {
  const calls = [];
  const { account, store } = environment(async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/login')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: { ...serverProfile, onboardingCompletedAt: '2026-01-01T00:00:00Z' } } });
    if (url.endsWith('/auth/logout')) return response(200, { success: true });
    return response(404, {});
  });
  await account.login('jan', 'secret');
  const state = store.getState();
  state.preferences.showConnections = false;
  state.savedItems = [{ type: 'post', itemId: 'post-1', userId: '42', savedAt: '2026-01-01T00:00:00.000Z' }];
  store.saveState(state);
  await account.logout();
  const logout = calls.at(-1);
  assert.equal(logout.url, '/api/v1/auth/logout');
  assert.equal(logout.init.method, 'POST');
  assert.equal(logout.init.headers['X-UniGO-CSRF'], '1');
  assert.equal(store.currentUserId, '');
  assert.equal(store.getState().preferences.showConnections, false);
  assert.equal(store.getState().savedItems.length, 1);
});

test('Public profile content storage is scoped to the verified account', async () => {
  const { load, store, window } = environment();
  const remotePosts = [];
  window.UniGoSocialApi = {
    async listPosts({ authorId }) { return { posts: remotePosts.filter(post => post.authorId === authorId) }; },
    async savePost(post) { remotePosts.push(post); return post; },
    async removePost(id) { const index = remotePosts.findIndex(post => post.id === id); if (index >= 0) remotePosts.splice(index, 1); },
  };
  store.saveState({ ...store.getState(), profile: { ...store.getState().profile, userId: '51' } });
  store.markCurrentAccountVerified('51');
  load('social-storage.js');
  load('saved-storage.js');
  await window.UniGoPostStorage.save({ id: '100', authorId: '51', text: 'โพสต์จริง' });
  assert.equal((await store.getCommunityPosts()).length, 1);
  await window.UniGoSaved.save({ type: 'post', id: 'post-1', title: 'โพสต์จริง' });
  assert.equal(store.hasSavedItem('post', 'post-1'), true);
  await window.UniGoSaved.remove('post', 'post-1');
  assert.equal(store.hasSavedItem('post', 'post-1'), false);
  store.toggleSavedItem('post', 'post-1');
  assert.equal(await window.UniGoSaved.has('post', 'post-1'), true);
  store.markIdentityPending();
  store.saveState({ ...store.getState(), profile: { ...store.getState().profile, userId: '52' } });
  store.markCurrentAccountVerified('52');
  assert.equal(await window.UniGoSaved.has('post', 'post-1'), false);
});

test('HTML loads the shared API/auth scripts in dependency order and retains the Admin client', () => {
  const pages = fs.readdirSync(root).filter(file => file.endsWith('.html'));
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
    const localScripts = scripts.filter(file => !file.startsWith('/socket.io/'));
    const source = localScripts.map(file => fs.readFileSync(path.join(root, file.split('?')[0]), 'utf8')).join('\n;\n');
    if (page === 'Live Chat.html') assert.ok(scripts.includes('/socket.io/socket.io.js'));
    if (page === 'admin.html') {
      assert.ok(scripts.includes('assets/js/admin/admin.js'));
      assert.ok(source.includes("const API_ROOT = '/api/v1'"));
      new vm.Script(source, { filename: page });
      continue;
    }
    if (page === 'index.html') {
      for (const file of ['assets/js/profile-store.js', 'assets/js/api-client.js', 'assets/js/auth-service.js', 'assets/js/auth/login.js']) assert.ok(scripts.includes(file), `${page}: ${file}`);
      assert.ok(scripts.indexOf('assets/js/profile-store.js') < scripts.indexOf('assets/js/auth-service.js'));
      assert.ok(scripts.indexOf('assets/js/api-client.js') < scripts.indexOf('assets/js/auth-service.js'));
      assert.ok(source.includes('UniGoAuth.login'));
    }
    if (scripts.includes('assets/js/auth-service.js')) {
      assert.ok(scripts.includes('assets/js/profile-store.js'), page);
      assert.ok(scripts.indexOf('assets/js/profile-store.js') < scripts.indexOf('assets/js/auth-service.js'), page);
      assert.ok(scripts.indexOf('assets/js/api-client.js') < scripts.indexOf('assets/js/auth-service.js'), page);
    }
    if (scripts.includes('assets/js/account-service.js') && scripts.includes('assets/js/auth-service.js')) {
      assert.ok(scripts.indexOf('assets/js/auth-service.js') < scripts.indexOf('assets/js/account-service.js'), page);
    }
    if (scripts.includes('assets/js/navigation.js')) {
      assert.ok(scripts.includes('assets/js/public-profiles.js'), page);
      assert.ok(scripts.indexOf('assets/js/auth-service.js') < scripts.indexOf('assets/js/navigation.js'), page);
      assert.ok(scripts.indexOf('assets/js/public-profiles.js') < scripts.indexOf('assets/js/navigation.js'), page);
      if (scripts.includes('assets/js/feed/posts.js')) {
        assert.ok(scripts.indexOf('assets/js/navigation.js') < scripts.indexOf('assets/js/feed/posts.js'), page);
      }
    }
    if (['profile.html', 'onboarding.html', 'Live Chat.html'].includes(page)) {
      assert.ok(scripts.includes('assets/js/auth-guard.js'), page);
      assert.match(html, /data-auth-required=/, page);
    }
    new vm.Script(source, { filename: page });
  }
  const navigation = fs.readFileSync(path.join(root, 'assets/js/navigation.js'), 'utf8');
  assert.match(navigation, /getCurrentAccount\(\{ allowGuest: true \}\)/);
  assert.doesNotMatch(navigation, /getCurrentUser\(\)/);
  const profileStore = fs.readFileSync(path.join(root, 'assets/js/profile-store.js'), 'utf8');
  assert.match(profileStore, /getVerifiedCurrentProfile/);
  assert.match(profileStore, /get currentUserId\(\) \{ return getVerifiedCurrentUserId\(\); \}/);
  const feedActions = fs.readFileSync(path.join(root, 'assets/js/feed/feed-actions.js'), 'utf8');
  assert.match(feedActions, /getVerifiedCurrentProfile\(\)/);
  assert.doesNotMatch(feedActions, /getState\(\)\.profile/);
  const profilePage = fs.readFileSync(path.join(root, 'assets/js/profile/profile.js'), 'utf8');
  assert.match(profilePage, /getVerifiedCurrentProfile\(\)/);
  assert.match(profilePage, /hideOwnProfileUntilVerified/);
  const chatMessages = fs.readFileSync(path.join(root, 'assets/js/chat/chat-messages.js'), 'utf8');
  assert.match(chatMessages, /getVerifiedCurrentProfile\(\)/);
  assert.doesNotMatch(chatMessages, /getDisplayName\(\)/);
  const chatList = fs.readFileSync(path.join(root, 'assets/js/chat/chat-list.js'), 'utf8');
  assert.match(chatList, /verifiedProfile\.userId !== String\(user\.id\)/);
  assert.match(chatList, /requestId !== state\.loadRequest/);
  assert.match(chatList, /getVerifiedCurrentUserId\?\.\(\)/);
  assert.match(chatList, /unigo-account-state-change/);
  const chatPage = fs.readFileSync(path.join(root, 'Live Chat.html'), 'utf8');
  assert.ok(chatPage.indexOf('assets/js/social-api.js') < chatPage.indexOf('assets/js/chat/chat-backend-api.js'));
  assert.match(chatPage, /id="chat-list-refresh"/);
});

test('When a content Backend is configured, storage errors are not hidden by local data', async () => {
  const { window, load } = environment();
  let posts = [{ id: 'server-post', text: 'server' }];
  window.UniGoSocialApi = {
    async listPosts() { return { posts }; },
    async savePost() { throw new Error('server rejected'); },
    async removePost() { throw new Error('permission denied'); },
  };
  load('social-storage.js');
  assert.equal((await window.UniGoPostStorage.getAll())[0].id, 'server-post');
  await assert.rejects(window.UniGoPostStorage.save({ id: 'new' }), /server rejected/);
  await assert.rejects(window.UniGoPostStorage.remove('server-post'), /permission denied/);
  posts = null;
  await assert.rejects(window.UniGoPostStorage.getAll(), /ไม่ถูกต้อง/);
});

test('First Feed navigation after onboarding verifies and renders the server profile without a refresh', async () => {
  const localStorage = storage();
  localStorage.setItem('unigo-profile-v1', JSON.stringify({ profile: {
    userId: '7', username: 'old-user', displayName: 'บัญชีเดิม', avatarUrl: '/uploads/avatars/old.webp',
  } }));
  const user = { ...serverUser, id: '42', username: 'new-user', profile: {} };
  const profile = { ...serverProfile, userId: '42', username: user.username, displayName: 'บัญชีใหม่',
    avatarUrl: '/uploads/avatars/new.webp', educationType: 'university', onboardingCompletedAt: '2026-11-01T00:00:00Z' };
  const calls = [];
  const env = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile } });
    return response(404, { success: false });
  }, { localStorage });
  const avatars = [uiNode(), uiNode()];
  const accountName = uiNode();
  installNavigationDom(env, avatars, [accountName]);
  env.load('public-profiles.js');
  assert.equal(env.store.getVerifiedCurrentProfile(), null, 'old persisted identity is not trusted during startup');
  env.load('navigation.js');
  const account = await env.window.UniGoAccountReady;
  await Promise.resolve();
  assert.equal(account.user.id, '42');
  assert.equal(env.store.getVerifiedCurrentProfile().displayName, 'บัญชีใหม่');
  assert.equal(accountName.textContent, 'บัญชีใหม่');
  assert.equal(avatars[0].children[0].src, '/uploads/avatars/new.webp');
  assert.equal(avatars[1].children[0].src, '/uploads/avatars/new.webp');
  assert.equal(env.document.body.dataset.onboardingComplete, 'true');
  assert.deepEqual(calls, ['/api/v1/auth/me', '/api/v1/profiles/me']);
  const postsSource = fs.readFileSync(path.join(root, 'assets/js/feed/posts.js'), 'utf8');
  assert.match(postsSource, /const accountReady = Promise\.resolve\(window\.UniGoAccountReady[\s\S]*?accountReady\.then\(\(\) => loadFeed\(true\)\)/);
  assert.match(postsSource, /UniGoSocialApi\.listPosts/);
  const feedHtml = fs.readFileSync(path.join(root, 'Social Community.html'), 'utf8');
  assert.match(feedHtml, /class="compose card" hidden/);
});

test('Slow profile response keeps stale identity hidden until the session and profile are verified', async () => {
  const localStorage = storage();
  localStorage.setItem('unigo-profile-v1', JSON.stringify({ profile: { userId: '7', username: 'old', displayName: 'บัญชีเดิม' } }));
  let releaseProfile;
  const profileGate = new Promise(resolve => { releaseProfile = resolve; });
  const calls = [];
  const user = { ...serverUser, id: '42', username: 'new-user', profile: {} };
  const profile = { ...serverProfile, userId: '42', username: user.username, displayName: 'บัญชีใหม่' };
  const env = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user } });
    if (url.endsWith('/profiles/me')) return profileGate;
    return response(404, { success: false });
  }, { localStorage });
  env.load('public-profiles.js');
  const staleProfile = env.store.getState().profile;
  const pending = env.auth.getCurrentAccount();
  const pendingDuplicate = env.auth.getCurrentAccount();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(env.store.identityStatus, 'pending');
  assert.equal(env.store.currentUserId, '');
  assert.equal(env.window.UniGoPublicProfiles.getDisplayName(staleProfile), 'ผู้ใช้ UniGO');
  releaseProfile(response(200, { success: true, data: { profile } }));
  await Promise.all([pending, pendingDuplicate]);
  assert.equal(env.store.currentUserId, '42');
  assert.equal(env.store.getVerifiedCurrentProfile().displayName, 'บัญชีใหม่');
  assert.deepEqual(calls, ['/api/v1/auth/me', '/api/v1/profiles/me']);
});

test('Verified in-memory profile is not overwritten by a stale or modified local cache', async () => {
  const localStorage = storage();
  const avatars = [uiNode()];
  const name = uiNode();
  const env = environment(async url => {
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: {
      ...serverProfile, displayName: 'ชื่อจาก Backend', avatarUrl: '/uploads/avatars/server.webp',
    } } });
    return response(404, { success: false });
  }, { localStorage });
  env.document.querySelectorAll = selector => selector === '[data-current-user-avatar]' ? avatars
    : selector === '[data-current-user-name]' ? [name] : [];
  env.load('public-profiles.js');
  await env.auth.getCurrentAccount();
  const tampered = env.store.getState();
  tampered.profile.displayName = 'ชื่อค้างใน LocalStorage';
  tampered.profile.avatarUrl = '/uploads/avatars/stale.webp';
  env.store.saveState(tampered);
  assert.equal(env.store.getVerifiedCurrentProfile().displayName, 'ชื่อจาก Backend');
  assert.equal(name.textContent, 'ชื่อจาก Backend');
  assert.equal(avatars[0].children[0].src, '/uploads/avatars/server.webp');
});

test('Profile edits update the shared profile cache and visible account name', async () => {
  const name = uiNode();
  let profile = { ...serverProfile, displayName: 'ชื่อเดิม', bio: '' };
  const env = environment(async (url, init = {}) => {
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me') && init.method === 'PATCH') {
      profile = { ...profile, ...JSON.parse(init.body) };
      return response(200, { success: true, data: { profile } });
    }
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile } });
    return response(404, { success: false });
  });
  env.document.querySelectorAll = selector => selector === '[data-current-user-name]' ? [name] : [];
  env.load('public-profiles.js');
  await env.auth.getCurrentAccount();
  await env.auth.updateMyProfile({ displayName: 'ชื่อใหม่', bio: 'แนะนำตัว' });
  assert.equal(env.store.getVerifiedCurrentProfile().displayName, 'ชื่อใหม่');
  assert.equal(env.store.getVerifiedCurrentProfile().bio, 'แนะนำตัว');
  assert.equal(name.textContent, 'ชื่อใหม่');
});

test('Avatar upload and deletion update all current-user avatar slots', async () => {
  let profile = { ...serverProfile, displayName: 'แจน', avatarUrl: null };
  const avatars = [uiNode(), uiNode()];
  const env = environment(async (url, init = {}) => {
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me/avatar') && init.method === 'POST') {
      profile = { ...profile, avatarUrl: '/uploads/avatars/current.webp' };
      return response(200, { success: true, data: { avatarUrl: profile.avatarUrl } });
    }
    if (url.endsWith('/profiles/me/avatar') && init.method === 'DELETE') {
      profile = { ...profile, avatarUrl: null };
      return response(200, { success: true, data: { avatarUrl: null } });
    }
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile } });
    return response(404, { success: false });
  });
  env.document.querySelectorAll = selector => selector === '[data-current-user-avatar]' ? avatars : [];
  env.load('public-profiles.js');
  await env.auth.getCurrentAccount();
  await env.auth.uploadAvatar(new Blob(['avatar'], { type: 'image/png' }));
  assert.equal(avatars[0].children[0].src, '/uploads/avatars/current.webp');
  assert.equal(avatars[1].children[0].src, '/uploads/avatars/current.webp');
  await env.auth.deleteAvatar();
  assert.equal(avatars[0].children.length, 0);
  assert.equal(avatars[0].textContent, 'แ');
  assert.equal(avatars[1].textContent, 'แ');
});

test('Switching accounts replaces the verified identity without retaining the previous user', async () => {
  let activeUser = null;
  const users = {
    first: { id: '41', username: 'first', email: 'first@example.com', role: 'user' },
    second: { id: '42', username: 'second', email: 'second@example.com', role: 'user' },
  };
  const env = environment(async (url, init = {}) => {
    if (url.endsWith('/auth/login')) {
      activeUser = users[JSON.parse(init.body).identifier];
      return response(200, { success: true, data: { user: activeUser } });
    }
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: activeUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: {
      ...serverProfile, userId: activeUser.id, username: activeUser.username, displayName: `ชื่อ ${activeUser.username}`,
    } } });
    return response(404, { success: false });
  });
  await env.auth.login({ identifier: 'first', password: 'secret' });
  assert.equal(env.store.getVerifiedCurrentProfile().displayName, 'ชื่อ first');
  await env.auth.login({ identifier: 'second', password: 'secret' });
  assert.equal(env.store.currentUserId, '42');
  assert.equal(env.store.getVerifiedCurrentProfile().username, 'second');
  assert.equal(env.store.getVerifiedCurrentProfile().displayName, 'ชื่อ second');
});

test('Logout clears the authenticated identity and current profile immediately', async () => {
  const env = environment(async (url, init = {}) => {
    if (url.endsWith('/auth/login')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: serverProfile } });
    if (url.endsWith('/auth/logout') && init.method === 'POST') return response(204, null);
    return response(404, { success: false });
  });
  await env.auth.login({ identifier: 'jan', password: 'secret' });
  await env.auth.logout();
  assert.equal(env.store.identityStatus, 'guest');
  assert.equal(env.store.currentUserId, '');
  assert.equal(env.store.getVerifiedCurrentProfile(), null);
});

test('Username change uses the confirmed API response and refreshes shared identity', async () => {
  const calls = [];
  let storedUsername = 'jan';
  const env = environment(async (url, init = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: { ...serverUser, username: storedUsername } } });
    if (url.endsWith('/profiles/me') && init.method === 'PATCH') {
      return response(200, { success: true, data: { profile: { ...serverProfile, username: storedUsername, contactVisibility: 'private' } } });
    }
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: { ...serverProfile, username: storedUsername, contactVisibility: 'private' } } });
    if (url.endsWith('/auth/username') && init.method === 'PATCH') {
      storedUsername = JSON.parse(init.body).newUsername;
      return response(200, { success: true, data: { user: { id: '42', username: storedUsername } } });
    }
    return response(404, { success: false });
  });
  await env.auth.getCurrentAccount();
  await env.account.changeUsername({ currentPassword: 'current-secret', newUsername: 'jan_new' });
  assert.equal(env.store.getVerifiedCurrentProfile().username, 'jan_new');
  assert.equal(calls.find(call => call.url.endsWith('/auth/username')).init.headers['X-UniGO-CSRF'], '1');
  assert.equal(calls.some(call => call.url.endsWith('/auth/username') && call.init.method === 'PATCH'), true);
});

test('Password change calls the real protected API then clears verified identity', async () => {
  const calls = [];
  const env = environment(async (url, init = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: serverProfile } });
    if (url.endsWith('/auth/password') && init.method === 'PATCH') return response(200, { success: true, message: 're-login required' });
    return response(404, { success: false });
  });
  await env.auth.getCurrentAccount();
  await env.account.changePassword({ currentPassword: 'old-secret', newPassword: 'new-secret-123', confirmPassword: 'new-secret-123' });
  assert.equal(env.store.identityStatus, 'guest');
  assert.equal(env.store.currentUserId, '');
  assert.equal(calls.find(call => call.url.endsWith('/auth/password')).init.headers['X-UniGO-CSRF'], '1');
});

test('Contact visibility persists from the server profile without becoming a local-only value', async () => {
  let visibility = 'private';
  const env = environment(async (url, init = {}) => {
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: serverUser } });
    if (url.endsWith('/profiles/me') && init.method === 'PATCH') {
      visibility = JSON.parse(init.body).contactVisibility;
      return response(200, { success: true, data: { profile: { ...serverProfile, contactVisibility: visibility } } });
    }
    if (url.endsWith('/profiles/me')) return response(200, { success: true, data: { profile: { ...serverProfile, contactVisibility: visibility } } });
    return response(404, { success: false });
  });
  await env.auth.getCurrentAccount();
  await env.auth.updateMyProfile({ contactVisibility: 'followers' });
  assert.equal(env.store.getState().profile.contactVisibility, 'followers');
  assert.equal(env.store.getVerifiedCurrentProfile().contactVisibility, 'followers');
});

test('Guest bootstrap clears stale account data while public pages remain available', async () => {
  const localStorage = storage();
  localStorage.setItem('unigo-profile-v1', JSON.stringify({ profile: { userId: '7', username: 'old', displayName: 'บัญชีเดิม' } }));
  const env = environment(async () => response(401, { success: false, message: 'unauthorized' }), { localStorage });
  const account = await env.auth.getCurrentAccount({ allowGuest: true });
  assert.equal(account, null);
  assert.equal(env.store.identityStatus, 'guest');
  assert.equal(env.store.currentUserId, '');
  assert.equal(env.store.getState().profile.displayName, undefined);
});

test('Admin remains authenticated by server role without requiring onboarding profile data', async () => {
  const admin = { ...serverUser, id: '99', username: 'admin', role: 'admin' };
  const calls = [];
  const env = environment(async url => {
    calls.push(url);
    if (url.endsWith('/auth/login')) return response(200, { success: true, data: { user: admin } });
    if (url.endsWith('/auth/me')) return response(200, { success: true, data: { user: admin } });
    return response(404, { success: false });
  });
  const account = await env.auth.login({ identifier: 'admin', password: 'secret' });
  assert.equal(account.user.role, 'admin');
  assert.equal(account.onboardingComplete, false);
  assert.deepEqual(calls.map(url => url.split('/').pop()), ['login', 'me']);
});

test('Failed account requests leave cached identity unverified and hidden', async () => {
  const localStorage = storage();
  localStorage.setItem('unigo-profile-v1', JSON.stringify({ profile: { userId: '7', username: 'old', displayName: 'บัญชีเดิม' } }));
  const env = environment(async () => response(500, { success: false, message: 'unavailable' }), { localStorage });
  env.load('public-profiles.js');
  const staleProfile = env.store.getState().profile;
  await assert.rejects(env.auth.getCurrentAccount({ allowGuest: true }), error => error.status === 500);
  assert.equal(env.store.identityStatus, 'pending');
  assert.equal(env.store.getVerifiedCurrentProfile(), null);
  assert.equal(env.window.UniGoPublicProfiles.getDisplayName(staleProfile), 'ผู้ใช้ UniGO');
});
