// Shared portfolio identity helpers and live university/faculty catalog.
(function () {
  'use strict';
  const portfolio = window.UniGoPortfolio = window.UniGoPortfolio || {};
  const empty = { universities: [], faculties: [] };
  portfolio.options = empty;

  Object.defineProperty(portfolio, 'currentUser', {
    get() {
      const store = window.UniGoProfileStore;
      const profile = store?.getVerifiedCurrentProfile?.();
      if (!profile) return { id: '', userId: '', displayName: '', username: '', role: '', avatarUrl: '' };
      return { ...profile, id: String(profile.userId), displayName: store.getDisplayName(profile) };
    }
  });
  portfolio.isOwnPost = function (post) {
    const currentUser = portfolio.currentUser;
    if (!post || post.demo || !currentUser.id) return false;
    if (post.authorId) return String(post.authorId) === currentUser.id;
    return post.name === currentUser.displayName;
  };
  portfolio.isOwnPortfolio = function (item) {
    const currentUser = portfolio.currentUser;
    if (!item || item.demo || !currentUser.id) return false;
    const author = item.author;
    if (author?.id) return String(author.id) === currentUser.id;
    return author?.displayName === currentUser.displayName;
  };
  portfolio.getAuthor = function (item) {
    const author = item?.author;
    if (portfolio.isOwnPortfolio(item)) return { ...portfolio.currentUser };
    if (!author) return { id: item?.authorId, displayName: 'ผู้ใช้ UniGO', role: '' };
    return { ...author, role: author.role || 'บุคคลทั่วไป' };
  };
  portfolio.fillSelect = function (select, items, placeholder, notify = true) {
    if (!select) return;
    select.replaceChildren(new Option(placeholder, ''));
    items.forEach(item => select.add(new Option(item.name, String(item.id))));
    if (notify) select.dispatchEvent(new Event('portfolio:options-updated'));
  };

  portfolio.getFaculties = universityId => universityId
    ? portfolio.options.faculties.filter(faculty => String(faculty.universityId) === String(universityId))
    : [];
  portfolio.getFaculty = item => portfolio.options.faculties
    .find(faculty => String(faculty.id) === String(item?.facultyId));
  portfolio.updateFacultySelect = function (select, universityId, isUpload = false, selectedFacultyId = '') {
    if (!select) return;
    const faculties = portfolio.getFaculties(universityId);
    portfolio.fillSelect(select, faculties, universityId ? 'เลือกคณะ (ไม่บังคับ)' : (isUpload ? 'เลือกมหาวิทยาลัยก่อน' : 'คณะ'), false);
    select.disabled = Boolean(isUpload && !universityId);
    const selected = String(selectedFacultyId || '');
    select.value = faculties.some(faculty => String(faculty.id) === selected) ? selected : '';
    select.dispatchEvent(new Event('portfolio:options-updated'));
  };

  const catalogRequired = Boolean(document.querySelector('#portfolio-university, #profile-portfolio-list'));
  const catalogLoad = catalogRequired ? window.UniGoUniversityApi.loadCatalog() : Promise.resolve(empty);
  portfolio.catalogReady = catalogLoad.then(catalog => {
    portfolio.options = {
      universities: catalog.universities.map(university => ({
        id: String(university.id), name: university.name, shortName: university.shortName || '',
        logo: university.logoUrl || '', initials: university.name.slice(0, 2)
      })),
      faculties: catalog.faculties.map(faculty => ({
        id: String(faculty.id), universityId: String(faculty.universityId), name: faculty.name
      }))
    };
    document.dispatchEvent(new Event('portfolio:catalog-ready'));
    return portfolio.options;
  });
  portfolio.catalogReady.catch(() => { /* The feed remains usable; forms show a catalog error. */ });
}());
