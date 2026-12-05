// หน้าผลค้นหา: เปิดรายการที่เลือก และจัดโพสต์ที่เกี่ยวข้องไว้ก่อนโพสต์อื่น
(async function () {
  const params = new URLSearchParams(location.search);
  const query = params.get('q') || '';
  const id = params.get('id');
  const requestedType = params.get('type') || 'all';
  const type = window.UniGoSearch.types[requestedType] ? requestedType : 'all';
  const description = document.querySelector('#search-page-description');
  const posts = document.querySelector('#posts');
  const portfoliosNode = document.querySelector('#search-portfolio-results');
  const otherResults = document.querySelector('#search-other-results');
  const categories = document.querySelector('#search-page-categories');
  const imageUrls = [];
  document.querySelector('#global-search-input').value = query;

  Object.entries({ all: 'ทั้งหมด', ...window.UniGoSearch.types }).forEach(([key, name]) => {
    const link = document.createElement('a');
    link.className = 'search-page-category';
    link.href = `Search.html?q=${encodeURIComponent(query)}&type=${key}`;
    link.textContent = name;
    if (key === type) link.setAttribute('aria-current', 'page');
    categories.append(link);
  });

  // จัดคำค้นให้ใช้กติกาเดียวกับช่องค้นหาด้านบน
  function matches(title, detail = '') {
    return window.UniGoSearch.search([{ type, title, detail }], query, 'all').length > 0;
  }
  function showMessage(message) { description.textContent = message; }
  document.addEventListener('portfolio:removed', (event) => {
    portfoliosNode.querySelectorAll('[data-portfolio-id]').forEach((card) => {
      if (card.dataset.portfolioId === event.detail.id) card.remove();
    });
    showMessage(`ลบพอร์ตแล้ว · เหลือ ${portfoliosNode.children.length} พอร์ตในผลค้นหานี้`);
  });

  try {
    await window.UniGoFeedReady;
    document.querySelector('#posts-empty').hidden = true;
    document.querySelector('#no-results').hidden = true;
    if (type === 'post') {
      const items = window.UniGoPublicPosts;
      const ordered = window.UniGoSearch.orderResults(items, id, (post) => matches(post.text, post.name));
      const total = items.filter((post) => matches(post.text, post.name)).length;
      showMessage(`${query ? `ค้นหา “${query}” · พบ ${total} โพสต์` : 'โพสต์ที่เลือก'}${id && !items.some((post) => post.id === id) ? ' · ไม่พบโพสต์ที่เลือก' : ''}`);
      let hasOtherHeading = false;
      ordered.forEach((post) => {
        if (post.id !== id && !matches(post.text, post.name) && !hasOtherHeading) {
          const heading = document.createElement('h2');
          heading.className = 'search-other-heading';
          heading.textContent = 'โพสต์อื่น ๆ';
          posts.append(heading);
          hasOtherHeading = true;
        }
        const card = document.getElementById(`post-${post.id}`);
        if (card) { card.hidden = false; posts.append(card); }
      });
      return;
    }
    posts.hidden = true;
    if (type === 'portfolio') {
      document.querySelector('main').classList.add('search-portfolio-mode');
      portfoliosNode.hidden = false;
      let portfolios;
      try { portfolios = await window.UniGoPortfolio.storage.getAll(); } catch { portfolios = []; }
      if (!portfolios.length) portfolios = window.UniGoDemo.portfolios();
      portfolios = portfolios.filter((item) => item.visibility !== 'private' && item.status !== 'draft' && !item.isDraft);
      const options = window.UniGoPortfolio.options;
      function matchPortfolio(portfolio) {
        const university = options.universities.find((item) => item.id === portfolio.universityId)?.name || '';
        const faculty = window.UniGoPortfolio.getFaculty(portfolio)?.name || '';
        return matches(`พอร์ต ${faculty} · ${university}`, portfolio.caption);
      }
      const selected = portfolios.find((portfolio) => portfolio.id === id);
      // คลิกผลพอร์ตแล้วแสดงเฉพาะคณะและมหาวิทยาลัยเดียวกัน ไม่เปิดรูปทันที
      const visible = selected
        ? portfolios.filter((portfolio) => portfolio.universityId === selected.universityId && window.UniGoPortfolio.getFaculty(portfolio)?.id === window.UniGoPortfolio.getFaculty(selected)?.id)
        : portfolios.filter(matchPortfolio);
      const universityName = options.universities.find((item) => item.id === selected?.universityId)?.name || '';
      const facultyName = selected ? window.UniGoPortfolio.getFaculty(selected)?.name || '' : '';
      showMessage(`${selected ? `พอร์ต ${facultyName} · ${universityName}` : `ค้นหา “${query}”`} · ${visible.length} พอร์ต`);
      visible.forEach((portfolio) => {
        const card = window.UniGoPortfolio.createCard(portfolio, imageUrls);
        if (!card) return;
        portfoliosNode.append(card);
      });
      if (id && !selected) showMessage('ไม่พบพอร์ตที่เลือก · ลองค้นหาพอร์ตอื่น');
      else if (!visible.length) showMessage('ไม่พบพอร์ตที่ตรงกับคำค้นหา');
      return;
    }
    // หมวดอื่นแสดงรายการที่กดไปยังหน้าปลายทางของข้อมูลนั้นได้
    otherResults.hidden = false;
    const items = await window.UniGoSearch.load();
    const results = window.UniGoSearch.search(items, query, type);
    showMessage(`ค้นหา “${query}” · พบ ${results.length} รายการ`);
    results.forEach((item) => {
      const row = document.createElement(item.href ? 'a' : 'div');
      row.className = 'search-page-result card';
      if (item.href) {
        const url = new URL(item.href, location.href);
        if (item.type === 'post' || item.type === 'portfolio') url.searchParams.set('q', query);
        row.href = url.href;
        if (item.type === 'exam') { row.target = '_blank'; row.rel = 'noopener noreferrer'; }
      }
      const heading = document.createElement('h2');
      heading.textContent = item.title;
      const detail = document.createElement('p');
      detail.textContent = item.detail;
      const label = document.createElement('small');
      label.textContent = `${window.UniGoSearch.types[item.type]}${item.demo ? ' · ตัวอย่าง' : ''}`;
      row.append(heading, detail, label);
      if (item.type === 'people' && item.person) row.append(window.UniGoFollowing.createButton(item.person));
      otherResults.append(row);
    });
  } catch { showMessage('โหลดผลค้นหาไม่ได้ กรุณาลองใหม่'); }
  window.addEventListener('pagehide', () => imageUrls.forEach(URL.revokeObjectURL));
}());
