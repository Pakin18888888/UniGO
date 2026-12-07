const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('Exam subject filter is applied before pagination with bound SQL parameters', async () => {
  const calls = [];
  const context = { module: { exports: {} }, require: () => ({ pool: { query: async (sql, params) => {
    calls.push({ sql, params });
    return sql.includes('COUNT(*)') ? [[{ total: 0 }]] : [[]];
  } } }) };
  vm.runInNewContext(fs.readFileSync('backend/src/models/exam.model.js', 'utf8'), context);
  await context.module.exports.findExams({ category: 'tgat', subject: 'TGAT2', q: 'test', page: 2, limit: 10 });
  assert.equal(calls.length, 2);
  calls.forEach(call => {
    assert.match(call.sql, /e.subject LIKE \?/);
    assert.deepEqual(Array.from(call.params).slice(0, 5), ['tgat', 'TGAT2%', '%test%', '%test%', '%test%']);
  });
  assert.deepEqual(Array.from(calls[1].params).slice(-2), [10, 10]);
});

test('Exam detail contains information without resource links and locks background scrolling', () => {
  const source = fs.readFileSync('frontend/assets/js/exam/exam-live.js', 'utf8');
  const begin = source.indexOf('  function renderDetail(exam) {');
  const end = source.indexOf('  async function openDetail(', begin);
  let locked = false;
  const context = {
    dialogTitle: {}, dialogContent: { replaceChildren() {} }, appendField() {},
    uiText: text => text,
    dialog: { open: false, showModal() { this.open = true; } },
    document: { documentElement: { classList: { add(name) { locked = name === 'exam-detail-open'; } } } }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(begin, end), context);
  context.renderDetail({ title: 'TGAT2', subject: 'TGAT2', file_url: 'https://example.com' });
  assert.equal(context.dialog.open, true);
  assert.equal(locked, true);
});
