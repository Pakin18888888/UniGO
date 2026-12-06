const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'frontend/assets/js');

test('ลงทะเบียนต้องกรอกชื่อเล่นและส่งชื่อที่ตัดช่องว่างไปยังบริการบัญชี', async () => {
  const nodes = new Map();
  function get(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { id: selector.slice(1), type: 'text', value: '', checked: true,
      validity: { valid: true }, addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute() {}, focus() {}, querySelector: get });
    return nodes.get(selector);
  }
  const inputs = { 'given-name': 'จารว', 'family-name': 'ทดสอบ', username: 'jan', email: 'jan@example.com', password: 'test-password', 'confirm-password': 'test-password' };
  Object.entries(inputs).forEach(([id, value]) => { get('#register-' + id).value = value; });
  let submitted;
  let destination;
  const context = vm.createContext({ document: { querySelector: get }, window: {
    UniGoAccount: { register: async fields => { submitted = fields; } }, UniGoRoutes: { onboarding: 'onboarding.html' },
    location: { assign: value => { destination = value; } },
  } });
  vm.runInContext(fs.readFileSync(path.join(root, 'register.js'), 'utf8'), context);
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(submitted, undefined);
  assert.equal(get('#register-nickname-error').hidden, false);
  get('#register-nickname').value = ' แจน ';
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(submitted.nickname, 'แจน');
  assert.equal(destination, 'onboarding.html');
});

test('หน้าสรุปแสดงปก รูป ชื่อเล่น โรล ชื่อผู้ใช้ และแนะนำตัว พร้อมข้อมูลเดิมด้านล่าง', () => {
  function element(tag) {
    return { tag, children: [], dataset: {}, setAttribute() {},
      append(...items) { this.children.push(...items); }, replaceChildren(...items) { this.children = items; } };
  }
  const summary = element('div');
  const profile = { nickname: 'แจน', username: 'jan', coverUrl: 'cover.png' };
  const context = vm.createContext({
    document: { createElement: element, querySelector: () => summary },
    window: { UniGoProfileStore: { getState: () => ({ profile }), getDisplayName: profile => profile.nickname } },
    onboardingState: { role: 'student', intro: { photoUrl: 'blob:chosen-photo' },
      education: { student: { level: 'มัธยมศึกษา', grade: 'ม.6', school: 'โรงเรียน' } } },
    bioInput: { value: 'กำลังเตรียมพอร์ต' }, interestInputs: [{ checked: true, value: 'พอร์ตโฟลิโอ' }], saveActiveRoleValues() {},
  });
  const source = fs.readFileSync(path.join(root, 'onboarding.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('function appendSummaryRows('), source.indexOf('// แสดงหรือล้างข้อผิดพลาดของไฟล์')), context);
  context.updateSummary();
  const descendants = node => [node, ...node.children.filter(child => typeof child === 'object').flatMap(descendants)];
  const elements = descendants(summary.children[0]);
  assert.ok(elements.some(e => e.className === 'profile-cover'));
  assert.ok(elements.some(e => e.src === 'cover.png'));
  assert.ok(elements.some(e => e.src === 'blob:chosen-photo'));
  assert.ok(elements.some(e => e.textContent === 'แจน'));
  assert.ok(elements.some(e => e.className === 'profile-role' && e.dataset.role === 'นักเรียน'));
  assert.ok(elements.some(e => e.textContent === '@jan'));
  assert.ok(elements.some(e => e.textContent === 'กำลังเตรียมพอร์ต'));
  assert.equal(summary.children.length, 3);
  assert.ok(descendants(summary.children[1]).some(e => e.textContent === 'ข้อมูลการศึกษา'));
  assert.ok(descendants(summary.children[2]).some(e => e.textContent === 'ความสนใจ'));
});
