const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('ปุ่มตาทั้งสามช่องยังทำงานหลังปิดและเปิดตั้งค่าซ้ำ และล้างรหัสผ่านทุกครั้ง', () => {
  const ids = ['settings-current-password', 'settings-new-password', 'settings-confirm-password'];
  const removed = new Set(['#settings-new-device', '#settings-show-education', '#settings-message-permission']);
  const elements = new Map();
  function get(selector) {
    if (removed.has(selector)) return null;
    if (elements.has(selector)) return elements.get(selector);
    const listeners = {};
    const attributes = {};
    const element = { id: selector.slice(1), value: '', type: 'password', dataset: {}, open: false,
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(name, handler) { (listeners[name] ||= []).push(handler); },
      fire(name) { (listeners[name] || []).forEach(handler => handler({ currentTarget: element, preventDefault() {} })); },
      setAttribute(key, value) { attributes[key] = value; },
      getAttribute: key => attributes[key], removeAttribute(key) { delete attributes[key]; },
      focus() {}, showModal() { element.open = true; }, close() { element.open = false; element.fire('close'); },
    };
    elements.set(selector, element);
    return element;
  }
  const buttons = ids.map(id => {
    const button = get('[data-settings-password="' + id + '"]');
    button.dataset.settingsPassword = id;
    return button;
  });
  const state = {
    profile: { userId: 'me', username: 'jan', email: 'jan@example.com', emailVerified: false },
    preferences: { showConnections: true }, usernameUsage: { monthKey: '', used: 0 }, accountDeletionRequest: null,
  };
  const window = { UniGoProfileStore: { getState: () => state }, location: { href: 'https://example.com/profile.html' },
    matchMedia: () => ({ matches: false }), addEventListener() {} };
  const context = vm.createContext({ window, URL,
    document: { querySelector: get, contains: () => true, body: { classList: { add() {}, remove() {} } },
      querySelectorAll: selector => selector === '[data-settings-password]' ? buttons : [] },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/settings.js'), 'utf8'), context);
  for (let round = 0; round < 3; round++) {
    window.UniGoProfileSettings.open();
    assert.equal(get('#settings-dialog').open, true);
    ids.forEach((id, index) => {
      const input = get('#' + id);
      assert.equal(input.type, 'password');
      assert.equal(input.value, '');
      assert.equal(buttons[index].getAttribute('aria-pressed'), 'false');
      input.value = 'temporary-password';
      buttons[index].fire('click');
      assert.equal(input.type, 'text');
      assert.equal(buttons[index].getAttribute('aria-pressed'), 'true');
      buttons[index].fire('click');
      assert.equal(input.type, 'password');
      buttons[index].fire('click');
    });
    window.UniGoProfileSettings.discardAndClose();
    assert.equal(get('#settings-dialog').open, false);
    ids.forEach((id, index) => {
      assert.equal(get('#' + id).type, 'password');
      assert.equal(get('#' + id).value, '');
      assert.equal(buttons[index].getAttribute('aria-pressed'), 'false');
    });
  }
});
