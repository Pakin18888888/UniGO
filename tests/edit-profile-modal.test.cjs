const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// ทดสอบการเปิด/ปิดและสถานะบันทึกของหน้าต่างจริง โดยไม่ใช้เบราว์เซอร์
function setup(saveProfile = async () => {}) {
  const elements = new Map();
  function get(selector) {
    if (elements.has(selector)) return elements.get(selector);
    const listeners = {};
    const element = { value: '', open: false, disabled: false,
      addEventListener(name, handler) { (listeners[name] ||= []).push(handler); },
      async fire(name, event = {}) { for (const handler of listeners[name] || []) await handler({ currentTarget: element, target: element, ...event }); },
      focus() { element.focused = true; }, setAttribute() {}, removeAttribute() {},
      querySelector: selector => selector === 'img' ? null : get(selector),
      showModal() { element.open = true; },
      close() { element.open = false; (listeners.close || []).forEach(handler => handler()); },
      reset() {},
    };
    elements.set(selector, element);
    return element;
  }
  const classes = new Set();
  const state = { profile: { userId: 'me', nickname: 'แจน', displayName: 'แจน', bio: '', age: 20, educationType: 'general' } };
  const profile = { ...state.profile, schoolName: '', statusText: '' };
  const context = vm.createContext({
    window: {
      UniGoProfileStore: { currentUserId: 'me', getState: () => state, getDisplayName: profile => profile.nickname,
        getProfileAssets: async () => ({ avatar: null, cover: null }) },
      UniGoProfile: { ready: Promise.resolve(), isOwnProfile: true, viewedUser: state.profile, showStatus() {} },
      UniGoAuth: { getMyProfile: async () => profile, updateMyProfile: saveProfile,
        completeOnboarding: async () => ({ profile }), uploadAvatar: async () => {}, deleteAvatar: async () => {} },
      UniGoAccount: { saveProfile },
      UniGoPublicProfiles: { getDisplayName: profile => profile.nickname },
    },
  document: { querySelector: get, createElement: () => ({ setAttribute() {}, remove() {} }), contains: () => true,
      documentElement: { classList: { add: name => classes.add(name), remove: name => classes.delete(name) } } },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/profile/edit-profile.js'), 'utf8'), context);
  return { get, classes, open: () => get('#open-edit-profile').fire('click') };
}

test('คลิกด้านนอกและ Escape ไม่ปิดหน้าต่าง ยกเลิกแล้วจึงปลดล็อกหน้าด้านหลัง', async () => {
  const ui = setup();
  await ui.open();
  const dialog = ui.get('#edit-profile-dialog');
  assert.ok(ui.classes.has('edit-profile-open'));
  await dialog.fire('click');
  assert.equal(dialog.open, true);
  let prevented = false;
  await dialog.fire('cancel', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(dialog.open, true);
  await ui.get('#cancel-edit-profile').fire('click');
  assert.equal(dialog.open, false);
  assert.equal(ui.classes.has('edit-profile-open'), false);
  assert.equal(ui.get('#open-edit-profile').focused, true);
});

test('บันทึกไม่สำเร็จยังเปิดไว้ และปิดพร้อมปลดล็อกเมื่อบันทึกสำเร็จเท่านั้น', async () => {
  let rejectSave = true;
  const ui = setup(async () => { if (rejectSave) throw new Error('save failed'); });
  await ui.open();
  const form = ui.get('#edit-profile-form');
  await form.fire('submit', { preventDefault() {} });
  assert.equal(ui.get('#edit-profile-dialog').open, true);
  assert.ok(ui.classes.has('edit-profile-open'));
  assert.equal(ui.get('#cancel-edit-profile').disabled, false);
  rejectSave = false;
  await form.fire('submit', { preventDefault() {} });
  assert.equal(ui.get('#edit-profile-dialog').open, false);
  assert.equal(ui.classes.has('edit-profile-open'), false);
});

test('ระหว่างบันทึกไม่ยกเลิกกลางทาง', async () => {
  let finish;
  const ui = setup(() => new Promise(resolve => { finish = resolve; }));
  await ui.open();
  const saving = ui.get('#edit-profile-form').fire('submit', { preventDefault() {} });
  assert.equal(ui.get('#cancel-edit-profile').disabled, true);
  await ui.get('#cancel-edit-profile').fire('click');
  assert.equal(ui.get('#edit-profile-dialog').open, true);
  finish();
  await saving;
  assert.equal(ui.get('#edit-profile-dialog').open, false);
});
