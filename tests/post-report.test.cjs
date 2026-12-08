const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { REPORT_REASONS, validateReportBody } = require(path.join(root, 'backend/src/validators/report.validator.js'));

function createElement(tag = 'div') {
  const listeners = new Map();
  const attributes = new Map();
  return {
    tagName: tag.toUpperCase(),
    hidden: false,
    disabled: false,
    textContent: '',
    value: '',
    isConnected: true,
    dataset: {},
    children: [],
    className: '',
    style: {},
    addEventListener(type, handler) {
      const list = listeners.get(type) || [];
      list.push(handler);
      listeners.set(type, list);
    },
    async dispatchEvent(event) {
      const e = event || {};
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.target) e.target = this;
      const list = listeners.get(e.type) || [];
      for (const handler of list) {
        await handler(e);
      }
      return true;
    },
    setAttribute(name, val) { attributes.set(name, String(val)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
    reset() {}
  };
}

function setupPostReportHarness({ withMyReports = false } = {}) {
  const posts = createElement('div');
  const overlay = createElement('div');
  overlay.hidden = true;
  const form = createElement('form');
  const status = createElement('p');
  const closeButton = createElement('button');
  const reportTitle = createElement('h2');
  const submitButton = createElement('button');
  const reasonInput = createElement('input');
  reasonInput.name = 'reason';
  reasonInput.value = 'spam';

  const reportsButton = withMyReports ? createElement('button') : null;
  const reportsList = withMyReports ? createElement('div') : null;

  form.querySelector = (selector) => {
    if (selector === '[type="submit"]') return submitButton;
    if (selector === 'input[name="reason"]') return reasonInput;
    return null;
  };
  // ปุ่มส่งอยู่ข้างปุ่มดูรายงานนอก form แต่ผูกกลับมาด้วย form="report-form"
  overlay.querySelector = selector => ['[type="submit"]', '[form="report-form"]'].includes(selector) ? submitButton : null;

  const docListeners = new Map();
  const elements = new Map([
    ['#posts, .profile-column', posts],
    ['#report-overlay', overlay],
    ['#report-form', form],
    ['#report-status', status],
    ['#close-report', closeButton],
    ['#report-title', reportTitle],
    ['#my-reports-button', reportsButton],
    ['#my-reports-list', reportsList]
  ]);

  const document = {
    querySelector(selector) {
      return elements.has(selector) ? elements.get(selector) : null;
    },
    addEventListener(type, handler) {
      const list = docListeners.get(type) || [];
      list.push(handler);
      docListeners.set(type, list);
    },
    dispatchEvent(event) {
      const list = docListeners.get(event.type) || [];
      list.forEach((h) => h(event));
      return true;
    },
    createElement
  };

  const reportCalls = [];
  const listMyReportsCalls = [];
  let formReason = 'spam';
  let formDetail = 'Automated test report detail';

  const window = {
    UniGoPreferences: { t: (text) => text },
    UniGoSocialApi: {
      async reportPost(postId, reason, description) {
        reportCalls.push({ postId, reason, description });
        return { id: '101', postId, reason, description, status: 'pending' };
      },
      async listMyReports(options) {
        listMyReportsCalls.push(options);
        return { reports: [{ postId: '42', reason: 'spam', description: 'Spam post', status: 'pending' }] };
      }
    }
  };

  class FormData {
    constructor(targetForm) {
      assert.equal(targetForm, form);
    }
    get(key) {
      if (key === 'reason') return formReason;
      if (key === 'detail') return formDetail;
      return '';
    }
  }

  const context = {
    window,
    document,
    FormData,
    Event: class Event { constructor(type) { this.type = type; } }
  };
  context.window.window = window;

  const source = read('frontend/assets/js/feed/post-report.js');
  vm.runInNewContext(source, context);

  return {
    posts,
    overlay,
    form,
    status,
    reportsButton,
    reportsList,
    reportCalls,
    listMyReportsCalls,
    setFormValues(reason, detail) {
      formReason = reason;
      formDetail = detail;
    }
  };
}

test('Search, Profile, and Social Community report modals match backend validator and live submission copy', () => {
  const pages = [
    'frontend/Social Community.html',
    'frontend/Search.html',
    'frontend/profile.html'
  ];

  for (const pagePath of pages) {
    const html = read(pagePath);
    const formMatch = html.match(/<form id="report-form">[\s\S]*?<\/form>/);
    assert.ok(formMatch, `${pagePath} must contain #report-form`);
    const formHtml = formMatch[0];

    const radioValues = [...formHtml.matchAll(/<input\s+type="radio"\s+name="reason"\s+value="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(radioValues.length, REPORT_REASONS.size, `${pagePath} must have ${REPORT_REASONS.size} reason radios`);

    for (const reason of REPORT_REASONS) {
      assert.ok(radioValues.includes(reason), `${pagePath} must include reason '${reason}'`);
    }
    for (const value of radioValues) {
      const validation = validateReportBody({ reason: value });
      assert.equal(validation.valid, true, `${pagePath} radio value '${value}' must pass backend validateReportBody`);
    }

    assert.match(formHtml, /<textarea[^>]*id="report-detail"[^>]*maxlength="1000"/, `${pagePath} #report-detail must have maxlength="1000"`);
    assert.doesNotMatch(html, /ตอนนี้บันทึกคำรายงานไว้ในเบราว์เซอร์/, `${pagePath} must not show stale browser-only notice`);
    assert.doesNotMatch(html, /บันทึกคำรายงาน/, `${pagePath} must not show stale save-report text`);
    assert.match(formHtml, /รายงานจะถูกส่งให้ทีมงานตรวจสอบ/, `${pagePath} must state reports are sent for review`);
    assert.match(html, /<button[^>]*type="submit"[^>]*form="report-form"[^>]*>ส่งรายงาน<\/button>/, `${pagePath} must associate ส่งรายงาน with #report-form`);
    assert.match(html, /id="my-reports-button"/, `${pagePath} must contain #my-reports-button`);
    assert.match(html, /id="my-reports-list"/, `${pagePath} must contain #my-reports-list`);
  }
});

test('post-report.js initializes safely when #my-reports-button and #my-reports-list are absent, opens modal, and submits valid reason', async () => {
  const harness = setupPostReportHarness({ withMyReports: false });

  const postEl = createElement('article');
  postEl.dataset.id = '777';
  const moreBtn = createElement('button');
  postEl.querySelector = (sel) => (sel === '.post-more-button' ? moreBtn : null);

  const reportBtn = createElement('button');
  reportBtn.closest = (sel) => (sel === '.post' ? postEl : null);

  await harness.posts.dispatchEvent({
    type: 'click',
    target: {
      closest(sel) {
        if (sel === '.post-report-button') return reportBtn;
        return null;
      }
    }
  });

  assert.equal(harness.overlay.hidden, false);
  assert.equal(harness.form.hidden, false);

  harness.setFormValues('inappropriate', 'Contains inappropriate content');
  await harness.form.dispatchEvent({ type: 'submit' });

  assert.equal(harness.reportCalls.length, 1);
  assert.deepEqual(harness.reportCalls[0], {
    postId: '777',
    reason: 'inappropriate',
    description: 'Contains inappropriate content'
  });
  assert.equal(harness.form.hidden, true);
  assert.equal(harness.status.hidden, false);
  assert.match(harness.status.textContent, /ส่งรายงานแล้ว/);
});

test('post-report.js wires #my-reports-button click handler and fetches listMyReports when present', async () => {
  const harness = setupPostReportHarness({ withMyReports: true });
  await harness.reportsButton.dispatchEvent({ type: 'click' });

  assert.equal(harness.listMyReportsCalls.length, 1);
  assert.deepEqual({ ...harness.listMyReportsCalls[0] }, { limit: 20 });
  assert.equal(harness.reportsList.hidden, false);
  assert.equal(harness.reportsList.children.length, 1);
});

test('exam-data.js and exam-countdown.js expose scheduleUpdatedAt and render last-updated text', () => {
  const updatedEl = createElement('span');
  const statusEl = createElement('p');
  const unitsEl = createElement('div');
  const subjectEl = createElement('p');
  const daysEl = createElement('strong');
  const hoursEl = createElement('strong');
  const minutesEl = createElement('strong');

  const card = {
    dataset: { examCountdown: 'TGAT' },
    querySelector(sel) {
      if (sel === '[data-countdown-status]') return statusEl;
      if (sel === '[data-countdown-units]') return unitsEl;
      if (sel === '[data-countdown-subject]') return subjectEl;
      if (sel === '[data-days]') return daysEl;
      if (sel === '[data-hours]') return hoursEl;
      if (sel === '[data-minutes]') return minutesEl;
      return null;
    }
  };

  const windowObj = {
    UniGoPreferences: {
      locale: 'th-TH',
      t: (text) => text,
      format: (parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i - 1] : '') + part, '')
    },
    setInterval() { return 1; }
  };

  const documentObj = {
    querySelector(sel) {
      return sel === '[data-schedule-updated]' ? updatedEl : null;
    },
    querySelectorAll(sel) {
      return sel === '[data-exam-countdown]' ? [card] : [];
    }
  };

  const context = {
    window: windowObj,
    document: documentObj,
    Date,
    Intl
  };
  context.window.window = windowObj;

  vm.runInNewContext(read('frontend/assets/js/exam/exam-data.js'), context);
  assert.match(context.window.EXAM_LIBRARY_DATA.scheduleUpdatedAt, /^\d{4}-\d{2}-\d{2}$/);

  vm.runInNewContext(read('frontend/assets/js/exam/exam-countdown.js'), context);
  assert.match(updatedEl.textContent, /^ · อัปเดตล่าสุด .+/);
});
