// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   readRoute, loadCatalog
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   routeUrl, writeRoute, reportApiFailure, resultCard
//   logoForUniversity, universityCard, enumLabel, empty
//   detailHeader, field, normalizeName, allGroups
//   programDetails, facultyRow
// แสดงผลและสร้างส่วนหน้าจอ
//   el, formatTuition, showPage, showRootLoading
//   renderUniversityList, renderCatalogRoot, renderGroup, renderUniversityDetail
//   renderFacultyDetail, renderProgramDetail, renderCurrent
// บันทึกและเปลี่ยนข้อมูล
//   setStatus, addExternalLink
// ตรวจข้อมูลและสิทธิ์
//   safeUrl
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   switchTab

// ค้นหามหาวิทยาลัย คณะ และแสดงรายละเอียดสาขา
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoUniversityApi ไว้ใน api
  const api = window.UniGoUniversityApi;
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tabs
  const tabs = [...document.querySelectorAll('[data-university-tab]')];
  // หาส่วนของหน้าเว็บที่ตรงกับ “#university-search” จาก document แล้วเก็บไว้ใน search
  const search = document.querySelector('#university-search');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#university-results-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#university-results-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#university-panel” จาก document แล้วเก็บไว้ใน panel
  const panel = document.querySelector('#university-panel');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#university-view-content” จาก document แล้วเก็บไว้ใน content
  const content = document.querySelector('#university-view-content');
  // หาส่วนของหน้าเว็บที่ตรงกับ “.university-explorer” จาก document แล้วเก็บไว้ใน explorer
  const explorer = document.querySelector('.university-explorer');
  // ถ้า api เป็นค่าว่างหรือ false หรือ search เป็นค่าว่างหรือ false หรือ content เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!api || !search || !content) return;

  // เก็บ ออบเจ็กต์ที่รวม public, autonomous, private, rajabhat, rajamangala ไว้ใน labels
  const labels = { public: uiText('รัฐ'), autonomous: uiText('ในกำกับรัฐ'), private: uiText('เอกชน'), rajabhat: uiText('ราชภัฏ'), rajamangala: uiText('ราชมงคล') };
  // เก็บ ออบเจ็กต์ที่รวม bachelor, master, doctoral ไว้ใน degreeLabels
  const degreeLabels = { bachelor: uiText('ปริญญาตรี'), master: uiText('ปริญญาโท'), doctoral: uiText('ปริญญาเอก') };
  // เก็บ ออบเจ็กต์ที่รวม regular, special, international ไว้ใน studyLabels
  const studyLabels = { regular: uiText('ภาคปกติ'), special: uiText('ภาคพิเศษ'), international: uiText('หลักสูตรนานาชาติ') };
  // เก็บ ออบเจ็กต์ที่รวม 1, 2, 3, 4 ไว้ใน tcasRoundLabels
  const tcasRoundLabels = { 1: uiText('รอบ 1 Portfolio'), 2: uiText('รอบ 2 Quota'), 3: uiText('รอบ 3 Admission'), 4: uiText('รอบ 4 Direct Admission') };
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน universityLogos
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
  // เก็บ ออบเจ็กต์ที่รวม tab, query, type, province, page, limit และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน state
  const state = { tab: 'universities', query: '', type: '', province: '', page: 1, limit: 10, request: 0, catalog: null, stack: [{ type: 'root' }], invalidId: false };
  // สร้างแท็ก “nav” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน pager
  const pager = document.createElement('nav');
  // กำหนดคลาสให้ pager เพื่อใช้จัดหน้าตาด้วย CSS
  pager.className = 'university-pagination';
  // กำหนดคุณสมบัติ “aria-label” ของ pager เป็น uiText('แบ่งหน้ารายการมหาวิทยาลัย')
  pager.setAttribute('aria-label', uiText('แบ่งหน้ารายการมหาวิทยาลัย'));
  // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน previous
  const previous = document.createElement('button');
  // เปลี่ยนชนิดของ previous เป็น “button”
  previous.type = 'button'; previous.textContent = uiText('ก่อนหน้า'); previous.disabled = true;
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน pageLabel
  const pageLabel = document.createElement('span');
  // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน next
  const next = document.createElement('button');
  // เปลี่ยนชนิดของ next เป็น “button”
  next.type = 'button'; next.textContent = uiText('ถัดไป'); next.disabled = true;
  // เพิ่ม previous, pageLabel, next ลงใน pager
  pager.append(previous, pageLabel, next);
  // เรียก content.after() โดยส่ง pager
  content.after(pager);

  // อ่านตัวกรองและรายการที่ต้องเปิดจาก URL
  function readRoute() {
    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(window.location.href);
    // เก็บ ค่า url.searchParams ไว้ใน params
    const params = url.searchParams;
    // เก็บ คัดลอกข้อมูลบางช่วงจาก (params.get('q') || '').trim() โดยไม่ลบต้นฉบับ ไว้ใน state.query
    state.query = (params.get('q') || '').trim().slice(0, 100);
    // เปลี่ยนชนิดของ state เป็น “”
    state.type = '';
    // เก็บ “” ไว้ใน state.province
    state.province = '';
    // เรียก Number() โดยส่ง params.get('page') || 1 แล้วเก็บผลไว้ใน requestedPage
    const requestedPage = Number(params.get('page') || 1);
    // เก็บ ค่าที่เลือกตามเงื่อนไข Number.isSafeInteger(requestedPage) เป็นจริงหรือมีค่า และ requestedPage มากกว่า 0 ไว้ใน state.page
    state.page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    // เก็บ อ่านค่า “view” จากเงื่อนไขใน URL ไว้ใน requestedTab
    const requestedTab = params.get('view');
    // เก็บ ค่าที่เลือกตามเงื่อนไข ['universities', 'faculties', 'subjects'].includes(requestedTab) เป็นจริงหรือมีค่า ไว้ใน state.tab
    state.tab = ['universities', 'faculties', 'subjects'].includes(requestedTab) ? requestedTab : 'universities';
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน state.stack
    state.stack = [{ type: 'root' }];
    // เก็บ false ไว้ใน state.invalidId
    state.invalidId = false;
    // ถ้า params.has('id') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (params.has('id')) {
      // เก็บ อ่านค่า “id” จากเงื่อนไขใน URL ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน id
      const id = params.get('id') || '';
      // ถ้า /^[1-9]\d{0,9}$/.test(id) เป็นค่าว่างหรือ false หรือ BigInt(id) มากกว่า 4294967295 ให้ทำคำสั่งในเงื่อนไขนี้
      if (!/^[1-9]\d{0,9}$/.test(id) || BigInt(id) > 4294967295n) state.invalidId = true;
      else state.stack.push({ type: 'university', id });
      // เก็บ “universities” ไว้ใน state.tab
      state.tab = 'universities';
    }
    // เติมค่าของช่อง search ด้วย ค่า state.query
    search.value = state.query;
    // ทำคำสั่งด้านในทีละรายการของ tabs
    tabs.forEach((button) => {
      // เก็บ button.dataset.universityTab === state.tab ไว้ใน active
      const active = button.dataset.universityTab === state.tab;
      // สลับคลาส “is-active” ของ button เพื่ออัปเดตหน้าตาหรือสถานะ
      button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
    });
    // เก็บ ค่าที่เลือกตามเงื่อนไข state.tab เท่ากับ “universities” ไว้ใน search.placeholder
    search.placeholder = state.tab === 'universities' ? uiText('ค้นหามหาวิทยาลัย') : state.tab === 'faculties' ? uiText('ค้นหาคณะจากข้อมูลจริง') : uiText('ค้นหาสาขาจากข้อมูลจริง');
    // กำหนดคุณสมบัติ “aria-label” ของ search เป็น search.placeholder
    search.setAttribute('aria-label', search.placeholder);
    // กำหนดคุณสมบัติ “aria-labelledby” ของ panel เป็น `university-tab-${state.tab}`
    panel.setAttribute('aria-labelledby', `university-tab-${state.tab}`);
    // สลับคลาส “is-detail” ของ explorer เพื่ออัปเดตหน้าตาหรือสถานะ
    explorer.classList.toggle('is-detail', state.invalidId || state.stack.length > 1);
  }

  // สร้าง URL ตามหน้ารายละเอียดและตัวกรองปัจจุบัน
  function routeUrl(id = '') {
    // ค่าที่รับมา: id = รหัสรายการ

    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(window.location.href);
    // เก็บ ค่า url.searchParams ไว้ใน params
    const params = url.searchParams;
    // อ่าน ['id', 'q', 'type', 'province', 'page', 'view'] ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of ['id', 'q', 'type', 'province', 'page', 'view']) params.delete(key);
    // ถ้า id เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (id) params.set('id', String(id));
    // ถ้า state.query เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.query) params.set('q', state.query);
    // ถ้า state.type เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.type) params.set('type', state.type);
    // ถ้า state.province เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.province) params.set('province', state.province);
    // ถ้า state.page มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.page > 1) params.set('page', String(state.page));
    // ถ้า state.tab ไม่เท่ากับ “universities” และ id เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.tab !== 'universities' && !id) params.set('view', state.tab);
    // เรียก params.toString() แล้วเก็บผลไว้ใน query
    const query = params.toString();
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
  }

  // อัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
  function writeRoute({ push = false, id = state.stack[state.stack.length - 1]?.type === 'university' ? state.stack[state.stack.length - 1].id : '' } = {}) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ push, id

    // เก็บ ค่าที่เลือกตามเงื่อนไข push เป็นจริงหรือมีค่า ไว้ใน method
    const method = push ? 'pushState' : 'replaceState';
    // เก็บ ออบเจ็กต์ที่รวม uniGoUniversityDetail ไว้ใน historyState
    const historyState = { ...(window.history.state || {}), uniGoUniversityDetail: Boolean(push && id) };
    // เรียก window.history[method]() โดยส่ง historyState, “”, routeUrl(id)
    window.history[method](historyState, '', routeUrl(id));
  }

  // สร้างองค์ประกอบพร้อมคลาสและข้อความ
  function el(tag, className, text) {
    // ค่าที่รับมา: tag / className / text = ข้อความที่ต้องแสดงหรือบันทึก

    // สร้างแท็ก tag ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน node
    const node = document.createElement(tag);
    // ถ้า className เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (className) node.className = className;
    // ถ้า text ไม่เท่ากับ undefined และ text ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (text !== undefined && text !== null) node.textContent = String(text);
    // ส่งค่าใน node กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return node;
  }

  // แสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
  function setStatus(message, error = false) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / error = ข้อผิดพลาดที่เกิดขึ้น

    // นำค่า message ไปแสดงเป็นข้อความใน status
    status.textContent = message;
    // สลับคลาส “is-error” ของ status เพื่ออัปเดตหน้าตาหรือสถานะ
    status.classList.toggle('is-error', error);
  }

  // ส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
  function reportApiFailure(error, operation, path) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / operation = ชื่อขั้นตอนที่กำลังทำ / path = เส้นทางที่จะเรียก

    // เรียก Number() โดยส่ง error?.status ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน statusCode
    const statusCode = Number(error?.status) || 0;
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof error?.code เท่ากับ “string” และ /^[A-Z0-9_]{1,50}$/.test(error.code) เป็นจริงหรือมีค่า ไว้ใน code
    const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
      ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR');
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent('unigo-api-diagnostic', { detail: {
      operation, method: 'GET', path: error?.path || path, status: statusCode, code,
    } }));
  }

  // ตรวจลิงก์ให้เป็นเว็บไซต์ที่เปิดได้
  function safeUrl(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value ไม่เท่ากับ “string” หรือ value.trim() เป็นค่าว่างหรือ false ให้ส่ง '' กลับไปทันที
    if (typeof value !== 'string' || !value.trim()) return '';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
      const url = new URL(value, window.location.origin);
      // ส่ง ค่าที่เลือกตามเงื่อนไข ['https:', 'http:'].includes(url.protocol) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  }

  // เพิ่มลิงก์เว็บไซต์ภายนอกเมื่อมี URL ที่ถูกต้อง
  function addExternalLink(parent, value, text) {
    // ค่าที่รับมา: parent = องค์ประกอบแม่ที่รับเนื้อหา / value = ค่าที่ต้องการตรวจหรือใช้งาน / text = ข้อความที่ต้องแสดงหรือบันทึก

    // เรียก safeUrl() เพื่อตรวจลิงก์ให้เป็นเว็บไซต์ที่เปิดได้ แล้วเก็บผลไว้ใน href
    const href = safeUrl(value);
    // ถ้า href เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!href) return;
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน link
    const link = el('a', 'university-result-action', text);
    // กำหนดลิงก์ของ link เป็น ค่าใน href
    link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
    // เพิ่ม link ลงใน parent
    parent.append(link);
  }

  // สร้างแถวผลค้นหาพร้อมปุ่มเปิดรายละเอียด
  function resultCard(title, subtitle, action, id, mark = 'ม.', logoUrl = '') {
    // ค่าที่รับมา: title = ข้อความหัวเรื่อง / subtitle / action / id = รหัสรายการ / mark / logoUrl

    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน button
    const button = el('button', 'university-result-card');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button'; button.dataset.action = action; button.dataset.id = String(id);
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน emblem
    const emblem = el('span', 'university-result-mark'); emblem.setAttribute('aria-hidden', 'true');
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน fallback
    const fallback = el('span', 'university-logo-fallback', mark); emblem.append(fallback);
    // ถ้า logoUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (logoUrl) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img'); image.className = 'university-result-logo'; image.src = logoUrl; image.alt = '';
      // เมื่อเกิดเหตุการณ์ loadที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('load', () => { fallback.hidden = true; image.hidden = false; });
      // เมื่อเกิดเหตุการณ์ errorที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('error', () => { image.remove(); fallback.hidden = false; });
      // ตั้ง image.hidden เป็น true เพื่อซ่อนส่วนนี้
      image.hidden = true; emblem.append(image);
    }
    // เพิ่ม emblem ลงใน button
    button.append(emblem);
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน copy
    const copy = el('span', 'university-result-copy');
    // เพิ่ม el('strong', 'university-result-title', title), el('span', 'university-result-subtitle', subtitle || '') ลงใน copy
    copy.append(el('strong', 'university-result-title', title), el('span', 'university-result-subtitle', subtitle || ''));
    // เพิ่ม copy, el('span', 'university-result-action', uiText('ดูรายละเอียด →')) ลงใน button
    button.append(copy, el('span', 'university-result-action', uiText('ดูรายละเอียด →')));
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }

  // เลือกไฟล์ตรามหาวิทยาลัยให้ตรงกับข้อมูล
  function logoForUniversity(university) {
    // ค่าที่รับมา: university

    // แปลงแต่ละรายการใน String(university.shortName || '').split(/[\/|·]/) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน shortNames
    const shortNames = String(university.shortName || '').split(/[\/|·]/).map((value) => value.trim().replace(/[.\s]/g, '').toUpperCase());
    // เรียก String(university.name || '').trim().toLocaleLowerCase() โดยส่ง “th-TH” แล้วเก็บผลไว้ใน name
    const name = String(university.name || '').trim().toLocaleLowerCase('th-TH');
    // เรียก String(university.nameEn || '').trim().toLocaleLowerCase() โดยส่ง “en” แล้วเก็บผลไว้ใน nameEn
    const nameEn = String(university.nameEn || '').trim().toLocaleLowerCase('en');
    // หาตัวแรกใน universityLogos ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน match
    const match = universityLogos.find((item) => shortNames.includes(item.code)
      || item.names.some((candidate) => candidate.toLocaleLowerCase('th-TH') === name || candidate.toLocaleLowerCase('en') === nameEn));
    // ถ้า match เป็นจริงหรือมีค่า ให้ส่ง `assets/images/universities/${match.file}` กลับไปทันที
    if (match) return `assets/images/universities/${match.file}`;
    // ส่ง เรียก safeUrl() เพื่อตรวจลิงก์ให้เป็นเว็บไซต์ที่เปิดได้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return safeUrl(university.logoUrl);
  }

  // สร้างการ์ดผลค้นหามหาวิทยาลัย
  function universityCard(university) {
    // ค่าที่รับมา: university

    // เก็บ คัดลอกข้อมูลบางช่วงจาก String(university.shortName || university.name || 'ม.').split(/[\/|·]/)[0].trim() โดยไม่ลบต้นฉบับ ถ้าเป็นค่าว่างหรือ false จึงใช้ “ม.” ไว้ใน mark
    const mark = String(university.shortName || university.name || 'ม.').split(/[\/|·]/)[0].trim().slice(0, 3) || 'ม.';
    // รวมข้อความใน [university.shortName, university.province, labels[university.type] || university.type].filter( โดยคั่นด้วย “ · ” แล้วเก็บไว้ใน secondary
    const secondary = [university.shortName, university.province, labels[university.type] || university.type].filter(Boolean).join(' · ');
    // เรียก resultCard() เพื่อสร้างแถวผลค้นหาพร้อมปุ่มเปิดรายละเอียด แล้วเก็บผลไว้ใน card
    const card = resultCard(university.name || university.nameEn, secondary, 'university', university.id, mark, logoForUniversity(university));
    // เพิ่มคลาส “university-api-card” ของ card เพื่ออัปเดตหน้าตาหรือสถานะ
    card.classList.add('university-api-card');
    // ส่งค่าใน card กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return card;
  }

  // แปลงค่าที่ระบบเก็บเป็นข้อความสำหรับแสดง
  function enumLabel(value, map) { return map[String(value || '').toLowerCase()] || value || ''; }

  // จัดตัวเลขค่าเล่าเรียนก่อนแสดง
  function formatTuition(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า value เท่ากับ undefined หรือ value เท่ากับ null หรือ String(value).trim() เท่ากับ “” ให้ส่ง '' กลับไปทันที
    if (value === undefined || value === null || String(value).trim() === '') return '';
    // เรียก Number() โดยส่ง value แล้วเก็บผลไว้ใน amount
    const amount = Number(value);
    // ส่ง ค่าที่เลือกตามเงื่อนไข Number.isFinite(amount) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Number.isFinite(amount) ? uiFormat`${new Intl.NumberFormat((window.UniGoPreferences?.locale || 'th-TH'), { maximumFractionDigits: 2 }).format(amount)} บาท` : String(value);
  }

  // สร้างข้อความสำหรับกรณีไม่มีข้อมูล
  function empty(message) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน box
    const box = el('div', 'university-empty-state');
    // เพิ่ม el('p', '', message) ลงใน box
    box.append(el('p', '', message));
    // ส่งค่าใน box กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return box;
  }

  // สร้างหัวข้อรายละเอียดพร้อมปุ่มกลับ
  function detailHeader(title) {
    // ค่าที่รับมา: title = ข้อความหัวเรื่อง

    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน header
    const header = el('header', 'university-detail-heading');
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน back
    const back = el('button', 'university-detail-back', uiText('← กลับ')); back.type = 'button'; back.dataset.action = 'back';
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน row
    const row = el('div', 'university-detail-title-row'); row.append(el('h2', '', title));
    // เพิ่ม back, row ลงใน header
    header.append(back, row);
    // ส่งค่าใน header กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return header;
  }

  // เพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
  function field(parent, label, value, wide = false) {
    // ค่าที่รับมา: parent = องค์ประกอบแม่ที่รับเนื้อหา / label = ข้อความหัวข้อ / value = ค่าที่ต้องการตรวจหรือใช้งาน / wide

    // ถ้า value เท่ากับ undefined หรือ value เท่ากับ null หรือ String(value).trim() เท่ากับ “” ให้จบฟังก์ชันตรงนี้
    if (value === undefined || value === null || String(value).trim() === '') return;
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน item
    const item = el('div', 'university-detail-field');
    // ถ้า wide เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (wide) item.classList.add('is-wide');
    // เพิ่ม el('dt', '', label), el('dd', '', value) ลงใน item
    item.append(el('dt', '', label), el('dd', '', value)); parent.append(item);
  }

  // แสดงหน้าที่เลือกและปรับปุ่มก่อนหน้ากับถัดไป
  function showPage(page, totalPages) {
    // ค่าที่รับมา: page = หมายเลขหน้า / totalPages

    // กำหนดว่าจะแสดงหรือซ่อน pager ตาม totalPages <= 1
    pager.hidden = totalPages <= 1;
    // เปิดหรือปิด previous ตาม page <= 1
    previous.disabled = page <= 1;
    // เปิดหรือปิด next ตาม page >= totalPages
    next.disabled = page >= totalPages;
    // ใส่ uiFormat`หน้า ${page} / ${totalPages}` เป็นข้อความที่แสดงใน pageLabel
    pageLabel.textContent = uiFormat`หน้า ${page} / ${totalPages}`;
  }

  // แสดงสถานะโหลดข้อมูลในหน้ารายการหลัก
  function showRootLoading() {
    // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('กำลังโหลดข้อมูลจากระบบ…'))
    content.replaceChildren(empty(uiText('กำลังโหลดข้อมูลจากระบบ…')));
    // ตั้ง pager.hidden เป็น true เพื่อซ่อนส่วนนี้
    pager.hidden = true;
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('กำลังโหลดข้อมูลจากระบบ…'));
  }

  // โหลดและแสดงมหาวิทยาลัยตามคำค้นและหน้าที่เลือก
  async function renderUniversityList() {
    // เก็บ ++state.request ไว้ใน requestId
    const requestId = ++state.request;
    // เรียก showRootLoading() เพื่อแสดงสถานะโหลดข้อมูลในหน้ารายการหลัก
    showRootLoading();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก api.list() โดยส่ง { q: state.query, type: state.type, province: state.province, page: state.page, limit: state.li และรอให้เสร็จ แล้วเก็บผลไว้ใน result
      const result = await api.list({ q: state.query, type: state.type, province: state.province, page: state.page, limit: state.limit });
      // ถ้า requestId ไม่เท่ากับ state.request หรือ state.tab ไม่เท่ากับ “universities” หรือ state.stack.length ไม่เท่ากับ 1 ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request || state.tab !== 'universities' || state.stack.length !== 1) return;
      // ล้างเนื้อหาที่อยู่ภายใน content
      content.replaceChildren();
      // ทำคำสั่งด้านในทีละรายการของ result.items
      result.items.forEach((item) => content.append(universityCard(item)));
      // ถ้า result.items.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!result.items.length) content.append(empty(uiText('ไม่พบมหาวิทยาลัยที่ตรงกับคำค้น')));
      // เรียก Number() โดยส่ง result.pagination.page ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า state.page แล้วเก็บผลไว้ใน page
      const page = Number(result.pagination.page) || state.page;
      // เรียก Number() โดยส่ง result.pagination.totalPages ถ้าเป็นค่าว่างหรือ false จึงใช้ 1 แล้วเก็บผลไว้ใน totalPages
      const totalPages = Number(result.pagination.totalPages) || 1;
      // เรียก showPage() เพื่อแสดงหน้าที่เลือกและปรับปุ่มก่อนหน้ากับถัดไป
      showPage(page, totalPages);
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiFormat`แสดง ${result.items.length} รายการ จาก ${Number(result.pagination.total) || 0} มหาวิทยาลัย`);
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('โหลดข้อมูลมหาวิทยาลัยไม่ได้ กรุณาลองใหม่'))
      content.replaceChildren(empty(uiText('โหลดข้อมูลมหาวิทยาลัยไม่ได้ กรุณาลองใหม่')));
      // ตั้ง pager.hidden เป็น true เพื่อซ่อนส่วนนี้
      pager.hidden = true;
      // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
      reportApiFailure(error, 'university-list', '/api/v1/universities');
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(error.message || uiText('โหลดข้อมูลมหาวิทยาลัยไม่ได้'), true);
    }
  }

  // จัดข้อความชื่อให้เทียบและรวมกลุ่มได้
  function normalizeName(value) { return String(value || '').trim().toLocaleLowerCase('th-TH'); }

  // โหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก
  async function loadCatalog() {
    // ถ้า state.catalog เป็นจริงหรือมีค่า ให้ส่ง state.catalog กลับไปทันที
    if (state.catalog) return state.catalog;
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('กำลังโหลดคณะและหลักสูตรจากระบบ…'));
    // เก็บ ผลจาก เรียก api.loadCatalog() เพื่อโหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก ไว้ใน state.catalog
    state.catalog = await api.loadCatalog();
    // ส่ง ค่า state.catalog กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return state.catalog;
  }

  // แสดงกลุ่มคณะหรือสาขาที่ค้นหาได้
  async function renderCatalogRoot() {
    // เก็บ ++state.request ไว้ใน requestId
    const requestId = ++state.request;
    // เรียก showRootLoading() เพื่อแสดงสถานะโหลดข้อมูลในหน้ารายการหลัก
    showRootLoading();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก loadCatalog() เพื่อโหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก แล้วเก็บผลไว้ใน catalog
      const catalog = await loadCatalog();
      // ถ้า requestId ไม่เท่ากับ state.request หรือ state.tab เท่ากับ “universities” ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request || state.tab === 'universities') return;
      // ล้างเนื้อหาที่อยู่ภายใน content
      content.replaceChildren(); pager.hidden = true;
      // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน groups
      const groups = new Map();
      // ถ้า state.tab เท่ากับ “faculties” ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.tab === 'faculties') {
        // ทำคำสั่งด้านในทีละรายการของ catalog.faculties
        catalog.faculties.forEach((faculty) => {
          // เก็บ ค่า faculty.name ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า faculty.nameEn ไว้ใน title
          const title = faculty.name || faculty.nameEn;
          // ถ้า title เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
          if (!title) return;
          // เรียก normalizeName() เพื่อจัดข้อความชื่อให้เทียบและรวมกลุ่มได้ แล้วเก็บผลไว้ใน key
          const key = normalizeName(title);
          // ถ้า groups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (!groups.has(key)) groups.set(key, { title, entries: [] });
          // เพิ่ม faculty ต่อท้ายรายการ groups.get(key).entries
          groups.get(key).entries.push(faculty);
        });
      } else {
        // ทำคำสั่งด้านในทีละรายการของ catalog.faculties
        catalog.faculties.forEach((faculty) => faculty.programs.forEach((program) => {
          // เก็บ ค่า program.name ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า program.nameEn ไว้ใน title
          const title = program.name || program.nameEn;
          // ถ้า title เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
          if (!title) return;
          // เรียก normalizeName() เพื่อจัดข้อความชื่อให้เทียบและรวมกลุ่มได้ แล้วเก็บผลไว้ใน key
          const key = normalizeName(title);
          // ถ้า groups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (!groups.has(key)) groups.set(key, { title, entries: [] });
          // เพิ่ม { ...program, faculty, university: faculty.university } ต่อท้ายรายการ groups.get(key).entries
          groups.get(key).entries.push({ ...program, faculty, university: faculty.university });
        }));
      }
      // เรียก normalizeName() เพื่อจัดข้อความชื่อให้เทียบและรวมกลุ่มได้ แล้วเก็บผลไว้ใน query
      const query = normalizeName(state.query);
      // เก็บ เรียงลำดับ [...groups.values()].filter((group) => !query || group.title.toLocaleLowerCase('th-TH').include ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน items
      const items = [...groups.values()].filter((group) => !query || group.title.toLocaleLowerCase('th-TH').includes(query))
        .sort((a, b) => a.title.localeCompare(b.title, 'th'));
      // ทำคำสั่งด้านในทีละรายการของ items
      items.forEach((group) => content.append(resultCard(group.title, uiFormat`${group.entries.length} รายการจากข้อมูลมหาวิทยาลัย`, 'group', normalizeName(group.title), state.tab === 'faculties' ? 'ค.' : 'ส.')));
      // ถ้า items.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!items.length) content.append(empty(state.tab === 'faculties' ? uiText('ไม่พบคณะจากข้อมูลมหาวิทยาลัย') : uiText('ไม่พบสาขาจากข้อมูลมหาวิทยาลัย')));
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiFormat`แสดง ${items.length} ${state.tab === 'faculties' ? uiText('กลุ่มคณะ') : uiText('กลุ่มสาขา')} จาก API`);
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
      reportApiFailure(error, 'university-catalog', error?.path || '/api/v1/universities');
      // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('โหลดคณะและหลักสูตรไม่ได้ กรุณาลองใหม่'))
      content.replaceChildren(empty(uiText('โหลดคณะและหลักสูตรไม่ได้ กรุณาลองใหม่')));
      // ตั้ง pager.hidden เป็น true เพื่อซ่อนส่วนนี้
      pager.hidden = true; setStatus(error.message || uiText('โหลดข้อมูลไม่ได้'), true);
    }
  }

  // รวมรายการชื่อคณะหรือสาขาที่ซ้ำกันเป็นกลุ่ม
  function allGroups(catalog) {
    // ค่าที่รับมา: catalog

    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน groups
    const groups = new Map();
    // ถ้า state.tab เท่ากับ “faculties” ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.tab === 'faculties') {
      // ทำคำสั่งด้านในทีละรายการของ catalog.faculties
      catalog.faculties.forEach((faculty) => {
        // เรียก normalizeName() เพื่อจัดข้อความชื่อให้เทียบและรวมกลุ่มได้ แล้วเก็บผลไว้ใน key
        const key = normalizeName(faculty.name || faculty.nameEn);
        // ถ้า groups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!groups.has(key)) groups.set(key, { title: faculty.name || faculty.nameEn, entries: [] });
        // เพิ่ม faculty ต่อท้ายรายการ groups.get(key).entries
        groups.get(key).entries.push(faculty);
      });
    } else {
      // ทำคำสั่งด้านในทีละรายการของ catalog.faculties
      catalog.faculties.forEach((faculty) => faculty.programs.forEach((program) => {
        // เรียก normalizeName() เพื่อจัดข้อความชื่อให้เทียบและรวมกลุ่มได้ แล้วเก็บผลไว้ใน key
        const key = normalizeName(program.name || program.nameEn);
        // ถ้า groups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!groups.has(key)) groups.set(key, { title: program.name || program.nameEn, entries: [] });
        // เพิ่ม { ...program, faculty, university: faculty.university } ต่อท้ายรายการ groups.get(key).entries
        groups.get(key).entries.push({ ...program, faculty, university: faculty.university });
      }));
    }
    // ส่งค่าใน groups กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return groups;
  }

  // แสดงมหาวิทยาลัยหรือหลักสูตรในกลุ่มที่เลือก
  async function renderGroup(groupKey) {
    // ค่าที่รับมา: groupKey

    // เก็บ ++state.request ไว้ใน requestId
    const requestId = ++state.request;
    // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('กำลังโหลดข้อมูล…'))
    content.replaceChildren(empty(uiText('กำลังโหลดข้อมูล…'))); pager.hidden = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก loadCatalog() เพื่อโหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก แล้วเก็บผลไว้ใน catalog
      const catalog = await loadCatalog();
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // เรียก allGroups(catalog).get() โดยส่ง groupKey แล้วเก็บผลไว้ใน group
      const group = allGroups(catalog).get(groupKey);
      // ล้างเนื้อหาที่อยู่ภายใน content
      content.replaceChildren();
      // ถ้า group เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!group) { content.append(empty(uiText('ไม่พบข้อมูลในระบบ'))); return; }
      // เพิ่ม detailHeader(group.title) ลงใน content
      content.append(detailHeader(group.title));
      // ทำคำสั่งด้านในทีละรายการของ group.entries
      group.entries.forEach((entry) => {
        // เก็บ ค่าที่เลือกตามเงื่อนไข state.tab เท่ากับ “faculties” ไว้ใน university
        const university = state.tab === 'faculties' ? entry.university : entry.university;
        // เก็บ ค่าที่เลือกตามเงื่อนไข state.tab เท่ากับ “faculties” ไว้ใน id
        const id = state.tab === 'faculties' ? entry.id : entry.id;
        // เก็บ ค่าที่เลือกตามเงื่อนไข state.tab เท่ากับ “faculties” ไว้ใน subtitle
        const subtitle = state.tab === 'faculties'
          ? `${university?.name || ''}${entry.programs.length ? uiFormat` · ${entry.programs.length} หลักสูตร` : ''}`
          : `${entry.faculty?.name || ''} · ${university?.name || ''}`;
        // เพิ่ม resultCard(state.tab === 'faculties' ? (university?.name || entry.name) : (entry.name || entry. ลงใน content
        content.append(resultCard(state.tab === 'faculties' ? (university?.name || entry.name) : (entry.name || entry.nameEn), subtitle, state.tab === 'faculties' ? 'faculty' : 'program', id, state.tab === 'faculties' ? 'ม.' : 'ส.'));
      });
      // ถ้า group.entries.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!group.entries.length) content.append(empty(uiText('ไม่มีข้อมูลรายการนี้')));
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiFormat`แสดง ${group.entries.length} รายการจาก API`);
    } catch (error) {
      // ถ้า requestId เท่ากับ state.request ให้ทำคำสั่งในเงื่อนไขนี้
      if (requestId === state.request) {
        // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
        reportApiFailure(error, 'university-group', error?.path || '/api/v1/universities/:id/programs');
        // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('โหลดข้อมูลไม่ได้'))
        content.replaceChildren(empty(uiText('โหลดข้อมูลไม่ได้'))); setStatus(error.message, true);
      }
    }
  }

  // ใช้รายละเอียดหลักสูตรชุดเดียวกันในรายการสาขาของคณะ
  function programDetails(program) {
    // ค่าที่รับมา: program

    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน article
    const article = el('article', 'university-program-card');
    // เพิ่ม el('h4', 'university-result-title', program.name || program.nameEn) ลงใน article
    article.append(el('h4', 'university-result-title', program.name || program.nameEn));
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน programFields
    const programFields = el('dl', 'university-detail-fields');
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(programFields, uiText('ชื่อภาษาอังกฤษ'), program.nameEn); field(programFields, uiText('ระดับปริญญา'), enumLabel(program.degreeLevel, degreeLabels));
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(programFields, uiText('รูปแบบการศึกษา'), enumLabel(program.studyType, studyLabels)); field(programFields, uiText('ค่าเล่าเรียน'), formatTuition(program.tuitionFee));
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(programFields, uiText('ระยะเวลา'), program.durationYears ? uiFormat`${program.durationYears} ปี` : '');
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(programFields, uiText('รายละเอียด'), program.description, true); article.append(programFields);
    // ถ้า program.admissions.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (program.admissions.length) {
      // เพิ่ม el('h5', 'university-section-title', uiText('ข้อมูลรับสมัคร')) ลงใน article
      article.append(el('h5', 'university-section-title', uiText('ข้อมูลรับสมัคร')));
      // ทำคำสั่งด้านในทีละรายการของ program.admissions
      program.admissions.forEach((admission) => {
        // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน block
        const block = el('div', 'university-admission-item');
        // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน admissionFields
        const admissionFields = el('dl', 'university-detail-fields');
        // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
        field(admissionFields, uiText('ปีการศึกษา'), admission.academicYear); field(admissionFields, uiText('รอบ TCAS'), admission.roundName || tcasRoundLabels[admission.tcasRound] || (admission.tcasRound ? uiFormat`รอบ ${admission.tcasRound}` : ''));
        // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
        field(admissionFields, uiText('จำนวนรับ'), admission.quotaSeats); field(admissionFields, uiText('GPAX ขั้นต่ำ'), admission.minGpax);
        // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
        field(admissionFields, uiText('วิชาที่ใช้'), admission.requiredExams, true); field(admissionFields, uiText('เกณฑ์'), admission.criteriaSummary, true);
        // เพิ่ม admissionFields ลงใน block
        block.append(admissionFields); addExternalLink(block, admission.applicationUrl, uiText('เปิดข้อมูลรับสมัคร ↗')); article.append(block);
      });
    }

    // ส่งค่าใน article กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return article;
  }

  // สร้างแถวคณะที่กดเข้าไปดูสาขาได้
  function facultyRow(faculty) {
    // ค่าที่รับมา: faculty

    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน button
    const button = el('button', 'university-faculty-row');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // เก็บ “faculty” ไว้ใน button.dataset.action
    button.dataset.action = 'faculty';
    // เรียก String() โดยส่ง faculty.id แล้วเก็บผลไว้ใน button.dataset.id
    button.dataset.id = String(faculty.id);
    // เพิ่ม el('span', '', faculty.name || faculty.nameEn), el('span', 'university-detail-arrow', '→') ลงใน button
    button.append(el('span', '', faculty.name || faculty.nameEn), el('span', 'university-detail-arrow', '→'));
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }

  // โหลดรายละเอียดมหาวิทยาลัยพร้อมรายชื่อคณะ
  async function renderUniversityDetail(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เช็กหมายเลขคำขอก่อนแสดงผล เพื่อไม่ให้ข้อมูลจากหน้าที่กดก่อนหน้าทับหน้าล่าสุด

    const requestId = ++state.request;
    // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('กำลังโหลดรายละเอียดจากระบบ…'))
    content.replaceChildren(empty(uiText('กำลังโหลดรายละเอียดจากระบบ…'))); pager.hidden = true; setStatus(uiText('กำลังโหลดรายละเอียดมหาวิทยาลัย…'));
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอรอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ แล้วเก็บผลไว้ใน [university, result]
      const [university, result] = await Promise.all([api.get(id), api.programs(id)]);
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // แทนเนื้อหาเดิมของ content ด้วย detailHeader(university.name || university.nameEn)
      content.replaceChildren(detailHeader(university.name || university.nameEn));
      // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน summary
      const summary = el('section', 'university-detail-summary university-overview-card');
      // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน links
      const links = el('div', 'university-overview-links');
      // เรียก addExternalLink() เพื่อเพิ่มลิงก์เว็บไซต์ภายนอกเมื่อมี URL ที่ถูกต้อง
      addExternalLink(links, university.websiteUrl, uiText('เว็บไซต์มหาวิทยาลัย ↗'));
      // ถ้า links.childElementCount เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (links.childElementCount) summary.append(links);
      // เรียก logoForUniversity() เพื่อเลือกไฟล์ตรามหาวิทยาลัยให้ตรงกับข้อมูล แล้วเก็บผลไว้ใน logoUrl
      const logoUrl = logoForUniversity(university);
      // ถ้า logoUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (logoUrl) {
        // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน logo
        const logo = document.createElement('img'); logo.className = 'university-detail-logo';
        // กำหนดลิงก์ของ logo เป็น ค่าใน logoUrl
        logo.src = logoUrl; logo.alt = uiFormat`ตรา${university.name || university.nameEn}`;
        // เมื่อเกิดเหตุการณ์ errorที่ logo ให้ทำคำสั่งในฟังก์ชันด้านใน
        logo.addEventListener('error', () => logo.remove()); summary.append(logo);
      }
      // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน fields
      const fields = el('dl', 'university-detail-fields');
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(fields, uiText('ชื่อภาษาไทย'), university.name); field(fields, uiText('ชื่อภาษาอังกฤษ'), university.nameEn);
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(fields, uiText('ประเภท'), labels[university.type] || university.type); field(fields, uiText('จังหวัด'), university.province);
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(fields, uiText('รายละเอียด'), university.description); field(fields, uiText('จำนวนคณะ'), university.facultyCount);
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(fields, uiText('จำนวนหลักสูตร'), university.programCount);
      // เพิ่ม fields ลงใน summary
      summary.append(fields);
      // เพิ่ม summary ลงใน content
      content.append(summary);
      // เพิ่ม el('h3', 'university-section-title', uiText('คณะและหลักสูตร')) ลงใน content
      content.append(el('h3', 'university-section-title', uiText('คณะและหลักสูตร')));
      // ถ้า result.faculties.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!result.faculties.length) content.append(empty(uiText('ยังไม่มีข้อมูลคณะและหลักสูตรจากระบบ')));
      // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน facultyList
      const facultyList = el('div', 'university-faculty-list');
      // ทำคำสั่งด้านในทีละรายการของ result.faculties
      result.faculties.forEach((faculty) => facultyList.append(facultyRow(faculty)));
      // เพิ่ม facultyList ลงใน content
      content.append(facultyList);
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiFormat`โหลดข้อมูลจริงแล้ว · ${result.faculties.length} คณะ`);
    } catch (error) {
      // ถ้า requestId เท่ากับ state.request ให้ทำคำสั่งในเงื่อนไขนี้
      if (requestId === state.request) {
        // เก็บ error?.status === 404 ไว้ใน missing
        const missing = error?.status === 404;
        // แทนเนื้อหาเดิมของ content ด้วย detailHeader(uiText('รายละเอียดมหาวิทยาลัย')), empty(missing ? uiText('ไม่พบมหาวิทยาลัยนี้ในระบบ') : uiText('โหลดรายละเอียดไม่ได้ กรุณาลองใหม่
        content.replaceChildren(detailHeader(uiText('รายละเอียดมหาวิทยาลัย')), empty(missing ? uiText('ไม่พบมหาวิทยาลัยนี้ในระบบ') : uiText('โหลดรายละเอียดไม่ได้ กรุณาลองใหม่')));
        // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
        reportApiFailure(error, 'university-detail', error?.path || `/api/v1/universities/${id}`);
        // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
        setStatus(missing ? uiText('ไม่พบรหัสมหาวิทยาลัยนี้') : (error.message || uiText('โหลดรายละเอียดไม่ได้')), true);
      }
    }
  }

  // โหลดคณะที่เลือกพร้อมสาขาและข้อมูลรับสมัคร
  async function renderFacultyDetail(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // รายชื่อคณะจากหน้าค้นหาเป็นข้อมูลย่อ ต้องโหลดหลักสูตรของคณะนี้อีกครั้งเพื่อให้ได้ข้อมูลรับสมัครครบ

    const requestId = ++state.request;
    // แทนเนื้อหาเดิมของ content ด้วย empty(uiText('กำลังโหลดสาขาและข้อมูลรับสมัคร…'))
    content.replaceChildren(empty(uiText('กำลังโหลดสาขาและข้อมูลรับสมัคร…')));
    // ตั้ง pager.hidden เป็น true เพื่อซ่อนส่วนนี้
    pager.hidden = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก loadCatalog() เพื่อโหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก แล้วเก็บผลไว้ใน catalog
      const catalog = await loadCatalog();
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // หาตัวแรกใน catalog.faculties ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน entry
      const entry = catalog.faculties.find((item) => item.id === String(id));
      // ถ้า entry เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!entry) { content.replaceChildren(empty(uiText('ไม่พบคณะในระบบ'))); return; }
      // รายชื่อคณะเป็นข้อมูลย่อ ต้องโหลดหลักสูตรพร้อมข้อมูลรับสมัครแยกเมื่อเปิดคณะ
      const result = await api.programs(entry.university.id, { facultyId: id });
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // หาตัวแรกใน result.faculties ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน details
      const details = result.faculties.find((item) => item.id === String(id));
      // เก็บ ค่าที่เลือกตามเงื่อนไข details เป็นจริงหรือมีค่า ไว้ใน faculty
      const faculty = details ? { ...details, university: entry.university } : null;
      // ถ้า faculty เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!faculty) { content.replaceChildren(empty(uiText('ไม่พบคณะในระบบ'))); return; }
      // เรียก detailHeader() เพื่อสร้างหัวข้อรายละเอียดพร้อมปุ่มกลับ แล้วเก็บผลไว้ใน header
      const header = detailHeader(faculty.name || faculty.nameEn);
      // หาส่วนของหน้าเว็บที่ตรงกับ “.university-detail-title-row” จาก header แล้วเก็บไว้ใน titleRow
      const titleRow = header.querySelector('.university-detail-title-row');
      // เพิ่มคลาส “university-faculty-title-row” ของ titleRow เพื่ออัปเดตหน้าตาหรือสถานะ
      titleRow.classList.add('university-faculty-title-row');
      // เพิ่ม el('p', 'university-faculty-university', faculty.university.name) ลงใน titleRow
      titleRow.append(el('p', 'university-faculty-university', faculty.university.name));
      // ถ้า faculty.description เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (faculty.description) header.append(el('p', 'university-faculty-description', faculty.description));
      // แทนเนื้อหาเดิมของ content ด้วย header
      content.replaceChildren(header);
      // เพิ่ม el('h3', 'university-section-title', uiFormat`สาขาทั้งหมด ${faculty.programs.length} สาขา`) ลงใน content
      content.append(el('h3', 'university-section-title', uiFormat`สาขาทั้งหมด ${faculty.programs.length} สาขา`));
      // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน programList
      const programList = el('div', 'university-program-list');
      // ทำคำสั่งด้านในทีละรายการของ faculty.programs
      faculty.programs.forEach((program) => {
        // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน section
        const section = el('details', 'university-program-accordion');
        // เพิ่ม el('summary', '', program.name || program.nameEn), programDetails(program) ลงใน section
        section.append(el('summary', '', program.name || program.nameEn), programDetails(program));
        // เพิ่ม section ลงใน programList
        programList.append(section);
      });
      // เพิ่ม programList ลงใน content
      content.append(programList);
      // ถ้า faculty.programs.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!faculty.programs.length) content.append(empty(uiText('ยังไม่มีข้อมูลหลักสูตร')));
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiFormat`แสดง ${faculty.programs.length} หลักสูตรจาก API`);
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.request) return;
      // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
      reportApiFailure(error, 'faculty-detail', error?.path || '/api/v1/universities/:id/programs');
      // แทนเนื้อหาเดิมของ content ด้วย detailHeader(uiText('รายละเอียดคณะ')), empty(uiText('โหลดสาขาและข้อมูลรับสมัครไม่ได้ กรุณาลองใหม่'))
      content.replaceChildren(detailHeader(uiText('รายละเอียดคณะ')), empty(uiText('โหลดสาขาและข้อมูลรับสมัครไม่ได้ กรุณาลองใหม่')));
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(error.message || uiText('โหลดรายละเอียดคณะไม่ได้'), true);
    }
  }

  // แสดงข้อมูลหลักสูตรและการสมัครของสาขาที่เลือก
  async function renderProgramDetail(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เก็บ ++state.request ไว้ใน requestId
    const requestId = ++state.request;
    // รอเรียก loadCatalog() เพื่อโหลดรายชื่อมหาวิทยาลัยและคณะมาใช้ค้นหาหรือเลือก แล้วเก็บผลไว้ใน catalog
    const catalog = await loadCatalog();
    // ถ้า requestId ไม่เท่ากับ state.request ให้จบฟังก์ชันตรงนี้
    if (requestId !== state.request) return;
    // เก็บ null ไว้ใน found
    let found = null;
    // อ่าน catalog.faculties ทีละรายการแล้วทำคำสั่งในลูป
    for (const faculty of catalog.faculties) {
      // หาตัวแรกใน faculty.programs ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน program
      const program = faculty.programs.find((item) => item.id === String(id));
      // ถ้า program เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (program) { found = { program, faculty }; break; }
    }
    // ถ้า found เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!found) { content.replaceChildren(empty(uiText('ไม่พบหลักสูตรในระบบ'))); return; }
    // เก็บค่าจาก found ไว้ใน { program, faculty }
    const { program, faculty } = found;
    // แทนเนื้อหาเดิมของ content ด้วย detailHeader(program.name || program.nameEn)
    content.replaceChildren(detailHeader(program.name || program.nameEn));
    // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน summary
    const summary = el('section', 'university-detail-summary'); const fields = el('dl', 'university-detail-fields');
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(fields, uiText('มหาวิทยาลัย'), faculty.university.name); field(fields, 'คณะ', faculty.name);
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(fields, uiText('ระดับปริญญา'), enumLabel(program.degreeLevel, degreeLabels)); field(fields, uiText('รูปแบบการศึกษา'), enumLabel(program.studyType, studyLabels));
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(fields, uiText('ค่าเล่าเรียน'), formatTuition(program.tuitionFee)); field(fields, uiText('ระยะเวลา'), program.durationYears ? uiFormat`${program.durationYears} ปี` : '');
    // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
    field(fields, uiText('รายละเอียด'), program.description, true); summary.append(fields); content.append(summary);
    // ทำคำสั่งด้านในทีละรายการของ program.admissions
    program.admissions.forEach((admission) => {
      // เรียก el() เพื่อสร้างองค์ประกอบพร้อมคลาสและข้อความ แล้วเก็บผลไว้ใน block
      const block = el('section', 'university-detail-summary university-admission-summary'); const admissionFields = el('dl', 'university-detail-fields');
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(admissionFields, uiText('ปีการศึกษา'), admission.academicYear); field(admissionFields, uiText('รอบ TCAS'), admission.roundName || tcasRoundLabels[admission.tcasRound] || (admission.tcasRound ? uiFormat`รอบ ${admission.tcasRound}` : ''));
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(admissionFields, uiText('จำนวนรับ'), admission.quotaSeats); field(admissionFields, uiText('GPAX ขั้นต่ำ'), admission.minGpax);
      // เรียก field() เพื่อเพิ่มหัวข้อและข้อมูล โดยข้ามค่าที่ไม่ได้ระบุ
      field(admissionFields, uiText('วิชาที่ใช้'), admission.requiredExams, true); field(admissionFields, uiText('เกณฑ์'), admission.criteriaSummary, true);
      // เพิ่ม admissionFields ลงใน block
      block.append(admissionFields); addExternalLink(block, admission.applicationUrl, uiText('เปิดข้อมูลรับสมัคร ↗')); content.append(block);
    });
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('แสดงรายละเอียดหลักสูตรจาก API'));
  }

  // เลือกแสดงหน้ารายการหรือรายละเอียดตามสถานะปัจจุบัน
  async function renderCurrent() {
    // ถ้า state.invalidId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.invalidId) {
      // ปรับค่า state.request ด้วย += 1
      state.request += 1; pager.hidden = true;
      // แทนเนื้อหาเดิมของ content ด้วย detailHeader(uiText('รายละเอียดมหาวิทยาลัย')), empty(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง'))
      content.replaceChildren(detailHeader(uiText('รายละเอียดมหาวิทยาลัย')), empty(uiText('รหัสมหาวิทยาลัยไม่ถูกต้อง')));
      // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
      reportApiFailure({ status: 400, code: 'INVALID_ID' }, 'university-detail', '/api/v1/universities/:id');
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('เปิดรายละเอียดไม่ได้: รหัสมหาวิทยาลัยไม่ถูกต้อง'), true); explorer.classList.add('is-detail');
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า state.stack.length มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.stack.length > 1) {
      // เก็บ ค่า state.stack[state.stack.length - 1] ไว้ใน view
      const view = state.stack[state.stack.length - 1];
      // ถ้า view.type เท่ากับ “university” ให้ส่ง renderUniversityDetail(view.id) กลับไปทันที
      if (view.type === 'university') return renderUniversityDetail(view.id);
      // ถ้า view.type เท่ากับ “group” ให้ส่ง renderGroup(view.key) กลับไปทันที
      if (view.type === 'group') return renderGroup(view.key);
      // ถ้า view.type เท่ากับ “faculty” ให้ส่ง renderFacultyDetail(view.id) กลับไปทันที
      if (view.type === 'faculty') return renderFacultyDetail(view.id);
      // ถ้า view.type เท่ากับ “program” ให้ส่ง renderProgramDetail(view.id) กลับไปทันที
      if (view.type === 'program') return renderProgramDetail(view.id);
    }
    // นำออกคลาส “is-detail” ของ explorer เพื่ออัปเดตหน้าตาหรือสถานะ
    explorer.classList.remove('is-detail');
    // ส่ง ค่าที่เลือกตามเงื่อนไข state.tab เท่ากับ “universities” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return state.tab === 'universities' ? renderUniversityList() : renderCatalogRoot();
  }

  // สลับหมวดมหาวิทยาลัย คณะ หรือสาขา แล้วโหลดรายการใหม่
  function switchTab(tab) {
    // ค่าที่รับมา: tab

    // เก็บค่าจาก tab ไว้ใน state.tab
    state.tab = tab; state.page = 1; state.stack = [{ type: 'root' }];
    // ทำคำสั่งด้านในทีละรายการของ tabs
    tabs.forEach((button) => {
      // เก็บ button.dataset.universityTab === tab ไว้ใน active
      const active = button.dataset.universityTab === tab;
      // สลับคลาส “is-active” ของ button เพื่ออัปเดตหน้าตาหรือสถานะ
      button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
    });
    // เก็บ ค่าที่เลือกตามเงื่อนไข tab เท่ากับ “universities” ไว้ใน search.placeholder
    search.placeholder = tab === 'universities' ? uiText('ค้นหามหาวิทยาลัย') : tab === 'faculties' ? uiText('ค้นหาคณะจากข้อมูลจริง') : uiText('ค้นหาสาขาจากข้อมูลจริง');
    // กำหนดคุณสมบัติ “aria-label” ของ search เป็น search.placeholder
    search.setAttribute('aria-label', search.placeholder);
    // กำหนดคุณสมบัติ “aria-labelledby” ของ panel เป็น `university-tab-${tab}`
    panel.setAttribute('aria-labelledby', `university-tab-${tab}`);
    // เรียก writeRoute() เพื่ออัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
    writeRoute({ id: '' });
    // เรียก renderCurrent() เพื่อเลือกแสดงหน้ารายการหรือรายละเอียดตามสถานะปัจจุบัน
    renderCurrent();
  }

  // ทำคำสั่งด้านในทีละรายการของ tabs
  tabs.forEach((button, index) => {
    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', () => switchTab(button.dataset.universityTab));
    // เมื่อกดแป้นพิมพ์ที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('keydown', (event) => {
      // เก็บค่าจาก index ไว้ใน nextIndex
      let nextIndex = index;
      // ถ้า event.key เท่ากับ “ArrowRight” ให้ทำคำสั่งในเงื่อนไขนี้
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;
      else return;
      // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
      event.preventDefault(); tabs[nextIndex].focus(); switchTab(tabs[nextIndex].dataset.universityTab);
    });
  });
  // เมื่อพิมพ์แก้ข้อมูลที่ search ให้ทำคำสั่งในฟังก์ชันด้านใน
  search.addEventListener('input', () => {
    // เก็บ คัดลอกข้อมูลบางช่วงจาก search.value.trim() โดยไม่ลบต้นฉบับ ไว้ใน state.query
    state.query = search.value.trim().slice(0, 100); state.page = 1;
    // เรียก writeRoute() เพื่ออัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
    writeRoute();
    // ยกเลิกงานที่ตั้งเวลาไว้ เพื่อไม่ให้ทำรายการเก่าซ้ำ
    window.clearTimeout(search._uniGoTimer);
    // เรียก window.setTimeout() โดยส่ง renderCurrent, 220 แล้วเก็บผลไว้ใน search._uniGoTimer
    search._uniGoTimer = window.setTimeout(renderCurrent, 220);
  });
  // เมื่อกดที่ previous ให้ทำคำสั่งในฟังก์ชันด้านใน
  previous.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; writeRoute(); renderCurrent(); } });
  // เมื่อกดที่ next ให้ทำคำสั่งในฟังก์ชันด้านใน
  next.addEventListener('click', () => { state.page += 1; writeRoute(); renderCurrent(); });

  // เมื่อกดที่ content ให้ทำคำสั่งในฟังก์ชันด้านใน
  content.addEventListener('click', (event) => {
    // เรียก event.target.closest() โดยส่ง “[data-action]” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('[data-action]');
    // ถ้า button เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!button) return;
    // ถ้า button.dataset.action เท่ากับ “back” ให้ทำคำสั่งในเงื่อนไขนี้
    if (button.dataset.action === 'back') {
      // ถ้า state.stack[state.stack.length - 1]?.type เท่ากับ “university” และ window.history.state?.uniGoUniversityDetail เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.stack[state.stack.length - 1]?.type === 'university' && window.history.state?.uniGoUniversityDetail) {
        // เรียก window.history.back()
        window.history.back(); return;
      }
      // ถ้า state.stack.length มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.stack.length > 1) state.stack.pop();
      // เก็บ false ไว้ใน state.invalidId
      state.invalidId = false;
      // เรียก writeRoute() เพื่ออัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
      writeRoute({ id: '' });
      // สลับคลาส “is-detail” ของ explorer เพื่ออัปเดตหน้าตาหรือสถานะ
      explorer.classList.toggle('is-detail', state.stack.length > 1);
      // เรียก renderCurrent() เพื่อเลือกแสดงหน้ารายการหรือรายละเอียดตามสถานะปัจจุบัน
      renderCurrent(); return;
    }
    // ถ้า button.dataset.action เท่ากับ “university” ให้ทำคำสั่งในเงื่อนไขนี้
    if (button.dataset.action === 'university') {
      // เรียก String() โดยส่ง button.dataset.id แล้วเก็บผลไว้ใน id
      const id = String(button.dataset.id);
      // ถ้า /^[1-9]\d{0,9}$/.test(id) เป็นค่าว่างหรือ false หรือ BigInt(id) มากกว่า 4294967295 ให้จบฟังก์ชันตรงนี้
      if (!/^[1-9]\d{0,9}$/.test(id) || BigInt(id) > 4294967295n) return;
      // เพิ่ม { type: 'university', id } ต่อท้ายรายการ state.stack
      state.stack.push({ type: 'university', id }); writeRoute({ push: true, id });
    }
    else if (button.dataset.action === 'group') state.stack.push({ type: 'group', key: button.dataset.id });
    else if (button.dataset.action === 'faculty') state.stack.push({ type: 'faculty', id: String(button.dataset.id) });
    else if (button.dataset.action === 'program') state.stack.push({ type: 'program', id: String(button.dataset.id) });
    else return;
    // เพิ่มคลาส “is-detail” ของ explorer เพื่ออัปเดตหน้าตาหรือสถานะ
    explorer.classList.add('is-detail'); renderCurrent();
  });

  // เมื่อเกิดเหตุการณ์ popstateที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('popstate', () => { readRoute(); renderCurrent(); });
  // เรียก readRoute() เพื่ออ่านตัวกรองและรายการที่ต้องเปิดจาก URL
  readRoute();
  // เรียก renderCurrent() เพื่อเลือกแสดงหน้ารายการหรือรายละเอียดตามสถานะปัจจุบัน
  renderCurrent();
}());
