// วาดอันดับ ตัวกรอง และการ์ดพอร์ต โดยแยกพอร์ตเดโมจากพอร์ตที่ผู้ใช้แชร์
(function () {
  const options = window.UniGoPortfolio.options;
  const cards = document.querySelector('#portfolio-cards');
  const empty = document.querySelector('#portfolio-empty');
  const loadError = document.querySelector('#portfolio-load-error');
  const popular = document.querySelector('#popular-universities');
  const universityFilter = document.querySelector('#portfolio-filter-university');
  const facultyFilter = document.querySelector('#portfolio-filter-faculty');
  const allButton = document.querySelector('#portfolio-filter-all');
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
    portfolios.forEach((portfolio) =>
      counts.set(portfolio.universityId, (counts.get(portfolio.universityId) || 0) + 1));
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
    if (portfolios.every((portfolio) => portfolio.demo)) {
      const note = document.createElement('p');
      note.className = 'popular-demo-note';
      note.textContent = 'อันดับตัวอย่างสำหรับทดลองหน้าเว็บ';
      popular.append(note);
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
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'portfolio-card';
      card.setAttribute('aria-label', `เปิดพอร์ต ${university.name} คณะ${faculty.name}`);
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
      const authorInfo = portfolio.author || { displayName: 'คุณ' };
      const authorLine = document.createElement('span');
      authorLine.className = 'portfolio-card-author';
      const authorName = document.createElement('b');
      authorName.textContent = authorInfo.displayName || 'คุณ';
      authorLine.append(authorName);
      if (authorInfo.role) {
        const role = document.createElement('span');
        role.className = 'portfolio-author-role';
        role.textContent = ` · ${authorInfo.role}`;
        authorLine.append(role);
      }
      details.prepend(authorLine);
      if (portfolio.demo) {
        const badge = document.createElement('span');
        badge.className = 'demo-badge';
        badge.textContent = 'ตัวอย่าง';
        details.append(badge);
      }
      card.append(cover, details);
      card.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, card));
      const wrapper = document.createElement('div');
      wrapper.className = 'portfolio-card-wrap';
      wrapper.append(card, window.createSavedButton({
        type: 'portfolio', id: portfolio.id,
        title: `พอร์ต ${faculty.name} · ${university.name}`,
        detail: portfolio.caption || '', image: portfolio.cover,
        demo: Boolean(portfolio.demo), iconOnly: true
      }));
      cards.append(wrapper);
    });
    empty.hidden = cards.childElementCount > 0;
  }

  function render() {
    renderPopular();
    renderCards();
  }

  // เพิ่มการ์ดหลัง transaction สำเร็จ และคงลำดับจากวันที่แชร์ใหม่ไปเก่า
  function addPortfolio(portfolio) {
    portfolios = portfolios.filter((item) => !item.demo);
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
    portfolios = items.length ? items.filter((item) => item && typeof item.createdAt === 'string') : window.UniGoDemo.portfolios();
    portfolios = portfolios
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    render();
  }).catch(() => {
    portfolios = window.UniGoDemo.portfolios();
    loadError.hidden = false;
    render();
  });
}());
