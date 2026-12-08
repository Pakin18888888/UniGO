const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'frontend/assets/js/auth');

test('ปุ่มตาลงทะเบียนทั้งสองช่องกดแสดงและซ่อนซ้ำได้โดยไม่เปลี่ยนค่ารหัสผ่าน', () => {
  const nodes = new Map();
  function get(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { id: selector.slice(1), type: 'password', value: 'secret', dataset: {},
      listeners: {}, attributes: {}, addEventListener(name, handler) { this.listeners[name] = handler; },
      setAttribute(name, value) { this.attributes[name] = value; } });
    return nodes.get(selector);
  }
  const context = vm.createContext({ window: {}, document: { querySelector: get } });
  vm.runInContext(fs.readFileSync(path.join(root, 'register.js'), 'utf8'), context);
  for (const id of ['register-password', 'register-confirm-password']) {
    const input = get('#' + id);
    const button = get(`[data-register-password="${id}"]`);
    for (let round = 0; round < 3; round++) {
      button.listeners.click();
      assert.equal(input.type, 'text');
      assert.equal(button.attributes['aria-pressed'], 'true');
      button.listeners.click();
      assert.equal(input.type, 'password');
      assert.equal(input.value, 'secret');
    }
  }
  const password = get('#register-password');
  const requirement = get('#register-password-requirement');
  for (const [length, status] of [[0, 'neutral'], [7, 'invalid'], [8, 'valid'], [22, 'valid'], [23, 'invalid']]) {
    password.value = 'a'.repeat(length);
    password.listeners.focus();
    assert.equal(requirement.hidden, false);
    assert.equal(requirement.dataset.status, status);
    assert.equal(context.getFieldErrorMessage(password) === '', status === 'valid');
  }
  password.value = 'short';
  password.listeners.focus();
  context.setFieldError(password, context.getFieldErrorMessage(password));
  assert.equal(get('#register-password-error').hidden, true);
  assert.equal(password.attributes['aria-invalid'], 'true');
});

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
  const context = vm.createContext({ uiText: text => text, uiFormat: (parts, ...values) => String.raw({raw:parts}, ...values), document: { querySelector: get }, URL, URLSearchParams, window: {
    UniGoAccount: { register: async fields => { submitted = fields; } }, UniGoRoutes: { login: 'index.html' },
    location: { href: 'http://localhost:3000/frontend/register.html', assign: value => { destination = value; } },
  } });
  vm.runInContext(fs.readFileSync(path.join(root, 'register.js'), 'utf8'), context);
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(submitted, undefined);
  assert.equal(get('#register-nickname-error').hidden, false);
  get('#register-nickname').value = ' แจน ';
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(submitted.nickname, 'แจน');
  assert.equal(submitted.confirmPassword, 'test-password');
  assert.equal(submitted.acceptTerms, true);
  assert.equal(destination, '/frontend/onboarding.html');
});

test('อีเมลซ้ำแจ้งใต้ช่องอีเมลและข้อผิดพลาดทั่วไปไม่ชี้ช่องผิด', async () => {
  const nodes = new Map();
  function get(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { id: selector.slice(1), type: 'text', value: '', checked: true,
      validity: { valid: true }, addEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute() {}, focus() {}, querySelector: get });
    return nodes.get(selector);
  }
  for (const [id, value] of Object.entries({ 'given-name': 'จารว', 'family-name': 'ทดสอบ', nickname: 'แจน',
    username: 'jan', email: 'jan@example.com', password: 'test-password', 'confirm-password': 'test-password' })) {
    get('#register-' + id).value = value;
  }
  let failure = Object.assign(new Error('อีเมลนี้มีการใช้งานแล้ว'), { payload: { error: { field: 'email' } } });
  const context = vm.createContext({ window: { UniGoAccount: { register: async () => { throw failure; } } },
    document: { querySelector: get } });
  vm.runInContext(fs.readFileSync(path.join(root, 'register.js'), 'utf8'), context);
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(get('#register-email-error').textContent, 'อีเมลนี้มีการใช้งานแล้ว');
  assert.equal(get('#register-username-error').hidden, true);
  get('#register-password').value = 'test-password';
  get('#register-confirm-password').value = 'test-password';
  failure = new Error('ตรวจสอบบัญชีไม่สำเร็จ');
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(get('#register-submit-error').textContent, 'ตรวจสอบบัญชีไม่สำเร็จ');
  get('#register-password').value = 'test-password';
  get('#register-confirm-password').value = 'test-password';
  failure = Object.assign(new Error('ชื่อผู้ใช้และอีเมลนี้มีการใช้งานแล้ว'),
    { payload: { error: { fields: ['username', 'email'] } } });
  await context.handleRegisterSubmit({ preventDefault() {} });
  assert.equal(get('#register-username-error').textContent, 'ชื่อผู้ใช้นี้มีการใช้งานแล้ว');
  assert.equal(get('#register-email-error').textContent, 'อีเมลนี้มีการใช้งานแล้ว');
});

test('หน้าสรุปแสดงปก รูป ชื่อเล่น โรล ชื่อผู้ใช้ และแนะนำตัว พร้อมข้อมูลเดิมด้านล่าง', () => {
  function element(tag) {
    return { tag, children: [], dataset: {}, setAttribute() {},
      append(...items) { this.children.push(...items); }, replaceChildren(...items) { this.children = items; } };
  }
  const summary = element('div');
  const profile = { nickname: 'แจน', username: 'jan', coverUrl: 'cover.png' };
  const context = vm.createContext({ uiText: text => text, uiFormat: (parts, ...values) => String.raw({raw:parts}, ...values),
    document: { createElement: element, querySelector: () => summary },
    window: { UniGoProfileStore: {
      getState: () => ({ profile }),
      getVerifiedCurrentProfile: () => profile,
      isCurrentAccountVerified: userId => userId === '42',
      getDisplayName: profile => profile.nickname,
    } },
    onboardingState: { role: 'student', intro: { photoUrl: 'blob:chosen-photo' },
      education: { student: { level: 'มัธยมศึกษา', grade: 'ม.6', school: 'โรงเรียน' } } },
    currentAccount: { user: { id: '42' }, profile },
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

test('Onboarding includes required age, university years 1–4 and a spaced circular summary avatar', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend/onboarding.html'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'onboarding.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/css/peak-pages.css'), 'utf8');
  assert.match(html, /id="onboarding-age" type="number" min="7" max="120"[^>]*required/);
  assert.match(script, /age:\s*Number\(ageInput\.value\)/);
  const { validateOnboarding } = require('../backend/src/validators/profile.validator');
  assert.equal(validateOnboarding({ educationType: 'university', universityName: 'มวล', universityYear: 1 }).valid, true);
  for (const [age, valid] of [[6, false], [7, true], [120, true], [121, false]]) {
    assert.equal(validateOnboarding({ educationType: 'university', universityName: 'มวล', universityYear: 1, age }).valid, valid);
  }
  assert.doesNotMatch(html, /ระดับกลุ่มนี้ยังไม่มีช่องแยกใน API/);
  assert.match(html, /<select id="university-year"[\s\S]*?<option value="4">ปี 4<\/option>/);
  assert.doesNotMatch(html, /ประเภทวุฒิยังไม่มีช่องแยกใน API|ระดับการศึกษาสูงสุดยังไม่มีช่องบันทึกใน API/);
  assert.match(css, /\.onboarding-summary-profile \.profile-avatar[\s\S]*?width: 88px;[\s\S]*?height: 88px;[\s\S]*?border-radius: 50%/);
  assert.match(css, /\.onboarding-summary-profile \.profile-avatar \.user-avatar-image[\s\S]*?object-fit: cover/);
});
