const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('เริ่มแชทโหลด 5 คน และเก็บสมาชิกที่เลือกข้ามคำค้นพร้อมกดนำออกได้', async () => {
  const nodes = new Map(); const timers = [];
  function element() {
    const handlers = {};
    return { children: [], dataset: {}, value: '', hidden: false, classList: { toggle() {}, add() {}, remove() {} },
      setAttribute() {}, focus() {}, querySelector: get,
      append(...items) { this.children.push(...items); }, replaceChildren(...items) { this.children = items; },
      addEventListener(name, handler) { handlers[name] = handler; },
      fire(name) { return handlers[name]?.({ target: this, currentTarget: this }); } };
  }
  function get(selector) { if (!nodes.has(selector)) nodes.set(selector, element()); return nodes.get(selector); }
  const modes = ['direct', 'group'].map(mode => { const button = element(); button.dataset.chatCreateMode = mode; return button; });
  const friends = Array.from({ length: 5 }, (_, index) => ({ id: String(index + 2), displayName: 'คน ' + (index + 2), username: 'user' + index }));
  let created;
  const window = {
    UniGoApi: { request: async () => ({ success: true, data: { users: friends } }) },
    UniGoChat: { service: { isReady: () => true, searchCurrentUserFriends: async () => [{ id: '9', displayName: 'คนค้นหา' }],
      getCurrentUser: async () => ({ id: '1' }), createGroupChat: async (id, name, members) => { created = { name, members }; return { id: 'room' }; } },
      list: { getCurrentUser: () => ({ id: '1' }), openChat() {} }, renderName: (node, name) => { node.textContent = name; } },
    setTimeout: callback => { timers.push(callback); return 1; }, clearTimeout() {}, dispatchEvent() {},
  };
  const document = { querySelector: get, querySelectorAll: () => modes, createElement: element,
    body: element(), activeElement: element(), contains: () => true, addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../frontend/assets/js/chat/chat-add.js'), 'utf8'), { window, document });
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  get('#chat-add-open').fire('click'); await settle();
  assert.equal(get('#chat-friend-results').children.length, 5);
  assert.equal(get('#chat-friend-search').placeholder, 'พิมพ์ชื่อเล่นหรือชื่อผู้ใช้เพื่อค้นหา');
  modes[1].fire('click');
  get('#chat-friend-results').children[0].fire('click');
  assert.equal(get('#chat-group-selected-users').children.length, 1);
  get('#chat-friend-search').value = 'ค้นหา'; get('#chat-friend-search').fire('input');
  timers.pop()(); await settle();
  assert.equal(get('#chat-group-selected-users').children.length, 1);
  get('#chat-friend-results').children[0].fire('click');
  assert.equal(get('#chat-group-selected-users').children.length, 2);
  get('#chat-group-selected-users').children[0].fire('click');
  assert.equal(get('#chat-group-selected-users').children.length, 1);
  get('#chat-group-name-input').value = 'กลุ่มใหม่'; get('#chat-group-name-input').fire('input');
  assert.equal(get('#chat-group-create-button').disabled, false);
  await get('#chat-group-create-button').fire('click');
  assert.equal(created.name, 'กลุ่มใหม่'); assert.deepEqual(Array.from(created.members), ['9']);
});
