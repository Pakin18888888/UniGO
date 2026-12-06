// เปิดแผงค้นหาใต้ Header พร้อมเลือกหมวดและจดจำคำค้นในเบราว์เซอร์
(function () {
  const input = document.querySelector('#global-search-input');
  const host = input.closest('.topbar-actions');
  const panel = document.createElement('section');
  panel.id = 'global-search-panel';
  panel.className = 'global-search-panel';
  panel.setAttribute('aria-label', 'ผลการค้นหาทั้งเว็บไซต์');
  panel.hidden = true;
  const categories = document.createElement('div');
  categories.className = 'global-search-categories';
  categories.setAttribute('role', 'group');
  categories.setAttribute('aria-label', 'หมวดค้นหา');
  const status = document.createElement('p');
  status.className = 'global-search-status';
  status.setAttribute('role', 'status');
  const list = document.createElement('div');
  list.className = 'global-search-results';
  panel.append(categories, status, list);
  host.append(panel);
  input.setAttribute('aria-controls', panel.id);
  input.setAttribute('aria-expanded', 'false');
  let items = [];
  let category = 'all';
  let loading = false;
  let request = 0;
  const icons = { people: 'portfolio.svg', post: 'comment.svg', portfolio: 'portfolio.svg', exam: 'exam.svg', university: 'university.svg' };
  const storageKey = 'unigo-recent-searches';

  function recentSearches() {
    try {
      const values = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(values) ? values.filter((value) => typeof value === 'string').slice(0, 5) : [];
    } catch { return []; }
  }
  function remember(query) {
    if (!query.trim()) return;
    try { localStorage.setItem(storageKey, JSON.stringify([query.trim(), ...recentSearches().filter((value) => value !== query.trim())].slice(0, 5))); } catch { /* ยังค้นหาได้เมื่อปิดการจัดเก็บข้อมูล */ }
  }
  function close() { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); }
  // โหลดข้อมูลใหม่เมื่อเปิดค้นหาอีกครั้งหลังแก้ไขหรือลบเนื้อหา
  ['social:post-created', 'portfolio:removed'].forEach((type) => document.addEventListener(type, () => { request++; close(); }));
  function goToResults(type) {
    if (!input.value.trim()) return;
    remember(input.value);
    location.href = `Search.html?q=${encodeURIComponent(input.value.trim())}&type=${encodeURIComponent(type)}`;
  }

  // แสดงผลเฉพาะข้อมูลที่โหลดได้จากแหล่งข้อมูลของ Frontend
  function render() {
    list.replaceChildren();
    const hasQuery = Boolean(input.value.trim());
    categories.hidden = !hasQuery;
    status.hidden = false;
    if (!input.value.trim()) {
      const recent = recentSearches();
      status.hidden = true;
      const heading = document.createElement('div');
      heading.className = 'global-search-recent-heading';
      const label = document.createElement('strong');
      label.textContent = 'ล่าสุด';
      heading.append(label);
      if (recent.length) {
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'global-search-clear';
        clear.textContent = 'ล้างประวัติ';
        clear.addEventListener('click', () => { try { localStorage.removeItem(storageKey); } catch {} render(); });
        heading.append(clear);
      }
      list.append(heading);
      if (!recent.length) {
        const empty = document.createElement('p');
        empty.className = 'global-search-status';
        empty.textContent = 'ยังไม่มีประวัติการค้นหา';
        list.append(empty);
      }
      recent.forEach((query) => {
        const row = document.createElement('div');
        row.className = 'global-search-history-row';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'global-search-recent';
        const icon = document.createElement('span');
        icon.className = 'global-search-history-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '◷';
        const text = document.createElement('span');
        text.textContent = query;
        button.append(icon, text);
        button.addEventListener('click', () => { input.value = query; remember(query); render(); });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'global-search-history-remove';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `ลบคำค้น ${query}`);
        remove.addEventListener('click', () => {
          try { localStorage.setItem(storageKey, JSON.stringify(recentSearches().filter((value) => value !== query))); } catch {}
          render();
        });
        row.append(button, remove);
        list.append(row);
      });
      return;
    }
    if (loading) { status.textContent = 'กำลังค้นหาข้อมูล…'; return; }
    const matches = window.UniGoSearch.search(items, input.value, category);
    status.textContent = matches.length ? `พบ ${matches.length} รายการ` : 'ไม่พบผลการค้นหา ลองเปลี่ยนคำหรือหมวดค้นหา';
    matches.forEach((item) => {
      const row = document.createElement(item.href ? 'a' : 'div');
      row.className = 'global-search-result';
      if (item.href) {
        const destination = new URL(item.href, location.href);
        if (item.type === 'post' || item.type === 'portfolio') destination.searchParams.set('q', input.value.trim());
        row.href = destination.href;
        if (item.type === 'exam') { row.target = '_blank'; row.rel = 'noopener noreferrer'; }
        row.addEventListener('click', (event) => {
          remember(input.value);
          close();
        });
      }
      const icon = document.createElement('span');
      icon.className = 'global-search-icon';
      icon.setAttribute('aria-hidden', 'true');
      if (icons[item.type]) {
        const image = document.createElement('img');
        image.src = `assets/icons/${icons[item.type]}`;
        image.alt = '';
        icon.append(image);
      } else icon.textContent = '#';
      const copy = document.createElement('div');
      copy.className = 'global-search-copy';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const detail = document.createElement('p');
      detail.textContent = item.detail;
      const kind = document.createElement('small');
      kind.textContent = window.UniGoSearch.types[item.type];
      copy.append(title, detail, kind);
      row.append(icon, copy);
      if (item.type === 'people' && item.person) row.append(window.UniGoFollowing.createButton(item.person));
      if (item.href) {
        const arrow = document.createElement('span');
        arrow.className = 'global-search-arrow';
        arrow.textContent = '›';
        row.append(arrow);
      }
      list.append(row);
    });
  }

  Object.entries({ all: 'ทั้งหมด', ...window.UniGoSearch.types }).forEach(([key, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.category = key;
    button.setAttribute('aria-pressed', String(key === category));
    button.addEventListener('click', () => {
      category = key;
      categories.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      render();
    });
    categories.append(button);
  });

  async function open() {
    if (!panel.hidden) return;
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const current = ++request;
    loading = true;
    render();
    try { const data = await window.UniGoSearch.load(); if (current === request) items = data; }
    catch { if (current === request) items = []; }
    finally { if (current === request) { loading = false; render(); } }
  }
  input.addEventListener('focus', open);
  input.addEventListener('click', open);
  input.addEventListener('input', () => { open(); render(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && input.value.trim()) {
      event.preventDefault();
      goToResults(category);
    }
    if (event.key === 'ArrowDown') { event.preventDefault(); list.querySelector('a, button')?.focus(); }
  });
  host.addEventListener('keydown', (event) => { if (event.key === 'Escape') { close(); input.focus(); close(); } });
  document.addEventListener('click', (event) => {
    // ใช้เส้นทางตอนเริ่มคลิก เพราะการลบประวัติจะวาดรายการใหม่และถอดปุ่มเดิมออก
    if (!event.composedPath().includes(host)) close();
  });
  // คงโฟกัสไว้ที่ช่องค้นหาระหว่างกดเมนู เพื่อไม่ให้แผงหายก่อน click
  panel.addEventListener('mousedown', (event) => {
    if (event.button === 0 && event.target.closest('a, button')) event.preventDefault();
  });
  // ปิดจากการกด Tab เมื่อโฟกัสออกนอกแผง แทนการปิดทุกครั้งที่ช่องพิมพ์ blur
  host.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') setTimeout(() => { if (!host.contains(document.activeElement)) close(); }, 0);
  });
}());
