(function () {
  'use strict';

  const service = window.UniGoExamService;
  const tabList = document.querySelector('.exam-tabs');
  const panel = document.querySelector('#exam-panel');
  const panelTitle = document.querySelector('#exam-list-title');
  const recordsNode = document.querySelector('#exam-records');
  const emptyNode = document.querySelector('#exam-empty');
  const search = document.querySelector('#exam-search');
  const pager = document.querySelector('#exam-pagination');
  const previous = document.querySelector('#exam-previous');
  const next = document.querySelector('#exam-next');
  const pageStatus = document.querySelector('#exam-page-status');
  const dialog = document.querySelector('#exam-detail-dialog');
  const dialogTitle = document.querySelector('#exam-detail-title');
  const dialogContent = document.querySelector('#exam-detail-content');
  const detailClose = document.querySelector('#exam-detail-close');
  if (!service || !tabList || !recordsNode) return;

  const state = { categories: [], category: '', query: '', page: 1, limit: 10, requestId: 0, detailRequestId: 0, detailId: '', invalidDetailId: false, timer: null, loading: false };

  function readRoute() {
    const params = new URL(window.location.href).searchParams;
    state.category = params.get('category') || '';
    state.query = (params.get('q') || '').trim().slice(0, 100);
    const page = Number(params.get('page') || 1);
    state.page = Number.isSafeInteger(page) && page > 0 ? page : 1;
    state.detailId = params.get('id') || '';
    state.invalidDetailId = Boolean(state.detailId && !/^[1-9]\d{0,9}$/.test(state.detailId));
    search.value = state.query;
  }

  function writeRoute({ push = false, id = state.detailId } = {}) {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    for (const key of ['category', 'q', 'page', 'id']) params.delete(key);
    if (state.category) params.set('category', state.category);
    if (state.query) params.set('q', state.query);
    if (state.page > 1) params.set('page', String(state.page));
    if (id) params.set('id', String(id));
    const query = params.toString();
    const method = push ? 'pushState' : 'replaceState';
    window.history[method]({ ...(window.history.state || {}), uniGoExamDetail: Boolean(push && id) }, '', `${url.pathname}${query ? `?${query}` : ''}${url.hash}`);
  }

  function reportApiFailure(error, path, method = 'GET', statusOverride) {
    const statusCode = Number(statusOverride ?? error?.status) || 0;
    window.dispatchEvent(new CustomEvent('unigo-api-diagnostic', { detail: {
      operation: 'exam-library', method: error?.method || method, path: error?.path || path, status: statusCode,
      code: typeof error?.code === 'string' ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR'),
    } }));
  }

  function setStatus(message, isError = false) {
    emptyNode.hidden = !message;
    emptyNode.textContent = message;
    emptyNode.classList.toggle('is-error', isError);
  }

  function showInvalidDetailId() {
    setStatus('รหัสข้อสอบไม่ถูกต้อง', true);
    reportApiFailure({ code: 'INVALID_ID' }, '/api/v1/exams/:id', 'GET', 400);
  }

  function safeLink(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, window.location.origin);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  }

  function resourceLink(value, label) {
    const href = safeLink(value);
    if (!href) return null;
    const link = document.createElement('a');
    link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = label;
    return link;
  }

  function renderTabs() {
    tabList.replaceChildren();
    const tabs = [{ slug: '', name: 'ทั้งหมด' }, ...state.categories];
    tabs.forEach((category, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = `exam-tab${category.slug === state.category ? ' is-selected' : ''}`;
      button.id = `exam-tab-${category.slug ? String(category.slug).replace(/[^a-z0-9_-]/gi, '-') : 'all'}`;
      button.dataset.examTab = category.slug; button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(category.slug === state.category));
      button.setAttribute('aria-controls', 'exam-panel'); button.tabIndex = category.slug === state.category ? 0 : -1;
      button.textContent = category.name || category.slug;
      if (!index && !panel.hasAttribute('aria-labelledby')) panel.setAttribute('aria-labelledby', button.id);
      tabList.append(button);
    });
    const active = [...tabList.querySelectorAll('[data-exam-tab]')].find((item) => item.dataset.examTab === state.category);
    if (active) panel.setAttribute('aria-labelledby', active.id);
  }

  function appendField(container, label, value) {
    if (value === undefined || value === null || String(value).trim() === '') return;
    const row = document.createElement('p');
    const strong = document.createElement('strong'); strong.textContent = `${label}: `;
    row.append(strong, document.createTextNode(String(value))); container.append(row);
  }

  function renderDetail(exam) {
    dialogTitle.textContent = `${exam.title || 'ข้อสอบ'}${exam.exam_year ? ` · ${exam.exam_year}` : ''}`;
    dialogContent.replaceChildren();
    appendField(dialogContent, 'หมวดหมู่', exam.category_name);
    appendField(dialogContent, 'วิชา', exam.subject);
    appendField(dialogContent, 'ปี', exam.exam_year);
    appendField(dialogContent, 'ระดับความยาก', exam.difficulty);
    appendField(dialogContent, 'ระยะเวลา (นาที)', exam.duration_minutes);
    appendField(dialogContent, 'จำนวนข้อ', exam.total_questions);
    appendField(dialogContent, 'รายละเอียด', exam.summary);
    const links = document.createElement('p');
    const file = resourceLink(exam.file_url, 'เปิดแหล่งข้อสอบ ↗');
    const answer = resourceLink(exam.answer_key_url, 'เปิดเฉลย ↗');
    if (file) links.append(file);
    if (file && answer) links.append(document.createTextNode(' · '));
    if (answer) links.append(answer);
    if (links.childNodes.length) dialogContent.append(links);
    if (!dialog.open) dialog.showModal();
  }

  async function openDetail(id, button = null, updateHistory = true) {
    const key = String(id);
    if (!/^[1-9]\d{0,9}$/.test(key)) {
      setStatus('รหัสข้อสอบไม่ถูกต้อง', true); reportApiFailure({ code: 'INVALID_ID' }, '/api/v1/exams/:id', 'GET', 400); return;
    }
    const requestId = ++state.detailRequestId;
    if (button) button.disabled = true;
    state.detailId = key; state.invalidDetailId = false;
    if (updateHistory) writeRoute({ push: true, id: key });
    try {
      const exam = await service.getExam(key);
      if (requestId !== state.detailRequestId || state.detailId !== key) return;
      renderDetail(exam);
    } catch (error) {
      if (requestId !== state.detailRequestId) return;
      const missing = error?.status === 404;
      setStatus(missing ? 'ไม่พบข้อสอบรายการนี้' : (error.message || 'โหลดรายละเอียดข้อสอบไม่ได้'), true);
      reportApiFailure(error, `/api/v1/exams/${key}`);
    } finally { if (button) button.disabled = false; }
  }

  function closeDetail() {
    if (window.history.state?.uniGoExamDetail) { window.history.back(); return; }
    state.detailRequestId += 1; state.detailId = ''; state.invalidDetailId = false;
    writeRoute({ id: '' });
    if (dialog.open) dialog.close();
  }

  function renderItems(items) {
    recordsNode.replaceChildren();
    if (!items.length) return;
    items.forEach((exam) => {
      const row = document.createElement('article'); row.className = 'exam-record';
      row.dataset.examId = String(exam.id);
      const copy = document.createElement('div'); copy.className = 'exam-record-copy';
      copy.tabIndex = 0;
      copy.setAttribute('role', 'button');
      copy.setAttribute('aria-label', `ดูรายละเอียดข้อสอบ ${exam.title || ''}`.trim());
      const openDetails = () => openDetail(exam.id);
      copy.addEventListener('click', openDetails);
      copy.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault(); openDetails();
      });
      const title = document.createElement('h3'); title.textContent = exam.title || 'ข้อสอบ';
      const meta = document.createElement('p'); meta.className = 'exam-record-meta';
      meta.textContent = [
        exam.category_name,
        exam.exam_year !== undefined && exam.exam_year !== null ? `ปี ${exam.exam_year}` : '',
        exam.duration_minutes !== undefined && exam.duration_minutes !== null ? `${exam.duration_minutes} นาที` : '',
        exam.total_questions !== undefined && exam.total_questions !== null ? `${exam.total_questions} ข้อ` : '',
      ].filter(Boolean).join(' · ');
      copy.append(title, meta);
      if (exam.subject || exam.summary) {
        const summary = document.createElement('p'); summary.className = 'exam-record-summary';
        summary.textContent = [exam.subject, exam.summary].filter(Boolean).join(' · ');
        copy.append(summary);
      }
      const actions = document.createElement('div'); actions.className = 'exam-record-actions';
      if (typeof window.createSavedButton === 'function') {
        actions.append(window.createSavedButton({ type: 'exam', id: String(exam.id), title: title.textContent, detail: exam.summary || exam.subject || '', url: safeLink(exam.file_url) || safeLink(exam.answer_key_url) || '' }));
      }
      const detail = document.createElement('button'); detail.type = 'button'; detail.className = 'exam-record-link exam-record-detail'; detail.textContent = 'ดูรายละเอียดข้อสอบ';
      detail.addEventListener('click', () => openDetail(exam.id, detail)); actions.append(detail);
      const file = resourceLink(exam.file_url, 'เปิดแหล่งข้อสอบ ↗');
      if (file) { file.className = 'exam-record-link'; actions.append(file); }
      const answer = resourceLink(exam.answer_key_url, 'เปิดเฉลย ↗');
      if (answer) { answer.className = 'exam-record-link'; actions.append(answer); }
      row.append(copy, actions); recordsNode.append(row);
    });
  }

  async function load() {
    const requestId = ++state.requestId;
    state.loading = true; recordsNode.replaceChildren(); setStatus('กำลังโหลดข้อสอบจากระบบ…'); pager.hidden = true;
    try {
      const requestedCategory = state.category;
      const result = await service.listExams({ category: state.category, q: state.query, page: state.page, limit: state.limit });
      if (requestId !== state.requestId) return;
      if (!state.categories.length) {
        state.categories = result.categories;
        if (state.category && !state.categories.some((item) => item.slug === state.category)) state.category = '';
        renderTabs();
        if (state.category !== requestedCategory) { writeRoute({ id: '' }); return load(); }
      }
      const total = Number(result.pagination.total) || 0;
      const totalPages = Number(result.pagination.totalPages) || 1;
      if (state.page > totalPages && state.page > 1) {
        state.page = totalPages; writeRoute({ id: '' }); return load();
      }
      const currentPage = Number(result.pagination.page) || state.page;
      renderItems(result.items);
      pager.hidden = totalPages <= 1;
      previous.disabled = currentPage <= 1; next.disabled = currentPage >= totalPages;
      pageStatus.textContent = `หน้า ${currentPage} / ${totalPages}`;
      const rendered = result.items.length;
      const categoryName = state.category
        ? (state.categories.find((item) => item.slug === state.category)?.name || 'คลังข้อสอบ')
        : 'ข้อสอบทั้งหมด';
      panelTitle.textContent = `${categoryName} · แสดง ${rendered} จาก ${total} รายการ`;
      if (state.invalidDetailId) showInvalidDetailId();
      else if (rendered > 0) setStatus('');
      else if (total > 0) {
        setStatus(`ระบบรายงานว่ามี ${total} รายการ แต่ไม่ได้ส่งรายการข้อสอบกลับมา`, true);
        reportApiFailure({ code: 'EXAM_RESPONSE_INCONSISTENT' }, '/api/v1/exams', 'GET', 200);
      } else setStatus(state.query ? 'ไม่พบข้อสอบที่ตรงกับคำค้น' : (state.category ? 'ยังไม่มีข้อสอบในหมวดนี้' : 'ยังไม่มีข้อสอบในระบบ'));
    } catch (error) {
      if (requestId !== state.requestId) return;
      recordsNode.replaceChildren(); setStatus(error.message || 'โหลดข้อสอบไม่ได้ กรุณาลองใหม่', true);
      reportApiFailure(error, '/api/v1/exams');
      if (state.invalidDetailId) showInvalidDetailId();
    } finally { if (requestId === state.requestId) state.loading = false; }
  }

  tabList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-exam-tab]');
    if (!button || button.dataset.examTab === state.category) return;
    state.category = button.dataset.examTab; state.page = 1; state.detailId = ''; state.invalidDetailId = false; renderTabs(); writeRoute({ id: '' }); load();
  });
  tabList.addEventListener('keydown', (event) => {
    const buttons = [...tabList.querySelectorAll('[data-exam-tab]')];
    const index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    let target = index;
    if (event.key === 'ArrowRight') target = (index + 1) % buttons.length;
    else if (event.key === 'ArrowLeft') target = (index - 1 + buttons.length) % buttons.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = buttons.length - 1;
    else return;
    event.preventDefault(); buttons[target]?.focus(); buttons[target]?.click();
  });
  search.addEventListener('input', () => {
    state.query = search.value.trim().slice(0, 100); state.page = 1; state.invalidDetailId = false;
    writeRoute({ id: '' });
    window.clearTimeout(state.timer); state.timer = window.setTimeout(load, 220);
  });
  document.querySelector('#exam-search-form')?.addEventListener('submit', (event) => { event.preventDefault(); window.clearTimeout(state.timer); load(); });
  previous.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; state.invalidDetailId = false; writeRoute({ id: '' }); load(); } });
  next.addEventListener('click', () => { state.page += 1; state.invalidDetailId = false; writeRoute({ id: '' }); load(); });
  detailClose.addEventListener('click', closeDetail);
  window.addEventListener('popstate', () => {
    readRoute(); state.detailRequestId += 1;
    if (dialog.open) dialog.close();
    load();
    if (state.invalidDetailId) {
      setStatus('รหัสข้อสอบไม่ถูกต้อง', true); reportApiFailure({ code: 'INVALID_ID' }, '/api/v1/exams/:id', 'GET', 400);
    } else if (state.detailId) openDetail(state.detailId, null, false);
  });
  readRoute();
  load();
  if (state.invalidDetailId) {
    showInvalidDetailId();
  } else if (state.detailId) openDetail(state.detailId, null, false);
}());
