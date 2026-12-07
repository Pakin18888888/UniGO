const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('เวลาโพสต์แสดงระยะที่ผ่านไปตามเวลาจริง', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/post-card.js'), 'utf8');
  const context = vm.createContext({ window: {}, document: {}, Date });
  vm.runInContext(source.slice(0, source.indexOf('function createPost(')), context);
  const now = Date.parse('2026-12-08T12:00:00Z');
  assert.equal(context.formatPostAge('2026-12-08T11:59:30Z', now), 'เมื่อสักครู่');
  assert.equal(context.formatPostAge('2026-12-08T11:45:00Z', now), 'เมื่อ 15 นาทีก่อน');
  assert.equal(context.formatPostAge('2026-12-08T10:00:00Z', now), 'เมื่อ 2 ชั่วโมงก่อน');
  assert.equal(context.formatPostAge('2026-12-06T12:00:00Z', now), 'เมื่อ 2 วันที่แล้ว');
});
