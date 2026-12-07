// Shared search reads users, posts and hashtags from their existing APIs.
(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);
  const input = document.querySelector('#global-search-input');
  if (!input) return;
  const host = input.closest('.topbar-actions');
  const panel = document.createElement('section');
  panel.id = 'global-search-panel';
  panel.className = 'global-search-panel';
  panel.setAttribute('aria-label', uiText('ผลการค้นหา'));
  panel.hidden = true;
  const categories = document.createElement('div');
  categories.className = 'global-search-categories';
  categories.setAttribute('role', 'group');
  const status = document.createElement('p');
  status.className = 'global-search-status';
  status.setAttribute('role', 'status');
  const list = document.createElement('div');
  list.className = 'global-search-results';
  panel.append(categories, status, list);
  host.append(panel);
  input.setAttribute('aria-controls', panel.id);
  input.setAttribute('aria-expanded', 'false');
  let category = 'all';
  let sequence = 0;
  let timer = 0;
  const storageKey = 'unigo-recent-searches';
  const icons = { people: 'portfolio.svg', post: 'comment.svg', hashtag: 'comment.svg' };

  function recentSearches() {
    try {
      const values = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(values) ? values.filter((value) => typeof value === 'string').slice(0, 5) : [];
    } catch { return []; }
  }
  function remember(query) {
    const value = query.trim();
    if (!value) return;
    try { localStorage.setItem(storageKey, JSON.stringify([value, ...recentSearches().filter((item) => item !== value)].slice(0, 5))); } catch { /* Search remains available without local history. */ }
  }
  function close() { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); sequence += 1; }

  function render(items, messageText) {
    list.replaceChildren();
    status.textContent = messageText;
    if (!input.value.trim()) {
      status.hidden = true;
      const heading = document.createElement('strong');
      heading.className = 'global-search-recent-heading';
      heading.textContent = uiText('ค้นหาล่าสุด');
      list.append(heading);
      recentSearches().forEach((query) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'global-search-recent';
        button.textContent = query;
        button.addEventListener('click', () => { input.value = query; searchNow(); });
        list.append(button);
      });
      return;
    }
    status.hidden = false;
    (items || []).forEach((item) => {
      const row = document.createElement(item.href ? 'a' : 'div');
      row.className = 'global-search-result';
      if (item.href) {
        row.href = item.href;
        row.addEventListener('click', () => { remember(input.value); close(); });
      }
      const icon = document.createElement('span');
      icon.className = 'global-search-icon';
      icon.setAttribute('aria-hidden', 'true');
      if (icons[item.type]) {
        const image = document.createElement('img');
        image.src = 'assets/icons/' + icons[item.type];
        image.alt = '';
        icon.append(image);
      } else icon.textContent = '#';
      const copy = document.createElement('span');
      copy.className = 'global-search-copy';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const detail = document.createElement('small');
      detail.textContent = item.detail || '';
      const kind = document.createElement('small');
      kind.textContent = window.UniGoSearch.types[item.type];
      copy.append(title, detail, kind);
      row.append(icon, copy);
      list.append(row);
    });
  }

  async function searchNow() {
    const query = input.value.trim();
    const current = ++sequence;
    if (!query) { render([], ''); return; }
    if (window.UniGoSearch.unsupported.has(category)) {
      render([], uiText('หมวดนี้ยังไม่มี API ค้นหาสาธารณะ ผลลัพธ์จึงไม่แสดงข้อมูลจำลอง'));
      return;
    }
    render([], uiText('กำลังค้นหา…'));
    try {
      const result = await window.UniGoSearch.search(query, category);
      if (current !== sequence) return;
      render(result.items, result.items.length ? uiText('ผลลัพธ์จากระบบจริง') : uiText('ไม่พบผลการค้นหา'));
      if (!result.items.length && query.length > 100) status.textContent = uiText('คำค้นหาต้องไม่เกิน 100 ตัวอักษร');
    } catch (error) {
      if (current !== sequence) return;
      render([], error.message || uiText('ค้นหาไม่ได้ กรุณาลองใหม่'));
    }
  }

  function scheduleSearch() {
    window.clearTimeout(timer);
    timer = window.setTimeout(searchNow, 220);
  }
  function goToResults() {
    if (!input.value.trim()) return;
    remember(input.value);
    location.href = 'Search.html?q=' + encodeURIComponent(input.value.trim()) + '&type=' + encodeURIComponent(category);
  }

  Object.entries({ all: uiText('ทั้งหมด'), ...window.UniGoSearch.types }).forEach(([key, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.category = key;
    button.setAttribute('aria-pressed', String(key === category));
    if (window.UniGoSearch.unsupported.has(key)) {
      button.disabled = true;
      button.title = uiText('ยังไม่มี API สำหรับค้นหาหมวดนี้');
    } else button.addEventListener('click', () => {
      category = key;
      categories.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      searchNow();
    });
    categories.append(button);
  });
  function open() {
    if (panel.hidden) { panel.hidden = false; input.setAttribute('aria-expanded', 'true'); }
    if (!input.value.trim()) render([], '');
  }
  input.addEventListener('focus', open);
  input.addEventListener('click', open);
  input.addEventListener('input', () => { open(); scheduleSearch(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && input.value.trim()) { event.preventDefault(); goToResults(); }
    if (event.key === 'ArrowDown') { event.preventDefault(); list.querySelector('a, button')?.focus(); }
  });
  host.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
  document.addEventListener('click', (event) => { if (!event.composedPath().includes(host)) close(); });
  panel.addEventListener('mousedown', (event) => { if (event.button === 0 && event.target.closest('a, button')) event.preventDefault(); });
}());
