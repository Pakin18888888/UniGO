// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   readRoute, load
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   writeRoute, reportApiFailure, resourceLink
// บันทึกและเปลี่ยนข้อมูล
//   setStatus
// แสดงผลและสร้างส่วนหน้าจอ
//   showInvalidDetailId, renderTabs, renderFilters, appendField
//   renderDetail, renderItems
// ตรวจข้อมูลและสิทธิ์
//   safeLink
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openDetail, closeDetail

// จัดหมวด ค้นหา กรองวิชา และเปิดรายละเอียดข้อสอบ
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoExamService ไว้ใน service
  const service = window.UniGoExamService;
  // หาส่วนของหน้าเว็บที่ตรงกับ “.exam-tabs” จาก document แล้วเก็บไว้ใน tabList
  const tabList = document.querySelector('.exam-tabs');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-panel” จาก document แล้วเก็บไว้ใน panel
  const panel = document.querySelector('#exam-panel');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-list-title” จาก document แล้วเก็บไว้ใน panelTitle
  const panelTitle = document.querySelector('#exam-list-title');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-records” จาก document แล้วเก็บไว้ใน recordsNode
  const recordsNode = document.querySelector('#exam-records');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-empty” จาก document แล้วเก็บไว้ใน emptyNode
  const emptyNode = document.querySelector('#exam-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-search” จาก document แล้วเก็บไว้ใน search
  const search = document.querySelector('#exam-search');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-pagination” จาก document แล้วเก็บไว้ใน pager
  const pager = document.querySelector('#exam-pagination');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-previous” จาก document แล้วเก็บไว้ใน previous
  const previous = document.querySelector('#exam-previous');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-next” จาก document แล้วเก็บไว้ใน next
  const next = document.querySelector('#exam-next');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-page-status” จาก document แล้วเก็บไว้ใน pageStatus
  const pageStatus = document.querySelector('#exam-page-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-detail-dialog” จาก document แล้วเก็บไว้ใน dialog
  const dialog = document.querySelector('#exam-detail-dialog');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-detail-title” จาก document แล้วเก็บไว้ใน dialogTitle
  const dialogTitle = document.querySelector('#exam-detail-title');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-detail-content” จาก document แล้วเก็บไว้ใน dialogContent
  const dialogContent = document.querySelector('#exam-detail-content');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-detail-close” จาก document แล้วเก็บไว้ใน detailClose
  const detailClose = document.querySelector('#exam-detail-close');
  // ถ้า service เป็นค่าว่างหรือ false หรือ tabList เป็นค่าว่างหรือ false หรือ recordsNode เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!service || !tabList || !recordsNode) return;

  // เก็บ ออบเจ็กต์ที่รวม categories, category, subject, query, page, limit และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน state
  const state = { categories: [], category: '', subject: '', query: '', page: 1, limit: 10, requestId: 0, detailRequestId: 0, detailId: '', invalidDetailId: false, timer: null, loading: false };

  // อ่านตัวกรองและรายการที่ต้องเปิดจาก URL
  function readRoute() {
    // เก็บ ค่า new URL(window.location.href).searchParams ไว้ใน params
    const params = new URL(window.location.href).searchParams;
    // เก็บ อ่านค่า “category” จากเงื่อนไขใน URL ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน state.category
    state.category = params.get('category') || '';
    // เก็บ คัดลอกข้อมูลบางช่วงจาก (params.get('subject') || '').trim() โดยไม่ลบต้นฉบับ ไว้ใน state.subject
    state.subject = (params.get('subject') || '').trim().slice(0, 100);
    // เก็บ คัดลอกข้อมูลบางช่วงจาก (params.get('q') || '').trim() โดยไม่ลบต้นฉบับ ไว้ใน state.query
    state.query = (params.get('q') || '').trim().slice(0, 100);
    // เรียก Number() โดยส่ง params.get('page') || 1 แล้วเก็บผลไว้ใน page
    const page = Number(params.get('page') || 1);
    // เก็บ ค่าที่เลือกตามเงื่อนไข Number.isSafeInteger(page) เป็นจริงหรือมีค่า และ page มากกว่า 0 ไว้ใน state.page
    state.page = Number.isSafeInteger(page) && page > 0 ? page : 1;
    // เก็บ อ่านค่า “id” จากเงื่อนไขใน URL ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน state.detailId
    state.detailId = params.get('id') || '';
    // เรียก Boolean() โดยส่ง state.detailId && !/^[1-9]\d{0,9}$/.test(state.detailId) แล้วเก็บผลไว้ใน state.invalidDetailId
    state.invalidDetailId = Boolean(state.detailId && !/^[1-9]\d{0,9}$/.test(state.detailId));
    // เติมค่าของช่อง search ด้วย ค่า state.query
    search.value = state.query;
  }

  // อัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
  function writeRoute({ push = false, id = state.detailId } = {}) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ push, id

    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(window.location.href);
    // เก็บ ค่า url.searchParams ไว้ใน params
    const params = url.searchParams;
    // อ่าน ['category', 'subject', 'q', 'page', 'id'] ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of ['category', 'subject', 'q', 'page', 'id']) params.delete(key);
    // ถ้า state.category เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.category) params.set('category', state.category);
    // ถ้า state.subject เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.subject) params.set('subject', state.subject);
    // ถ้า state.query เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.query) params.set('q', state.query);
    // ถ้า state.page มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.page > 1) params.set('page', String(state.page));
    // ถ้า id เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (id) params.set('id', String(id));
    // เรียก params.toString() แล้วเก็บผลไว้ใน query
    const query = params.toString();
    // เก็บ ค่าที่เลือกตามเงื่อนไข push เป็นจริงหรือมีค่า ไว้ใน method
    const method = push ? 'pushState' : 'replaceState';
    // เรียก window.history[method]() โดยส่ง { ...(window.history.state || {}), uniGoExamDetail: Boolean(push && id) }, “”, `${url.pathname}${query ? `?${query}` : ''}${url.hash}`
    window.history[method]({ ...(window.history.state || {}), uniGoExamDetail: Boolean(push && id) }, '', `${url.pathname}${query ? `?${query}` : ''}${url.hash}`);
  }

  // ส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
  function reportApiFailure(error, path, method = 'GET', statusOverride) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / path = เส้นทางที่จะเรียก / method = วิธีส่งคำขอ / statusOverride

    // เรียก Number() โดยส่ง statusOverride ?? error?.status ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน statusCode
    const statusCode = Number(statusOverride ?? error?.status) || 0;
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent('unigo-api-diagnostic', { detail: {
      operation: 'exam-library', method: error?.method || method, path: error?.path || path, status: statusCode,
      code: typeof error?.code === 'string' ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR'),
    } }));
  }

  // แสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
  function setStatus(message, isError = false) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / isError = ระบุว่าเป็นข้อผิดพลาดหรือข้อความทั่วไป

    // ถ้า message มีค่าให้แสดง emptyNode ถ้าค่าว่างหรือ false ให้ซ่อน
    emptyNode.hidden = !message;
    // นำค่า message ไปแสดงเป็นข้อความใน emptyNode
    emptyNode.textContent = message;
    // สลับคลาส “is-error” ของ emptyNode เพื่ออัปเดตหน้าตาหรือสถานะ
    emptyNode.classList.toggle('is-error', isError);
  }

  // แจ้งว่ารหัสข้อสอบในลิงก์ไม่ถูกต้อง
  function showInvalidDetailId() {
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('รหัสข้อสอบไม่ถูกต้อง'), true);
    // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
    reportApiFailure({ code: 'INVALID_ID' }, '/api/v1/exams/:id', 'GET', 400);
  }

  // ตรวจลิงก์ให้ใช้เฉพาะ HTTP หรือ HTTPS
  function safeLink(value) {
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

  // สร้างลิงก์เปิดแหล่งข้อมูลในแท็บใหม่
  function resourceLink(value, label) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / label = ข้อความหัวข้อ

    // เรียก safeLink() เพื่อตรวจลิงก์ให้ใช้เฉพาะ HTTP หรือ HTTPS แล้วเก็บผลไว้ใน href
    const href = safeLink(value);
    // ถ้า href เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!href) return null;
    // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
    const link = document.createElement('a');
    // กำหนดลิงก์ของ link เป็น ค่าใน href
    link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = label;
    // ส่งค่าใน link กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return link;
  }

  // แสดงหมวดข้อสอบและทำเครื่องหมายหมวดที่เลือก
  function renderTabs() {
    // ล้างเนื้อหาที่อยู่ภายใน tabList
    tabList.replaceChildren();
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tabs
    const tabs = [{ slug: '', name: uiText('ทั้งหมด') }, ...state.categories];
    // ทำคำสั่งด้านในทีละรายการของ tabs
    tabs.forEach((category, index) => {
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button'; button.className = `exam-tab${category.slug === state.category ? ' is-selected' : ''}`;
      // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน button.id
      button.id = `exam-tab-${category.slug ? String(category.slug).replace(/[^a-z0-9_-]/gi, '-') : 'all'}`;
      // เก็บ ค่า category.slug ไว้ใน button.dataset.examTab
      button.dataset.examTab = category.slug; button.setAttribute('role', 'tab');
      // กำหนดคุณสมบัติ “aria-selected” ของ button เป็น String(category.slug === state.category)
      button.setAttribute('aria-selected', String(category.slug === state.category));
      // กำหนดคุณสมบัติ “aria-controls” ของ button เป็น “exam-panel”
      button.setAttribute('aria-controls', 'exam-panel'); button.tabIndex = category.slug === state.category ? 0 : -1;
      // ใส่ ค่า category.name ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า category.slug เป็นข้อความที่แสดงใน button
      button.textContent = category.name || category.slug;
      // ถ้า index เป็นค่าว่างหรือ false และ panel.hasAttribute('aria-labelledby') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!index && !panel.hasAttribute('aria-labelledby')) panel.setAttribute('aria-labelledby', button.id);
      // เพิ่ม button ลงใน tabList
      tabList.append(button);
    });
    // หาตัวแรกใน [...tabList.querySelectorAll('[data-exam-tab]')] ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน active
    const active = [...tabList.querySelectorAll('[data-exam-tab]')].find((item) => item.dataset.examTab === state.category);
    // ถ้า active เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (active) panel.setAttribute('aria-labelledby', active.id);
  }

  // ตัวเลือกวิชาใช้ชุดรายวิชาเดิม และกรองผ่าน API ก่อนแบ่งหน้า
  const filter = document.querySelector('#exam-filter');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#exam-filter-options” จาก document แล้วเก็บไว้ใน filterOptions
  const filterOptions = document.querySelector('#exam-filter-options');
  // สร้างตัวเลือกวิชาตามหมวดข้อสอบที่ใช้อยู่
  function renderFilters() {
    // ล้างเนื้อหาที่อยู่ภายใน filterOptions
    filterOptions.replaceChildren();
    // เพิ่มตัวเลือกพร้อมการทำงานเมื่อเลือก
    const addOption = (label, subject, category) => {
      // ค่าที่รับมา: label = ข้อความหัวข้อ / subject / category = หมวดที่เลือก

      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button'; button.textContent = label;
      // สลับคลาส “is-selected” ของ button เพื่ออัปเดตหน้าตาหรือสถานะ
      button.classList.toggle('is-selected', state.subject === subject && (!subject || state.category === category));
      // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
      button.addEventListener('click', () => {
        // เก็บค่าจาก subject ไว้ใน state.subject
        state.subject = subject;
        // เก็บค่าจาก category ไว้ใน state.category
        state.category = category;
        // เก็บ 1 ไว้ใน state.page
        state.page = 1;
        // เก็บ false ไว้ใน filter.open
        filter.open = false;
        // สลับคลาส “has-selection” ของ filter เพื่ออัปเดตหน้าตาหรือสถานะ
        filter.classList.toggle('has-selection', Boolean(subject));
        // เรียก renderFilters() เพื่อสร้างตัวเลือกวิชาตามหมวดข้อสอบที่ใช้อยู่
        renderFilters(); renderTabs(); writeRoute({ id: '' }); load();
      });
      // เพิ่ม button ลงใน filterOptions
      filterOptions.append(button);
    };
    // เรียก addOption() โดยส่ง uiText('ทุกวิชา'), “”, state.category
    addOption(uiText('ทุกวิชา'), '', state.category);
    // ทำคำสั่งด้านในทีละรายการของ Object.entries(window.EXAM_LIBRARY_DATA?.subjects || {})
    Object.entries(window.EXAM_LIBRARY_DATA?.subjects || {}).forEach(([group, subjects]) => {
      // เรียก group.toLowerCase() แล้วเก็บผลไว้ใน slug
      const slug = group.toLowerCase();
      // ถ้า state.category เป็นจริงหรือมีค่า และ state.category.toLowerCase() ไม่เท่ากับ slug ให้จบฟังก์ชันตรงนี้
      if (state.category && state.category.toLowerCase() !== slug) return;
      // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน heading
      const heading = document.createElement('strong'); heading.textContent = group;
      // เพิ่ม heading ลงใน filterOptions
      filterOptions.append(heading);
      // ทำคำสั่งด้านในทีละรายการของ subjects
      subjects.forEach((subject) => addOption(subject.name, /^T(G|P)AT/.test(subject.id) ? subject.id : subject.name, slug));
    });
    // สลับคลาส “has-selection” ของ filter เพื่ออัปเดตหน้าตาหรือสถานะ
    filter.classList.toggle('has-selection', Boolean(state.subject));
  }
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => { if (!filter.contains(event.target)) filter.open = false; });

  // เพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
  function appendField(container, label, value) {
    // ค่าที่รับมา: container = พื้นที่ที่จะใส่เนื้อหา / label = ข้อความหัวข้อ / value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า value เท่ากับ undefined หรือ value เท่ากับ null หรือ String(value).trim() เท่ากับ “” ให้จบฟังก์ชันตรงนี้
    if (value === undefined || value === null || String(value).trim() === '') return;
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement('p');
    // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน strong
    const strong = document.createElement('strong'); strong.textContent = `${label}: `;
    // เพิ่ม strong, document.createTextNode(String(value)) ลงใน row
    row.append(strong, document.createTextNode(String(value))); container.append(row);
  }

  // แสดงข้อมูลข้อสอบในหน้าต่างรายละเอียด
  function renderDetail(exam) {
    // ค่าที่รับมา: exam = ข้อมูลข้อสอบ

    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน dialogTitle
    dialogTitle.textContent = `${exam.title || uiText('ข้อสอบ')}${exam.exam_year ? ` · ${exam.exam_year}` : ''}`;
    // ล้างเนื้อหาที่อยู่ภายใน dialogContent
    dialogContent.replaceChildren();
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('หมวดหมู่'), exam.category_name);
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('วิชา'), exam.subject);
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('ปี'), exam.exam_year);
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('ระดับความยาก'), exam.difficulty);
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('ระยะเวลา (นาที)'), exam.duration_minutes);
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('จำนวนข้อ'), exam.total_questions);
    // เรียก appendField() เพื่อเพิ่มหัวข้อและค่า โดยข้ามข้อมูลที่ว่าง
    appendField(dialogContent, uiText('รายละเอียด'), exam.summary);
    // ถ้า dialog.open เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!dialog.open) dialog.showModal();
    // เพิ่มคลาส “exam-detail-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
    document.documentElement.classList.add('exam-detail-open');
  }

  // โหลดข้อมูลล่าสุดก่อนเปิดหน้าต่างรายละเอียด
  async function openDetail(id, button = null, updateHistory = true) {
    // ค่าที่รับมา: id = รหัสรายการ / button = ปุ่มที่ต้องอัปเดต / updateHistory

    // จำรหัสและลำดับคำขอไว้ก่อนโหลด เพื่อข้ามผลตอบกลับเก่าหากผู้ใช้เปิดรายการอื่นไปแล้ว

    const key = String(id);
    // ถ้า /^[1-9]\d{0,9}$/.test(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!/^[1-9]\d{0,9}$/.test(key)) {
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('รหัสข้อสอบไม่ถูกต้อง'), true); reportApiFailure({ code: 'INVALID_ID' }, '/api/v1/exams/:id', 'GET', 400); return;
    }
    // เก็บ ++state.detailRequestId ไว้ใน requestId
    const requestId = ++state.detailRequestId;
    // ถ้า button เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (button) button.disabled = true;
    // เก็บค่าจาก key ไว้ใน state.detailId
    state.detailId = key; state.invalidDetailId = false;
    // ถ้า updateHistory เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (updateHistory) writeRoute({ push: true, id: key });
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก service.getExam() โดยส่ง key และรอให้เสร็จ แล้วเก็บผลไว้ใน exam
      const exam = await service.getExam(key);
      // ถ้า requestId ไม่เท่ากับ state.detailRequestId หรือ state.detailId ไม่เท่ากับ key ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.detailRequestId || state.detailId !== key) return;
      // เรียก renderDetail() เพื่อแสดงข้อมูลข้อสอบในหน้าต่างรายละเอียด
      renderDetail(exam);
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.detailRequestId ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.detailRequestId) return;
      // เก็บ error?.status === 404 ไว้ใน missing
      const missing = error?.status === 404;
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(missing ? uiText('ไม่พบข้อสอบรายการนี้') : (error.message || uiText('โหลดรายละเอียดข้อสอบไม่ได้')), true);
      // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
      reportApiFailure(error, `/api/v1/exams/${key}`);
    } finally { if (button) button.disabled = false; }
  }

  // ปิดหน้าต่างและคืนรายการไปยังตำแหน่งเดิม
  function closeDetail() {
    // ถ้า window.history.state?.uniGoExamDetail เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (window.history.state?.uniGoExamDetail) { window.history.back(); return; }
    // ปรับค่า state.detailRequestId ด้วย += 1
    state.detailRequestId += 1; state.detailId = ''; state.invalidDetailId = false;
    // เรียก writeRoute() เพื่ออัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
    writeRoute({ id: '' });
    // ถ้า dialog.open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (dialog.open) dialog.close();
  }

  // สร้างการ์ดข้อสอบจากรายการที่โหลดมา
  function renderItems(items) {
    // ค่าที่รับมา: items

    // ล้างเนื้อหาที่อยู่ภายใน recordsNode
    recordsNode.replaceChildren();
    // ถ้า items.length เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!items.length) return;
    // ทำคำสั่งด้านในทีละรายการของ items
    items.forEach((exam) => {
      // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
      const row = document.createElement('article'); row.className = 'exam-record';
      // เรียก String() โดยส่ง exam.id แล้วเก็บผลไว้ใน row.dataset.examId
      row.dataset.examId = String(exam.id);
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน copy
      const copy = document.createElement('div'); copy.className = 'exam-record-copy';
      // เก็บ 0 ไว้ใน copy.tabIndex
      copy.tabIndex = 0;
      // กำหนดคุณสมบัติ “role” ของ copy เป็น “button”
      copy.setAttribute('role', 'button');
      // กำหนดคุณสมบัติ “aria-label” ของ copy เป็น uiFormat`ดูรายละเอียดข้อสอบ ${exam.title || ''}`.trim()
      copy.setAttribute('aria-label', uiFormat`ดูรายละเอียดข้อสอบ ${exam.title || ''}`.trim());
      // เปิดรายละเอียดของรายการที่เลือก
      const openDetails = () => openDetail(exam.id);
      // เมื่อกดที่ copy ให้เรียก openDetails() ต่อ
      copy.addEventListener('click', openDetails);
      // เมื่อกดแป้นพิมพ์ที่ copy ให้ทำคำสั่งในฟังก์ชันด้านใน
      copy.addEventListener('keydown', (event) => {
        // ถ้า event.key ไม่เท่ากับ “Enter” และ event.key ไม่เท่ากับ “ ” ให้จบฟังก์ชันตรงนี้
        if (event.key !== 'Enter' && event.key !== ' ') return;
        // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
        event.preventDefault(); openDetails();
      });
      // สร้างแท็ก “h3” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
      const title = document.createElement('h3'); title.textContent = exam.title || uiText('ข้อสอบ');
      // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน meta
      const meta = document.createElement('p'); meta.className = 'exam-record-meta';
      // ใส่ รวมข้อความใน [ exam.category_name, exam.exam_year !== undefined && exam.exam_year !== null ? uiFormat`ปี ${e โดยคั่นด้วย “ · ” เป็นข้อความที่แสดงใน meta
      meta.textContent = [
        exam.category_name,
        exam.exam_year !== undefined && exam.exam_year !== null ? uiFormat`ปี ${exam.exam_year}` : '',
        exam.duration_minutes !== undefined && exam.duration_minutes !== null ? uiFormat`${exam.duration_minutes} นาที` : '',
        exam.total_questions !== undefined && exam.total_questions !== null ? uiFormat`${exam.total_questions} ข้อ` : '',
      ].filter(Boolean).join(' · ');
      // เพิ่ม title, meta ลงใน copy
      copy.append(title, meta);
      // ถ้า exam.subject เป็นจริงหรือมีค่า หรือ exam.summary เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (exam.subject || exam.summary) {
        // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน summary
        const summary = document.createElement('p'); summary.className = 'exam-record-summary';
        // ใส่ รวมข้อความใน [exam.subject, exam.summary].filter(Boolean) โดยคั่นด้วย “ · ” เป็นข้อความที่แสดงใน summary
        summary.textContent = [exam.subject, exam.summary].filter(Boolean).join(' · ');
        // เพิ่ม summary ลงใน copy
        copy.append(summary);
      }
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน actions
      const actions = document.createElement('div'); actions.className = 'exam-record-actions';
      // ถ้า typeof window.createSavedButton เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof window.createSavedButton === 'function') {
        // เพิ่ม window.createSavedButton({ type: 'exam', id: String(exam.id), iconOnly: true, title: title.text ลงใน actions
        actions.append(window.createSavedButton({ type: 'exam', id: String(exam.id), iconOnly: true, title: title.textContent, detail: exam.summary || exam.subject || '', url: safeLink(exam.file_url) || safeLink(exam.answer_key_url) || '' }));
      }
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน detail
      const detail = document.createElement('button'); detail.type = 'button'; detail.className = 'exam-record-link exam-record-detail'; detail.textContent = uiText('ดูรายละเอียดข้อสอบ');
      // เมื่อกดที่ detail ให้ทำคำสั่งในฟังก์ชันด้านใน
      detail.addEventListener('click', () => openDetail(exam.id, detail)); actions.append(detail);
      // เรียก resourceLink() เพื่อสร้างลิงก์เปิดแหล่งข้อมูลในแท็บใหม่ แล้วเก็บผลไว้ใน file
      const file = resourceLink(exam.file_url, uiText('เปิดแหล่งข้อสอบ ↗'));
      // ถ้า file เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (file) { file.className = 'exam-record-link exam-record-source'; actions.append(file); }
      // เรียก resourceLink() เพื่อสร้างลิงก์เปิดแหล่งข้อมูลในแท็บใหม่ แล้วเก็บผลไว้ใน answer
      const answer = resourceLink(exam.answer_key_url, uiText('เปิดเฉลย ↗'));
      // ถ้า answer เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (answer) { answer.className = 'exam-record-link exam-record-answer'; actions.append(answer); }
      // เพิ่ม detail ลงใน actions
      actions.append(detail);
      // เพิ่ม copy, actions ลงใน row
      row.append(copy, actions); recordsNode.append(row);
    });
  }

  // โหลดข้อสอบตามหมวด วิชา คำค้น และหน้าที่เลือก
  async function load() {
    // ส่งตัวกรองให้ระบบก่อนแบ่งหน้า เพื่อให้จำนวนรายการและหน้าถัดไปตรงกับวิชาที่เลือก

    const requestId = ++state.requestId;
    // เก็บ true ไว้ใน state.loading
    state.loading = true; recordsNode.replaceChildren(); setStatus(uiText('กำลังโหลดข้อสอบจากระบบ…')); pager.hidden = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เก็บ ค่า state.category ไว้ใน requestedCategory
      const requestedCategory = state.category;
      // รอเรียก service.listExams() โดยส่ง { category: state.category, subject: state.subject, q: state.query, page: state.page, limit: st และรอให้เสร็จ แล้วเก็บผลไว้ใน result
      const result = await service.listExams({ category: state.category, subject: state.subject, q: state.query, page: state.page, limit: state.limit });
      // ถ้า requestId ไม่เท่ากับ state.requestId ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.requestId) return;
      // ถ้า state.categories.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!state.categories.length) {
        // เก็บ ค่า result.categories ไว้ใน state.categories
        state.categories = result.categories;
        // ถ้า state.category เป็นจริงหรือมีค่า และ state.categories.some((item) => item.slug === state.category) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (state.category && !state.categories.some((item) => item.slug === state.category)) state.category = '';
        // เรียก renderTabs() เพื่อแสดงหมวดข้อสอบและทำเครื่องหมายหมวดที่เลือก
        renderTabs();
        // ถ้า state.category ไม่เท่ากับ requestedCategory ให้ทำคำสั่งในเงื่อนไขนี้
        if (state.category !== requestedCategory) { writeRoute({ id: '' }); return load(); }
      }
      // เรียก Number() โดยส่ง result.pagination.total ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน total
      const total = Number(result.pagination.total) || 0;
      // เรียก Number() โดยส่ง result.pagination.totalPages ถ้าเป็นค่าว่างหรือ false จึงใช้ 1 แล้วเก็บผลไว้ใน totalPages
      const totalPages = Number(result.pagination.totalPages) || 1;
      // ถ้า state.page มากกว่า totalPages และ state.page มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.page > totalPages && state.page > 1) {
        // เก็บค่าจาก totalPages ไว้ใน state.page
        state.page = totalPages; writeRoute({ id: '' }); return load();
      }
      // เรียก Number() โดยส่ง result.pagination.page ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า state.page แล้วเก็บผลไว้ใน currentPage
      const currentPage = Number(result.pagination.page) || state.page;
      // เรียก renderItems() เพื่อสร้างการ์ดข้อสอบจากรายการที่โหลดมา
      renderItems(result.items);
      // กำหนดว่าจะแสดงหรือซ่อน pager ตาม totalPages <= 1
      pager.hidden = totalPages <= 1;
      // เปิดหรือปิด previous ตาม currentPage <= 1
      previous.disabled = currentPage <= 1; next.disabled = currentPage >= totalPages;
      // ใส่ uiFormat`หน้า ${currentPage} / ${totalPages}` เป็นข้อความที่แสดงใน pageStatus
      pageStatus.textContent = uiFormat`หน้า ${currentPage} / ${totalPages}`;
      // เก็บ จำนวนสมาชิกหรือความยาวของ result.items ไว้ใน rendered
      const rendered = result.items.length;
      // เก็บ ค่าที่เลือกตามเงื่อนไข state.category เป็นจริงหรือมีค่า ไว้ใน categoryName
      const categoryName = state.category
        ? (state.categories.find((item) => item.slug === state.category)?.name || uiText('คลังข้อสอบ'))
        : uiText('ข้อสอบทั้งหมด');
      // ใส่ uiFormat`${categoryName} · แสดง ${rendered} จาก ${total} รายการ` เป็นข้อความที่แสดงใน panelTitle
      panelTitle.textContent = uiFormat`${categoryName} · แสดง ${rendered} จาก ${total} รายการ`;
      // ถ้า state.invalidDetailId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.invalidDetailId) showInvalidDetailId();
      else if (rendered > 0) setStatus('');
      else if (total > 0) {
        // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
        setStatus(uiFormat`ระบบรายงานว่ามี ${total} รายการ แต่ไม่ได้ส่งรายการข้อสอบกลับมา`, true);
        // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
        reportApiFailure({ code: 'EXAM_RESPONSE_INCONSISTENT' }, '/api/v1/exams', 'GET', 200);
      } else setStatus(state.query ? uiText('ไม่พบข้อสอบที่ตรงกับคำค้น') : (state.category ? uiText('ยังไม่มีข้อสอบในหมวดนี้') : uiText('ยังไม่มีข้อสอบในระบบ')));
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.requestId ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.requestId) return;
      // ล้างเนื้อหาที่อยู่ภายใน recordsNode
      recordsNode.replaceChildren(); setStatus(error.message || uiText('โหลดข้อสอบไม่ได้ กรุณาลองใหม่'), true);
      // เรียก reportApiFailure() เพื่อส่งข้อมูลข้อผิดพลาดให้ส่วนตรวจสอบของระบบ
      reportApiFailure(error, '/api/v1/exams');
      // ถ้า state.invalidDetailId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.invalidDetailId) showInvalidDetailId();
    } finally { if (requestId === state.requestId) state.loading = false; }
  }

  // เมื่อกดที่ tabList ให้ทำคำสั่งในฟังก์ชันด้านใน
  tabList.addEventListener('click', (event) => {
    // เรียก event.target.closest() โดยส่ง “[data-exam-tab]” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('[data-exam-tab]');
    // ถ้า button เป็นค่าว่างหรือ false หรือ button.dataset.examTab เท่ากับ state.category ให้จบฟังก์ชันตรงนี้
    if (!button || button.dataset.examTab === state.category) return;
    // เก็บ ค่า button.dataset.examTab ไว้ใน state.category
    state.category = button.dataset.examTab; state.subject = ''; renderFilters(); state.page = 1; state.detailId = ''; state.invalidDetailId = false; renderTabs(); writeRoute({ id: '' }); load();
  });
  // เมื่อกดแป้นพิมพ์ที่ tabList ให้ทำคำสั่งในฟังก์ชันด้านใน
  tabList.addEventListener('keydown', (event) => {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน buttons
    const buttons = [...tabList.querySelectorAll('[data-exam-tab]')];
    // เรียก buttons.indexOf() โดยส่ง document.activeElement แล้วเก็บผลไว้ใน index
    const index = buttons.indexOf(document.activeElement);
    // ถ้า index น้อยกว่า 0 ให้จบฟังก์ชันตรงนี้
    if (index < 0) return;
    // เก็บค่าจาก index ไว้ใน target
    let target = index;
    // ถ้า event.key เท่ากับ “ArrowRight” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowRight') target = (index + 1) % buttons.length;
    else if (event.key === 'ArrowLeft') target = (index - 1 + buttons.length) % buttons.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = buttons.length - 1;
    else return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault(); buttons[target]?.focus(); buttons[target]?.click();
  });
  // เมื่อพิมพ์แก้ข้อมูลที่ search ให้ทำคำสั่งในฟังก์ชันด้านใน
  search.addEventListener('input', () => {
    // เก็บ คัดลอกข้อมูลบางช่วงจาก search.value.trim() โดยไม่ลบต้นฉบับ ไว้ใน state.query
    state.query = search.value.trim().slice(0, 100); state.page = 1; state.invalidDetailId = false;
    // เรียก writeRoute() เพื่ออัปเดต URL ให้ตรงกับตัวกรองหรือรายละเอียดที่เปิดอยู่
    writeRoute({ id: '' });
    // ยกเลิกงานที่ตั้งเวลาไว้ เพื่อไม่ให้ทำรายการเก่าซ้ำ
    window.clearTimeout(state.timer); state.timer = window.setTimeout(load, 220);
  });
  document.querySelector('#exam-search-form')?.addEventListener('submit', (event) => { event.preventDefault(); window.clearTimeout(state.timer); load(); });
  // เมื่อกดที่ previous ให้ทำคำสั่งในฟังก์ชันด้านใน
  previous.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; state.invalidDetailId = false; writeRoute({ id: '' }); load(); } });
  // เมื่อกดที่ next ให้ทำคำสั่งในฟังก์ชันด้านใน
  next.addEventListener('click', () => { state.page += 1; state.invalidDetailId = false; writeRoute({ id: '' }); load(); });
  // เมื่อกดที่ detailClose ให้เรียก closeDetail() ต่อ
  detailClose.addEventListener('click', closeDetail);
  // เมื่อขอยกเลิกหน้าต่างที่ dialog ให้ทำคำสั่งในฟังก์ชันด้านใน
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  // เมื่อปิดหน้าต่างที่ dialog ให้ทำคำสั่งในฟังก์ชันด้านใน
  dialog.addEventListener('close', () => document.documentElement.classList.remove('exam-detail-open'));
  // เมื่อเกิดเหตุการณ์ popstateที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('popstate', () => {
    // เรียก readRoute() เพื่ออ่านตัวกรองและรายการที่ต้องเปิดจาก URL
    readRoute(); renderFilters(); state.detailRequestId += 1;
    // ถ้า dialog.open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (dialog.open) dialog.close();
    // เรียก load() เพื่อโหลดข้อสอบตามหมวด วิชา คำค้น และหน้าที่เลือก
    load();
    // ถ้า state.invalidDetailId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.invalidDetailId) {
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('รหัสข้อสอบไม่ถูกต้อง'), true); reportApiFailure({ code: 'INVALID_ID' }, '/api/v1/exams/:id', 'GET', 400);
    } else if (state.detailId) openDetail(state.detailId, null, false);
  });
  // เรียก readRoute() เพื่ออ่านตัวกรองและรายการที่ต้องเปิดจาก URL
  readRoute();
  // เรียก renderFilters() เพื่อสร้างตัวเลือกวิชาตามหมวดข้อสอบที่ใช้อยู่
  renderFilters();
  // เรียก load() เพื่อโหลดข้อสอบตามหมวด วิชา คำค้น และหน้าที่เลือก
  load();
  // ถ้า state.invalidDetailId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (state.invalidDetailId) {
    // เรียก showInvalidDetailId() เพื่อแจ้งว่ารหัสข้อสอบในลิงก์ไม่ถูกต้อง
    showInvalidDetailId();
  } else if (state.detailId) openDetail(state.detailId, null, false);
}());
