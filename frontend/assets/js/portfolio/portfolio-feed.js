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
  const rankingBasis = document.querySelector('#portfolio-ranking-basis');
  const filters = document.querySelector('.portfolio-filters');
  const filterAll = document.querySelector('#portfolio-filter-all');
  const filterUniversity = document.querySelector('#portfolio-filter-university');
  const filterFaculty = document.querySelector('#portfolio-filter-faculty');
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
    const loading = document.createElement('p');
    loading.className = 'popular-empty';
    loading.textContent = uiText('กำลังโหลด…');
    popular.append(loading);
    window.UniGoApi.request('/api/v1/portfolios/university-ranking').then(payload => {
      if (payload.success !== true || !payload.data || !Array.isArray(payload.data.items)) throw new Error('Invalid ranking response');
      if (rankingBasis) rankingBasis.textContent = payload.data.basis === 'portfolio_target_university'
        ? uiText('จัดอันดับตามมหาวิทยาลัยที่เลือกในพอร์ต')
        : uiText('จัดอันดับชั่วคราวตามมหาวิทยาลัยในโปรไฟล์เจ้าของพอร์ต');
      popular.replaceChildren();
      if (!payload.data.items.length) {
        loading.textContent = uiText('ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ');
        popular.append(loading);
        return;
      }
      const items = payload.data.items.slice(0, 3);
      popular.dataset.rankCount = String(items.length);
      const makeCard = (item, index) => {
        const card = document.createElement('article');
        card.className = 'popular-card ' + (index === 0 ? 'popular-card-first' : 'popular-card-small') + ' popular-rank-' + (index + 1);
        const mark = document.createElement(item.logoUrl ? 'img' : 'span');
        mark.className = 'university-mark-large';
        if (item.logoUrl) {
          mark.src = item.logoUrl;
          mark.alt = '';
          mark.loading = 'lazy';
        } else {
          mark.classList.add('university-mark-fallback');
          mark.textContent = String(item.name || 'U').trim().slice(0, 2);
          mark.setAttribute('aria-hidden', 'true');
        }
        const copy = document.createElement('div');
        copy.className = 'popular-copy';
        const title = document.createElement('strong');
        title.textContent = item.name;
        const count = document.createElement('span');
        count.className = 'popular-count';
        count.textContent = `${new Intl.NumberFormat(window.UniGoPreferences?.locale || 'th-TH').format(item.portfolioCount)} ${uiText('พอร์ต')}`;
        const rank = document.createElement('b');
        rank.textContent = '#' + (index + 1);
        copy.append(title, count);
        card.append(mark, copy, rank);
        return card;
      };
      if (items.length) popular.append(makeCard(items[0], 0));
      if (items.length > 1) {
        const rest = document.createElement('div');
        rest.className = 'popular-rest';
        items.slice(1).forEach((item, index) => rest.append(makeCard(item, index + 1)));
        popular.append(rest);
      }
    }).catch(() => {
      popular.replaceChildren();
      loading.textContent = uiText('โหลดอันดับมหาวิทยาลัยไม่สำเร็จ');
      popular.append(loading);
    });
  }

  function updateTabs() {
    tabs.forEach((tab) => {
      const selected = tab.dataset.portfolioView === mode;
      tab.setAttribute('aria-pressed', String(selected));
      tab.classList.toggle('is-selected', selected);
    });
    const createButton = document.querySelector('#open-portfolio-form');
    if (createButton) createButton.hidden = !hasVerifiedAccount();
    if (filters) filters.hidden = mode !== 'public';
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  function renderCards() {
    cardUrls.forEach((url) => URL.revokeObjectURL(url));
    cardUrls = [];
    cards.replaceChildren();
    const publicItems = mode === 'public' ? portfolios.filter((portfolio) => {
      const universityMatch = !filterUniversity?.value || String(portfolio.universityId || '') === filterUniversity.value;
      const facultyMatch = !filterFaculty?.value || String(portfolio.facultyId || '') === filterFaculty.value;
      return universityMatch && facultyMatch;
    }) : portfolios;
    const visible = mode === 'mine' ? window.UniGoPortfolio.pagination.getPageItems(portfolios) : publicItems;
    visible.forEach((portfolio) => {
      const card = window.UniGoPortfolio.createCard(portfolio, cardUrls);
      if (card) cards.append(card);
    });
    pagination.hidden = mode !== 'mine' || portfolios.length === 0;
    const hasPublicFilter = Boolean(filterUniversity?.value || filterFaculty?.value);
    empty.textContent = mode === 'mine'
      ? hasVerifiedAccount() ? uiText('คุณยังไม่มีพอร์ต ลองสร้างพอร์ตแรกของคุณ') : uiText('เข้าสู่ระบบเพื่อดูพอร์ตของคุณ')
      : hasPublicFilter ? uiText('ไม่พบพอร์ตสาธารณะที่ตรงกับตัวกรอง') : uiText('ยังไม่มีพอร์ตสาธารณะที่พร้อมให้เข้าชม');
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
  if (filterUniversity && filterFaculty) {
    filterUniversity.addEventListener('change', () => {
      filterFaculty.value = '';
      window.UniGoPortfolio.updateFacultySelect(filterFaculty, filterUniversity.value, false);
      renderCards();
    });
    filterFaculty.addEventListener('change', () => {
      const selected = Boolean(filterUniversity.value || filterFaculty.value);
      filterAll?.classList.toggle('is-selected', !selected);
      filterAll?.setAttribute('aria-pressed', String(!selected));
      renderCards();
    });
    filterAll?.addEventListener('click', () => {
      filterUniversity.value = '';
      filterUniversity.dispatchEvent(new Event('change'));
      filterAll.classList.add('is-selected');
      filterAll.setAttribute('aria-pressed', 'true');
      filterUniversity.closest('.portfolio-dropdown')?.classList.remove('has-selection');
      filterFaculty.closest('.portfolio-dropdown')?.classList.remove('has-selection');
    });
    filterUniversity.addEventListener('change', () => {
      const selected = Boolean(filterUniversity.value || filterFaculty.value);
      filterAll?.classList.toggle('is-selected', !selected);
      filterAll?.setAttribute('aria-pressed', String(!selected));
    });
  }
  (async () => {
    try { if (window.UniGoAccountReady) await window.UniGoAccountReady; } catch { /* Guest directory remains available. */ }
    try {
      const catalog = await window.UniGoPortfolio.catalogReady;
      if (filterUniversity && filterFaculty) {
        window.UniGoPortfolio.fillSelect(filterUniversity, catalog.universities, uiText('มหาวิทยาลัย'));
        window.UniGoPortfolio.updateFacultySelect(filterFaculty, '', false);
      }
    } catch { /* Portfolio reads remain available if catalog lookup fails. */ }
    mode = hasVerifiedAccount() ? 'mine' : 'public';
    await reload(mode);
    openSearchResult();
  })();
}());
