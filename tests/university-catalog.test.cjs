const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', 'frontend');
const context = vm.createContext({ window: {} });
const scripts = ['university-faculties.js', 'portfolio-options.js', 'university-metadata.js', 'university-programs.js', 'university-data.js'];
scripts.forEach(file => vm.runInContext(fs.readFileSync(path.join(root, 'assets/js', file), 'utf8'), context, { filename: file }));
const data = context.window.UniGoUniversityData;
const portfolio = context.window.UniGoPortfolio;
const plain = value => JSON.parse(JSON.stringify(value));

test('Explorer ใช้มหาวิทยาลัยและคณะตรงกับตัวเลือกหน้าแชร์พอร์ต', () => {
  assert.equal(data.universities.length, 10);
  assert.equal(data.faculties.length, 260);
  assert.deepEqual(plain(data.universities.map(({ id, name }) => ({ id, name }))), plain(portfolio.options.universities.map(({ id, name }) => ({ id, name }))));
  for (const university of data.universities) {
    assert.deepEqual(plain(data.faculties.filter(f => f.universityId === university.id).map(f => f.name)), plain(portfolio.getFaculties(university.id).map(f => f.name)));
    assert.ok(data.programs.some(program => program.universityId === university.id), university.id);
  }
});

test('ทุกสาขามีคณะ มหาวิทยาลัย และแหล่งอ้างอิงที่สัมพันธ์กัน', () => {
  assert.ok(data.programs.length > 1000);
  for (const collection of [data.universities, data.faculties, data.subjectGroups, data.programs]) {
    assert.equal(new Set(collection.map(item => item.id)).size, collection.length, 'ID ต้องไม่ซ้ำ');
  }
  for (const program of data.programs) {
    const faculty = data.faculties.find(f => f.id === program.facultyId);
    const subject = data.subjectGroups.find(s => s.id === program.subjectGroupId);
    assert.equal(faculty.universityId, program.universityId);
    assert.equal(faculty.name, program.facultyName);
    assert.equal(subject.facultyGroupId, faculty.facultyGroupId);
    assert.equal(new URL(program.officialUrl).protocol, 'https:');
    assert.ok(!/\s/.test(program.officialUrl));
    assert.equal(program.checkedAt, '2026-12-06');
    assert.equal(program.admissions.length, 0, 'ไม่สร้างข้อมูลรับสมัครโดยเดา');
    assert.ok(!/^\d+\.|ปป[.\s]|25\d{2}|มคอ\.|TQF/.test(program.name), program.name);
  }
});

test('ตัวอย่างสาขาเฉพาะคณะไม่ถูกย้ายไปมหาวิทยาลัยหรือคณะอื่น', () => {
  assert.ok(data.programs.some(p => p.universityId === 'kmutt' && p.facultyName.includes('FIBO') && p.name.includes('หุ่นยนต์')));
  assert.ok(!data.faculties.some(f => f.universityId === 'kmutt' && f.name === 'แพทยศาสตร์'));
  assert.ok(data.programs.some(p => p.universityId === 'kmitl' && p.facultyName === 'แพทยศาสตร์' && p.name === 'แพทยศาสตร์ (นานาชาติ)'));
  assert.ok(data.programs.some(p => p.universityId === 'chiang-mai' && p.facultyName === 'มนุษยศาสตร์' && p.name === 'ภาษาไทย'));
});

test('HTML โหลด API-backed University Explorer หลัง shared API และ auth', () => {
  const html = fs.readFileSync(path.join(root, 'university.html'), 'utf8');
  const ordered = ['profile-store.js', 'api-client.js', 'auth-service.js', 'navigation.js', 'university-api.js', 'university-live.js'];
  for (let index = 1; index < ordered.length; index++) {
    assert.ok(html.indexOf('assets/js/' + ordered[index - 1]) < html.indexOf('assets/js/' + ordered[index]));
    assert.ok(html.includes('assets/js/' + ordered[index]));
  }
  assert.doesNotMatch(html, /university-data\.js|university-programs\.js|university-metadata\.js/);
});

test('หน้ารายละเอียดแสดงแถวคณะ สาขา และข้อมูลหลักสูตรตามลำดับ', () => {
  // ใช้ DOM ขนาดเล็กเพื่อเช็กข้อมูลที่เรนเดอร์ โดยไม่เปิดเบราว์เซอร์
  function element() {
    return { children: [], dataset: {}, setAttribute() {}, append(...items) { this.children.push(...items); } };
  }
  const content = element();
  context.document = {
    querySelectorAll: () => [],
    querySelector: selector => selector === '#university-view-content' ? content : element(),
    createElement: element,
  };
  context.URL = URL;
  let source = fs.readFileSync(path.join(root, 'assets/js/university.js'), 'utf8');
  source = source.replace('  initializeUniversityExplorer();', '  window.detailRenderers = { renderUniversityDetail, renderFacultyDetail, renderProgramDetail };');
  vm.runInContext(source, context);
  const renderers = context.window.detailRenderers;
  const faculty = data.faculties.find(f => f.universityId === 'chulalongkorn' && f.name === 'วิศวกรรมศาสตร์');
  const program = data.programs.find(p => p.facultyId === faculty.id);
  const descendants = node => [node, ...node.children.flatMap(descendants)];
  const view = { query: '', province: 'all' };
  renderers.renderUniversityDetail({ ...view, universityId: 'chulalongkorn' });
  assert.equal(descendants(content).filter(e => e.dataset.action === 'open-faculty').length, portfolio.getFaculties('chulalongkorn').length);
  assert.ok(!descendants(content).some(e => e.dataset.action === 'toggle-faculty'));
  content.children = [];
  renderers.renderFacultyDetail({ ...view, facultyId: faculty.id });
  assert.equal(descendants(content).filter(e => e.dataset.action === 'open-program').length, data.programs.filter(p => p.facultyId === faculty.id).length);
  content.children = [];
  renderers.renderProgramDetail({ ...view, programId: program.id });
  const elements = descendants(content);
  assert.ok(elements.some(e => e.className === 'university-detail-back'));
  assert.ok(elements.some(e => e.className === 'university-detail-updated'));
  assert.equal(elements.filter(e => e.className === 'university-detail-field').length, 6);
  assert.ok(elements.some(e => e.className === 'university-official-link' && e.href === new URL(program.officialUrl).href));
  assert.ok(!elements.some(e => e.textContent === 'ข้อมูลรับสมัคร'));
});
