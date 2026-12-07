const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..', 'frontend');

test('University Explorer loads shared API/auth before its live catalog adapter', () => {
  const html = fs.readFileSync(path.join(root, 'university.html'), 'utf8');
  const ordered = ['profile-store.js', 'api-client.js', 'auth-service.js', 'navigation.js', 'university-api.js', 'university-live.js'];
  for (let index = 1; index < ordered.length; index++) {
    assert.ok(html.indexOf('assets/js/' + ordered[index - 1]) < html.indexOf('assets/js/' + ordered[index]));
    assert.ok(html.includes('assets/js/' + ordered[index]));
  }
  assert.doesNotMatch(html, /university-data\.js|university-programs\.js|university-metadata\.js/);
});

test('Portfolio selectors map live university and faculty IDs as strings', async () => {
  const context = vm.createContext({
    window: { UniGoUniversityApi: { loadCatalog: async () => ({
      universities: [{ id: 6, name: 'มหาวิทยาลัยตัวอย่าง', logoUrl: '/logo.svg' }],
      faculties: [{ id: 19, universityId: 6, name: 'คณะตัวอย่าง' }],
    }) } },
    document: { dispatchEvent() {}, querySelector() { return {}; } },
    Event: function Event(name) { this.type = name; },
    Option: function Option(label, value) { this.label = label; this.value = value; },
  });
  const source = fs.readFileSync(path.join(root, 'assets/js/portfolio-options.js'), 'utf8');
  vm.runInContext(source, context);
  const catalog = await context.window.UniGoPortfolio.catalogReady;
  assert.deepEqual(JSON.parse(JSON.stringify(catalog.universities)), [
    { id: '6', name: 'มหาวิทยาลัยตัวอย่าง', logo: '/logo.svg', initials: 'มห' },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(catalog.faculties)), [
    { id: '19', universityId: '6', name: 'คณะตัวอย่าง' },
  ]);
});

test('Portfolio faculty selection filters by university, clears on change, and can restore an edit value', async () => {
  const context = vm.createContext({
    window: { UniGoUniversityApi: { loadCatalog: async () => ({
      universities: [{ id: '7', name: 'มหาวิทยาลัยตัวอย่าง' }, { id: '8', name: 'อีกมหาวิทยาลัย' }],
      faculties: [{ id: '19', universityId: '7', name: 'คณะหนึ่ง' }, { id: '20', universityId: '8', name: 'คณะสอง' }],
    }) } },
    document: { dispatchEvent() {}, querySelector() { return {}; } },
    Event: function Event(name) { this.type = name; },
    Option: function Option(label, value) { this.label = label; this.value = value; },
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/portfolio-options.js'), 'utf8'), context);
  await context.window.UniGoPortfolio.catalogReady;
  const select = {
    options: [], _value: '', disabled: false,
    replaceChildren(...options) { this.options = options; this._value = options[0]?.value || ''; },
    add(option) { this.options.push(option); },
    dispatchEvent() {},
    set value(value) { this._value = String(value); },
    get value() { return this._value; },
  };
  context.window.UniGoPortfolio.updateFacultySelect(select, '7', true);
  assert.deepEqual(select.options.map(option => option.value), ['', '19']);
  assert.equal(select.value, '');
  context.window.UniGoPortfolio.updateFacultySelect(select, '7', true, '19');
  assert.equal(select.value, '19');
  context.window.UniGoPortfolio.updateFacultySelect(select, '8', true);
  assert.deepEqual(select.options.map(option => option.value), ['', '20']);
  assert.equal(select.value, '');
  context.window.UniGoPortfolio.updateFacultySelect(select, '', true);
  assert.deepEqual(select.options.map(option => option.value), ['']);
  assert.equal(select.disabled, true);
  assert.equal(select.value, '');
});

test('Portfolio dropdown refresh event fires after live options are populated', () => {
  const events = [];
  const select = {
    replaceChildren(...children) { this.options = children; },
    add(option) { this.options.push(option); },
    dispatchEvent(event) { events.push(event.type); },
  };
  const context = vm.createContext({
    window: { UniGoUniversityApi: { loadCatalog: async () => ({ universities: [], faculties: [] }) } },
    document: { dispatchEvent() {}, querySelector() { return null; } },
    Event: function Event(name) { this.type = name; },
    Option: function Option(label, value) { this.label = label; this.value = value; },
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/portfolio-options.js'), 'utf8'), context);
  context.window.UniGoPortfolio.fillSelect(select, [{ id: '15', name: 'มหาวิทยาลัยจริง' }], 'ไม่ระบุ');
  assert.deepEqual(events, ['portfolio:options-updated']);
  assert.equal(select.options[1].value, '15');
});

test('Portfolio catalog consumes the real university/faculty response shape without fetching programs', async () => {
  const calls = [];
  const context = vm.createContext({
    window: { UniGoApi: { request: async path => {
      calls.push(path);
      if (path === '/api/v1/universities?page=1&limit=50') return { success: true, data: {
        items: [{ id: 7, name_th: 'มหาวิทยาลัยตัวอย่าง', name_en: 'Example University', logo_url: '/logos/7.svg', province: 'กรุงเทพฯ' }],
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1 }
      } };
      if (path === '/api/v1/universities/7/programs?includePrograms=false') return { success: true, data: {
        university: { id: 7, name_th: 'มหาวิทยาลัยตัวอย่าง' },
        faculties: [{ id: 19, university_id: 7, name_th: 'คณะตัวอย่าง', programs: [] }]
      } };
      throw new Error('Unexpected API path');
    } } },
    URLSearchParams,
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/university-api.js'), 'utf8'), context);
  const catalog = await context.window.UniGoUniversityApi.loadCatalog();
  assert.deepEqual(calls, ['/api/v1/universities?page=1&limit=50', '/api/v1/universities/7/programs?includePrograms=false']);
  assert.equal(catalog.universities[0].id, '7');
  assert.equal(catalog.faculties[0].id, '19');
  assert.equal(catalog.faculties[0].universityId, '7');
});

test('Live University page and Portfolio selector do not use the legacy hardcoded catalog', () => {
  const optionsSource = fs.readFileSync(path.join(root, 'assets/js/portfolio-options.js'), 'utf8');
  assert.match(optionsSource, /UniGoUniversityApi\.loadCatalog\(\)/);
  assert.match(optionsSource, /catalog\.universities\.map/);
  assert.match(optionsSource, /catalog\.faculties\.map/);
  assert.doesNotMatch(optionsSource, /UniGoUniversityData/);
});

test('Shared pages without portfolio UI skip portfolio catalog loading', async () => {
  let loads = 0;
  const context = vm.createContext({
    window: { UniGoUniversityApi: { loadCatalog: async () => { loads += 1; return { universities: [], faculties: [] }; } } },
    document: { dispatchEvent() {}, querySelector() { return null; } },
    Event: function Event(name) { this.type = name; },
    Promise,
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/portfolio-options.js'), 'utf8'), context);
  await context.window.UniGoPortfolio.catalogReady;
  assert.equal(loads, 0);
});

test('Every global-search page loads all six category adapters before search bootstrap', () => {
  const pages = ['Portfolio.html', 'profile.html', 'Social Community.html', 'Search.html', 'Exam Library.html', 'Live Chat.html', 'university.html'];
  const dependencies = ['social-api.js', 'university-api.js', 'portfolio-storage.js', 'exam-service.js'];
  pages.forEach((page) => {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const searchAt = html.indexOf('assets/js/global-search-data.js');
    assert.notEqual(searchAt, -1, `${page} has the shared search adapter`);
    dependencies.forEach((dependency) => {
      const dependencyAt = html.indexOf('assets/js/' + dependency);
      assert.ok(dependencyAt >= 0 && dependencyAt < searchAt, `${page} loads ${dependency} before search`);
    });
  });
});
