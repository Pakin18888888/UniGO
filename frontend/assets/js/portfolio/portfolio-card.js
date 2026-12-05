// สร้างการ์ดพอร์ตแบบเดียวกันในหน้าพอร์ตและหน้าผลค้นหา
window.UniGoPortfolio.createCard = function (portfolio, objectUrls = []) {
  const options = window.UniGoPortfolio.options;
      const university = options.universities.find((item) => item.id === portfolio.universityId);
      const faculty = window.UniGoPortfolio.getFaculty(portfolio);
      if (!university || !faculty || !portfolio.cover) return;
      const card = document.createElement('div');
      card.className = 'portfolio-card';
      const openCover = document.createElement('button');
      openCover.type = 'button';
      openCover.className = 'portfolio-open-cover';
      openCover.setAttribute('aria-label', `เปิดพอร์ต ${university.name} · ${faculty.name}`);
      const cover = document.createElement('img');
      cover.className = 'portfolio-card-cover';
      cover.src = URL.createObjectURL(portfolio.cover);
      objectUrls.push(cover.src);
      cover.alt = 'หน้าปกพอร์ต';
      const details = document.createElement('span');
      details.className = 'portfolio-card-details';
      const facultyName = document.createElement('strong');
      facultyName.className = 'portfolio-card-faculty';
      facultyName.textContent = faculty.name;
      const universityName = document.createElement('span');
      universityName.className = 'portfolio-card-university';
      universityName.textContent = university.name;
      details.append(facultyName, universityName);
      const authorInfo = window.UniGoPortfolio.getAuthor(portfolio);
      const authorLine = document.createElement('span');
      authorLine.className = 'portfolio-card-author';
      const authorName = document.createElement('b');
      authorName.textContent = authorInfo.displayName || 'คุณ';
      authorLine.append(authorName);
      if (authorInfo.role) {
        const role = document.createElement('span');
        role.className = 'portfolio-author-role';
        role.dataset.role = authorInfo.role;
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
      openCover.append(cover);
      const summary = document.createElement('div');
      summary.className = 'portfolio-card-summary';
      const openDetails = document.createElement('button');
      openDetails.type = 'button';
      openDetails.className = 'portfolio-open-details';
      openDetails.append(details);
      summary.append(openDetails, window.UniGoPortfolio.likes.createButton(portfolio));
      card.append(openCover, summary);
      openCover.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, openCover));
      openDetails.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, openDetails));
      const wrapper = document.createElement('div');
      wrapper.className = 'portfolio-card-wrap';
      wrapper.dataset.portfolioId = portfolio.id;
      wrapper.append(card, window.createSavedButton({
        type: 'portfolio', id: portfolio.id,
        title: `พอร์ต ${faculty.name} · ${university.name}`,
        detail: portfolio.caption || '', image: portfolio.cover,
        demo: Boolean(portfolio.demo), iconOnly: true
      }));
      return wrapper;
};
