const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const root = path.join(__dirname, '..', 'frontend');

// จำลองเฉพาะ storage เพื่อทดสอบข้อมูลข้ามหน้า โดยไม่เปิดหรือควบคุมเบราว์เซอร์
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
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
        createObjectStore(key, options) {
          stores.set(key, { records: new Map(), keyPath: options.keyPath });
          return { createIndex() {} };
        },
        transaction(key) {
          const transaction = {};
          const store = stores.get(key);
          transaction.objectStore = () => ({
            getAll() {
              const result = {};
              queueMicrotask(() => { result.result = structuredClone([...store.records.values()]); result.onsuccess?.(); });
              return result;
            },
            get(id) {
              const result = {};
              queueMicrotask(() => { result.result = structuredClone(store.records.get(id)); result.onsuccess?.(); });
              return result;
            },
            put(value) {
              store.records.set(value[store.keyPath], structuredClone(value));
              queueMicrotask(() => transaction.oncomplete?.());
            },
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

function environment() {
  const window = { dispatchEvent() {}, addEventListener() {} };
  const context = vm.createContext({ window, localStorage: storage(), sessionStorage: storage(),
    document: { querySelector: () => null }, indexedDB: indexedDBMemory(), crypto: { randomUUID },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    Blob, URL, console });
  const load = file => vm.runInContext(fs.readFileSync(path.join(root, 'assets/js', file), 'utf8'), context, { filename: file });
  load('profile-store.js');
  load('account-service.js');
  return { context, window, load, account: window.UniGoAccount, store: window.UniGoProfileStore };
}

const registration = { firstName: 'จารว', lastName: 'ทดสอบ', username: 'jan', email: 'jan@example.com', password: 'private-test-secret' };

test('ชื่อเล่นจากการสมัครเป็นชื่อที่แสดงและยังอยู่หลังเข้าสู่ระบบ', async () => {
  const { account, store } = environment();
  await account.register({ ...registration, nickname: ' แจน ' });
  assert.equal(store.getState().profile.nickname, 'แจน');
  assert.equal(store.getDisplayName(), 'แจน');
  await account.login('jan', 'temporary');
  assert.equal(store.getDisplayName(), 'แจน');
});

test('สมัคร → ตั้งค่าโปรไฟล์และรูป → เข้าสู่ระบบ → ออก โดยไม่เก็บรหัสผ่าน', async () => {
  const { account, store, context, window, load } = environment();
  await assert.rejects(account.login('missing', 'password'));
  await account.register(registration);
  const state = store.getState();
  const id = state.profile.userId;
  assert.equal(state.profile.firstName, 'จารว');
  assert.equal(state.onboardingComplete, false);
  assert.equal(state.profile.emailVerified, false);
  const avatar = new Blob(['photo'], { type: 'image/png' });
  await account.saveProfile({ ...state, onboardingComplete: true, interests: ['พอร์ต'],
    profile: { ...state.profile, role: 'นักศึกษา', bio: 'ทดสอบ' } }, { avatar, cover: null });
  assert.equal(await (await store.getProfileAssets()).avatar.text(), 'photo');
  assert.equal((await account.login('JAN', 'not-verified-in-preview')).profile.userId, id);
  assert.equal(store.getState().interests[0], 'พอร์ต');
  window.UniGoUniversityFaculties = {};
  load('portfolio-options.js');
  assert.equal(window.UniGoPortfolio.currentUser.role, 'นักศึกษา');
  assert.equal(window.UniGoPortfolio.currentUser.displayName, 'จารว ทดสอบ');
  await account.saveProfile({ ...store.getState(), profile: { ...store.getState().profile, nickname: 'แจน' } });
  assert.equal(window.UniGoPortfolio.currentUser.displayName, 'แจน');
  await assert.rejects(account.login('other@example.com', 'secret'));
  await account.logout();
  assert.equal(store.getState().profile.userId, id);
  assert.equal(context.sessionStorage.getItem('unigo-preview-session'), null);
  assert.ok(!context.localStorage.getItem('unigo-profile-v1').includes('private-test-secret'));
});

test('Backend ปฏิเสธหรือคืนข้อมูลผิด ต้องไม่ทับโปรไฟล์เดิม', async () => {
  const { account, store, window } = environment();
  await account.register(registration);
  const before = JSON.stringify(store.getState());
  window.UniGoAccountBackend = { login: async () => { throw new Error('บัญชีไม่ถูกต้อง'); } };
  await assert.rejects(account.login('jan', 'secret'), /บัญชีไม่ถูกต้อง/);
  window.UniGoAccountBackend.login = async () => ({});
  await assert.rejects(account.login('jan', 'secret'));
  assert.equal(JSON.stringify(store.getState()), before);
  window.UniGoAccountBackend.updateProfile = async () => { throw new Error('offline'); };
  await assert.rejects(account.saveProfile({ ...store.getState(), onboardingComplete: true }));
  assert.equal(JSON.stringify(store.getState()), before);
});

test('ส่งรหัสผ่านให้ adapter ชั่วคราว แต่ไม่เก็บ password/token ที่ server ส่งกลับ', async () => {
  const { account, store, window, context } = environment();
  let received;
  window.UniGoAccountBackend = { login: async fields => {
    received = fields;
    return { userId: 'server-1', firstName: 'แจน', username: 'jan', email: registration.email,
      password: 'server-secret', token: 'server-token' };
  } };
  await account.login('jan', 'input-secret');
  assert.equal(received.password, 'input-secret');
  assert.equal(store.currentUserId, 'server-1');
  const saved = context.localStorage.getItem('unigo-profile-v1');
  assert.ok(!/input-secret|server-secret|server-token/.test(saved));
});

test('เมื่อเขียนโปรไฟล์ไม่ได้ต้องคืนรูปเดิม และไม่ยืนยันงานที่ยังไม่มี Backend', async () => {
  const { account, store } = environment();
  await account.register(registration);
  await store.saveProfileAssets(store.currentUserId, { avatar: new Blob(['old']) });
  const save = store.saveState;
  store.saveState = () => { throw new Error('quota'); };
  await assert.rejects(account.saveProfile(store.getState(), { avatar: new Blob(['new']) }));
  store.saveState = save;
  assert.equal(await (await store.getProfileAssets()).avatar.text(), 'old');
  await assert.rejects(account.request('requestPasswordReset', {}), /รอเชื่อม/);
  await assert.rejects(account.saveProfile(store.getState(), undefined, { newPassword: 'secret' }), /เชื่อม/);
});

test('ฟีดกับโปรไฟล์อ่านโพสต์ชุดเดียวกัน และรายการบันทึกแยกตามบัญชี', async () => {
  const { load, window, account, store } = environment();
  await account.register(registration);
  load('social-storage.js');
  load('saved-storage.js');
  await window.UniGoPostStorage.save({ id: 'post-1', authorId: store.currentUserId, text: 'โพสต์จริง' });
  await window.UniGoPostStorage.save({ id: 'demo-post', demo: true });
  assert.equal((await store.getCommunityPosts()).length, 1);
  await window.UniGoSaved.save({ type: 'post', id: 'post-1', title: 'โพสต์จริง' });
  assert.equal(store.hasSavedItem('post', 'post-1'), true);
  assert.equal((await window.UniGoSaved.getAll())[0].title, 'โพสต์จริง');
  await window.UniGoSaved.remove('post', 'post-1');
  assert.equal(store.hasSavedItem('post', 'post-1'), false);
  store.toggleSavedItem('post', 'post-1');
  assert.equal(await window.UniGoSaved.has('post', 'post-1'), true);
  await account.register({ ...registration, username: 'other' });
  assert.equal(await window.UniGoSaved.has('post', 'post-1'), false);
  assert.equal((await window.UniGoSaved.getAll()).length, 0);
});

test('ทุกหน้าโหลดบัญชีกลาง ไฟล์อ้างอิงครบ และ scripts ไม่มีตัวแปร global ชนกัน', () => {
  const pages = fs.readdirSync(root).filter(file => file.endsWith('.html'));
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
    const source = scripts.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n;\n');

    if (page === 'admin.html') {
      assert.ok(scripts.includes('assets/js/admin.js'), 'Admin must use its dedicated server-authorized UI');
      assert.ok(source.includes("const API_ROOT = '/api/v1'"), 'Admin must call the real versioned API');
      new vm.Script(source, { filename: page });
      continue;
    }

    if (page === 'index.html') {
      assert.ok(scripts.includes('assets/js/login.js'), 'Login must load its real session handler');
      assert.ok(!scripts.includes('assets/js/account-service.js'), 'Real Login must not load the local preview adapter');
      assert.ok(source.includes('/api/v1/auth/login'), 'Login must submit to the real Auth API');
      assert.ok(source.includes('/api/v1/auth/me'), 'Login must verify the created session');
      new vm.Script(source, { filename: page });
      continue;
    }

    assert.ok(scripts.indexOf('assets/js/profile-store.js') < scripts.indexOf('assets/js/account-service.js'), page);
    new vm.Script(source, { filename: page });
    if (scripts.includes('assets/js/portfolio-options.js')) {
      assert.ok(scripts.indexOf('assets/js/university-faculties.js') < scripts.indexOf('assets/js/portfolio-options.js'), page);
    }
    if (scripts.includes('assets/js/portfolio/portfolio-viewer.js')) {
      for (const id of ['portfolio-page-previous', 'portfolio-page-next', 'portfolio-like', 'portfolio-comment-form']) {
        assert.ok(html.includes(`id="${id}"`), `${page}: ${id}`);
      }
    }
  }
});

test('เมื่อเลือก Content Backend ต้องใช้ข้อมูล server และไม่กลบ error ด้วยข้อมูลในเครื่อง', async () => {
  const { window, load } = environment();
  load('social-storage.js');
  await window.UniGoPostStorage.save({ id: 'local-post', text: 'local' });
  window.UniGoContentBackend = { posts: {
    getAll: async () => [{ id: 'server-post', text: 'server' }],
    save: async () => { throw new Error('server rejected'); },
    remove: async () => { throw new Error('permission denied'); },
  } };
  assert.equal((await window.UniGoPostStorage.getAll())[0].id, 'server-post');
  await assert.rejects(window.UniGoPostStorage.save({ id: 'new' }), /server rejected/);
  await assert.rejects(window.UniGoPostStorage.remove('server-post'), /permission denied/);
  window.UniGoContentBackend.posts.getAll = async () => ({});
  await assert.rejects(window.UniGoPostStorage.getAll(), /ไม่ถูกต้อง/);
});
