const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const pause = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

class PageElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null; this.dataset = {};
    this.attributes = new Map(); this.listeners = new Map(); this._className = ''; this._text = '';
    this.hidden = false; this.disabled = false; this.value = ''; this.open = false; this.tabIndex = 0;
    this.classList = {
      add: (...names) => { const values = new Set(this._className.split(/\s+/).filter(Boolean)); names.forEach((v) => values.add(v)); this._className = [...values].join(' '); },
      remove: (...names) => { const values = new Set(this._className.split(/\s+/).filter(Boolean)); names.forEach((v) => values.delete(v)); this._className = [...values].join(' '); },
      contains: (name) => this._className.split(/\s+/).includes(name),
      toggle: (name, force) => { const has = this.classList.contains(name); const add = force === undefined ? !has : Boolean(force); if (add) this.classList.add(name); else this.classList.remove(name); return add; },
    };
  }
  set className(value) { this._className = String(value || ''); }
  get className() { return this._className; }
  set textContent(value) { this._text = String(value ?? ''); this.children.forEach((child) => { child.parentNode = null; }); this.children = []; }
  get textContent() { return this._text + this.children.map((child) => child.textContent || '').join(''); }
  get childNodes() { return this.children; }
  append(...nodes) { for (const node of nodes) { const item = typeof node === 'string' ? new TextNode(node) : node; if (!item) continue; item.parentNode = this; this.children.push(item); } }
  appendChild(node) { this.append(node); return node; }
  replaceChildren(...nodes) { this.children.forEach((child) => { child.parentNode = null; }); this.children = []; this._text = ''; this.append(...nodes); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  hasAttribute(name) { return this.attributes.has(name); }
  addEventListener(name, handler) { const list = this.listeners.get(name) || []; list.push(handler); this.listeners.set(name, list); }
  dispatch(name, props = {}) { const event = { type: name, target: this, currentTarget: this, preventDefault() {}, ...props }; (this.listeners.get(name) || []).forEach((handler) => handler(event)); return event; }
  click() { return this.dispatch('click'); }
  focus() { this.ownerDocument && (this.ownerDocument.activeElement = this); }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((item) => item !== this); this.parentNode = null; }
  after(node) { this.afterNode = node; node.parentNode = this.parentNode; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  matches(selector) {
    if (selector === '[data-action]') return Boolean(this.dataset.action);
    if (selector === '[data-exam-tab]') return Boolean(this.dataset.examTab);
    if (selector === '[data-chat-id]') return Boolean(this.dataset.chatId);
    if (selector === '[data-chat-create-mode]') return Boolean(this.dataset.chatCreateMode);
    if (selector === 'button') return this.tagName === 'BUTTON';
    if (selector === '[role="dialog"]') return this.getAttribute('role') === 'dialog';
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return this.getAttribute('id') === selector.slice(1);
    return this.tagName === selector.toUpperCase();
  }
  closest(selector) { for (let node = this; node; node = node.parentNode) if (node.matches(selector)) return node; return null; }
  querySelectorAll(selector) { const found = []; const visit = (node) => node.children.forEach((child) => { if (child.matches(selector)) found.push(child); visit(child); }); visit(this); return found; }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

class TextNode extends PageElement { constructor(text) { super('#text'); this._text = String(text); } }
class PageCustomEvent { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } }

function makePageHarness(selectors, collections = {}, initialPath = '/frontend/') {
  const elements = new Map(Object.entries(selectors).map(([key, node]) => [key, node]));
  const listeners = new Map();
  let entries = [{ url: new URL(initialPath, 'http://localhost').href, state: null }]; let index = 0;
  const document = {
    body: new PageElement('body'), visibilityState: 'visible', activeElement: null,
    querySelector: (selector) => elements.get(selector) || null,
    querySelectorAll: (selector) => collections[selector] || [],
    createElement: (tag) => { const node = new PageElement(tag); node.ownerDocument = document; return node; },
    createTextNode: (text) => new TextNode(text),
    addEventListener(name, handler) { const list = listeners.get(name) || []; list.push(handler); listeners.set(name, list); },
    dispatchEvent(event) { (listeners.get(event.type) || []).forEach((handler) => handler(event)); return true; },
    contains: () => true,
  };
  const emitWindow = (event) => (listeners.get(`window:${event.type}`) || []).forEach((handler) => handler(event));
  const window = {
    URL, URLSearchParams, CustomEvent: PageCustomEvent, UniGoApi: null,
    setTimeout, clearTimeout,
    addEventListener(name, handler) { const list = listeners.get(`window:${name}`) || []; list.push(handler); listeners.set(`window:${name}`, list); },
    dispatchEvent(event) { (listeners.get(`window:${event.type}`) || []).forEach((handler) => handler(event)); return true; },
    history: {
      get state() { return entries[index].state; },
      pushState(state, _title, url) { entries = entries.slice(0, index + 1); entries.push({ url: new URL(url, entries[index].url).href, state }); index += 1; },
      replaceState(state, _title, url) { entries[index] = { url: new URL(url, entries[index].url).href, state }; },
      back() { if (index > 0) { index -= 1; emitWindow({ type: 'popstate' }); } },
      forward() { if (index < entries.length - 1) { index += 1; emitWindow({ type: 'popstate' }); } },
    },
  };
  Object.defineProperty(window, 'location', { get: () => ({ href: entries[index].url, origin: new URL(entries[index].url).origin }) });
  const context = { window, document, URL, URLSearchParams, CustomEvent: PageCustomEvent, Intl, BigInt, Map, Set, Promise, String, Number, TypeError, Error, Object, Array, RegExp, Date, Math, JSON };
  const run = (file) => vm.runInNewContext(source(file), context, { filename: file });
  return { window, document, elements, run, get url() { return entries[index].url; } };
}

function parseActualPageElements(html) {
  const root = new PageElement('document');
  const stack = [root];
  const all = [];
  const ids = new Map();
  const duplicates = [];
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const tags = /<\/?([a-z][a-z\d:-]*)\b([^>]*)>/gi;
  const attributes = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of html.matchAll(tags)) {
    const closing = match[0].startsWith('</');
    const tag = match[1].toLowerCase();
    if (closing) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tagName.toLowerCase() === tag) { stack.length = index; break; }
      }
      continue;
    }
    const node = new PageElement(tag);
    for (const attrMatch of match[2].matchAll(attributes)) {
      const name = attrMatch[1].toLowerCase();
      const value = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      node.setAttribute(name, value);
      if (name === 'class') node.className = value;
      if (name === 'hidden') node.hidden = true;
      if (name === 'disabled') node.disabled = true;
      if (name === 'value') node.value = value;
      if (name.startsWith('data-')) {
        const key = name.slice(5).replace(/-([a-z])/g, (_whole, letter) => letter.toUpperCase());
        node.dataset[key] = value;
      }
      if (name === 'id') {
        if (ids.has(value)) duplicates.push(value);
        else ids.set(value, node);
      }
    }
    stack[stack.length - 1].append(node);
    all.push(node);
    if (!voidTags.has(tag) && !/\/\s*$/.test(match[2])) stack.push(node);
  }
  return { all, ids, duplicates, body: ids.get('body') || new PageElement('body') };
}

function makeActualLiveChatPage({ omittedIds = [] } = {}) {
  const html = source('frontend/Live Chat.html');
  const parsed = parseActualPageElements(html);
  const selectors = Object.fromEntries([...parsed.ids]
    .filter(([id]) => !omittedIds.includes(id))
    .map(([id, node]) => [`#${id}`, node]));
  const page = makePageHarness(selectors, {
    '[data-chat-filter]': parsed.all.filter((node) => node.dataset.chatFilter !== undefined),
    '[data-chat-create-mode]': parsed.all.filter((node) => node.dataset.chatCreateMode !== undefined),
  }, '/frontend/Live%20Chat.html');
  page.document.body = parsed.body;
  for (const node of parsed.all) node.ownerDocument = page.document;
  return { ...page, html, parsed };
}

function bootActualLiveChatPage(page) {
  const apiCalls = [];
  const sockets = [];
  page.window.UniGoApi = { request: async (route, options = {}) => {
    apiCalls.push({ route, options });
    if (route === '/api/v1/chat/rooms' && options.method === 'POST') {
      return { success: true, data: { room: { id: '40', room_type: 'direct', participants: [
        { user_id: '1', username: 'Pakin18', display_name: 'Pakin', avatar_url: null },
        { user_id: '2', username: 'UniGOUserTest02', display_name: null, avatar_url: null },
      ] } } };
    }
    if (route === '/api/v1/chat/rooms') return { success: true, data: { rooms: [] } };
    if (route.startsWith('/api/v1/users/search?')) {
      return { success: true, data: { users: [
        { id: '1', username: 'Pakin18', displayName: 'Pakin', avatarUrl: null },
        { id: '2', username: 'UniGOUserTest02', displayName: null, avatarUrl: null },
      ], nextCursor: null, hasMore: false } };
    }
    if (route.startsWith('/api/v1/chat/rooms/40/messages?')) {
      return { success: true, data: { roomId: '40', messages: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } } };
    }
    throw new Error(`Unexpected Live Chat request ${route}`);
  } };
  page.window.UniGoAuth = { getCurrentAccount: async () => ({ user: { id: '1', username: 'Pakin18', role: 'user' } }) };
  page.window.UniGoProfileStore = {
    getVerifiedCurrentProfile: () => ({ userId: '1', displayName: 'Pakin', avatarUrl: null }),
    getVerifiedCurrentUserId: () => '1',
    isCurrentAccountVerified: (id) => String(id) === '1',
  };
  page.window.matchMedia = () => ({ matches: false });
  page.window.io = () => {
    const listeners = new Map();
    const socket = {
      connected: false,
      emitted: [],
      on(name, listener) { const current = listeners.get(name) || []; current.push(listener); listeners.set(name, current); return this; },
      removeAllListeners() { listeners.clear(); },
      timeout() { return this; },
      emit(name, payload, acknowledge) {
        this.emitted.push({ name, payload });
        if (name === 'chat:join') queueMicrotask(() => acknowledge(null, { success: true, data: { roomId: String(payload.roomId) } }));
        return this;
      },
      connect() { this.connected = true; queueMicrotask(() => (listeners.get('connect') || []).forEach((listener) => listener())); return this; },
      disconnect() { this.connected = false; (listeners.get('disconnect') || []).forEach((listener) => listener('io client disconnect')); return this; },
    };
    sockets.push(socket);
    return socket;
  };

  const orderedScripts = [...page.html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)].map((match) => match[1]);
  const chatScripts = ['assets/js/social-api.js', 'assets/js/chat/chat-service.js', 'assets/js/chat/chat-backend-api.js', 'assets/js/chat/chat-messages.js', 'assets/js/chat/chat-list.js', 'assets/js/chat/chat-add.js'];
  const positions = chatScripts.map((script) => orderedScripts.indexOf(script));
  assert.ok(positions.every((index) => index >= 0), 'each Chat script is referenced by Live Chat.html');
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'Chat scripts execute in dependency order');
  for (const script of chatScripts) page.run(`frontend/${script}`);
  return { apiCalls, sockets };
}

const universityRow = { id: 6, name_th: 'จุฬาลงกรณ์มหาวิทยาลัย', name_en: 'Chulalongkorn University', short_name: 'จุฬาฯ / CU', type: 'public', province: 'กรุงเทพมหานคร', website_url: 'https://www.chula.ac.th/', faculty_count: 1, program_count: 1 };
const universityPrograms = { university: universityRow, faculties: [{ id: 60, university_id: 6, name_th: 'คณะวิทยาศาสตร์', programs: [{ id: 600, faculty_id: 60, name_th: 'วิทยาการคอมพิวเตอร์', name_en: 'Computer Science', degree_level: 'bachelor', study_type: 'regular', tuition_fee: '45000.00', duration_years: 4, admissions: [{ id: 1, academic_year: 2570, tcas_round: 3, quota_seats: 20, min_gpax: '3.00', required_exams: 'TGAT', criteria_summary: 'เกณฑ์ตามประกาศ', application_url: 'https://example.org/apply' }] }] }] };

function makeUniversityPage(pathname, deferDetail = false) {
  const tabValues = ['universities', 'faculties', 'subjects'].map((value) => { const node = new PageElement('button'); node.dataset.universityTab = value; return node; });
  const content = new PageElement('div');
  const selectors = {
    '#university-search': new PageElement('input'), '#university-results-status': new PageElement('p'),
    '#university-panel': new PageElement('section'), '#university-view-content': content,
    '.university-explorer': new PageElement('section'), '.university-search-card': new PageElement('div'),
  };
  const page = makePageHarness(selectors, { '[data-university-tab]': tabValues }, pathname);
  const calls = []; let completeDetail = null;
  page.window.UniGoApi = { request: async (route) => {
    calls.push(route);
    if (route.startsWith('/api/v1/universities?')) return { success: true, data: { items: [universityRow], pagination: { page: 1, total: 1, totalPages: 1 } } };
    if (route === '/api/v1/universities/6') {
      if (deferDetail) return new Promise((resolve) => { completeDetail = () => resolve({ success: true, data: universityRow }); });
      return { success: true, data: universityRow };
    }
    if (route === '/api/v1/universities/6/programs') return { success: true, data: universityPrograms };
    const error = new Error('not found'); error.status = 404; throw error;
  } };
  page.run('frontend/assets/js/university-api.js'); page.run('frontend/assets/js/university/university-live.js');
  return { ...page, calls, content, completeDetail: () => completeDetail?.(), get url() { return page.url; } };
}

test('University page bootstrap restores detail URL and renders mapped logo, programs, admissions and history', async () => {
  const direct = makeUniversityPage('/frontend/university.html?id=6&q=วิทย์&page=2');
  await pause();
  assert.ok(direct.calls.includes('/api/v1/universities/6'));
  assert.ok(direct.calls.includes('/api/v1/universities/6/programs'));
  assert.match(direct.url, /id=6/);
  const text = direct.content.textContent;
  assert.match(text, /จุฬาลงกรณ์มหาวิทยาลัย/);
  assert.match(text, /วิทยาการคอมพิวเตอร์/);
  assert.match(text, /ปริญญาตรี/);
  assert.match(text, /ภาคปกติ/);
  assert.match(text, /45,000 บาท/);
  assert.match(text, /รอบ 3 Admission/);
  assert.doesNotMatch(text, /bachelor|regular/);
  assert.ok(direct.content.querySelectorAll('img').some((image) => image.src.includes('chulalongkorn.webp')));

  const list = makeUniversityPage('/frontend/university.html?q=จุฬา');
  await pause();
  const universityCard = list.content.querySelectorAll('[data-action]').find((node) => node.dataset.action === 'university');
  assert.ok(universityCard);
  list.content.dispatch('click', { target: universityCard });
  await pause();
  assert.match(list.url, /id=6/);
  list.window.history.back(); await pause();
  assert.doesNotMatch(list.url, /[?&]id=/);
  assert.match(list.url, /q=%E0%B8%88%E0%B8%B8%E0%B8%AC%E0%B8%B2/);
  list.window.history.forward(); await pause();
  assert.match(list.content.textContent, /วิทยาการคอมพิวเตอร์/);

  const race = makeUniversityPage('/frontend/university.html', true);
  await pause();
  const raceCard = race.content.querySelectorAll('[data-action]').find((node) => node.dataset.action === 'university');
  race.content.dispatch('click', { target: raceCard });
  await pause();
  race.window.history.back(); await pause();
  race.completeDetail(); await pause();
  assert.doesNotMatch(race.content.textContent, /วิทยาการคอมพิวเตอร์/);
  assert.ok(race.content.querySelectorAll('[data-action]').some((node) => node.dataset.action === 'university'));
});

test('University page shows controlled states for invalid and nonexistent database IDs', async () => {
  const invalid = makeUniversityPage('/frontend/university.html?id=not-a-number');
  await pause();
  assert.match(invalid.elements.get('#university-view-content').textContent, /รหัสมหาวิทยาลัยไม่ถูกต้อง/);
  assert.equal(invalid.calls.length, 0);
  const missing = makeUniversityPage('/frontend/university.html?id=999');
  await pause();
  assert.match(missing.elements.get('#university-view-content').textContent, /ไม่พบมหาวิทยาลัยนี้ในระบบ/);
});

test('University admission detail cards override the generic oversized detail-card minimum height', () => {
  assert.match(source('frontend/assets/js/university/university-live.js'), /university-detail-summary university-admission-summary/);
  const css = source('frontend/assets/css/api-integration.css');
  assert.match(css, /\.university-body \.university-explorer\.is-detail \.university-detail-summary\.university-admission-summary\s*\{[^}]*min-height:\s*0/s);
});

const seededExams = [
  [1, 1, 'tgat', 'TGAT', 'TGAT1 91 การสื่อสารภาษาอังกฤษ (MyTCAS Blueprint)', 'ภาษาอังกฤษ', 'https://www.mytcas.com/blueprint/tgat1-91/'],
  [2, 1, 'tgat', 'TGAT', 'TGAT2 92 การคิดอย่างมีเหตุผล (MyTCAS Blueprint)', 'การคิดอย่างมีเหตุผล', 'https://www.mytcas.com/blueprint/tgat2-92/'],
  [3, 1, 'tgat', 'TGAT', 'TGAT3 93 สมรรถนะการทำงาน (MyTCAS Blueprint)', 'สมรรถนะการทำงาน', 'https://www.mytcas.com/blueprint/tgat3-93/'],
  [4, 2, 'tpat', 'TPAT', 'TPAT1 วิชาเฉพาะ กสพท (ความถนัดแพทย์)', 'เชาวน์ปัญญา-จริยธรรม-เชื่อมโยง', 'https://www.mytcas.com/blueprint/'],
  [5, 2, 'tpat', 'TPAT', 'TPAT3 30 ความถนัดด้านวิทยาศาสตร์ เทคโนโลยี และวิศวกรรมศาสตร์ (MyTCAS Blueprint)', 'ความถนัดวิศวกรรม', 'https://www.mytcas.com/blueprint/tpat3-30/'],
  [6, 2, 'tpat', 'TPAT', 'TPAT4 40 ความถนัดทางสถาปัตยกรรม (MyTCAS Blueprint)', 'ความถนัดสถาปัตยกรรม', 'https://www.mytcas.com/blueprint/tpat4-40/'],
  [7, 3, 'a-level', 'A-Level', 'A-Level 61 คณิตศาสตร์ประยุกต์ 1 (Math 1) (MyTCAS Blueprint)', 'คณิตศาสตร์ประยุกต์ 1', 'https://www.mytcas.com/blueprint/a-level-61-math1/'],
  [8, 3, 'a-level', 'A-Level', 'A-Level 62 คณิตศาสตร์ประยุกต์ 2 (Math 2) (MyTCAS Blueprint)', 'คณิตศาสตร์ประยุกต์ 2', 'https://www.mytcas.com/blueprint/a-level-62-math2/'],
  [9, 3, 'a-level', 'A-Level', 'A-Level 64 ฟิสิกส์ (MyTCAS Blueprint)', 'ฟิสิกส์', 'https://www.mytcas.com/blueprint/a-level-64-phy/'],
  [10, 3, 'a-level', 'A-Level', 'A-Level 65 เคมี (MyTCAS Blueprint)', 'เคมี', 'https://www.mytcas.com/blueprint/a-level-65-chem/'],
  [11, 3, 'a-level', 'A-Level', 'A-Level 66 ชีววิทยา (MyTCAS Blueprint)', 'ชีววิทยา', 'https://www.mytcas.com/blueprint/a-level-66-bio/'],
  [12, 3, 'a-level', 'A-Level', 'A-Level 82 ภาษาอังกฤษ (MyTCAS Blueprint)', 'ภาษาอังกฤษ', 'https://www.mytcas.com/blueprint/a-level-82-eng/'],
  [13, 3, 'a-level', 'A-Level', 'A-Level 81 ภาษาไทย (MyTCAS Blueprint)', 'ภาษาไทย', 'https://www.mytcas.com/blueprint/a-level-81-thai/'],
  [14, 4, 'ielts', 'IELTS', 'IELTS Academic Official Sample Test Questions', 'ภาษาอังกฤษ (IELTS)', 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test'],
  [15, 5, 'sat', 'SAT', 'Digital SAT Official Practice Tests (College Board)', 'Reading, Writing & Math', 'https://satsuite.collegeboard.org/practice/practice-tests/paper'],
].map(([id, category_id, category_slug, category_name, title, subject, file_url]) => ({
  id, category_id, category_slug, category_name, title, subject, exam_year: id >= 14 ? 2568 : 2567,
  summary: id === 1
    ? 'โครงสร้างและตัวอย่างข้อสอบจริงจาก ทปอ. เน้น Speaking Skill และ Reading Comprehension รูปแบบบทสนทนาและบทความสั้น'
    : 'ข้อมูลจาก database/seeds/exams.sql',
  file_url,
  answer_key_url: id === 1 ? 'https://www.mytcas.com/blueprint/' : file_url,
  ...(id === 1 ? { difficulty: 'medium', duration_minutes: 60, total_questions: 60 } : {}),
}));
const categories = [{ id: 1, slug: 'tgat', name: 'TGAT' }, { id: 2, slug: 'tpat', name: 'TPAT' }, { id: 3, slug: 'a-level', name: 'A-Level' }, { id: 4, slug: 'ielts', name: 'IELTS' }, { id: 5, slug: 'sat', name: 'SAT' }];

function makeExamPage(pathname = '/frontend/Exam%20Library.html?category=tgat', deferFirst = false) {
  const tabList = new PageElement('div');
  const ids = ['#exam-panel', '#exam-list-title', '#exam-records', '#exam-empty', '#exam-search', '#exam-pagination', '#exam-previous', '#exam-next', '#exam-page-status', '#exam-detail-dialog', '#exam-detail-title', '#exam-detail-content', '#exam-detail-close', '#exam-search-form'];
  const selectors = Object.fromEntries(ids.map((selector) => [selector, new PageElement(selector.includes('dialog') ? 'dialog' : 'div')]));
  selectors['.exam-tabs'] = tabList;
  const page = makePageHarness(selectors, {}, pathname);
  const calls = []; let completeFirst = null;
  page.window.UniGoApi = { request: async (route) => {
    calls.push(route);
    const url = new URL(route, 'http://localhost');
    if (url.pathname === '/api/v1/exams') {
      const response = () => {
      const category = url.searchParams.get('category') || '';
      let items = category ? seededExams.filter((item) => item.category_slug === category) : [...seededExams];
      const q = url.searchParams.get('q') || '';
      if (q) items = items.filter((item) => `${item.title} ${item.subject}`.toLowerCase().includes(q.toLowerCase()));
      const pageNumber = Number(url.searchParams.get('page') || 1);
      const limit = Number(url.searchParams.get('limit') || 10);
      const total = items.length;
      items = items.slice((pageNumber - 1) * limit, pageNumber * limit);
      return { success: true, data: { categories, items, pagination: { page: pageNumber, limit, total, totalPages: Math.ceil(total / limit) || 1 } } };
      };
      if (deferFirst && calls.length === 1) return new Promise((resolve) => { completeFirst = () => resolve(response()); });
      return response();
    }
    const detailMatch = url.pathname.match(/^\/api\/v1\/exams\/(\d+)$/);
    if (detailMatch) {
      const exam = seededExams.find((item) => String(item.id) === detailMatch[1]);
      if (exam) return { success: true, data: exam };
    }
    const error = new Error('not found'); error.status = 404; throw error;
  } };
  page.run('frontend/assets/js/exam-service.js'); page.run('frontend/assets/js/exam/exam-live.js');
  return { ...page, calls, tabList, completeFirst: () => completeFirst?.(), get url() { return page.url; } };
}

test('Exam page bootstrap renders seeded API rows and keeps category count, search, detail and resource links consistent', async () => {
  const page = makeExamPage();
  await pause(); await pause();
  const records = page.elements.get('#exam-records');
  const title = page.elements.get('#exam-list-title');
  const empty = page.elements.get('#exam-empty');
  assert.equal(records.children.length, 3);
  assert.match(title.textContent, /แสดง 3 จาก 3 รายการ/);
  assert.equal(empty.hidden, true);
  assert.equal(page.elements.get('#exam-pagination').hidden, true, 'three seeded TGAT rows do not need extra pages');
  assert.match(records.textContent, /TGAT1 91/);
  assert.equal(records.children[0].dataset.examId, '1');
  assert.ok(records.children[0].querySelector('.exam-record-copy').getAttribute('role') === 'button');
  assert.match(records.textContent, /ดูรายละเอียดข้อสอบ/);

  for (const slug of ['tpat', 'a-level', 'ielts', 'sat']) {
    const tab = page.tabList.querySelectorAll('[data-exam-tab]').find((node) => node.dataset.examTab === slug);
    page.tabList.dispatch('click', { target: tab }); await pause();
    const expected = seededExams.filter((item) => item.category_slug === slug).length;
    assert.ok(expected > 0, `${slug} has verified seed rows`);
    assert.equal(records.children.length, expected);
    assert.match(title.textContent, new RegExp(`แสดง ${expected} จาก ${expected} รายการ`));
    assert.equal(empty.hidden, true);
    assert.equal(new URL(page.url).searchParams.get('category'), slug);
  }

  const tgat = page.tabList.querySelectorAll('[data-exam-tab]').find((node) => node.dataset.examTab === 'tgat');
  page.tabList.dispatch('click', { target: tgat }); await pause();
  const search = page.elements.get('#exam-search'); search.value = 'TGAT1'; search.dispatch('input'); await pause(250);
  assert.match(page.url, /q=TGAT1/);
  assert.equal(records.children.length, 1);
  const detail = records.querySelectorAll('button').find((node) => node.classList.contains('exam-record-link'));
  detail.click(); await pause();
  assert.match(page.url, /id=1/);
  assert.equal(page.elements.get('#exam-detail-dialog').open, true);
  const resourceLinks = page.elements.get('#exam-detail-content').querySelectorAll('a');
  assert.ok(resourceLinks.some((link) => link.href === 'https://www.mytcas.com/blueprint/tgat1-91/'));
  assert.ok(resourceLinks.some((link) => link.textContent === 'เปิดเฉลย ↗'));
  page.window.history.back(); await pause();
  assert.equal(page.elements.get('#exam-detail-dialog').open, false);
  assert.equal(new URL(page.url).searchParams.get('category'), 'tgat');
  assert.equal(new URL(page.url).searchParams.get('q'), 'TGAT1');
  page.window.history.forward(); await pause();
  assert.equal(page.elements.get('#exam-detail-dialog').open, true);
  assert.match(source('frontend/Exam Library.html'), /กำหนดการนับถอยหลังเป็นข้อมูลที่ตั้งค่าไว้ในหน้าเว็บ/);
});

test('Exam page renders the actual all-category snake_case response and restores pagination and detail URLs', async () => {
  const page = makeExamPage('/frontend/Exam%20Library.html');
  await pause(); await pause();
  const records = page.elements.get('#exam-records');
  const title = page.elements.get('#exam-list-title');
  const pager = page.elements.get('#exam-pagination');
  assert.equal(records.children.length, 10);
  assert.match(title.textContent, /ข้อสอบทั้งหมด · แสดง 10 จาก 15 รายการ/);
  assert.equal(pager.hidden, false);
  assert.equal(page.elements.get('#exam-page-status').textContent, 'หน้า 1 / 2');
  assert.ok(records.textContent.includes(seededExams[0].title));
  assert.equal(new URL(page.calls[0], 'http://localhost').searchParams.get('category'), null);
  assert.match(records.textContent, /ดูรายละเอียดข้อสอบ/);

  page.elements.get('#exam-next').click(); await pause();
  assert.equal(records.children.length, 5);
  assert.equal(page.elements.get('#exam-page-status').textContent, 'หน้า 2 / 2');
  assert.equal(new URL(page.url).searchParams.get('page'), '2');
  const refreshed = makeExamPage('/frontend/Exam%20Library.html?page=2');
  await pause(); await pause();
  assert.equal(refreshed.elements.get('#exam-records').children.length, 5);
  assert.equal(refreshed.elements.get('#exam-page-status').textContent, 'หน้า 2 / 2');

  page.elements.get('#exam-previous').click(); await pause();
  const cardCopy = records.children[0].querySelector('.exam-record-copy');
  cardCopy.click(); await pause();
  assert.equal(new URL(page.url).searchParams.get('id'), '1');
  assert.equal(page.elements.get('#exam-detail-dialog').open, true);
  assert.match(page.elements.get('#exam-detail-title').textContent, /TGAT1 91/);
  const detailContent = page.elements.get('#exam-detail-content');
  assert.match(detailContent.textContent, /medium/);
  assert.match(detailContent.textContent, /ระยะเวลา \(นาที\): 60/);
  assert.match(detailContent.textContent, /60/);
  assert.match(detailContent.textContent, /Reading Comprehension/);
  assert.ok(detailContent.querySelectorAll('a').some((link) => link.href === 'https://www.mytcas.com/blueprint/'));
  page.window.history.back(); await pause();
  assert.equal(page.elements.get('#exam-detail-dialog').open, false);
  page.window.history.forward(); await pause();
  assert.equal(page.elements.get('#exam-detail-dialog').open, true);

  const directDetail = makeExamPage('/frontend/Exam%20Library.html?category=tgat&q=TGAT1&id=1');
  await pause(); await pause();
  assert.equal(directDetail.elements.get('#exam-detail-dialog').open, true);
  assert.match(directDetail.url, /category=tgat/);
  assert.match(directDetail.url, /q=TGAT1/);
  assert.match(directDetail.url, /id=1/);
});

test('Exam search response wins when an older list request completes later', async () => {
  const page = makeExamPage('/frontend/Exam%20Library.html?category=tgat', true);
  const search = page.elements.get('#exam-search'); search.value = 'TGAT1'; search.dispatch('input');
  await pause(250); await pause();
  const records = page.elements.get('#exam-records');
  assert.equal(records.children.length, 1);
  page.completeFirst(); await pause();
  assert.equal(records.children.length, 1);
  assert.match(records.textContent, /TGAT1 91/);
  assert.doesNotMatch(records.textContent, /TGAT2 92|TGAT3 93/);
});

test('Exam page handles invalid detail IDs without inventing a record', async () => {
  const page = makeExamPage('/frontend/Exam%20Library.html?category=tgat&id=0');
  await pause();
  assert.match(page.elements.get('#exam-empty').textContent, /รหัสข้อสอบไม่ถูกต้อง/);
  assert.equal(page.calls.some((route) => route === '/api/v1/exams/0'), false);
});

test('Exam cards override the legacy blue block style and expose a visible detail action', () => {
  const css = source('frontend/assets/css/api-integration.css');
  assert.match(css, /\.exam-body \.exam-record\s*\{[^}]*background:\s*var\(--card-bg,\s*#fff\)/s);
  assert.match(css, /\.exam-body button\.exam-record-detail\s*\{[^}]*background:\s*var\(--blue,[^}]*color:\s*#fff/s);
  const script = source('frontend/assets/js/exam/exam-live.js');
  assert.match(script, /row\.dataset\.examId\s*=\s*String\(exam\.id\)/);
  assert.match(script, /textContent\s*=\s*uiText\('ดูรายละเอียดข้อสอบ'\)/);
  assert.match(script, /event\.key !== 'Enter'.*event\.key !== ' '/s);
});

test('Chat add-user page bootstrap renders public search results without waiting for room-list success', async () => {
  const selectors = {
    '#chat-add-overlay': new PageElement('div'), '#chat-add-open': new PageElement('button'), '#chat-add-close': new PageElement('button'),
    '#chat-friend-search': new PageElement('input'), '#chat-friend-status': new PageElement('p'), '#chat-friend-results': new PageElement('div'),
    '#chat-group-create-fields': new PageElement('div'), '#chat-group-name-input': new PageElement('input'),
    '#chat-group-selection-status': new PageElement('p'), '#chat-group-create-button': new PageElement('button'),
  };
  const overlay = selectors['#chat-add-overlay']; const dialog = new PageElement('section'); dialog.setAttribute('role', 'dialog'); overlay.append(dialog);
  const modes = ['direct', 'group'].map((mode) => { const button = new PageElement('button'); button.dataset.chatCreateMode = mode; return button; });
  const page = makePageHarness(selectors, { '[data-chat-create-mode]': modes }, '/frontend/Live%20Chat.html');
  const calls = []; let roomListCalled = false; let opened = null; let groupArgs = null;
  page.window.CustomEvent = PageCustomEvent;
  page.window.UniGoProfileStore = {
    getVerifiedCurrentUserId: () => '1', getVerifiedCurrentProfile: () => ({ userId: '1', displayName: 'Pakin' }),
    isCurrentAccountVerified: (id) => String(id) === '1',
  };
  page.window.UniGoAuth = { getCurrentAccount: async () => ({ user: { id: '1', username: 'Pakin18', role: 'user' }, profile: { userId: '1', displayName: 'Pakin' } }) };
  page.window.UniGoApi = { request: async (route) => {
    calls.push(route);
    if (route.startsWith('/api/v1/users/search')) return { success: true, data: { users: [
      { id: '2', username: 'UniGOUserTest02', display_name: 'UniGO User', avatar_url: '/avatar/2' },
    ], pagination: { limit: 20, nextCursor: null } } };
    throw new Error('unexpected request');
  } };
  page.run('frontend/assets/js/social-api.js');
  page.run('frontend/assets/js/chat/chat-backend-api.js');
  page.window.UniGoChat = {
    renderName(element, name) { element.textContent = name; },
    service: {
      isReady: () => true,
      getCurrentUser: async () => ({ id: '1' }),
      searchCurrentUserFriends: async (userId, query) => page.window.UniGoChatBackend.searchCurrentUserFriends({ userId, query }),
      openDirectChat: async (userId, friendId) => ({ id: '40', type: 'direct', displayName: 'UniGO User', friend: { id: friendId, displayName: 'UniGO User' } }),
      createGroupChat: async (...args) => { groupArgs = args; return { id: '41', type: 'group' }; },
    },
    list: { load: async () => { roomListCalled = true; throw new Error('room list offline'); }, getCurrentUser: () => null, openChat(chat) { opened = chat; } },
  };
  page.run('frontend/assets/js/chat/chat-add.js');
  selectors['#chat-add-open'].click();
  const search = selectors['#chat-friend-search']; search.value = 'UniGOUserTest02'; search.dispatch('input'); await pause(240); await pause();
  const rows = selectors['#chat-friend-results'].querySelectorAll('button');
  assert.equal(roomListCalled, false);
  assert.equal(rows.length, 1);
  assert.match(rows[0].textContent, /UniGO User/);
  assert.match(rows[0].textContent, /@UniGOUserTest02/);
  const searchUrl = new URL(calls.find((url) => url.startsWith('/api/v1/users/search?')), 'http://localhost');
  assert.equal(searchUrl.pathname, '/api/v1/users/search');
  assert.equal(searchUrl.searchParams.get('q'), 'UniGOUserTest02');
  assert.equal(searchUrl.searchParams.get('limit'), '20');
  assert.deepEqual([...searchUrl.searchParams.keys()].sort(), ['limit', 'q']);
  rows[0].click(); await pause();
  assert.equal(opened.id, '40');

  selectors['#chat-add-open'].click();
  modes.find((button) => button.dataset.chatCreateMode === 'group').click();
  selectors['#chat-group-name-input'].value = 'กลุ่มติว';
  selectors['#chat-group-name-input'].dispatch('input');
  search.value = 'UniGOUserTest02'; search.dispatch('input'); await pause(240); await pause();
  selectors['#chat-friend-results'].querySelectorAll('button')[0].click();
  selectors['#chat-group-create-button'].click(); await pause();
  assert.equal(opened.id, '41');
  assert.equal(groupArgs[1], 'กลุ่มติว');
  assert.deepEqual(Array.from(groupArgs[2]), ['2']);
});

test('Live Chat initializes from its actual HTML, searches, creates a room, joins it, and loads history', async () => {
  const page = makeActualLiveChatPage();
  assert.deepEqual(page.parsed.duplicates, []);
  for (const script of ['chat-list.js', 'chat-add.js', 'chat-messages.js']) {
    const scriptSource = source(`frontend/assets/js/chat/${script}`);
    for (const match of scriptSource.matchAll(/document\.querySelector\(['"]#([^'"]+)['"]\)/g)) {
      assert.ok(page.parsed.ids.has(match[1]), `${script} selector #${match[1]} exists in Live Chat.html`);
    }
  }
  const { apiCalls, sockets } = bootActualLiveChatPage(page);
  await pause(); await pause();
  assert.ok(page.window.UniGoChat.list, 'the real chat-list initialization completes');
  assert.equal(page.elements.get('#menu-toggle').listeners.get('click')?.length || 0, 0,
    'chat-list leaves the account menu listener to shared navigation');
  const chatScripts = [...page.html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]);
  assert.ok(chatScripts.indexOf('assets/js/navigation.js') < chatScripts.indexOf('assets/js/chat/chat-list.js'),
    'shared navigation initializes before chat page behavior');

  page.elements.get('#chat-add-open').click();
  const search = page.elements.get('#chat-friend-search');
  search.value = 'UniGOUserTest02'; search.dispatch('input');
  await pause(240); await pause();
  const rows = page.elements.get('#chat-friend-results').querySelectorAll('button');
  assert.equal(rows.length, 1, 'only the other user is rendered');
  assert.match(rows[0].textContent, /UniGOUserTest02/);
  assert.equal(rows[0].querySelectorAll('img').length, 0, 'nullable avatar uses the initials fallback');
  const searchCall = apiCalls.find((call) => call.route.startsWith('/api/v1/users/search?'));
  const searchUrl = new URL(searchCall.route, 'http://localhost');
  assert.deepEqual([...searchUrl.searchParams.keys()].sort(), ['limit', 'q']);
  assert.equal(searchUrl.searchParams.get('q'), 'UniGOUserTest02');

  rows[0].click(); await pause(40); await pause();
  const createCall = apiCalls.find((call) => call.route === '/api/v1/chat/rooms' && call.options.method === 'POST');
  assert.ok(createCall, 'selecting a result creates a direct room through the adapter');
  assert.equal(createCall.options.json.targetUserId, '2');
  assert.ok(apiCalls.some((call) => call.route.startsWith('/api/v1/chat/rooms/40/messages?')), 'selected room history is requested');
  assert.deepEqual(sockets[0].emitted.map((event) => event.name), ['chat:join']);
  assert.equal(sockets[0].emitted[0].payload.roomId, '40');
});

test('Live Chat treats only its documented refresh and older-history controls as optional', async () => {
  const page = makeActualLiveChatPage({ omittedIds: ['chat-list-refresh', 'chat-load-older'] });
  bootActualLiveChatPage(page);
  await pause(); await pause();
  assert.ok(page.window.UniGoChat.list);
});

test('Chat room-list bootstrap drops a previous account response and refreshes for the verified user', async () => {
  const selectors = {
    '#chat-workspace': new PageElement('section'), '#chat-list-items': new PageElement('div'), '#chat-list-status': new PageElement('p'),
    '#chat-search': new PageElement('input'), '#chat-room-empty-status': new PageElement('p'), '#chat-back-to-list': new PageElement('button'),
    '#chat-list-refresh': new PageElement('button'), '#menu-toggle': new PageElement('button'), '#settings-menu': new PageElement('div'),
  };
  const filters = ['all', 'direct'].map((value) => { const button = new PageElement('button'); button.dataset.chatFilter = value; return button; });
  const page = makePageHarness(selectors, { '[data-chat-filter]': filters }, '/frontend/Live%20Chat.html');
  let currentUserId = '1'; let accountRequest = 0; let completeOldAccount;
  const roomRequests = [];
  page.window.UniGoProfileStore = {
    getVerifiedCurrentProfile: () => ({ userId: currentUserId, displayName: `User ${currentUserId}` }),
    getVerifiedCurrentUserId: () => currentUserId,
    isCurrentAccountVerified: (id) => String(id) === currentUserId,
  };
  page.window.UniGoChat = {
    renderName(element, name) { element.textContent = name; },
    messages: { closeChat() {}, openChat() {} },
    service: {
      isReady: () => true,
      getCurrentUser: () => {
        accountRequest += 1;
        if (accountRequest === 1) return new Promise((resolve) => { completeOldAccount = () => resolve({ id: '1' }); });
        return Promise.resolve({ id: currentUserId });
      },
      listChats: async (id) => { roomRequests.push(String(id)); return [{ id: `${id}0`, type: 'direct', displayName: `room-${id}` }]; },
    },
  };
  page.run('frontend/assets/js/chat/chat-list.js');
  currentUserId = '2';
  page.window.dispatchEvent(new PageCustomEvent('unigo-account-state-change', { detail: { status: 'authenticated', user: { id: '2' } } }));
  await pause();
  completeOldAccount(); await pause();
  const list = selectors['#chat-list-items'];
  assert.match(list.textContent, /room-2/);
  assert.doesNotMatch(list.textContent, /room-1/);
  assert.deepEqual(roomRequests, ['2']);

  page.window.dispatchEvent({ type: 'focus' }); await pause();
  selectors['#chat-list-refresh'].click(); await pause();
  assert.equal(roomRequests.length, 3);
  assert.ok(roomRequests.every((id) => id === '2'));
});

test('Feature HTML loads each API-backed page script once and keeps social search before chat adapter', () => {
  const university = source('frontend/university.html');
  const exams = source('frontend/Exam Library.html');
  const chat = source('frontend/Live Chat.html');
  assert.equal((university.match(/university-live\.js/g) || []).length, 1);
  assert.equal((exams.match(/exam-live\.js/g) || []).length, 1);
  assert.doesNotMatch(exams, /assets\/js\/exam\/exam-library\.js/);
  assert.ok(chat.indexOf('assets/js/social-api.js') < chat.indexOf('assets/js/chat/chat-backend-api.js'));
  for (const script of ['assets/js/social-api.js', 'assets/js/chat/chat-backend-api.js', 'assets/js/chat/chat-messages.js', 'assets/js/chat/chat-list.js', 'assets/js/chat/chat-add.js']) {
    assert.equal((chat.match(new RegExp(script.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length, 1, `Live Chat loads ${script} once`);
  }
  assert.match(chat, /id="chat-list-refresh"/);
  assert.match(chat, /id="chat-friend-results"/);
  for (const [pageName, html] of [['university.html', university], ['Exam Library.html', exams], ['Live Chat.html', chat]]) {
    const pagePath = path.join(root, 'frontend', pageName);
    const references = [...html.matchAll(/<(?:script\b[^>]*\bsrc|link\b[^>]*\bhref|img\b[^>]*\bsrc)="([^"]+)"/gi)].map((match) => match[1]);
    for (const reference of references) {
      if (/^(?:https?:|data:|#|\/socket\.io\/)/i.test(reference)) continue;
      const localPath = decodeURIComponent(reference).replace(/^\/frontend\//, '').replace(/^\//, '');
      assert.ok(fs.existsSync(path.join(root, 'frontend', localPath)), `${pageName}: missing ${reference}`);
    }
    assert.ok(fs.existsSync(pagePath));
  }
});
