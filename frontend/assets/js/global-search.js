// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   recentSearches, remember, scheduleSearch, goToResults
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   close, open
// แสดงผลและสร้างส่วนหน้าจอ
//   render
// อ่านข้อมูลและเรียก API
//   searchNow

// เปิดช่องค้นหาส่วนกลางพร้อมประวัติและผลค้นหา
// Shared search reads users, posts and hashtags from their existing APIs.
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // หาส่วนของหน้าเว็บที่ตรงกับ “#global-search-input” จาก document แล้วเก็บไว้ใน input
  const input = document.querySelector('#global-search-input');
  // ถ้า input เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!input) return;
  // เรียก input.closest() โดยส่ง “.topbar-actions” แล้วเก็บผลไว้ใน host
  const host = input.closest('.topbar-actions');
  // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน searchToggle
  const searchToggle = document.createElement('button');
  // เปลี่ยนชนิดของ searchToggle เป็น “button”
  searchToggle.type = 'button';
  // กำหนดคลาสให้ searchToggle เพื่อใช้จัดหน้าตาด้วย CSS
  searchToggle.className = 'mobile-search-toggle';
  // กำหนดคุณสมบัติ “aria-label” ของ searchToggle เป็น uiText('ค้นหา')
  searchToggle.setAttribute('aria-label', uiText('ค้นหา'));
  // กำหนดคุณสมบัติ “aria-expanded” ของ searchToggle เป็น “false”
  searchToggle.setAttribute('aria-expanded', 'false');
  // ใส่โครงสร้าง HTML ที่เตรียมไว้ลงใน searchToggle
  searchToggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 5 5"></path></svg>';
  // แทรกไว้ด้านหน้า searchToggle ลงใน host
  host.prepend(searchToggle);
  // สร้างแท็ก “section” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน panel
  const panel = document.createElement('section');
  // เก็บ “global-search-panel” ไว้ใน panel.id
  panel.id = 'global-search-panel';
  // กำหนดคลาสให้ panel เพื่อใช้จัดหน้าตาด้วย CSS
  panel.className = 'global-search-panel';
  // กำหนดคุณสมบัติ “aria-label” ของ panel เป็น uiText('ผลการค้นหา')
  panel.setAttribute('aria-label', uiText('ผลการค้นหา'));
  // ตั้ง panel.hidden เป็น true เพื่อซ่อนส่วนนี้
  panel.hidden = true;
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน categories
  const categories = document.createElement('div');
  // กำหนดคลาสให้ categories เพื่อใช้จัดหน้าตาด้วย CSS
  categories.className = 'global-search-categories';
  // กำหนดคุณสมบัติ “role” ของ categories เป็น “group”
  categories.setAttribute('role', 'group');
  // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
  const status = document.createElement('p');
  // กำหนดคลาสให้ status เพื่อใช้จัดหน้าตาด้วย CSS
  status.className = 'global-search-status';
  // กำหนดคุณสมบัติ “role” ของ status เป็น “status”
  status.setAttribute('role', 'status');
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน list
  const list = document.createElement('div');
  // กำหนดคลาสให้ list เพื่อใช้จัดหน้าตาด้วย CSS
  list.className = 'global-search-results';
  // สร้างแท็ก “section” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน topicsSection
  const topicsSection = document.createElement('section');
  // กำหนดคลาสให้ topicsSection เพื่อใช้จัดหน้าตาด้วย CSS
  topicsSection.className = 'global-search-topics';
  // ตั้ง topicsSection.hidden เป็น true เพื่อซ่อนส่วนนี้
  topicsSection.hidden = true;
  // สร้างแท็ก “h2” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน topicsHeading
  const topicsHeading = document.createElement('h2');
  // ใส่ เรียก uiText() โดยส่ง “สำรวจหัวข้อ” เป็นข้อความที่แสดงใน topicsHeading
  topicsHeading.textContent = uiText('สำรวจหัวข้อ');
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน topicsList
  const topicsList = document.createElement('div');
  // กำหนดคลาสให้ topicsList เพื่อใช้จัดหน้าตาด้วย CSS
  topicsList.className = 'global-search-topics-list';
  // เพิ่ม topicsHeading, topicsList ลงใน topicsSection
  topicsSection.append(topicsHeading, topicsList);
  // เพิ่ม topicsSection, categories, status, list ลงใน panel
  panel.append(topicsSection, categories, status, list);
  // เพิ่ม panel ลงใน host
  host.append(panel);
  // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
  window.UniGoApi.request('/api/v1/hashtags/trending?limit=8').then(payload => {
    // เก็บ payload?.data?.hashtags ไว้ใน items
    const items = payload?.data?.hashtags;
    // ถ้า payload?.success ไม่เท่ากับ true หรือ Array.isArray(items) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (payload?.success !== true || !Array.isArray(items)) return;
    // ทำคำสั่งด้านในทีละรายการของ items
    items.forEach(item => {
      // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
      const link = document.createElement('a');
      // กำหนดลิงก์ของ link เป็น 'Search.html?q=' + encodeURIComponent('#' + item.name) + '&type=hashtag'
      link.href = 'Search.html?q=' + encodeURIComponent('#' + item.name) + '&type=hashtag';
      // ใส่ '#' + item.name เป็นข้อความที่แสดงใน link
      link.textContent = '#' + item.name;
      // เพิ่ม link ลงใน topicsList
      topicsList.append(link);
    });
    // ถ้า items.length มีค่าให้แสดง topicsSection ถ้าค่าว่างหรือ false ให้ซ่อน
    topicsSection.hidden = !items.length;
  }).catch(() => { topicsSection.hidden = true; });
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน backdrop
  const backdrop = document.createElement('div');
  // กำหนดคลาสให้ backdrop เพื่อใช้จัดหน้าตาด้วย CSS
  backdrop.className = 'global-search-backdrop';
  // ตั้ง backdrop.hidden เป็น true เพื่อซ่อนส่วนนี้
  backdrop.hidden = true;
  // เพิ่ม backdrop ลงใน document.body
  document.body.append(backdrop);
  // เมื่อกดที่ backdrop ให้เรียก close() ต่อ
  backdrop.addEventListener('click', close);
  // กำหนดคุณสมบัติ “aria-controls” ของ input เป็น panel.id
  input.setAttribute('aria-controls', panel.id);
  // กำหนดคุณสมบัติ “aria-expanded” ของ input เป็น “false”
  input.setAttribute('aria-expanded', 'false');
  // เก็บ “all” ไว้ใน category
  let category = 'all';
  // เก็บ 0 ไว้ใน sequence
  let sequence = 0;
  // เก็บ 0 ไว้ใน timer
  let timer = 0;
  // เก็บ “unigo-recent-searches” ไว้ใน storageKey
  const storageKey = 'unigo-recent-searches';
  // เก็บ ออบเจ็กต์ที่รวม people, post, hashtag, portfolio, exam, university ไว้ใน icons
  const icons = { people: 'portfolio.svg', post: 'comment.svg', hashtag: 'comment.svg', portfolio: 'portfolio.svg', exam: 'exam.svg', university: 'university.svg' };

  // อ่านคำค้นที่เคยบันทึกไว้ในเครื่อง
  function recentSearches() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // แปลงข้อความ JSON กลับเป็นข้อมูลที่ JavaScript ใช้ได้ แล้วเก็บไว้ใน values
      const values = JSON.parse(localStorage.getItem(storageKey) || '[]');
      // ส่ง ค่าที่เลือกตามเงื่อนไข Array.isArray(values) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return Array.isArray(values) ? values.filter((value) => typeof value === 'string').slice(0, 5) : [];
    } catch { return []; }
  }
  // เก็บคำค้นล่าสุดไว้ใช้แสดงประวัติ
  function remember(query) {
    // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ตัดช่องว่างหน้าและหลังข้อความใน query แล้วเก็บไว้ใน value
    const value = query.trim();
    // ถ้า value เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!value) return;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { localStorage.setItem(storageKey, JSON.stringify([value, ...recentSearches().filter((item) => item !== value)].slice(0, 5))); } catch { /* Search remains available without local history. */ }
  }
  // ปิดแถบค้นหาและยกเลิกงานค้นหาที่ค้างอยู่
  function close() {
    // ตั้ง panel.hidden เป็น true เพื่อซ่อนส่วนนี้
    panel.hidden = true;
    // ตั้ง backdrop.hidden เป็น true เพื่อซ่อนส่วนนี้
    backdrop.hidden = true;
    // นำออกคลาส “global-search-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
    document.documentElement.classList.remove('global-search-open');
    // กำหนดคุณสมบัติ “aria-expanded” ของ input เป็น “false”
    input.setAttribute('aria-expanded', 'false');
    // กำหนดคุณสมบัติ “aria-expanded” ของ searchToggle เป็น “false”
    searchToggle.setAttribute('aria-expanded', 'false');
    // นำออกคลาส “mobile-search-open” ของ host เพื่ออัปเดตหน้าตาหรือสถานะ
    host.classList.remove('mobile-search-open');
    // ปรับค่า sequence ด้วย += 1
    sequence += 1;
  }
  // เมื่อกดที่ searchToggle ให้ทำคำสั่งในฟังก์ชันด้านใน
  searchToggle.addEventListener('click', () => {
    // ถ้า host.classList.contains('mobile-search-open') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (host.classList.contains('mobile-search-open')) { close(); searchToggle.focus(); }
    else {
      // เพิ่มคลาส “mobile-search-open” ของ host เพื่ออัปเดตหน้าตาหรือสถานะ
      host.classList.add('mobile-search-open');
      // กำหนดคุณสมบัติ “aria-expanded” ของ searchToggle เป็น “true”
      searchToggle.setAttribute('aria-expanded', 'true');
      // ย้ายจุดกรอกหรือจุดกดไปที่ input เพื่อให้ใช้งานต่อได้ทันที
      input.focus();
    }
  });

  // นำข้อมูลปัจจุบันมาแสดงบนหน้า
  function render(items, messageText) {
    // ค่าที่รับมา: items / messageText

    // ล้างเนื้อหาที่อยู่ภายใน list
    list.replaceChildren();
    // นำค่า messageText ไปแสดงเป็นข้อความใน status
    status.textContent = messageText;
    // ถ้า input.value.trim() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!input.value.trim()) {
      // ตั้ง status.hidden เป็น true เพื่อซ่อนส่วนนี้
      status.hidden = true;
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน heading
      const heading = document.createElement('div');
      // กำหนดคลาสให้ heading เพื่อใช้จัดหน้าตาด้วย CSS
      heading.className = 'global-search-recent-heading';
      // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน headingText
      const headingText = document.createElement('strong');
      // ใส่ เรียก uiText() โดยส่ง “ค้นหาล่าสุด” เป็นข้อความที่แสดงใน headingText
      headingText.textContent = uiText('ค้นหาล่าสุด');
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน clear
      const clear = document.createElement('button');
      // เปลี่ยนชนิดของ clear เป็น “button”
      clear.type = 'button';
      // กำหนดคลาสให้ clear เพื่อใช้จัดหน้าตาด้วย CSS
      clear.className = 'global-search-clear';
      // ใส่ เรียก uiText() โดยส่ง “ล้างประวัติ” เป็นข้อความที่แสดงใน clear
      clear.textContent = uiText('ล้างประวัติ');
      // เมื่อกดที่ clear ให้ทำคำสั่งในฟังก์ชันด้านใน
      clear.addEventListener('click', () => {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { localStorage.removeItem(storageKey); } catch { /* Search still works without storage. */ }
        // เรียก render() เพื่อนำข้อมูลปัจจุบันมาแสดงบนหน้า
        render([], '');
      });
      // เพิ่ม headingText, clear ลงใน heading
      heading.append(headingText, clear);
      // เพิ่ม heading ลงใน list
      list.append(heading);
      // ทำคำสั่งด้านในทีละรายการของ recentSearches()
      recentSearches().forEach((query) => {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
        const button = document.createElement('button');
        // เปลี่ยนชนิดของ button เป็น “button”
        button.type = 'button';
        // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
        button.className = 'global-search-recent';
        // นำค่า query ไปแสดงเป็นข้อความใน button
        button.textContent = query;
        // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
        button.addEventListener('click', () => { input.value = query; searchNow(); });
        // เพิ่ม button ลงใน list
        list.append(button);
      });
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ตั้ง status.hidden เป็น false เพื่อแสดงส่วนนี้
    status.hidden = false;
    // ทำคำสั่งด้านในทีละรายการของ items || []
    (items || []).forEach((item) => {
      // สร้างแท็ก item.href ? 'a' : 'div' ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
      const row = document.createElement(item.href ? 'a' : 'div');
      // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
      row.className = 'global-search-result';
      // ถ้า item.href เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (item.href) {
        // กำหนดลิงก์ของ row เป็น ค่า item.href
        row.href = item.href;
        // เมื่อกดที่ row ให้ทำคำสั่งในฟังก์ชันด้านใน
        row.addEventListener('click', () => { remember(input.value); close(); });
      }
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน icon
      const icon = document.createElement('span');
      // กำหนดคลาสให้ icon เพื่อใช้จัดหน้าตาด้วย CSS
      icon.className = 'global-search-icon';
      // กำหนดคุณสมบัติ “aria-hidden” ของ icon เป็น “true”
      icon.setAttribute('aria-hidden', 'true');
      // ถ้า icons[item.type] เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (icons[item.type]) {
        // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
        const image = document.createElement('img');
        // กำหนดลิงก์ของ image เป็น 'assets/icons/' + icons[item.type]
        image.src = 'assets/icons/' + icons[item.type];
        // เก็บ “” ไว้ใน image.alt
        image.alt = '';
        // เพิ่ม image ลงใน icon
        icon.append(image);
      } else icon.textContent = '#';
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน copy
      const copy = document.createElement('span');
      // กำหนดคลาสให้ copy เพื่อใช้จัดหน้าตาด้วย CSS
      copy.className = 'global-search-copy';
      // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
      const title = document.createElement('strong');
      // ใส่ ค่า item.title เป็นข้อความที่แสดงใน title
      title.textContent = item.title;
      // สร้างแท็ก “small” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน detail
      const detail = document.createElement('small');
      // ใส่ ค่า item.detail ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน detail
      detail.textContent = item.detail || '';
      // สร้างแท็ก “small” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน kind
      const kind = document.createElement('small');
      // ใส่ ค่า window.UniGoSearch.types[item.type] เป็นข้อความที่แสดงใน kind
      kind.textContent = window.UniGoSearch.types[item.type];
      // เพิ่ม title, detail, kind ลงใน copy
      copy.append(title, detail, kind);
      // เพิ่ม icon, copy ลงใน row
      row.append(icon, copy);
      // เพิ่ม row ลงใน list
      list.append(row);
    });
  }

  // ค้นหาจากคำที่กรอกแล้วอัปเดตผลลัพธ์
  async function searchNow() {
    // ตัดช่องว่างหน้าและหลังข้อความใน input.value แล้วเก็บไว้ใน query
    const query = input.value.trim();
    // เก็บ ++sequence ไว้ใน current
    const current = ++sequence;
    // ถ้า query เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!query) { render([], ''); return; }
    // เรียก render() เพื่อนำข้อมูลปัจจุบันมาแสดงบนหน้า
    render([], uiText('กำลังค้นหา…'));
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก window.UniGoSearch.search() โดยส่ง query, category และรอให้เสร็จ แล้วเก็บผลไว้ใน result
      const result = await window.UniGoSearch.search(query, category);
      // ถ้า current ไม่เท่ากับ sequence ให้จบฟังก์ชันตรงนี้
      if (current !== sequence) return;
      // เรียก render() เพื่อนำข้อมูลปัจจุบันมาแสดงบนหน้า
      render(result.items, result.items.length ? uiText('ผลลัพธ์จากระบบจริง') : uiText('ไม่พบผลการค้นหา'));
      // ถ้า result.items.length เป็นค่าว่างหรือ false และ query.length มากกว่า 100 ให้ทำคำสั่งในเงื่อนไขนี้
      if (!result.items.length && query.length > 100) status.textContent = uiText('คำค้นหาต้องไม่เกิน 100 ตัวอักษร');
    } catch (error) {
      // ถ้า current ไม่เท่ากับ sequence ให้จบฟังก์ชันตรงนี้
      if (current !== sequence) return;
      // เรียก render() เพื่อนำข้อมูลปัจจุบันมาแสดงบนหน้า
      render([], error.message || uiText('ค้นหาไม่ได้ กรุณาลองใหม่'));
    }
  }

  // หน่วงการค้นหาเล็กน้อยระหว่างกำลังพิมพ์
  function scheduleSearch() {
    // ยกเลิกงานที่ตั้งเวลาไว้ เพื่อไม่ให้ทำรายการเก่าซ้ำ
    window.clearTimeout(timer);
    // เรียก window.setTimeout() โดยส่ง searchNow, 220 แล้วเก็บผลไว้ใน timer
    timer = window.setTimeout(searchNow, 220);
  }
  // เปิดหน้าผลค้นหาพร้อมคำค้นปัจจุบัน
  function goToResults() {
    // ถ้า input.value.trim() เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!input.value.trim()) return;
    // เรียก remember() เพื่อเก็บคำค้นล่าสุดไว้ใช้แสดงประวัติ
    remember(input.value);
    // กำหนดลิงก์ของ location เป็น 'Search.html?q=' + encodeURIComponent(input.value.trim()) + '&type=' + encodeURIComponent(categ
    location.href = 'Search.html?q=' + encodeURIComponent(input.value.trim()) + '&type=' + encodeURIComponent(category);
  }

  // ทำคำสั่งด้านในทีละรายการของ Object.entries({ all: uiText('ทั้งหมด'), ...window.UniGoSearch.types })
  Object.entries({ all: uiText('ทั้งหมด'), ...window.UniGoSearch.types }).forEach(([key, label]) => {
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // นำค่า label ไปแสดงเป็นข้อความใน button
    button.textContent = label;
    // เก็บค่าจาก key ไว้ใน button.dataset.category
    button.dataset.category = key;
    // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(key === category)
    button.setAttribute('aria-pressed', String(key === category));
    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', () => {
      // เก็บค่าจาก key ไว้ใน category
      category = key;
      // ทำคำสั่งด้านในทีละรายการของ categories.querySelectorAll('button')
      categories.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      // เรียก searchNow() เพื่อค้นหาจากคำที่กรอกแล้วอัปเดตผลลัพธ์
      searchNow();
    });
    // เพิ่ม button ลงใน categories
    categories.append(button);
  });
  // เปิดช่องค้นหาและแสดงประวัติหรือผลค้นหาปัจจุบัน
  function open() {
    // ถ้า panel.hidden เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (panel.hidden) {
      // ตั้ง panel.hidden เป็น false เพื่อแสดงส่วนนี้
      panel.hidden = false;
      // ตั้ง backdrop.hidden เป็น false เพื่อแสดงส่วนนี้
      backdrop.hidden = false;
      // เพิ่มคลาส “global-search-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
      document.documentElement.classList.add('global-search-open');
      // กำหนดคุณสมบัติ “aria-expanded” ของ input เป็น “true”
      input.setAttribute('aria-expanded', 'true');
    }
    // ถ้า input.value.trim() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!input.value.trim()) render([], '');
  }
  // เมื่อเกิดเหตุการณ์ focusที่ input ให้เรียก open() ต่อ
  input.addEventListener('focus', open);
  // เมื่อกดที่ input ให้เรียก open() ต่อ
  input.addEventListener('click', open);
  // เมื่อพิมพ์แก้ข้อมูลที่ input ให้ทำคำสั่งในฟังก์ชันด้านใน
  input.addEventListener('input', () => { open(); scheduleSearch(); });
  // เมื่อกดแป้นพิมพ์ที่ input ให้ทำคำสั่งในฟังก์ชันด้านใน
  input.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Enter” และ input.value.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Enter' && input.value.trim()) { event.preventDefault(); goToResults(); }
    // ถ้า event.key เท่ากับ “ArrowDown” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowDown') { event.preventDefault(); list.querySelector('a, button')?.focus(); }
  });
  // เมื่อกดแป้นพิมพ์ที่ host ให้ทำคำสั่งในฟังก์ชันด้านใน
  host.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { close(); searchToggle.focus(); }
  });
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => { if (!event.composedPath().includes(host)) close(); });
  // เมื่อเกิดเหตุการณ์ mousedownที่ panel ให้ทำคำสั่งในฟังก์ชันด้านใน
  panel.addEventListener('mousedown', (event) => { if (event.button === 0 && event.target.closest('a, button')) event.preventDefault(); });
}());
