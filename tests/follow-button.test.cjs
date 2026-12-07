const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('ปุ่มติดตามเปิดใช้งานหลังยืนยันบัญชี และไม่เปิดซ้ำระหว่างส่งคำขอ', async () => {
  const listeners = {};
  const buttons = [];
  let ownId = '';
  let finish;
  function emit(event) { (listeners[event.type] || []).forEach(handler => handler(event)); }
  const window = {
    UniGoProfileStore: { getVerifiedCurrentUserId: () => ownId },
    UniGoSocialApi: { getFollowSummary: async () => ({ isFollowing: false }),
      setFollow: (id, following) => new Promise(resolve => { finish = () => resolve({ userId: id, isFollowing: following }); }) },
    addEventListener(name, handler) { (listeners[name] ||= []).push(handler); },
  };
  const document = { dispatchEvent: emit, addEventListener: window.addEventListener,
    querySelectorAll: () => buttons,
    createElement() { const handlers = {}; const button = { dataset: {}, attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, handler) { handlers[name] = handler; }, click() { return handlers.click(); } }; buttons.push(button); return button; } };
  const context = vm.createContext({ window, document, Event: class { constructor(type) { this.type = type; } } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/following.js'), 'utf8'), context);
  const button = window.UniGoFollowing.createButton({ id: '2' });
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  await settle();
  assert.equal(button.disabled, true);
  ownId = '1';
  emit({ type: 'unigo-account-state-change' });
  await settle();
  assert.equal(button.disabled, false);
  const request = button.click();
  emit({ type: 'following:changed' });
  assert.equal(button.disabled, true);
  finish(); await request;
  assert.equal(button.disabled, false);
  assert.equal(button.attributes['aria-pressed'], 'true');
  assert.equal(button.textContent, 'กำลังติดตาม');
  ownId = '';
  emit({ type: 'unigo-account-state-change' });
  await settle();
  assert.equal(button.disabled, true);
});
