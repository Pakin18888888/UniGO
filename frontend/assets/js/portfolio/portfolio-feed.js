var uiText = window.UniGoPreferences?.t || (text => text);
// วาดพอร์ตของบัญชีปัจจุบันหรือไดเรกทอรีพอร์ตสาธารณะจาก API
(function () {
  const cards = document.querySelector('#portfolio-cards');
  const empty = document.querySelector('#portfolio-empty');
  const loadError = document.querySelector('#portfolio-load-error');
  const pagination = document.querySelector('#portfolio-pagination');
  const loadMore = document.querySelector('#portfolio-load-more');
  const loadSentinel = document.querySelector('#portfolio-load-sentinel');
  const backToTop = document.querySelector('#portfolio-back-to-top');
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
        // ใช้ตราจาก API และมีไฟล์ตราในโปรเจกต์สำรองเมื่อ API ยังไม่ได้ระบุรูป
        const localLogos = [
          ['จุฬาลงกรณ์', 'chulalongkorn.webp'], ['มหิดล', 'mahidol.svg'],
          ['เชียงใหม่', 'chiang-mai.png'], ['ธรรมศาสตร์', 'thammasat.svg'],
          ['เกษตรศาสตร์', 'kasetsart.svg'], ['สงขลานครินทร์', 'prince-of-songkla.svg'],
          ['ขอนแก่น', 'khon-kaen.jpg'], ['พระจอมเกล้าธนบุรี', 'kmutt.svg'],
          ['เจ้าคุณทหารลาดกระบัง', 'kmitl.svg'], ['พระจอมเกล้าพระนครเหนือ', 'kmutnb.png'],
        ];
        const local = localLogos.find(([name]) => String(item.name).replace(/\s/g, '').includes(name));
        const logoUrl = item.logoUrl || (local ? 'assets/images/universities/' + local[1] : '');
        const mark = document.createElement('span');
        mark.className = 'university-mark university-mark-large';
        if (logoUrl) {
          const image = document.createElement('img');
          image.src = logoUrl;
          image.alt = 'ตรา' + item.name;
          image.loading = 'lazy';
          if (logoUrl.includes('prince-of-songkla.svg')) mark.dataset.university = 'prince-of-songkla';
          if (logoUrl.includes('chulalongkorn.webp')) mark.dataset.university = 'chulalongkorn';
          mark.append(image);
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
    const createButton = document.querySelector('#open-portfolio-form');
    if (createButton) createButton.hidden = !hasVerifiedAccount();
    if (filters) filters.hidden = mode !== 'public';
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  function renderCards() {
    cardUrls.forEach((url) => URL.revokeObjectURL(url));
    cardUrls = [];
    cards.replaceChildren();
    const publicItems = portfolios.filter((portfolio) => {
      const universityMatch = !filterUniversity?.value || String(portfolio.universityId || '') === filterUniversity.value;
      const facultyMatch = !filterFaculty?.value || String(portfolio.facultyId || '') === filterFaculty.value;
      return universityMatch && facultyMatch;
    });
    const visible = publicItems;
    visible.forEach((portfolio) => {
      const card = window.UniGoPortfolio.createCard(portfolio, cardUrls);
      if (card) cards.append(card);
    });
    pagination.hidden = true;
    const hasPublicFilter = Boolean(filterUniversity?.value || filterFaculty?.value);
    empty.textContent = hasPublicFilter ? uiText('ไม่พบพอร์ตที่ตรงกับตัวกรอง') : uiText('ยังไม่มีพอร์ตที่พร้อมให้เข้าชม');
    empty.hidden = cards.childElementCount > 0;
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  function render() {
    renderPopular();
    renderCards();
    updateTabs();
  }

  async function reload(nextMode = mode, append = false) {
    // ศูนย์รวมพอร์ตแสดงเฉพาะรายการสาธารณะ พอร์ตส่วนตัวดูในหน้าโปรไฟล์
    mode = 'public';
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
      const result = await window.UniGoPortfolio.storage.listPublic({ limit: 12, cursor: useCursor });
      if (generation !== loadGeneration) return portfolios;
      portfolios = append ? portfolios.concat(result.portfolios) : result.portfolios;
      publicCursor = result.nextCursor || null;
      publicHasMore = Boolean(result.hasMore && publicCursor);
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
  if (loadSentinel && typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && window.matchMedia?.('(max-width: 760px)')?.matches
        && publicHasMore && !loadingMore && !loadMore.disabled && loadError.hidden) loadMore.click();
    }, { rootMargin: '300px 0px' });
    observer.observe(loadSentinel);
  }
  if (backToTop) {
    const updateBackToTop = () => {
      backToTop.hidden = !window.matchMedia?.('(max-width: 760px)')?.matches || window.scrollY < 650;
    };
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    window.addEventListener('resize', updateBackToTop);
    backToTop.addEventListener('click', () => {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
    });
    updateBackToTop();
  }
  document.addEventListener('portfolio:page-changed', renderCards);
  document.addEventListener('portfolio:removed', () => reload(mode));
  document.addEventListener('portfolio:changed', () => reload(mode));
  window.addEventListener('unigo-account-state-change', () => {
    loadGeneration += 1;
    portfolios = [];
    publicCursor = null;
    publicHasMore = false;
    window.UniGoPortfolio.pagination.reset();
    reload(mode);
  });

  window.UniGoPortfolio.feed = { reload: () => reload('public') };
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
    mode = 'public';
    await reload(mode);
    openSearchResult();
  })();
}());
