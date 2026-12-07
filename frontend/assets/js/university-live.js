(function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);

  const api = window.UniGoUniversityApi;
  const tabs = [...document.querySelectorAll('[data-university-tab]')];
  const search = document.querySelector('#university-search');
  const status = document.querySelector('#university-results-status');
  const panel = document.querySelector('#university-panel');
  const content = document.querySelector('#university-view-content');
  const explorer = document.querySelector('.university-explorer');
  if (!api || !search || !content) return;

  const labels = { public: uiText('รัฐ'), autonomous: uiText('ในกำกับรัฐ'), private: uiText('เอกชน'), rajabhat: uiText('ราชภัฏ'), rajamangala: uiText('ราชมงคล') };
  const degreeLabels = { bachelor: uiText('ปริญญาตรี'), master: uiText('ปริญญาโท'), doctoral: uiText('ปริญญาเอก') };
  const studyLabels = { regular: uiText('ภาคปกติ'), special: uiText('ภาคพิเศษ'), international: uiText('หลักสูตรนานาชาติ') };
  const tcasRoundLabels = { 1: uiText('รอบ 1 Portfolio'), 2: uiText('รอบ 2 Quota'), 3: uiText('รอบ 3 Admission'), 4: uiText('รอบ 4 Direct Admission') };
  const universityLogos = [
    { code: 'CU', names: ['จุฬาลงกรณ์มหาวิทยาลัย', 'Chulalongkorn University'], file: 'chulalongkorn.webp' },
    { code: 'TU', names: ['มหาวิทยาลัยธรรมศาสตร์', 'Thammasat University'], file: 'thammasat.svg' },
    { code: 'MU', names: ['มหาวิทยาลัยมหิดล', 'Mahidol University'], file: 'mahidol.svg' },
    { code: 'KU', names: ['มหาวิทยาลัยเกษตรศาสตร์', 'Kasetsart University'], file: 'kasetsart.svg' },
    { code: 'KMITL', names: ['สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง', 'King Mongkut Institute of Technology Ladkrabang'], file: 'kmitl.svg' },
    { code: 'KMUTT', names: ['มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าธนบุรี', 'King Mongkut University of Technology Thonburi'], file: 'kmutt.svg' },
    { code: 'CMU', names: ['มหาวิทยาลัยเชียงใหม่', 'Chiang Mai University'], file: 'chiang-mai.png' },
    { code: 'KKU', names: ['มหาวิทยาลัยขอนแก่น', 'Khon Kaen University'], file: 'khon-kaen.jpg' },
    { code: 'PSU', names: ['มหาวิทยาลัยสงขลานครินทร์', 'Prince of Songkla University'], file: 'prince-of-songkla.svg' },
  ];
  const state = { tab: 'universities', query: '', type: '', province: '', page: 1, limit: 10, request: 0, catalog: null, stack: [{ type: 'root' }], invalidId: false };
  const pager = document.createElement('nav');
  pager.className = 'university-pagination';
  pager.setAttribute('aria-label', uiText('แบ่งหน้ารายการมหาวิทยาลัย'));
  const previous = document.createElement('button');
  previous.type = 'button'; previous.textContent = uiText('ก่อนหน้า'); previous.disabled = true;
  const pageLabel = document.createElement('span');
  const next = document.createElement('button');
  next.type = 'button'; next.textContent = uiText('ถัดไป'); next.disabled = true;
  pager.append(previous, pageLabel, next);
  content.after(pager);

  function readRoute() {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    state.query = (params.get('q') || '').trim().slice(0, 100);
    state.type = '';
    state.province = '';
    const requestedPage = Number(params.get('page') || 1);
    state.page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const requestedTab = params.get('view');
    state.tab = ['universities', 'faculties', 'subjects'].includes(requestedTab) ? requestedTab : 'universities';
    state.stack = [{ type: 'root' }];
    state.invalidId = false;
    if (params.has('id')) {
      const id = params.get('id') || '';
      if (!/^[1-9]\d{0,9}$/.test(id) || BigInt(id) > 4294967295n) state.invalidId = true;
      else state.stack.push({ type: 'university', id });
      state.tab = 'universities';
    }
    search.value = state.query;
    tabs.forEach((button) => {
      const active = button.dataset.universityTab === state.tab;
      button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
    });
    search.placeholder = state.tab === 'universities' ? uiText('ค้นหามหาวิทยาลัย') : state.tab === 'faculties' ? uiText('ค้นหาคณะจากข้อมูลจริง') : uiText('ค้นหาสาขาจากข้อมูลจริง');
    search.setAttribute('aria-label', search.placeholder);
    panel.setAttribute('aria-labelledby', `university-tab-${state.tab}`);
    explorer.classList.toggle('is-detail', state.invalidId || state.stack.length > 1);
  }

  function routeUrl(id = '') {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    for (const key of ['id', 'q', 'type', 'province', 'page', 'view']) params.delete(key);
    if (id) params.set('id', String(id));
    if (state.query) params.set('q', state.query);
    if (state.type) params.set('type', state.type);
    if (state.province) params.set('province', state.province);
    if (state.page > 1) params.set('page', String(state.page));
    if (state.tab !== 'universities' && !id) params.set('view', state.tab);
    const query = params.toString();
    return `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
  }

  function writeRoute({ push = false, id = state.stack[state.stack.length - 1]?.type === 'university' ? state.stack[state.stack.length - 1].id : '' } = {}) {
    const method = push ? 'pushState' : 'replaceState';
    const historyState = { ...(window.history.state || {}), uniGoUniversityDetail: Boolean(push && id) };
    window.history[method](historyState, '', routeUrl(id));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function setStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('is-error', error);
  }

  function reportApiFailure(error, operation, path) {
    const statusCode = Number(error?.status) || 0;
    const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
      ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR');
    window.dispatchEvent(new CustomEvent('unigo-api-diagnostic', { detail: {
      operation, method: 'GET', path: error?.path || path, status: statusCode, code,
    } }));
  }

  function safeUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, window.location.origin);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  }

  function addExternalLink(parent, value, text) {
    const href = safeUrl(value);
    if (!href) return;
    const link = el('a', 'university-result-action', text);
    link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
    parent.append(link);
  }

  function resultCard(title, subtitle, action, id, mark = 'ม.', logoUrl = '') {
    const button = el('button', 'university-result-card');
    button.type = 'button'; button.dataset.action = action; button.dataset.id = String(id);
    const emblem = el('span', 'university-result-mark'); emblem.setAttribute('aria-hidden', 'true');
    const fallback = el('span', 'university-logo-fallback', mark); emblem.append(fallback);
    if (logoUrl) {
      const image = document.createElement('img'); image.className = 'university-result-logo'; image.src = logoUrl; image.alt = '';
      image.addEventListener('load', () => { fallback.hidden = true; image.hidden = false; });
      image.addEventListener('error', () => { image.remove(); fallback.hidden = false; });
      image.hidden = true; emblem.append(image);
    }
    button.append(emblem);
    const copy = el('span', 'university-result-copy');
    copy.append(el('strong', 'university-result-title', title), el('span', 'university-result-subtitle', subtitle || ''));
    button.append(copy, el('span', 'university-result-action', uiText('ดูรายละเอียด →')));
    return button;
  }

  function logoForUniversity(university) {
    const shortNames = String(university.shortName || '').split(/[\/|·]/).map((value) => value.trim().replace(/[.\s]/g, '').toUpperCase());
    const name = String(university.name || '').trim().toLocaleLowerCase('th-TH');
    const nameEn = String(university.nameEn || '').trim().toLocaleLowerCase('en');
    const match = universityLogos.find((item) => shortNames.includes(item.code)
      || item.names.some((candidate) => candidate.toLocaleLowerCase('th-TH') === name || candidate.toLocaleLowerCase('en') === nameEn));
    if (match) return `assets/images/universities/${match.file}`;
    return safeUrl(university.logoUrl);
  }

  function universityCard(university) {
    const mark = String(university.shortName || university.name || 'ม.').split(/[\/|·]/)[0].trim().slice(0, 3) || 'ม.';
    const secondary = [university.shortName, university.province, labels[university.type] || university.type].filter(Boolean).join(' · ');
    const card = resultCard(university.name || university.nameEn, secondary, 'university', university.id, mark, logoForUniversity(university));
    card.classList.add('university-api-card');
    return card;
  }

  function enumLabel(value, map) { return map[String(value || '').toLowerCase()] || value || ''; }

  function formatTuition(value) {
    if (value === undefined || value === null || String(value).trim() === '') return '';
    const amount = Number(value);
    return Number.isFinite(amount) ? uiFormat`${new Intl.NumberFormat((window.UniGoPreferences?.locale || 'th-TH'), { maximumFractionDigits: 2 }).format(amount)} บาท` : String(value);
  }

  function empty(message) {
    const box = el('div', 'university-empty-state');
    box.append(el('p', '', message));
    return box;
  }

  function detailHeader(title) {
    const header = el('header', 'university-detail-heading');
    const back = el('button', 'university-detail-back', uiText('← กลับ')); back.type = 'button'; back.dataset.action = 'back';
    const row = el('div', 'university-detail-title-row'); row.append(el('h2', '', title));
    header.append(back, row);
    return header;
  }

  function field(parent, label, value, wide = false) {
    if (value === undefined || value === null || String(value).trim() === '') return;
    const item = el('div', 'university-detail-field');
    if (wide) item.classList.add('is-wide');
    item.append(el('dt', '', label), el('dd', '', value)); parent.append(item);
  }

  function showPage(page, totalPages) {
    pager.hidden = totalPages <= 1;
    previous.disabled = page <= 1;
    next.disabled = page >= totalPages;
    pageLabel.textContent = uiFormat`หน้า ${page} / ${totalPages}`;
  }

  function showRootLoading() {
    content.replaceChildren(empty(uiText('กำลังโหลดข้อมูลจากระบบ…')));
    pager.hidden = true;
    setStatus(uiText('กำลังโหลดข้อมูลจากระบบ…'));
  }

  async function renderUniversityList() {
    const requestId = ++state.request;
    showRootLoading();
    try {
      const result = await api.list({ q: state.query, type: state.type, province: state.province, page: state.page, limit: state.limit });
      if (requestId !== state.request || state.tab !== 'universities' || state.stack.length !== 1) return;
      content.replaceChildren();
      result.items.forEach((item) => content.append(universityCard(item)));
      if (!result.items.length) content.append(empty(uiText('ไม่พบมหาวิทยาลัยที่ตรงกับคำค้น')));
      const page = Number(result.pagination.page) || state.page;
      const totalPages = Number(result.pagination.totalPages) || 1;
      showPage(page, totalPages);
      setStatus(uiFormat`แสดง ${result.items.length} รายการ จาก ${Number(result.pagination.total) || 0} มหาวิทยาลัย`);
    } catch (error) {
      if (requestId !== state.request) return;
      content.replaceChildren(empty(uiText('โหลดข้อมูลมหาวิทยาลัยไม่ได้ กรุณาลองใหม่')));
      pager.hidden = true;
      reportApiFailure(error, 'university-list', '/api/v1/universities');
      setStatus(error.message || uiText('โหลดข้อมูลมหาวิทยาลัยไม่ได้'), true);
    }
  }

  function normalizeName(value) { return String(value || '').trim().toLocaleLowerCase('th-TH'); }

  async function loadCatalog() {
    if (state.catalog) return state.catalog;
    setStatus(uiText('กำลังโหลดคณะและหลักสูตรจากระบบ…'));
    state.catalog = await api.loadCatalog();
    return state.catalog;
  }

  async function renderCatalogRoot() {
    const requestId = ++state.request;
    showRootLoading();
    try {
      const catalog = await loadCatalog();
      if (requestId !== state.request || state.tab === 'universities') return;
      content.replaceChildren(); pager.hidden = true;
      const groups = new Map();
      if (state.tab === 'faculties') {
        catalog.faculties.forEach((faculty) => {
          const title = faculty.name || faculty.nameEn;
          if (!title) return;
          const key = normalizeName(title);
          if (!groups.has(key)) groups.set(key, { title, entries: [] });
          groups.get(key).entries.push(faculty);
        });
      } else {
        catalog.faculties.forEach((faculty) => faculty.programs.forEach((program) => {
          const title = program.name || program.nameEn;
          if (!title) return;
          const key = normalizeName(title);
          if (!groups.has(key)) groups.set(key, { title, entries: [] });
          groups.get(key).entries.push({ ...program, faculty, university: faculty.university });
        }));
      }
      const query = normalizeName(state.query);
      const items = [...groups.values()].filter((group) => !query || group.title.toLocaleLowerCase('th-TH').includes(query))
        .sort((a, b) => a.title.localeCompare(b.title, 'th'));
      items.forEach((group) => content.append(resultCard(group.title, uiFormat`${group.entries.length} รายการจากข้อมูลมหาวิทยาลัย`, 'group', normalizeName(group.title), state.tab === 'faculties' ? 'ค.' : 'ส.')));
      if (!items.length) content.append(empty(state.tab === 'faculties' ? uiText('ไม่พบคณะจากข้อมูลมหาวิทยาลัย') : uiText('ไม่พบสาขาจากข้อมูลมหาวิทยาลัย')));
      setStatus(uiFormat`แสดง ${items.length} ${state.tab === 'faculties' ? uiText('กลุ่มคณะ') : uiText('กลุ่มสาขา')} จาก API`);
    } catch (error) {
      if (requestId !== state.request) return;
      reportApiFailure(error, 'university-catalog', error?.path || '/api/v1/universities');
      content.replaceChildren(empty(uiText('โหลดคณะและหลักสูตรไม่ได้ กรุณาลองใหม่')));
      pager.hidden = true; setStatus(error.message || uiText('โหลดข้อมูลไม่ได้'), true);
    }
  }

  function allGroups(catalog) {
    const groups = new Map();
    if (state.tab === 'faculties') {
      catalog.faculties.forEach((faculty) => {
        const key = normalizeName(faculty.name || faculty.nameEn);
        if (!groups.has(key)) groups.set(key, { title: faculty.name || faculty.nameEn, entries: [] });
        groups.get(key).entries.push(faculty);
      });
    } else {
      catalog.faculties.forEach((faculty) => faculty.programs.forEach((program) => {
        const key = normalizeName(program.name || program.nameEn);
        if (!groups.has(key)) groups.set(key, { title: program.name || program.nameEn, entries: [] });
        groups.get(key).entries.push({ ...program, faculty, university: faculty.university });
      }));
    }
    return groups;
  }

  async function renderGroup(groupKey) {
    const requestId = ++state.request;
    content.replaceChildren(empty(uiText('กำลังโหลดข้อมูล…'))); pager.hidden = true;
    try {
      const catalog = await loadCatalog();
      if (requestId !== state.request) return;
      const group = allGroups(catalog).get(groupKey);
      content.replaceChildren();
      if (!group) { content.append(empty(uiText('ไม่พบข้อมูลในระบบ'))); return; }
      content.append(detailHeader(group.title));
      group.entries.forEach((entry) => {
        const university = state.tab === 'faculties' ? entry.university : entry.university;
        const id = state.tab === 'faculties' ? entry.id : entry.id;
        const subtitle = state.tab === 'faculties'
          ? `${university?.name || ''}${entry.programs.length ? uiFormat` · ${entry.programs.length} หลักสูตร` : ''}`
          : `${entry.faculty?.name || ''} · ${university?.name || ''}`;
        content.append(resultCard(state.tab === 'faculties' ? (university?.name || entry.name) : (entry.name || entry.nameEn), subtitle, state.tab === 'faculties' ? 'faculty' : 'program', id, state.tab === 'faculties' ? 'ม.' : 'ส.'));
      });
      if (!group.entries.length) content.append(empty(uiText('ไม่มีข้อมูลรายการนี้')));
      setStatus(uiFormat`แสดง ${group.entries.length} รายการจาก API`);
    } catch (error) {
      if (requestId === state.request) {
        reportApiFailure(error, 'university-group', error?.path || '/api/v1/universities/:id/programs');
        content.replaceChildren(empty(uiText('โหลดข้อมูลไม่ได้'))); setStatus(error.message, true);
      }
    }
  }

  // ใช้รายละเอียดหลักสูตรชุดเดียวกันในรายการสาขาของคณะ
  function programDetails(program) {
    const article = el('article', 'university-program-card');
    article.append(el('h4', 'university-result-title', program.name || program.nameEn));
    const programFields = el('dl', 'university-detail-fields');
    field(programFields, uiText('ชื่อภาษาอังกฤษ'), program.nameEn); field(programFields, uiText('ระดับปริญญา'), enumLabel(program.degreeLevel, degreeLabels));
    field(programFields, uiText('รูปแบบการศึกษา'), enumLabel(program.studyType, studyLabels)); field(programFields, uiText('ค่าเล่าเรียน'), formatTuition(program.tuitionFee));
    field(programFields, uiText('ระยะเวลา'), program.durationYears ? uiFormat`${program.durationYears} ปี` : '');
    field(programFields, uiText('รายละเอียด'), program.description, true); article.append(programFields);
    if (program.admissions.length) {
      article.append(el('h5', 'university-section-title', uiText('ข้อมูลรับสมัคร')));
      program.admissions.forEach((admission) => {
        const block = el('div', 'university-admission-item');
        const admissionFields = el('dl', 'university-detail-fields');
        field(admissionFields, uiText('ปีการศึกษา'), admission.academicYear); field(admissionFields, uiText('รอบ TCAS'), admission.roundName || tcasRoundLabels[admission.tcasRound] || (admission.tcasRound ? uiFormat`รอบ ${admission.tcasRound}` : ''));
        field(admissionFields, uiText('จำนวนรับ'), admission.quotaSeats); field(admissionFields, uiText('GPAX ขั้นต่ำ'), admission.minGpax);
        field(admissionFields, uiText('วิชาที่ใช้'), admission.requiredExams, true); field(admissionFields, uiText('เกณฑ์'), admission.criteriaSummary, true);
        block.append(admissionFields); addExternalLink(block, admission.applicationUrl, uiText('เปิดข้อมูลรับสมัคร ↗')); article.append(block);
      });
    }

    return article;
  }

  function facultyRow(faculty) {
    const button = el('button', 'university-faculty-row');
    button.type = 'button';
    button.dataset.action = 'faculty';
    button.dataset.id = String(faculty.id);
    button.append(el('span', '', faculty.name || faculty.nameEn), el('span', 'university-detail-arrow', '→'));
    return button;
  }

  async function renderUniversityDetail(id) {
    const requestId = ++state.request;
    content.replaceChildren(empty(uiText('กำลังโหลดรายละเอียดจากระบบ…'))); pager.hidden = true; setStatus(uiText('กำลังโหลดรายละเอียดมหาวิทยาลัย…'));
    try {
      const [university, result] = await Promise.all([api.get(id), api.programs(id)]);
      if (requestId !== state.request) return;
      content.replaceChildren(detailHeader(university.name || university.nameEn));
      const summary = el('section', 'university-detail-summary university-overview-card');
      const links = el('div', 'university-overview-links');
      addExternalLink(links, university.websiteUrl, uiText('เว็บไซต์มหาวิทยาลัย ↗'));
      if (links.childElementCount) summary.append(links);
      const logoUrl = logoForUniversity(university);
      if (logoUrl) {
        const logo = document.createElement('img'); logo.className = 'university-detail-logo';
        logo.src = logoUrl; logo.alt = uiFormat`ตรา${university.name || university.nameEn}`;
        logo.addEventListener('error', () => logo.remove()); summary.append(logo);
      }
      const fields = el('dl', 'university-detail-fields');
      field(fields, uiText('ชื่อภาษาไทย'), university.name); field(fields, uiText('ชื่อภาษาอังกฤษ'), university.nameEn);
      field(fields, uiText('ประเภท'), labels[university.type] || university.type); field(fields, uiText('จังหวัด'), university.province);
      field(fields, uiText('รายละเอียด'), university.description); field(fields, uiText('จำนวนคณะ'), university.facultyCount);
      field(fields, uiText('จำนวนหลักสูตร'), university.programCount);
      summary.append(fields);
      content.append(summary);
      content.append(el('h3', 'university-section-title', uiText('คณะและหลักสูตร')));
      if (!result.faculties.length) content.append(empty(uiText('ยังไม่มีข้อมูลคณะและหลักสูตรจากระบบ')));
      const facultyList = el('div', 'university-faculty-list');
      result.faculties.forEach((faculty) => facultyList.append(facultyRow(faculty)));
      content.append(facultyList);
      setStatus(uiFormat`โหลดข้อมูลจริงแล้ว · ${result.faculties.length} คณะ`);
    } catch (error) {
      if (requestId === state.request) {
        const missing = error?.status === 404;
        content.replaceChildren(detailHeader(uiText('รายละเอียดมหาวิทยาลัย')), empty(missing ? uiText('ไม่พบมหาวิทยาลัยนี้ในระบบ') : uiText('โหลดรายละเอียดไม่ได้ กรุณาลองใหม่')));
        reportApiFailure(error, 'university-detail', error?.path || `/api/v1/universities/${id}`);
        setStatus(missing ? uiText('ไม่พบรหัสมหาวิทยาลัยนี้') : (error.message || uiText('โหลดรายละเอียดไม่ได้')), true);
      }
    }
  }

  async function renderFacultyDetail(id) {
    const requestId = ++state.request;
    content.replaceChildren(empty(uiText('กำลังโหลดสาขาและข้อมูลรับสมัคร…')));
    pager.hidden = true;
    try {
      const catalog = await loadCatalog();
      if (requestId !== state.request) return;
      const entry = catalog.faculties.find((item) => item.id === String(id));
      if (!entry) { content.replaceChildren(empty(uiText('ไม่พบคณะในระบบ'))); return; }
      // รายชื่อคณะเป็นข้อมูลย่อ ต้องโหลดหลักสูตรพร้อมข้อมูลรับสมัครแยกเมื่อเปิดคณะ
      const result = await api.programs(entry.university.id, { facultyId: id });
      if (requestId !== state.request) return;
      const details = result.faculties.find((item) => item.id === String(id));
      const faculty = details ? { ...details, university: entry.university } : null;
      if (!faculty) { content.replaceChildren(empty(uiText('ไม่พบคณะในระบบ'))); return; }
      const header = detailHeader(faculty.name || faculty.nameEn);
      const titleRow = header.querySelector('.university-detail-title-row');
      titleRow.classList.add('university-faculty-title-row');
      titleRow.append(el('p', 'university-faculty-university', faculty.university.name));
      if (faculty.description) header.append(el('p', 'university-faculty-description', faculty.description));
      content.replaceChildren(header);
      content.append(el('h3', 'university-section-title', uiFormat`สาขาทั้งหมด ${faculty.programs.length} สาขา`));
      const programList = el('div', 'university-program-list');
      faculty.programs.forEach((program) => {
        const section = el('details', 'university-program-accordion');
        section.append(el('summary', '', program.name || program.nameEn), programDetails(program));
        programList.append(section);
      });
      content.append(programList);
      if (!faculty.programs.length) content.append(empty(uiText('ยังไม่มีข้อมูลหลักสูตร')));
      setStatus(uiFormat`แสดง ${faculty.programs.length} หลักสูตรจาก API`);
    } catch (error) {
      if (requestId !== state.request) return;
      reportApiFailure(error, 'faculty-detail', error?.path || '/api/v1/universities/:id/programs');
      content.replaceChildren(detailHeader(uiText('รายละเอียดคณะ')), empty(uiText('โหลดสาขาและข้อมูลรับสมัครไม่ได้ กรุณาลองใหม่')));
      setStatus(error.message || uiText('โหลดรายละเอียดคณะไม่ได้'), true);
    }
  }

  async function renderProgramDetail(id) {
    const requestId = ++state.request;
    const catalog = await loadCatalog();
    if (requestId !== state.request) return;
    let found = null;
    for (const faculty of catalog.faculties) {
      const program = faculty.programs.find((item) => item.id === String(id));
      if (program) { found = { program, faculty }; break; }
    }
    if (!found) { content.replaceChildren(empty(uiText('ไม่พบหลักสูตรในระบบ'))); return; }
    const { program, faculty } = found;
    content.replaceChildren(detailHeader(program.name || program.nameEn));
    const summary = el('section', 'university-detail-summary'); const fields = el('dl', 'university-detail-fields');
    field(fields, uiText('มหาวิทยาลัย'), faculty.university.name); field(fields, 'คณะ', faculty.name);
    field(fields, uiText('ระดับปริญญา'), enumLabel(program.degreeLevel, degreeLabels)); field(fields, uiText('รูปแบบการศึกษา'), enumLabel(program.studyType, studyLabels));
    field(fields, uiText('ค่าเล่าเรียน'), formatTuition(program.tuitionFee)); field(fields, uiText('ระยะเวลา'), program.durationYears ? uiFormat`${program.durationYears} ปี` : '');
    field(fields, uiText('รายละเอียด'), program.description, true); summary.append(fields); content.append(summary);
    program.admissions.forEach((admission) => {
      const block = el('section', 'university-detail-summary university-admission-summary'); const admissionFields = el('dl', 'university-detail-fields');
      field(admissionFields, uiText('ปีการศึกษา'), admission.academicYear); field(admissionFields, uiText('รอบ TCAS'), admission.roundName || tcasRoundLabels[admission.tcasRound] || (admission.tcasRound ? uiFormat`รอบ ${admission.tcasRound}` : ''));
      field(admissionFields, uiText('จำนวนรับ'), admission.quotaSeats); field(admissionFields, uiText('GPAX ขั้นต่ำ'), admission.minGpax);
      field(admissionFields, uiText('วิชาที่ใช้'), admission.requiredExams, true); field(admissionFields, uiText('เกณฑ์'), admission.criteriaSummary, true);
      block.append(admissionFields); addExternalLink(block, admission.applicationUrl, uiText('เปิดข้อมูลรับสมัคร ↗')); content.append(block);
    });
    setStatus(uiText('แสดงรายละเอียดหลักสูตรจาก API'));
  }

  async function renderCurrent() {
    if (state.invalidId) {
      state.request += 1; pager.hidden = true;
      content.replaceChildren(detailHeader(uiText('รายละเอียดมหาวิทยาลัย')), empty(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง')));
      reportApiFailure({ status: 400, code: 'INVALID_ID' }, 'university-detail', '/api/v1/universities/:id');
      setStatus(uiText('เปิดรายละเอียดไม่ได้: รหัสมหาวิทยาลัยไม่ถูกต้อง'), true); explorer.classList.add('is-detail');
      return;
    }
    if (state.stack.length > 1) {
      const view = state.stack[state.stack.length - 1];
      if (view.type === 'university') return renderUniversityDetail(view.id);
      if (view.type === 'group') return renderGroup(view.key);
      if (view.type === 'faculty') return renderFacultyDetail(view.id);
      if (view.type === 'program') return renderProgramDetail(view.id);
    }
    explorer.classList.remove('is-detail');
    return state.tab === 'universities' ? renderUniversityList() : renderCatalogRoot();
  }

  function switchTab(tab) {
    state.tab = tab; state.page = 1; state.stack = [{ type: 'root' }];
    tabs.forEach((button) => {
      const active = button.dataset.universityTab === tab;
      button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
    });
    search.placeholder = tab === 'universities' ? uiText('ค้นหามหาวิทยาลัย') : tab === 'faculties' ? uiText('ค้นหาคณะจากข้อมูลจริง') : uiText('ค้นหาสาขาจากข้อมูลจริง');
    search.setAttribute('aria-label', search.placeholder);
    panel.setAttribute('aria-labelledby', `university-tab-${tab}`);
    writeRoute({ id: '' });
    renderCurrent();
  }

  tabs.forEach((button, index) => {
    button.addEventListener('click', () => switchTab(button.dataset.universityTab));
    button.addEventListener('keydown', (event) => {
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;
      else return;
      event.preventDefault(); tabs[nextIndex].focus(); switchTab(tabs[nextIndex].dataset.universityTab);
    });
  });
  search.addEventListener('input', () => {
    state.query = search.value.trim().slice(0, 100); state.page = 1;
    writeRoute();
    window.clearTimeout(search._uniGoTimer);
    search._uniGoTimer = window.setTimeout(renderCurrent, 220);
  });
  previous.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; writeRoute(); renderCurrent(); } });
  next.addEventListener('click', () => { state.page += 1; writeRoute(); renderCurrent(); });

  content.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'back') {
      if (state.stack[state.stack.length - 1]?.type === 'university' && window.history.state?.uniGoUniversityDetail) {
        window.history.back(); return;
      }
      if (state.stack.length > 1) state.stack.pop();
      state.invalidId = false;
      writeRoute({ id: '' });
      explorer.classList.toggle('is-detail', state.stack.length > 1);
      renderCurrent(); return;
    }
    if (button.dataset.action === 'university') {
      const id = String(button.dataset.id);
      if (!/^[1-9]\d{0,9}$/.test(id) || BigInt(id) > 4294967295n) return;
      state.stack.push({ type: 'university', id }); writeRoute({ push: true, id });
    }
    else if (button.dataset.action === 'group') state.stack.push({ type: 'group', key: button.dataset.id });
    else if (button.dataset.action === 'faculty') state.stack.push({ type: 'faculty', id: String(button.dataset.id) });
    else if (button.dataset.action === 'program') state.stack.push({ type: 'program', id: String(button.dataset.id) });
    else return;
    explorer.classList.add('is-detail'); renderCurrent();
  });

  window.addEventListener('popstate', () => { readRoute(); renderCurrent(); });
  readRoute();
  renderCurrent();
}());
