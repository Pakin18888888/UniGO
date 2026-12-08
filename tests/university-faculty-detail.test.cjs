const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('frontend/assets/js/university/university-live.js', 'utf8');
const start = source.indexOf('  async function renderFacultyDetail(id) {');
const end = source.indexOf('  async function renderProgramDetail(id) {', start);

test('Faculty detail loads full programs and admissions instead of the abbreviated catalog', async () => {
  const calls = [];
  const renderedPrograms = [];
  const node = () => ({ append() {}, replaceChildren() {}, classList: { add() {} }, querySelector() { return node(); } });
  const program = { id: '30', name: 'วิศวกรรมคอมพิวเตอร์', admissions: [{ quotaSeats: 40, tcasRound: 1 }] };
  const context = {
    state: { request: 0 }, content: node(), pager: {},
    loadCatalog: async () => ({ faculties: [{ id: '20', programs: [], university: { id: '10', name: 'มหาวิทยาลัย', websiteUrl: '' } }] }),
    api: { programs: async (...args) => {
      calls.push(args);
      return { faculties: [{ id: '20', name: 'วิศวกรรมศาสตร์', programs: [program] }] };
    } },
    uiText: value => value,
    uiFormat: (parts, ...values) => parts.reduce((text, part, index) => text + (index ? values[index - 1] : '') + part, ''),
    empty: node, detailHeader: node, el: node, field() {}, addExternalLink() {}, setStatus() {},
    reportApiFailure: error => { throw error; },
    programDetails: value => { renderedPrograms.push(value); return node(); }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end), context);
  await context.renderFacultyDetail('20');
  assert.equal(calls[0][0], '10');
  assert.equal(calls[0][1].facultyId, '20');
  assert.equal(renderedPrograms[0].name, 'วิศวกรรมคอมพิวเตอร์');
  assert.equal(renderedPrograms[0].admissions[0].quotaSeats, 40);
});
