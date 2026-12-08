// เตรียมตัวเลือกมหาวิทยาลัย คณะ และข้อมูลเจ้าของพอร์ต
// Shared portfolio identity helpers and live university/faculty catalog.
(function () {
  'use strict';
  // เก็บ window.UniGoPortfolio = window.UniGoPortfolio || {} ไว้ใน portfolio
  const portfolio = window.UniGoPortfolio = window.UniGoPortfolio || {};
  // เก็บ ออบเจ็กต์ที่รวม universities, faculties ไว้ใน empty
  const empty = { universities: [], faculties: [] };
  // เก็บค่าจาก empty ไว้ใน portfolio.options
  portfolio.options = empty;

  // เรียก Object.defineProperty() โดยส่ง portfolio, “currentUser”, { // อ่านค่าปัจจุบันของคุณสมบัตินี้ get() { const store = window.UniGoProfileStore; const profi
  Object.defineProperty(portfolio, 'currentUser', {
    // อ่านค่าปัจจุบันของคุณสมบัตินี้
    get() {
      // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
      const store = window.UniGoProfileStore;
      // เก็บ store?.getVerifiedCurrentProfile?.() ไว้ใน profile
      const profile = store?.getVerifiedCurrentProfile?.();
      // ถ้า profile เป็นค่าว่างหรือ false ให้ส่ง { id: '', userId: '', displayName: '', username: '', role: '', avatarUrl: '' } กลับไปทันที
      if (!profile) return { id: '', userId: '', displayName: '', username: '', role: '', avatarUrl: '' };
      // ส่ง ออบเจ็กต์ที่รวม id, displayName กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return { ...profile, id: String(profile.userId), displayName: store.getDisplayName(profile) };
    }
  });
  // ตรวจว่าโพสต์นี้เป็นของบัญชีปัจจุบันหรือไม่
  portfolio.isOwnPost = function (post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // เก็บ ค่า portfolio.currentUser ไว้ใน currentUser
    const currentUser = portfolio.currentUser;
    // ถ้า post เป็นค่าว่างหรือ false หรือ post.demo เป็นจริงหรือมีค่า หรือ currentUser.id เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (!post || post.demo || !currentUser.id) return false;
    // ถ้า post.authorId เป็นจริงหรือมีค่า ให้ส่ง String(post.authorId) === currentUser.id กลับไปทันที
    if (post.authorId) return String(post.authorId) === currentUser.id;
    // ส่ง post.name === currentUser.displayName กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return post.name === currentUser.displayName;
  };
  // ตรวจว่าพอร์ตนี้เป็นของบัญชีปัจจุบันหรือไม่
  portfolio.isOwnPortfolio = function (item) {
    // ค่าที่รับมา: item

    // เก็บ ค่า portfolio.currentUser ไว้ใน currentUser
    const currentUser = portfolio.currentUser;
    // ถ้า item เป็นค่าว่างหรือ false หรือ item.demo เป็นจริงหรือมีค่า หรือ currentUser.id เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (!item || item.demo || !currentUser.id) return false;
    // เก็บ ค่า item.author ไว้ใน author
    const author = item.author;
    // ถ้า author?.id เป็นจริงหรือมีค่า ให้ส่ง String(author.id) === currentUser.id กลับไปทันที
    if (author?.id) return String(author.id) === currentUser.id;
    // ส่ง author?.displayName === currentUser.displayName กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return author?.displayName === currentUser.displayName;
  };
  // อ่านข้อมูลเจ้าของเนื้อหาที่ใช้แสดงบนหน้า
  portfolio.getAuthor = function (item) {
    // ค่าที่รับมา: item

    // เก็บ item?.author ไว้ใน author
    const author = item?.author;
    // ถ้า portfolio.isOwnPortfolio(item) เป็นจริงหรือมีค่า ให้ส่ง { ...portfolio.currentUser } กลับไปทันที
    if (portfolio.isOwnPortfolio(item)) return { ...portfolio.currentUser };
    // ถ้า author เป็นค่าว่างหรือ false ให้ส่ง { id: item?.authorId, displayName: 'ผู้ใช้ UniGO', role: '' } กลับไปทันที
    if (!author) return { id: item?.authorId, displayName: 'ผู้ใช้ UniGO', role: '' };
    // ส่ง ออบเจ็กต์ที่รวม role กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...author, role: author.role || 'บุคคลทั่วไป' };
  };
  // เติมตัวเลือกลงช่องเลือกและตั้งข้อความเริ่มต้น
  portfolio.fillSelect = function (select, items, placeholder, notify = true) {
    // ค่าที่รับมา: select / items / placeholder / notify

    // ถ้า select เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!select) return;
    // แทนเนื้อหาเดิมของ select ด้วย new Option(placeholder, '')
    select.replaceChildren(new Option(placeholder, ''));
    // ทำคำสั่งด้านในทีละรายการของ items
    items.forEach(item => select.add(new Option(item.name, String(item.id))));
    // ถ้า notify เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (notify) select.dispatchEvent(new Event('portfolio:options-updated'));
  };

  // เลือกเฉพาะคณะที่อยู่ในมหาวิทยาลัยนั้น
  portfolio.getFaculties = universityId => universityId
    ? portfolio.options.faculties.filter(faculty => String(faculty.universityId) === String(universityId))
    : [];
  // หาคณะของพอร์ตจากรหัสที่บันทึกไว้
  portfolio.getFaculty = item => portfolio.options.faculties
    .find(faculty => String(faculty.id) === String(item?.facultyId));
  // เปลี่ยนตัวเลือกคณะตามมหาวิทยาลัยที่เลือก
  portfolio.updateFacultySelect = function (select, universityId, isUpload = false, selectedFacultyId = '') {
    // ค่าที่รับมา: select / universityId = รหัสมหาวิทยาลัย / isUpload / selectedFacultyId

    // ถ้า select เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!select) return;
    // เรียก portfolio.getFaculties() โดยส่ง universityId แล้วเก็บผลไว้ใน faculties
    const faculties = portfolio.getFaculties(universityId);
    // เรียก portfolio.fillSelect() โดยส่ง select, faculties, universityId ? 'เลือกคณะ (ไม่บังคับ)' : (isUpload ? 'เลือกมหาวิทยาลัยก่อน' : 'คณะ')
    portfolio.fillSelect(select, faculties, universityId ? 'เลือกคณะ (ไม่บังคับ)' : (isUpload ? 'เลือกมหาวิทยาลัยก่อน' : 'คณะ'), false);
    // เปิดหรือปิด select ตาม เรียก Boolean() โดยส่ง isUpload && !universityId
    select.disabled = Boolean(isUpload && !universityId);
    // เรียก String() โดยส่ง selectedFacultyId || '' แล้วเก็บผลไว้ใน selected
    const selected = String(selectedFacultyId || '');
    // เติมค่าของช่อง select ด้วย ค่าที่เลือกตามเงื่อนไข faculties.some(faculty => String(faculty.id) === selected) เป็นจริงหรือมีค่า
    select.value = faculties.some(faculty => String(faculty.id) === selected) ? selected : '';
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก select ทำงานต่อ
    select.dispatchEvent(new Event('portfolio:options-updated'));
  };

  // เรียก Boolean() โดยส่ง document.querySelector('#portfolio-university, #profile-portfolio-list') แล้วเก็บผลไว้ใน catalogRequired
  const catalogRequired = Boolean(document.querySelector('#portfolio-university, #profile-portfolio-list'));
  // เก็บ ค่าที่เลือกตามเงื่อนไข catalogRequired เป็นจริงหรือมีค่า ไว้ใน catalogLoad
  const catalogLoad = catalogRequired ? window.UniGoUniversityApi.loadCatalog() : Promise.resolve(empty);
  // เรียก catalogLoad.then() โดยส่ง catalog => { portfolio.options = { universities: catalog.universities.map(university => ({ id: แล้วเก็บผลไว้ใน portfolio.catalogReady
  portfolio.catalogReady = catalogLoad.then(catalog => {
    // เก็บ ออบเจ็กต์ที่รวม universities, faculties ไว้ใน portfolio.options
    portfolio.options = {
      universities: catalog.universities.map(university => ({
        id: String(university.id), name: university.name, shortName: university.shortName || '',
        logo: university.logoUrl || '', initials: university.name.slice(0, 2)
      })),
      faculties: catalog.faculties.map(faculty => ({
        id: String(faculty.id), universityId: String(faculty.universityId), name: faculty.name
      }))
    };
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('portfolio:catalog-ready'));
    // ส่ง ค่า portfolio.options กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return portfolio.options;
  });
  // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
  portfolio.catalogReady.catch(() => { /* The feed remains usable; forms show a catalog error. */ });
}());
