// วาดอันดับ ตัวกรอง และการ์ดจากข้อมูลพอร์ตจริงที่อ่านได้จาก IndexedDB
(function () {
  const options = window.UniGoPortfolio.options;
  const profileStore = window.UniGoProfileStore;
  const cards = document.querySelector('#portfolio-cards');
  const empty = document.querySelector('#portfolio-empty');
  const loadError = document.querySelector('#portfolio-load-error');
  const popular = document.querySelector('#popular-universities');
  const universityFilter = document.querySelector('#portfolio-filter-university');
  const facultyFilter = document.querySelector('#portfolio-filter-faculty');
  const allButton = document.querySelector('#portfolio-filter-all');
  const bookmarkStatus = document.querySelector('#portfolio-bookmark-status');
  let portfolios = [];
  let cardUrls = [];

  const fillSelect = window.UniGoPortfolio.fillSelect;

  // แสดงได้เฉพาะตราที่โหลดสำเร็จ หากยังไม่มีไฟล์ให้ใช้ตัวย่อในวงกลมแทน
  function universityMark(university, sizeClass) {
    const mark = document.createElement('span');
    mark.className = `university-mark ${sizeClass || ''}`;
    const fallback = document.createElement('span');
    fallback.textContent = university.initials;
    const image = document.createElement('img');
    image.src = university.logo;
    image.alt = '';
    image.hidden = true;
    image.addEventListener('load', () => { fallback.hidden = true; image.hidden = false; });
    image.addEventListener('error', () => image.remove());
    mark.append(fallback, image);
    return mark;
  }

  function renderPopular() {
    popular.replaceChildren();
    const counts = new Map();
    portfolios.forEach((portfolio) => counts.set(portfolio.universityId, (counts.get(portfolio.universityId) || 0) + 1));
    const ranked = Array.from(counts, ([id, count]) => ({ university: options.universities.find((item) => item.id === id), count }))
      .filter((entry) => entry.university)
      .sort((a, b) => b.count - a.count || a.university.name.localeCompare(b.university.name, 'th'))
      .slice(0, 3);
    if (!ranked.length) {
      const message = document.createElement('p');
      message.className = 'popular-empty';
      message.textContent = 'อันดับจะแสดงเมื่อมีการแชร์พอร์ต';
      popular.append(message);
      return;
    }
    const first = ranked[0];
    const lead = document.createElement('article');
    lead.className = 'popular-card popular-card-first';
    lead.append(universityMark(first.university, 'university-mark-large'));
    const leadName = document.createElement('strong');
    leadName.textContent = first.university.name;
    const leadCount = document.createElement('span');
    leadCount.className = 'popular-count';
    leadCount.textContent = `${first.count} พอร์ต`;
    const leadRank = document.createElement('b');
    leadRank.textContent = '#1';
    lead.append(leadName, leadCount, leadRank);
    popular.append(lead);

    if (ranked.length > 1) {
      const rest = document.createElement('div');
      rest.className = 'popular-rest';
      ranked.slice(1).forEach((entry, index) => {
        const item = document.createElement('article');
        item.className = 'popular-card popular-card-small';
        item.append(universityMark(entry.university, 'university-mark-small'));
        const name = document.createElement('strong');
        name.textContent = entry.university.name;
        const count = document.createElement('span');
        count.className = 'popular-count';
        count.textContent = `${entry.count} พอร์ต`;
        const rank = document.createElement('b');
        rank.textContent = `#${index + 2}`;
        item.append(name, count, rank);
        rest.append(item);
      });
      popular.append(rest);
    }
  }

  function renderCards() {
    cardUrls.forEach(URL.revokeObjectURL);
    cardUrls = [];
    cards.replaceChildren();
    const visible = portfolios.filter((portfolio) =>
      (!universityFilter.value || portfolio.universityId === universityFilter.value) &&
      (!facultyFilter.value || portfolio.facultyId === facultyFilter.value)
    );
    visible.forEach((portfolio) => {
      const university = options.universities.find((item) => item.id === portfolio.universityId);
      const faculty = options.faculties.find((item) => item.id === portfolio.facultyId);
      if (!university || !faculty || !portfolio.cover) return;
      const card = document.createElement('article');
      card.className = 'portfolio-card';
      card.dataset.portfolioId = portfolio.id;
      const openButton = document.createElement('button');
      openButton.type = 'button';
      openButton.className = 'portfolio-card-open';
      openButton.setAttribute('aria-label', `เปิดพอร์ต ${university.name} คณะ${faculty.name}`);
      const cover = document.createElement('img');
      cover.className = 'portfolio-card-cover';
      cover.src = URL.createObjectURL(portfolio.cover);
      cardUrls.push(cover.src);
      cover.alt = 'หน้าปกพอร์ต';
      const details = document.createElement('span');
      details.className = 'portfolio-card-details';
      const facultyName = document.createElement('strong');
      facultyName.textContent = faculty.name;
      const universityName = document.createElement('span');
      universityName.textContent = university.name;
      details.append(facultyName, universityName);
      if (portfolio.author && typeof portfolio.author.displayName === 'string' && portfolio.author.displayName.trim()) {
        const author = document.createElement('span');
        author.className = 'portfolio-card-author';
        author.textContent = portfolio.author.displayName;
        details.append(author);
      }
      openButton.append(cover, details);
      const likeButton = document.createElement('button');
      likeButton.type = 'button';
      likeButton.className = 'portfolio-like-button';
      const isLiked = profileStore.getState().likedPortfolioIds.includes(portfolio.id);
      likeButton.setAttribute('aria-pressed', String(isLiked));
      likeButton.setAttribute('aria-label', `${isLiked ? 'เลิกถูกใจ' : 'ถูกใจ'}พอร์ต ${university.name} คณะ${faculty.name}`);
      likeButton.textContent = isLiked ? '♥' : '♡';
      const bookmarkButton = document.createElement('button');
      bookmarkButton.type = 'button';
      bookmarkButton.className = 'saved-portfolio-bookmark-button';
      bookmarkButton.setAttribute('aria-pressed', String(profileStore.hasSavedItem('portfolio', portfolio.id)));
      bookmarkButton.setAttribute('aria-label', `${profileStore.hasSavedItem('portfolio', portfolio.id) ? 'ยกเลิกบันทึก' : 'บันทึก'}พอร์ต`);
      bookmarkButton.append(Object.assign(document.createElement('span'), { className: 'saved-bookmark-icon' }));
      bookmarkButton.firstElementChild.setAttribute('aria-hidden', 'true');
      openButton.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, openButton));
      card.append(openButton, likeButton, bookmarkButton);
      cards.append(card);
    });
    empty.hidden = cards.childElementCount > 0;
  }

  function render() {
    renderPopular();
    renderCards();
  }

  // เพิ่มการ์ดหลัง transaction สำเร็จ และคงลำดับจากวันที่แชร์ใหม่ไปเก่า
  function addPortfolio(portfolio) {
    portfolios.push(portfolio);
    portfolios.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    loadError.hidden = true;
    render();
  }

  fillSelect(universityFilter, options.universities, 'เลือกมหาวิทยาลัย');
  fillSelect(facultyFilter, options.faculties, 'คณะ');
  [universityFilter, facultyFilter].forEach((select) => select.addEventListener('change', () => {
    allButton.classList.toggle('is-selected', !universityFilter.value && !facultyFilter.value);
    allButton.setAttribute('aria-pressed', String(!universityFilter.value && !facultyFilter.value));
    renderCards();
  }));
  allButton.addEventListener('click', () => {
    universityFilter.value = '';
    facultyFilter.value = '';
    allButton.classList.add('is-selected');
    allButton.setAttribute('aria-pressed', 'true');
    renderCards();
  });
  cards.addEventListener('click', (event) => {
    const bookmarkButton = event.target.closest('.saved-portfolio-bookmark-button');
    if (bookmarkButton) {
      const card = bookmarkButton.closest('.portfolio-card');
      try {
        const saved = profileStore.toggleSavedItem('portfolio', card.dataset.portfolioId);
        bookmarkStatus.textContent = saved ? 'บันทึกพอร์ตไว้แล้ว' : 'ยกเลิกบันทึกพอร์ตแล้ว';
      } catch {
        bookmarkStatus.textContent = 'บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองอีกครั้ง';
      }
      return;
    }
    const button = event.target.closest('.portfolio-like-button');
    if (!button) return;
    const card = button.closest('.portfolio-card');
    const portfolio = portfolios.find((item) => item.id === card.dataset.portfolioId);
    if (!portfolio) return;
    try {
      profileStore.toggleLikedPortfolio(portfolio.id);
      renderCards();
    } catch {
      loadError.textContent = 'บันทึกรายการพอร์ตที่ถูกใจในอุปกรณ์นี้ไม่สำเร็จ';
      loadError.hidden = false;
    }
  });

  // อัปเดต bookmark โดยไม่เปลี่ยนปุ่ม Like หรือเปิดตัวดูพอร์ต
  function syncPortfolioBookmarks() {
    cards.querySelectorAll('.portfolio-card').forEach((card) => {
      const button = card.querySelector('.saved-portfolio-bookmark-button');
      if (!button) return;
      const saved = profileStore.hasSavedItem('portfolio', card.dataset.portfolioId);
      button.setAttribute('aria-pressed', String(saved));
      button.setAttribute('aria-label', `${saved ? 'ยกเลิกบันทึก' : 'บันทึก'}พอร์ต`);
    });
  }
  window.addEventListener('unigo-saved-items-change', syncPortfolioBookmarks);
  window.addEventListener('storage', (event) => {
    if (event.key === 'unigo-profile-demo-v1') syncPortfolioBookmarks();
  });

  const menuButton = document.querySelector('#portfolio-menu-toggle');
  const settingsMenu = document.querySelector('#portfolio-settings-menu');
  menuButton.addEventListener('click', () => {
    settingsMenu.hidden = !settingsMenu.hidden;
    menuButton.setAttribute('aria-expanded', String(!settingsMenu.hidden));
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.menu-area')) {
      settingsMenu.hidden = true;
      menuButton.setAttribute('aria-expanded', 'false');
    }
  });

  window.UniGoPortfolio.feed = { addPortfolio };
  window.UniGoPortfolio.storage.getAll().then((items) => {
    portfolios = items.filter((item) => item && typeof item.createdAt === 'string')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    render();
  }).catch(() => { loadError.hidden = false; });
}());
