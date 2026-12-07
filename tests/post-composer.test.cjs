const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

test('รีโหลดฟีดระหว่างเปิดรูปไม่ลบตัวดูรูปและโพสต์ที่อยู่ในนั้น', async () => {
  const overlay = { className: 'post-detail-overlay', hidden: false };
  const children = [overlay, { className: 'post' }];
  const postsContainer = {
    querySelector(selector) {
      if (selector === '.post-detail-overlay') return children.find(child => child === overlay) || null;
      if (selector === ':scope > .post') return children.find(child => child.className === 'post') || null;
      return null;
    },
    replaceChildren(...items) { children.splice(0, children.length, ...items); },
    append(item) { children.push(item); },
  };
  const empty = { hidden: false, textContent: '' };
  const context = vm.createContext({ postsContainer, window: { UniGoSocialApi: {
    listPosts: async () => ({ posts: [{ id: 'new' }], nextCursor: null, hasMore: false }),
  } }, feedLoading: false, feedGeneration: 0, reloadAfterLoad: false, feedCursor: null,
  feedHasMore: false, feedFilters: {}, moreFeedButton: {}, feedStatus: {},
  uiText: value => value, createPost: post => ({ className: 'post', id: post.id }),
  document: { querySelector: () => empty, dispatchEvent() {} }, Event: class { constructor(type) { this.type = type; } } });
  const source = fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/feed/posts.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('async function loadFeed('), source.indexOf("moreFeedButton.addEventListener('click'")), context);
  await context.loadFeed(true);
  assert.equal(children.includes(overlay), true);
  assert.equal(children.some(child => child.id === 'new'), true);
});

test('หน้าต่างโพสต์ปิดด้วยกากบาทหรือโพสต์สำเร็จ และล็อกหน้าด้านหลังจนปิด', async () => {
  const nodes = new Map();
  const classes = new Set();
  function get(selector) {
    if (nodes.has(selector)) return nodes.get(selector);
    const listeners = {};
    const node = { value: '', files: [], hidden: true, disabled: false, childElementCount: 0,
      addEventListener(name, handler) { (listeners[name] ||= []).push(handler); },
      async fire(name, data = {}) { for (const handler of listeners[name] || []) await handler({ target: node, ...data }); },
      focus() {}, setAttribute() {}, querySelector: get, replaceChildren() {}, prepend() {},
      append() {}, after() {},
    };
    nodes.set(selector, node);
    return node;
  }
  let fail = false;
  const document = { querySelector: get, querySelectorAll: () => [], getElementById: () => null, createElement: tag => get(`created:${tag}`),
    dispatchEvent() {}, addEventListener() {},
    documentElement: { classList: { add: name => classes.add(name), remove: name => classes.delete(name) } } };
  const window = { addEventListener() {}, UniGoAccountReady: Promise.resolve({ user: { id: 'me' }, profile: {} }),
    UniGoProfileStore: { getVerifiedCurrentUserId: () => 'me', isCurrentAccountVerified: id => id === 'me' },
    UniGoPostStorage: { getAll: async () => [], save: async () => { if (fail) throw new Error('failed'); } },
    UniGoPortfolio: { currentUser: { id: 'me', displayName: 'แจน', role: 'นักเรียน' }, isOwnPost: () => true } };
  const context = vm.createContext({ window, document, crypto: { randomUUID }, URL, URLSearchParams,
    location: { search: '', pathname: '/frontend/Social%20Community.html' },
    Event: class { constructor(type) { this.type = type; } }, createPost: () => ({}) });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/feed/posts.js'), 'utf8'), context);
  const overlay = get('#composer-overlay');
  await get('#open-composer').fire('click');
  assert.equal(overlay.hidden, false);
  assert.ok(classes.has('post-composer-open'));
  await overlay.fire('click');
  assert.equal(overlay.hidden, false);
  await get('#close-composer').fire('click');
  assert.equal(overlay.hidden, true);
  assert.equal(classes.has('post-composer-open'), false);
  await get('#open-composer').fire('click');
  await get('#submit-post').fire('click');
  assert.equal(overlay.hidden, false, 'ข้อความว่างต้องไม่ปิด');
  get('#post-text').value = 'โพสต์ของฉัน';
  fail = true;
  await get('#submit-post').fire('click');
  assert.equal(overlay.hidden, false, 'บันทึกไม่สำเร็จต้องไม่ปิด');
  assert.ok(classes.has('post-composer-open'));
  fail = false;
  await get('#submit-post').fire('click');
  assert.equal(overlay.hidden, true);
  assert.equal(classes.has('post-composer-open'), false);
  window.UniGoPostEditor({ id: 'one', text: 'แก้ไข', images: [] });
  assert.equal(overlay.hidden, false);
  assert.ok(classes.has('post-composer-open'), 'แก้ไขโพสต์ต้องล็อกหน้าด้านหลังด้วย');
});
