var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// สร้างการ์ดพอร์ตแบบเดียวกันในหน้าพอร์ตและหน้าผลค้นหา
window.UniGoPortfolio.createCard = function (portfolio, objectUrls = []) {
  if (portfolio.source === 'api') {
    const card = document.createElement('article');
    card.className = 'portfolio-card portfolio-card-api';
    const openCover = document.createElement('button');
    openCover.type = 'button';
    openCover.className = 'portfolio-open-cover';
    openCover.setAttribute('aria-label', uiText('เปิดพอร์ต') + ' ' + portfolio.title);
    if (portfolio.cover) {
      const image = document.createElement('img');
      image.className = 'portfolio-card-cover';
      image.src = portfolio.cover;
      image.alt = '';
      image.loading = 'lazy';
      openCover.append(image);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'portfolio-card-placeholder';
      placeholder.textContent = portfolio.deletedAt ? uiText('พอร์ตถูกลบชั่วคราว') : uiText('ยังไม่มีรูปผลงาน');
      openCover.append(placeholder);
    }
    const details = document.createElement('span');
    details.className = 'portfolio-card-details';
    const author = window.UniGoPortfolio.getAuthor(portfolio);
    const authorLine = document.createElement('span');
    authorLine.className = 'portfolio-card-author';
    const authorName = document.createElement('b');
    authorName.textContent = author.displayName || author.username || uiText('ผู้ใช้ UniGO');
    authorLine.append(authorName);
    const educationLabels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
    const roleName = educationLabels[author.educationType] || author.role || 'บุคคลทั่วไป';
    const role = document.createElement('span');
    role.className = 'portfolio-author-role';
    role.dataset.role = roleName;
    role.textContent = ` · ${uiText(roleName)}`;
    authorLine.append(role);
    const username = document.createElement('span');
    username.className = 'portfolio-card-username';
    username.textContent = author.username ? `@${author.username.replace(/^@/, '')}` : '';
    const title = document.createElement('strong');
    title.className = 'portfolio-card-faculty';
    title.textContent = portfolio.title || 'Portfolio';
    const catalog = window.UniGoPortfolio.options || { universities: [], faculties: [] };
    const university = catalog.universities.find((item) => item.id === String(portfolio.universityId || ''));
    const faculty = catalog.faculties.find((item) => item.id === String(portfolio.facultyId || ''));
    details.append(authorLine);
    if (username.textContent) details.append(username);
    details.append(title);
    [faculty?.name, university?.name].filter(Boolean).forEach((name) => {
      const academic = document.createElement('span');
      academic.className = 'portfolio-card-academic';
      academic.textContent = name;
      details.append(academic);
    });
    if (portfolio.deletedAt) {
      const deleted = document.createElement('span');
      deleted.className = 'portfolio-card-university';
      deleted.textContent = uiText('ลบชั่วคราว');
      details.append(deleted);
    }
    const openDetails = document.createElement('button');
    openDetails.type = 'button';
    openDetails.className = 'portfolio-open-details';
    openDetails.append(details);
    const summary = document.createElement('div');
    summary.className = 'portfolio-card-summary';
    summary.append(openDetails);
    const wrapper = document.createElement('div');
    wrapper.className = 'portfolio-card-wrap';
    wrapper.dataset.portfolioId = portfolio.id;
    wrapper.append(card, window.createSavedButton({
      type: 'portfolio', id: portfolio.id, title: portfolio.title || 'Portfolio',
      detail: portfolio.summary || '', image: portfolio.cover || null, iconOnly: true
    }));
    card.append(openCover, summary);
    const cardError = document.createElement('p');
    cardError.className = 'portfolio-card-error';
    cardError.setAttribute('role', 'alert');
    cardError.hidden = true;
    card.append(cardError);
    async function openPortfolio(opener) {
      cardError.hidden = true;
      try {
        let detail = portfolio;
        if (portfolio.directory) {
          const records = await window.UniGoPortfolio.storage.getForUser(portfolio.authorId);
          detail = records[0];
          if (!detail) throw new Error(uiText('พอร์ตนี้ไม่พร้อมให้เข้าชมแล้ว'));
        }
        window.UniGoPortfolio.viewer.open(detail, opener);
      } catch {
        cardError.textContent = uiText('เปิดพอร์ตไม่สำเร็จ หรือเจ้าของเปลี่ยนการมองเห็นแล้ว');
        cardError.hidden = false;
      }
    }
    openCover.addEventListener('click', () => openPortfolio(openCover));
    openDetails.addEventListener('click', () => openPortfolio(openDetails));
    return wrapper;
  }
  const options = window.UniGoPortfolio.options;
      const university = options.universities.find((item) => item.id === portfolio.universityId);
      const faculty = window.UniGoPortfolio.getFaculty(portfolio);
      if (!university || !faculty || !portfolio.cover) return;
      const card = document.createElement('div');
      card.className = 'portfolio-card';
      const openCover = document.createElement('button');
      openCover.type = 'button';
      openCover.className = 'portfolio-open-cover';
      openCover.setAttribute('aria-label', uiFormat`เปิดพอร์ต ${university.name} · ${faculty.name}`);
      const cover = document.createElement('img');
      cover.className = 'portfolio-card-cover';
      cover.src = URL.createObjectURL(portfolio.cover);
      objectUrls.push(cover.src);
      cover.alt = uiText('หน้าปกพอร์ต');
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
      authorName.textContent = authorInfo.displayName || uiText('คุณ');
      authorLine.append(authorName);
      if (authorInfo.role) {
        const role = document.createElement('span');
        role.className = 'portfolio-author-role';
        role.dataset.role = authorInfo.role;
        role.textContent = ` · ${authorInfo.role}`;
        authorLine.append(role);
      }
      details.prepend(authorLine);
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
        title: uiFormat`พอร์ต ${faculty.name} · ${university.name}`,
        detail: portfolio.caption || '', image: portfolio.cover,
        demo: Boolean(portfolio.demo), iconOnly: true
      }));
      return wrapper;
};
