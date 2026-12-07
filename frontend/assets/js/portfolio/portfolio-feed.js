var uiText = window.UniGoPreferences?.t || (text => text);
// วาดพอร์ตของบัญชีปัจจุบันหรือไดเรกทอรีพอร์ตสาธารณะจาก API
(function () {
  const cards = document.querySelector('#portfolio-cards');
  const empty = document.querySelector('#portfolio-empty');
  const loadError = document.querySelector('#portfolio-load-error');
  const pagination = document.querySelector('#portfolio-pagination');
  const loadMore = document.querySelector('#portfolio-load-more');
  const tabs = [...document.querySelectorAll('[data-portfolio-view]')];
  const popular = document.querySelector('#popular-universities');
  let portfolios = [];
  let cardUrls = [];
  let loadGeneration = 0;
  let mode = 'public';
  let publicCursor = null;
  let publicHasMore = false;
  let loadingMore = false;

  function hasVerifiedAccount() {
    const store = window.UniGoProfileStore;
    const id = store?.getVerifiedCurrentUserId?.();
    return Boolean(id && store.isCurrentAccountVerified?.(id));
  }

  function renderPopular() {
    if (!popular) return;
    popular.replaceChildren();
    const message = document.createElement('p');
    message.className = 'popular-empty';
    message.textContent = uiText('ยังไม่มี API สำหรับจัดอันดับความนิยมของมหาวิทยาลัย');
    popular.append(message);
  }

  function updateTabs() {
    tabs.forEach((tab) => {
      const selected = tab.dataset.portfolioView === mode;
      tab.setAttribute('aria-pressed', String(selected));
      tab.classList.toggle('is-selected', selected);
    });
    const createButton = document.querySelector('#open-portfolio-form');
    if (createButton) createButton.hidden = !hasVerifiedAccount();
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  function renderCards() {
    cardUrls.forEach((url) => URL.revokeObjectURL(url));
    cardUrls = [];
    cards.replaceChildren();
    const visible = mode === 'mine' ? window.UniGoPortfolio.pagination.getPageItems(portfolios) : portfolios;
    visible.forEach((portfolio) => {
      const card = window.UniGoPortfolio.createCard(portfolio, cardUrls);
      if (card) cards.append(card);
    });
    pagination.hidden = mode !== 'mine' || portfolios.length === 0;
    empty.textContent = mode === 'mine'
      ? hasVerifiedAccount() ? uiText('คุณยังไม่มีพอร์ต ลองสร้างพอร์ตแรกของคุณ') : uiText('เข้าสู่ระบบเพื่อดูพอร์ตของคุณ')
      : uiText('ยังไม่มีพอร์ตสาธารณะที่พร้อมให้เข้าชม');
    empty.hidden = cards.childElementCount > 0;
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  function render() {
    renderPopular();
    renderCards();
    updateTabs();
  }

  async function reload(nextMode = mode, append = false) {
    mode = nextMode === 'mine' ? 'mine' : 'public';
    if (mode === 'mine' && !hasVerifiedAccount()) {
      ++loadGeneration;
      portfolios = [];
      publicCursor = null;
      publicHasMore = false;
      window.UniGoPortfolio.pagination.reset();
      loadError.hidden = true;
      render();
      return portfolios;
    }
    const generation = ++loadGeneration;
    const useCursor = append && mode === 'public' ? publicCursor : null;
    if (!append) {
      portfolios = [];
      publicCursor = null;
      publicHasMore = false;
      window.UniGoPortfolio.pagination.reset();
      render();
    }
    loadError.hidden = true;
    updateTabs();
    try {
      if (mode === 'mine') {
        portfolios = await window.UniGoPortfolio.storage.getAll();
        if (generation !== loadGeneration) return portfolios;
        portfolios.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
      } else {
        const result = await window.UniGoPortfolio.storage.listPublic({ limit: 12, cursor: useCursor });
        if (generation !== loadGeneration) return portfolios;
        portfolios = append ? portfolios.concat(result.portfolios) : result.portfolios;
        publicCursor = result.nextCursor || null;
        publicHasMore = Boolean(result.hasMore && publicCursor);
      }
      render();
      return portfolios;
    } catch {
      if (generation !== loadGeneration) return portfolios;
      if (!append) portfolios = [];
      loadError.textContent = mode === 'public'
        ? uiText('โหลดพอร์ตสาธารณะไม่สำเร็จ กรุณาลองอีกครั้ง')
        : uiText('โหลดพอร์ตของคุณไม่สำเร็จ กรุณาลองอีกครั้ง');
      loadError.hidden = false;
      renderCards();
      updateTabs();
      return portfolios;
    }
  }

  function openSearchResult() {
    const editId = new URLSearchParams(location.search).get('edit');
    if (editId) {
      const editable = portfolios.find((item) => item.id === editId);
      if (editable && mode === 'mine') {
        if (window.UniGoPortfolio.upload) window.UniGoPortfolio.upload.edit(editable);
        else document.addEventListener('portfolio:upload-ready', () => window.UniGoPortfolio.upload.edit(editable), { once: true });
      }
      return;
    }
    const id = new URLSearchParams(location.search).get('portfolio');
    const portfolio = portfolios.find((item) => item.id === id);
    if (!portfolio) return;
    const wrapper = Array.from(cards.children).find((item) => item.dataset.portfolioId === id);
    wrapper?.querySelector('.portfolio-open-cover')?.click();
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => {
    reload(tab.dataset.portfolioView).then(openSearchResult);
  }));
  loadMore.addEventListener('click', async () => {
    if (loadingMore || !publicHasMore) return;
    loadingMore = true;
    loadMore.disabled = true;
    loadMore.textContent = uiText('กำลังโหลด…');
    await reload('public', true);
    loadingMore = false;
    loadMore.disabled = false;
    loadMore.textContent = uiText('โหลดพอร์ตเพิ่มเติม');
  });
  document.addEventListener('portfolio:page-changed', renderCards);
  document.addEventListener('portfolio:removed', () => reload(mode));
  document.addEventListener('portfolio:changed', () => reload(mode));
  window.addEventListener('unigo-account-state-change', () => {
    loadGeneration += 1;
    portfolios = [];
    publicCursor = null;
    publicHasMore = false;
    window.UniGoPortfolio.pagination.reset();
    if (!hasVerifiedAccount() && mode === 'mine') mode = 'public';
    reload(mode);
  });

  window.UniGoPortfolio.feed = { reload: () => reload('mine') };
  const filters = document.querySelector('.portfolio-filters');
  if (filters) filters.hidden = true;
  (async () => {
    try { if (window.UniGoAccountReady) await window.UniGoAccountReady; } catch { /* Guest directory remains available. */ }
    mode = hasVerifiedAccount() ? 'mine' : 'public';
    await reload(mode);
    openSearchResult();
  })();
}());
