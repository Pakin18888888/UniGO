// จัดการแท็บ คำค้น ตัวกรอง และรายละเอียดจากชุดข้อมูล University Explorer
(function () {
  const data = window.UniGoUniversityData;
  const tabButtons = [...document.querySelectorAll('[data-university-tab]')];
  const searchInput = document.querySelector('#university-search');
  const searchClearButton = document.querySelector('#university-search-clear');
  const filterDisclosure = document.querySelector('#university-filter-disclosure');
  const provinceFilter = document.querySelector('#university-province-filter');
  const clearFiltersButton = document.querySelector('#university-clear-filters');
  const resultsStatus = document.querySelector('#university-results-status');
  const viewPanel = document.querySelector('#university-panel');
  const viewContent = document.querySelector('#university-view-content');
  const tabLabels = { universities: 'มหาวิทยาลัย', faculties: 'คณะ', subjects: 'สาขา' };
  const tabStates = {
    universities: [createRootView()],
    faculties: [createRootView()],
    subjects: [createRootView()],
  };
  let activeTab = 'universities';
  let statusTimerId = null;
  let pendingFocus = null;

  // สร้าง state เริ่มต้นแยกตามแท็บและหน้ารายการ
  function createRootView() {
    return { type: 'root', query: '', province: 'all', filtersOpen: false, scrollTop: 0, returnFocusKey: '' };
  }

  // คืน stack และ view ที่ผู้ใช้กำลังดูในหมวดปัจจุบัน
  function getCurrentStack() {
    return tabStates[activeTab];
  }

  function getCurrentView() {
    const stack = getCurrentStack();
    return stack[stack.length - 1];
  }

  // สร้าง element และใส่ข้อความผ่าน textContent
  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }

  // ค้นข้อมูลด้วย stable ID จากชุดข้อมูลกลาง
  function findUniversity(id) {
    return data.universities.find((item) => item.id === id) || null;
  }

  function findFaculty(id) {
    return data.faculties.find((item) => item.id === id) || null;
  }

  function findFacultyGroup(id) {
    return data.facultyGroups.find((item) => item.id === id) || null;
  }

  function findSubjectGroup(id) {
    return data.subjectGroups.find((item) => item.id === id) || null;
  }

  function findProgram(id) {
    return data.programs.find((item) => item.id === id) || null;
  }

  // คืนคณะและหลักสูตรที่สัมพันธ์กับมหาวิทยาลัยหรือคณะที่ระบุ
  function getFacultiesForUniversity(universityId) {
    return data.faculties.filter((faculty) => faculty.universityId === universityId);
  }

  function getProgramsForFaculty(facultyId) {
    return data.programs.filter((program) => program.facultyId === facultyId);
  }

  function getProgramsForSubjectGroup(groupId) {
    return data.programs.filter((program) => program.subjectGroupId === groupId);
  }

  // ใช้ชื่อระบุตัวมหาวิทยาลัยโดยไม่รวมคณะหรือหลักสูตรอื่น
  function getUniversityIdentitySearchText(university) {
    return [university.name, university.nameEn, ...(university.aliases || [])].filter(Boolean).join(' ');
  }

  // รวมคำค้นและข้อมูลที่เกี่ยวข้องโดยไม่เปลี่ยนข้อมูลต้นทาง
  function getUniversitySearchText(university) {
    const faculties = getFacultiesForUniversity(university.id);
    const programs = faculties.flatMap((faculty) => getProgramsForFaculty(faculty.id));
    const groups = faculties.map((faculty) => findFacultyGroup(faculty.facultyGroupId));
    const subjects = programs.map((program) => findSubjectGroup(program.subjectGroupId));
    return [
      university.name, university.nameEn, ...(university.aliases || []), university.province,
      ...(university.campuses || []),
      ...faculties.map((faculty) => faculty.name),
      ...groups.filter(Boolean).flatMap((group) => [group.name, ...(group.aliases || [])]),
      ...programs.flatMap((program) => [program.name, program.nameEn, program.campus]),
      ...subjects.filter(Boolean).flatMap((group) => [group.name, group.nameEn]),
    ].filter(Boolean).join(' ');
  }

  function getFacultySearchText(faculty) {
    const university = findUniversity(faculty.universityId);
    const group = findFacultyGroup(faculty.facultyGroupId);
    const programs = getProgramsForFaculty(faculty.id);
    const subjects = programs.map((program) => findSubjectGroup(program.subjectGroupId));
    return [
      faculty.name, university && getUniversityIdentitySearchText(university),
      group && group.name,
      ...programs.flatMap((program) => [program.name, program.nameEn, program.campus]),
      ...subjects.filter(Boolean).flatMap((subject) => [subject.name, subject.nameEn]),
    ].filter(Boolean).join(' ');
  }

  function getProgramSearchText(program) {
    const faculty = findFaculty(program.facultyId);
    const university = faculty && findUniversity(faculty.universityId);
    const subject = findSubjectGroup(program.subjectGroupId);
    return [
      program.name, program.nameEn, program.degree, program.campus,
      faculty && faculty.name, university && university.name, university && university.nameEn,
      subject && subject.name, subject && subject.nameEn,
    ].filter(Boolean).join(' ');
  }

  // รวมชื่อมหาวิทยาลัยและคณะจริงที่อยู่ในกลุ่มคณะ
  function getFacultyGroupSearchText(group) {
    return data.faculties
      .filter((faculty) => faculty.facultyGroupId === group.id)
      .map(getFacultySearchText)
      .join(' ');
  }

  // รวมชื่อมหาวิทยาลัยและหลักสูตรจริงที่อยู่ในกลุ่มสาขา
  function getSubjectGroupSearchText(group) {
    return getProgramsForSubjectGroup(group.id).map(getProgramSearchText).join(' ');
  }

  // เปรียบเทียบคำค้นไทยหรืออังกฤษหลังตัดช่องว่างหัวท้าย
  function matchesQuery(query, text) {
    const normalizedQuery = query.trim().toLocaleLowerCase('th-TH');
    return !normalizedQuery || String(text || '').toLocaleLowerCase('th-TH').includes(normalizedQuery);
  }

  // แยกพื้นที่ที่ระบุใน province เพื่อให้กรองจังหวัดร่วมกันได้
  function getUniversityAreas(university) {
    return String(university.province || '').split('/').map((area) => area.trim()).filter(Boolean);
  }

  function matchesProvince(university, selectedArea) {
    return selectedArea === 'all' || getUniversityAreas(university).includes(selectedArea);
  }

  // นับมหาวิทยาลัยแบบไม่ซ้ำจากความสัมพันธ์คณะหรือหลักสูตร
  function countUniversitiesForFacultyGroup(groupId, selectedArea = 'all') {
    const ids = new Set(data.faculties
      .filter((faculty) => faculty.facultyGroupId === groupId)
      .map((faculty) => faculty.universityId)
      .filter((id) => {
        const university = findUniversity(id);
        return university && matchesProvince(university, selectedArea);
      }));
    return ids.size;
  }

  function countUniversitiesForSubjectGroup(groupId, selectedArea = 'all') {
    const ids = new Set(getProgramsForSubjectGroup(groupId)
      .map((program) => {
        const faculty = findFaculty(program.facultyId);
        return faculty && faculty.universityId;
      })
      .filter((id) => {
        const university = findUniversity(id);
        return university && matchesProvince(university, selectedArea);
      }));
    return ids.size;
  }

  // ตั้งค่ารายการจังหวัดจากมหาวิทยาลัยที่มีอยู่ในชุดข้อมูล
  function populateProvinceOptions() {
    const allAreas = [...new Set(data.universities.flatMap(getUniversityAreas))]
      .sort((a, b) => a.localeCompare(b, 'th'));
    allAreas.forEach((area) => {
      const option = createElement('option', '', area);
      option.value = area;
      provinceFilter.append(option);
    });
  }

  // คืนคำอธิบายของตำแหน่งค้นหาเพื่อให้ placeholder สื่อขอบเขตชัดเจน
  function getSearchContext(view) {
    if (activeTab === 'universities') {
      if (view.type === 'university') {
        const university = findUniversity(view.universityId);
        return { placeholder: `ค้นหาคณะและสาขาใน${university ? university.name : 'มหาวิทยาลัยนี้'}`, label: `ค้นหาคณะและสาขาใน${university ? university.name : 'มหาวิทยาลัยนี้'}` };
      }
      if (view.type === 'program') return { placeholder: 'ค้นหาในรายละเอียดหลักสูตร', label: 'ค้นหาในรายละเอียดหลักสูตร' };
      return { placeholder: 'ค้นหามหาวิทยาลัย', label: 'ค้นหามหาวิทยาลัย ชื่อย่อ คณะ หรือสาขา' };
    }
    if (activeTab === 'faculties') {
      if (view.type === 'faculty-group') {
        const group = findFacultyGroup(view.groupId);
        return { placeholder: `ค้นหามหาวิทยาลัยในกลุ่ม${group ? group.name : 'คณะนี้'}`, label: `ค้นหาในมหาวิทยาลัยของกลุ่ม${group ? group.name : 'คณะนี้'}` };
      }
      if (view.type === 'faculty') {
        const faculty = findFaculty(view.facultyId);
        return { placeholder: `ค้นหาสาขาใน${faculty ? faculty.name : 'คณะนี้'}`, label: `ค้นหาสาขาใน${faculty ? faculty.name : 'คณะนี้'}` };
      }
      if (view.type === 'program') return { placeholder: 'ค้นหาในรายละเอียดหลักสูตร', label: 'ค้นหาในรายละเอียดหลักสูตร' };
      return { placeholder: 'ค้นหากลุ่มคณะ', label: 'ค้นหากลุ่มคณะหรือมหาวิทยาลัยที่เกี่ยวข้อง' };
    }
    if (view.type === 'subject-group') {
      const group = findSubjectGroup(view.groupId);
      return { placeholder: `ค้นหาหลักสูตรในกลุ่ม${group ? group.name : 'สาขานี้'}`, label: `ค้นหาในหลักสูตรของกลุ่ม${group ? group.name : 'สาขานี้'}` };
    }
    if (view.type === 'program') return { placeholder: 'ค้นหาในรายละเอียดหลักสูตร', label: 'ค้นหาในรายละเอียดหลักสูตร' };
    return { placeholder: 'ค้นหากลุ่มสาขา', label: 'ค้นหากลุ่มสาขาหรือคณะที่เกี่ยวข้อง' };
  }

  // ซิงก์ช่องค้นหาและตัวกรองเมื่อเปลี่ยนแท็บหรือเปิดรายละเอียด
  function updateSearchControls(view, restoreInput) {
    const context = getSearchContext(view);
    searchInput.placeholder = context.placeholder;
    searchInput.setAttribute('aria-label', context.label);
    if (restoreInput) searchInput.value = view.query;
    searchClearButton.hidden = view.query.length === 0;
    filterDisclosure.open = view.filtersOpen;
    filterDisclosure.hidden = view.type === 'program';
    provinceFilter.value = view.province;
    clearFiltersButton.disabled = view.query.length === 0 && view.province === 'all';
  }

  // ประกาศจำนวนผลทันทีหรือหน่วงหลังพิมพ์เพื่อไม่รบกวนทุกตัวอักษร
  function setResultsStatus(message, debounce = false) {
    if (statusTimerId !== null) window.clearTimeout(statusTimerId);
    statusTimerId = null;
    if (!debounce) {
      resultsStatus.textContent = message;
      return;
    }
    statusTimerId = window.setTimeout(() => {
      resultsStatus.textContent = message;
      statusTimerId = null;
    }, 350);
  }

  // สร้าง breadcrumb ที่ย้อนกลับไปยังระดับเดิมได้
  function getViewLabel(view) {
    if (view.type === 'root') return tabLabels[activeTab];
    if (view.type === 'university') return (findUniversity(view.universityId) || {}).name || 'มหาวิทยาลัย';
    if (view.type === 'faculty-group') return (findFacultyGroup(view.groupId) || {}).name || 'กลุ่มคณะ';
    if (view.type === 'faculty') return (findFaculty(view.facultyId) || {}).name || 'คณะ';
    if (view.type === 'subject-group') return (findSubjectGroup(view.groupId) || {}).name || 'กลุ่มสาขา';
    if (view.type === 'program') return (findProgram(view.programId) || {}).name || 'หลักสูตร';
    return tabLabels[activeTab];
  }

  function createBreadcrumb() {
    const breadcrumb = createElement('nav', 'university-breadcrumb');
    breadcrumb.setAttribute('aria-label', 'เส้นทางใน University Explorer');
    const list = createElement('ol', 'university-breadcrumb-list');
    const stack = getCurrentStack();
    stack.forEach((view, index) => {
      const item = createElement('li', 'university-breadcrumb-item');
      if (index === stack.length - 1) {
        const current = createElement('span', '', getViewLabel(view));
        current.setAttribute('aria-current', 'page');
        item.append(current);
      } else {
        const button = createElement('button', '', getViewLabel(view));
        button.type = 'button';
        button.dataset.action = 'breadcrumb';
        button.dataset.index = String(index);
        item.append(button);
      }
      list.append(item);
    });
    breadcrumb.append(list);
    return breadcrumb;
  }

  // สร้างหัวข้อรายละเอียดพร้อมปุ่มย้อนกลับและ focus target
  function createViewHeader(title, subtitle, backText) {
    const wrapper = createElement('header', 'university-view-heading');
    wrapper.append(createBreadcrumb());
    const heading = createElement('h2', '', title);
    heading.tabIndex = -1;
    heading.dataset.viewHeading = 'true';
    wrapper.append(heading);
    if (subtitle) wrapper.append(createElement('p', 'university-view-subtitle', subtitle));
    if (backText) {
      const backButton = createElement('button', 'university-back-button', backText);
      backButton.type = 'button';
      backButton.dataset.action = 'back';
      wrapper.append(backButton);
    }
    return wrapper;
  }

  // สร้างการ์ดรายการแนวนอนให้ทุกหมวดใช้รูปแบบเดียวกัน
  function createResultCard(options) {
    const card = createElement('article', 'university-result-card');
    const mark = createElement('span', 'university-result-mark', options.mark || 'U');
    mark.setAttribute('aria-hidden', 'true');
    const content = createElement('div', 'university-result-copy');
    content.append(createElement('h2', 'university-result-title', options.title));
    if (options.subtitle) content.append(createElement('p', 'university-result-subtitle', options.subtitle));
    if (options.note) content.append(createElement('p', 'university-result-note', options.note));
    const action = createElement('button', 'university-result-action', options.actionLabel || 'ดูรายละเอียด →');
    action.type = 'button';
    action.dataset.action = options.action;
    if (options.id) action.dataset.id = options.id;
    if (options.focusKey) action.dataset.focusKey = options.focusKey;
    card.append(mark, content, action);
    return card;
  }

  // แสดง empty state พร้อมทางล้างคำค้นเมื่อไม่มีรายการตรงเงื่อนไข
  function createEmptyState(message) {
    const empty = createElement('div', 'university-empty-state');
    empty.append(createElement('p', '', message));
    const view = getCurrentView();
    if (view.query || view.province !== 'all') {
      const clearButton = createElement('button', 'university-clear-empty', 'ล้างคำค้นและตัวกรอง');
      clearButton.type = 'button';
      clearButton.dataset.action = 'clear-filters';
      empty.append(clearButton);
    }
    return empty;
  }

  // เรนเดอร์รายการมหาวิทยาลัยตามคำค้นและจังหวัดที่เลือก
  function renderUniversityRoot(view) {
    const query = view.query;
    const universities = data.universities.filter((university) => (
      matchesProvince(university, view.province)
      && matchesQuery(query, getUniversitySearchText(university))
    ));
    universities.forEach((university) => {
      viewContent.append(createResultCard({
        mark: 'U',
        title: university.name,
        subtitle: university.province || 'ยังไม่มีข้อมูลสถานที่',
        action: 'open-university',
        id: university.id,
        focusKey: `university-${university.id}`,
        actionLabel: 'ดูคณะและสาขา →',
      }));
    });
    if (!universities.length) viewContent.append(createEmptyState('ไม่พบมหาวิทยาลัยในชุดข้อมูลตัวอย่าง'));
    return `แสดง ${universities.length} จาก ${data.universities.length} มหาวิทยาลัยในชุดข้อมูลตัวอย่าง`;
  }

  // เรนเดอร์กลุ่มคณะที่มีคณะจริงเชื่อมอยู่ในชุดข้อมูล
  function renderFacultyGroups(view) {
    const groups = [...data.facultyGroups]
      .filter((group) => countUniversitiesForFacultyGroup(group.id, view.province) > 0)
      .filter((group) => matchesQuery(view.query, [group.name, ...(group.aliases || []), getFacultyGroupSearchText(group)].join(' ')))
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
    groups.forEach((group) => {
      const universityCount = countUniversitiesForFacultyGroup(group.id, view.province);
      viewContent.append(createResultCard({
        mark: 'ค',
        title: group.name,
        subtitle: `${universityCount} มหาวิทยาลัยในชุดข้อมูลตัวอย่าง`,
        action: 'open-faculty-group',
        id: group.id,
        focusKey: `faculty-group-${group.id}`,
        actionLabel: 'ดูมหาวิทยาลัย →',
      }));
    });
    if (!groups.length) viewContent.append(createEmptyState('ไม่พบกลุ่มคณะในชุดข้อมูลตัวอย่าง'));
    return `แสดง ${groups.length} กลุ่มคณะในชุดข้อมูลตัวอย่าง`;
  }

  // เรนเดอร์มหาวิทยาลัยในกลุ่มคณะพร้อมชื่อคณะจริงของแต่ละแห่ง
  function renderUniversitiesInFacultyGroup(view) {
    const group = findFacultyGroup(view.groupId);
    if (!group) {
      viewContent.append(createEmptyState('ไม่พบกลุ่มคณะที่เลือก'));
      return 'ไม่พบข้อมูลกลุ่มคณะที่เลือก';
    }
    viewContent.append(createViewHeader(group.name, 'รายชื่อมหาวิทยาลัยและชื่อคณะที่อยู่ในกลุ่มตัวอย่างนี้', 'กลับรายการคณะ'));
    const query = view.query;
    const faculties = data.faculties.filter((faculty) => {
      if (faculty.facultyGroupId !== group.id) return false;
      const university = findUniversity(faculty.universityId);
      return university
        && matchesProvince(university, view.province)
        && matchesQuery(query, getFacultySearchText(faculty));
    }).sort((a, b) => {
      const universityA = findUniversity(a.universityId);
      const universityB = findUniversity(b.universityId);
      return (universityA && universityA.name || '').localeCompare(universityB && universityB.name || '', 'th');
    });
    faculties.forEach((faculty) => {
      const university = findUniversity(faculty.universityId);
      viewContent.append(createResultCard({
        mark: 'U',
        title: university.name,
        subtitle: faculty.name,
        note: 'ชื่อคณะจริงตามข้อมูลตัวอย่าง',
        action: 'open-faculty',
        id: faculty.id,
        focusKey: `faculty-${faculty.id}`,
        actionLabel: 'ดูสาขาของคณะ →',
      }));
    });
    if (!faculties.length) viewContent.append(createEmptyState('ไม่พบมหาวิทยาลัยที่ตรงกับคำค้นหรือตัวกรอง'));
    return `แสดง ${faculties.length} คณะในกลุ่ม ${group.name}`;
  }

  // เรนเดอร์กลุ่มสาขาที่มีหลักสูตรและมหาวิทยาลัยสัมพันธ์จริงในชุดข้อมูล
  function renderSubjectGroups(view) {
    const groups = [...data.subjectGroups]
      .filter((group) => countUniversitiesForSubjectGroup(group.id, view.province) > 0)
      .filter((group) => {
        const facultyGroup = findFacultyGroup(group.facultyGroupId);
        return matchesQuery(view.query, [group.name, group.nameEn, facultyGroup && facultyGroup.name, getSubjectGroupSearchText(group)].filter(Boolean).join(' '));
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
    groups.forEach((group) => {
      const facultyGroup = findFacultyGroup(group.facultyGroupId);
      const universityCount = countUniversitiesForSubjectGroup(group.id, view.province);
      viewContent.append(createResultCard({
        mark: 'ส',
        title: group.name,
        subtitle: facultyGroup ? `คณะที่เกี่ยวข้อง: ${facultyGroup.name}` : 'ยังไม่มีข้อมูลกลุ่มคณะ',
        note: `${universityCount} มหาวิทยาลัยในชุดข้อมูลตัวอย่าง`,
        action: 'open-subject-group',
        id: group.id,
        focusKey: `subject-group-${group.id}`,
        actionLabel: 'ดูมหาวิทยาลัย →',
      }));
    });
    if (!groups.length) viewContent.append(createEmptyState('ไม่พบกลุ่มสาขาในชุดข้อมูลตัวอย่าง'));
    return `แสดง ${groups.length} กลุ่มสาขาในชุดข้อมูลตัวอย่าง`;
  }

  // รวมหลักสูตรของมหาวิทยาลัยเดียวกันไว้ในการ์ดเดียว
  function renderProgramsInSubjectGroup(view) {
    const group = findSubjectGroup(view.groupId);
    if (!group) {
      viewContent.append(createEmptyState('ไม่พบกลุ่มสาขาที่เลือก'));
      return 'ไม่พบข้อมูลกลุ่มสาขาที่เลือก';
    }
    viewContent.append(createViewHeader(group.name, 'มหาวิทยาลัย คณะจริง และหลักสูตรในกลุ่มตัวอย่างนี้', 'กลับรายการสาขา'));
    const query = view.query;
    const programs = getProgramsForSubjectGroup(group.id).filter((program) => {
      const faculty = findFaculty(program.facultyId);
      const university = faculty && findUniversity(faculty.universityId);
      const queryMatchesUniversity = university && matchesQuery(query, getUniversityIdentitySearchText(university));
      return university
        && matchesProvince(university, view.province)
        && (!query || queryMatchesUniversity || matchesQuery(query, getProgramSearchText(program)));
    });
    const byUniversity = new Map();
    programs.forEach((program) => {
      const faculty = findFaculty(program.facultyId);
      const university = faculty && findUniversity(faculty.universityId);
      if (!university) return;
      const items = byUniversity.get(university.id) || { university, programs: [] };
      items.programs.push({ program, faculty });
      byUniversity.set(university.id, items);
    });
    [...byUniversity.values()].sort((a, b) => a.university.name.localeCompare(b.university.name, 'th')).forEach((entry) => {
      const card = createElement('article', 'university-result-card university-program-group-card');
      const mark = createElement('span', 'university-result-mark', 'U');
      mark.setAttribute('aria-hidden', 'true');
      const content = createElement('div', 'university-result-copy');
      content.append(createElement('h2', 'university-result-title', entry.university.name));
      content.append(createElement('p', 'university-result-subtitle', entry.university.province || 'ยังไม่มีข้อมูลสถานที่'));
      entry.programs.forEach(({ program, faculty }) => {
        const item = createElement('div', 'university-program-group-item');
        item.append(createElement('p', 'university-result-note', faculty.name));
        item.append(createElement('p', 'university-program-name', program.name));
        item.append(createElement('p', 'university-result-subtitle', program.campus ? `วิทยาเขต ${program.campus}` : 'ยังไม่มีข้อมูลวิทยาเขต'));
        const open = createElement('button', 'university-result-action', 'ดูรายละเอียดหลักสูตร →');
        open.type = 'button';
        open.dataset.action = 'open-program';
        open.dataset.id = program.id;
        open.dataset.focusKey = `program-${program.id}`;
        item.append(open);
        content.append(item);
      });
      card.append(mark, content);
      viewContent.append(card);
    });
    if (byUniversity.size === 0) viewContent.append(createEmptyState('ไม่พบมหาวิทยาลัยหรือหลักสูตรที่ตรงกับคำค้นหาหรือตัวกรอง'));
    return `แสดง ${byUniversity.size} มหาวิทยาลัยในกลุ่ม ${group.name}`;
  }

  // สร้างข้อมูลสถานที่โดยแยกจังหวัดและวิทยาเขตที่มีหลักฐานในชุดข้อมูล
  function getLocationText(university, includeProvince = true) {
    const parts = [];
    if (includeProvince && university.province) parts.push(university.province);
    if (Array.isArray(university.campuses) && university.campuses.length) parts.push(`วิทยาเขต ${university.campuses.join(', ')}`);
    return parts.length ? parts.join(' · ') : 'ยังไม่มีข้อมูลสถานที่หรือวิทยาเขต';
  }

  // แสดงวันที่จาก model เท่านั้น และไม่สร้างวันที่ปัจจุบันแทนข้อมูลที่ไม่มี
  function formatUpdatedAt(value) {
    if (!value) return 'ยังไม่ระบุวันที่อัปเดต';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'ยังไม่ระบุวันที่อัปเดต';
    return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'Asia/Bangkok' }).format(date);
  }

  // สร้างแถวข้อมูลที่แสดงข้อความว่ายังไม่มีเมื่อ model ไม่มีค่า
  function createDetailField(label, value) {
    const wrapper = createElement('div', 'university-detail-field');
    wrapper.append(createElement('dt', '', label));
    wrapper.append(createElement('dd', '', value || 'ยังไม่มีข้อมูล กรุณาตรวจสอบประกาศทางการ'));
    return wrapper;
  }

  function createOfficialLink(url, label) {
    if (!url) return null;
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return null;
    }
    if (parsedUrl.protocol !== 'https:') return null;
    const link = createElement('a', 'university-official-link', `${label} ↗`);
    link.href = parsedUrl.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  // เรนเดอร์รายละเอียดมหาวิทยาลัยและคณะเป็น accordion ทีละคณะ
  function renderUniversityDetail(view) {
    const university = findUniversity(view.universityId);
    if (!university || !matchesProvince(university, view.province)) {
      viewContent.append(createViewHeader(university ? university.name : 'รายละเอียดมหาวิทยาลัย', '', 'กลับรายการมหาวิทยาลัย'));
      viewContent.append(createEmptyState('ไม่พบมหาวิทยาลัยนี้ในตัวกรองปัจจุบัน'));
      return 'ไม่พบมหาวิทยาลัยในตัวกรองปัจจุบัน';
    }
    viewContent.append(createViewHeader(university.name, getLocationText(university), 'กลับรายการมหาวิทยาลัย'));
    const summary = createElement('section', 'university-detail-summary');
    summary.setAttribute('aria-label', `ข้อมูล ${university.name}`);
    summary.append(createElement('p', '', university.description || 'ยังไม่มีคำอธิบายอย่างเป็นทางการในชุดข้อมูลตัวอย่าง'));
    const meta = createElement('dl', 'university-detail-fields');
    meta.append(createDetailField('จังหวัด', university.province));
    meta.append(createDetailField('วิทยาเขตในชุดข้อมูล', Array.isArray(university.campuses) ? university.campuses.join(', ') : null));
    meta.append(createDetailField('วันที่อัปเดตข้อมูล', formatUpdatedAt(university.updatedAt)));
    summary.append(meta);
    const officialLink = createOfficialLink(university.officialUrl, 'เปิดเว็บไซต์มหาวิทยาลัย');
    if (officialLink) summary.append(officialLink);
    viewContent.append(summary);

    const heading = createElement('h3', 'university-section-title', 'คณะ');
    viewContent.append(heading);
    const facultyList = createElement('div', 'university-accordion-list');
    const queryMatchesUniversity = matchesQuery(view.query, getUniversityIdentitySearchText(university));
    const faculties = getFacultiesForUniversity(university.id).filter((faculty) => {
      if (!view.query || queryMatchesUniversity) return true;
      return matchesQuery(view.query, getFacultySearchText(faculty));
    });
    faculties.forEach((faculty) => {
      const accordion = createElement('div', 'university-accordion-item');
      const contentId = `university-accordion-${faculty.id}`;
      const isOpen = view.openFacultyId === faculty.id;
      const toggle = createElement('button', 'university-accordion-toggle', faculty.name);
      toggle.type = 'button';
      toggle.dataset.action = 'toggle-faculty';
      toggle.dataset.id = faculty.id;
      toggle.dataset.focusKey = `faculty-toggle-${faculty.id}`;
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.setAttribute('aria-controls', contentId);
      const indicator = createElement('span', 'university-accordion-indicator', isOpen ? '−' : '+');
      indicator.setAttribute('aria-hidden', 'true');
      toggle.append(indicator);
      const panel = createElement('div', 'university-accordion-panel');
      panel.id = contentId;
      panel.hidden = !isOpen;
      if (isOpen) {
        const programs = getProgramsForFaculty(faculty.id).filter((program) => (
          !view.query || queryMatchesUniversity || matchesQuery(view.query, getProgramSearchText(program))
        ));
        programs.forEach((program) => panel.append(createProgramButton(program)));
        if (!programs.length) panel.append(createElement('p', 'university-detail-empty', 'ยังไม่มีสาขาที่ตรงกับคำค้นในข้อมูลชุดนี้'));
      }
      accordion.append(toggle, panel);
      facultyList.append(accordion);
    });
    if (!faculties.length) facultyList.append(createEmptyState('ไม่พบคณะหรือสาขาที่ตรงกับคำค้น'));
    viewContent.append(facultyList);
    return `แสดง ${faculties.length} คณะของ ${university.name}`;
  }

  // สร้างปุ่มเปิดรายละเอียดหลักสูตรจาก accordion หรือรายการผลลัพธ์
  function createProgramButton(program) {
    const button = createElement('button', 'university-program-button', '');
    button.type = 'button';
    button.dataset.action = 'open-program';
    button.dataset.id = program.id;
    button.dataset.focusKey = `program-${program.id}`;
    const name = createElement('span', 'university-program-button-name', program.name);
    const campus = createElement('span', 'university-program-button-campus', program.campus ? `วิทยาเขต ${program.campus}` : 'ดูข้อมูลหลักสูตร');
    const arrow = createElement('span', 'university-program-button-arrow', '→');
    arrow.setAttribute('aria-hidden', 'true');
    button.append(name, campus, arrow);
    return button;
  }

  // เรนเดอร์มหาวิทยาลัยที่เปิดคณะนั้นและหลักสูตรในคณะที่เกี่ยวข้อง
  function renderFacultyDetail(view) {
    const faculty = findFaculty(view.facultyId);
    const university = faculty && findUniversity(faculty.universityId);
    if (!faculty || !university || !matchesProvince(university, view.province)) {
      viewContent.append(createViewHeader(faculty ? faculty.name : 'รายละเอียดคณะ', '', 'กลับรายการมหาวิทยาลัย'));
      viewContent.append(createEmptyState('ไม่พบคณะที่เลือกในตัวกรองปัจจุบัน'));
      return 'ไม่พบคณะในตัวกรองปัจจุบัน';
    }
    viewContent.append(createViewHeader(faculty.name, university.name, 'กลับรายการมหาวิทยาลัย'));
    const queryMatchesParent = matchesQuery(view.query, [faculty.name, getUniversityIdentitySearchText(university)].join(' '));
    const programs = getProgramsForFaculty(faculty.id).filter((program) => (
      !view.query || queryMatchesParent || matchesQuery(view.query, getProgramSearchText(program))
    ));
    programs.forEach((program) => viewContent.append(createProgramCard(program)));
    if (!programs.length) viewContent.append(createEmptyState('ไม่พบสาขาในคณะที่ตรงกับคำค้น'));
    return `แสดง ${programs.length} หลักสูตรใน${faculty.name}`;
  }

  // สร้างการ์ดหลักสูตรที่ใช้ซ้ำในมุมมองคณะ
  function createProgramCard(program) {
    const faculty = findFaculty(program.facultyId);
    const university = faculty && findUniversity(faculty.universityId);
    const card = createElement('article', 'university-result-card university-program-card');
    const mark = createElement('span', 'university-result-mark', 'ส');
    mark.setAttribute('aria-hidden', 'true');
    const content = createElement('div', 'university-result-copy');
    content.append(createElement('h3', 'university-result-title', program.name));
    content.append(createElement('p', 'university-result-subtitle', university ? university.name : 'ยังไม่มีข้อมูลมหาวิทยาลัย'));
    content.append(createElement('p', 'university-result-note', faculty ? faculty.name : 'ยังไม่มีข้อมูลคณะ'));
    content.append(createElement('p', 'university-result-subtitle', program.campus ? `วิทยาเขต ${program.campus}` : 'ยังไม่มีข้อมูลวิทยาเขต'));
    const action = createElement('button', 'university-result-action', 'ดูรายละเอียดหลักสูตร →');
    action.type = 'button';
    action.dataset.action = 'open-program';
    action.dataset.id = program.id;
    action.dataset.focusKey = `program-${program.id}`;
    card.append(mark, content, action);
    return card;
  }

  // สร้างรายละเอียดรอบรับสมัครจากข้อมูลจริงใน model เท่านั้น
  function createAdmissionRecord(admission, index, view) {
    const wrapper = createElement('div', 'university-admission-item');
    const panelId = `university-admission-${view.programId}-${index}`;
    const title = [
      admission.academicYear ? `ปีการศึกษา ${admission.academicYear}` : 'ยังไม่ระบุปีการศึกษา',
      admission.round ? `รอบ ${admission.round}` : 'ยังไม่ระบุรอบ',
    ].join(' · ');
    const toggle = createElement('button', 'university-accordion-toggle', title);
    toggle.type = 'button';
    toggle.dataset.action = 'toggle-admission';
    toggle.dataset.index = String(index);
    toggle.dataset.focusKey = `admission-toggle-${index}`;
    toggle.setAttribute('aria-expanded', String(view.openAdmissionIndex === index));
    toggle.setAttribute('aria-controls', panelId);
    toggle.append(createElement('span', 'university-accordion-indicator', view.openAdmissionIndex === index ? '−' : '+'));
    const panel = createElement('div', 'university-accordion-panel');
    panel.id = panelId;
    panel.hidden = view.openAdmissionIndex !== index;
    if (!panel.hidden) {
      const fields = createElement('dl', 'university-detail-fields');
      fields.append(createDetailField('คุณสมบัติผู้สมัคร', admission.qualifications));
      fields.append(createDetailField('เกณฑ์คะแนน', admission.scoreCriteria));
      const dates = [
        admission.applicationStart ? `เปิดรับสมัคร: ${admission.applicationStart}` : '',
        admission.applicationEnd ? `ปิดรับสมัคร: ${admission.applicationEnd}` : '',
      ].filter(Boolean);
      fields.append(createDetailField('กำหนดการรับสมัคร', dates.length ? dates.join(' · ') : null));
      fields.append(createDetailField('วันที่อัปเดต', formatUpdatedAt(admission.updatedAt)));
      panel.append(fields);
      const sourceLink = createOfficialLink(admission.sourceUrl, 'เปิดประกาศหรือแหล่งข้อมูลทางการ');
      if (sourceLink) panel.append(sourceLink);
    }
    wrapper.append(toggle, panel);
    return wrapper;
  }

  // เรนเดอร์รายละเอียดหลักสูตรโดยแสดงข้อมูลที่ไม่มีเป็นข้อความกำกับ
  function renderProgramDetail(view) {
    const program = findProgram(view.programId);
    const faculty = program && findFaculty(program.facultyId);
    const university = faculty && findUniversity(faculty.universityId);
    if (!program || !faculty || !university) {
      viewContent.append(createEmptyState('ไม่พบรายละเอียดหลักสูตรในชุดข้อมูลตัวอย่าง'));
      return 'ไม่พบรายละเอียดหลักสูตรในชุดข้อมูลตัวอย่าง';
    }
    const allSearchText = [getProgramSearchText(program), faculty.name, getUniversityIdentitySearchText(university)].join(' ');
    if (view.query && !matchesQuery(view.query, allSearchText)) {
      viewContent.append(createViewHeader(program.name, `${university.name} · ${faculty.name}`, 'ย้อนกลับ'));
      viewContent.append(createEmptyState('ไม่พบหลักสูตรที่ตรงกับคำค้นในรายละเอียดนี้'));
      return 'ไม่พบรายละเอียดหลักสูตรที่ตรงกับคำค้น';
    }
    viewContent.append(createViewHeader(program.name, `${university.name} · ${faculty.name}`, 'ย้อนกลับ'));
    const summary = createElement('section', 'university-detail-summary');
    summary.setAttribute('aria-label', `รายละเอียดหลักสูตร ${program.name}`);
    const fields = createElement('dl', 'university-detail-fields');
    fields.append(createDetailField('มหาวิทยาลัย', university.name));
    fields.append(createDetailField('คณะ', faculty.name));
    fields.append(createDetailField('ชื่อหลักสูตร', program.name));
    fields.append(createDetailField('ปริญญา', program.degree));
    fields.append(createDetailField('วิทยาเขต', program.campus));
    fields.append(createDetailField('คำอธิบายหลักสูตร', program.description));
    fields.append(createDetailField('วันที่อัปเดตข้อมูล', formatUpdatedAt(program.updatedAt)));
    summary.append(fields);
    const officialLink = createOfficialLink(program.officialUrl, 'เปิดข้อมูลหลักสูตรทางการ');
    if (officialLink) summary.append(officialLink);
    viewContent.append(summary);

    const admissionsTitle = createElement('h3', 'university-section-title', 'ข้อมูลรับสมัคร');
    viewContent.append(admissionsTitle);
    const admissions = Array.isArray(program.admissions) ? program.admissions : [];
    if (!admissions.length) {
      viewContent.append(createElement('p', 'university-no-admission', 'ยังไม่มีข้อมูล กรุณาตรวจสอบประกาศทางการ'));
    } else {
      const admissionList = createElement('div', 'university-accordion-list');
      admissions.forEach((admission, index) => admissionList.append(createAdmissionRecord(admission, index, view)));
      viewContent.append(admissionList);
    }
    return 'แสดงรายละเอียดหลักสูตร 1 รายการ';
  }

  // เปิดรายละเอียดมหาวิทยาลัยหรือกลุ่มใน stack โดยจำตำแหน่งย้อนกลับ
  function openView(nextView, opener) {
    const stack = getCurrentStack();
    const current = getCurrentView();
    current.returnFocusKey = opener && opener.dataset.focusKey || '';
    current.scrollTop = window.scrollY;
    stack.push({ ...nextView, query: '', province: current.province, filtersOpen: current.filtersOpen, scrollTop: 0, returnFocusKey: '' });
    pendingFocus = { type: 'heading' };
    renderCurrentView({ restoreInput: true, debounceStatus: false, resetScroll: true });
  }

  // ย้อนกลับหนึ่งระดับและคืน focus ให้ปุ่มที่เปิดรายละเอียดเมื่อยังอยู่
  function goBackOneLevel() {
    const stack = getCurrentStack();
    if (stack.length < 2) return;
    stack.pop();
    const parent = getCurrentView();
    pendingFocus = parent.returnFocusKey
      ? { type: 'key', value: parent.returnFocusKey }
      : { type: 'heading' };
    parent.returnFocusKey = '';
    renderCurrentView({ restoreInput: true, debounceStatus: false, restoreScroll: true });
  }

  // ย้อน breadcrumb ไปยังระดับที่ผู้ใช้เลือก
  function goToBreadcrumb(index) {
    const stack = getCurrentStack();
    const targetIndex = Number(index);
    if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= stack.length - 1) return;
    stack.splice(targetIndex + 1);
    pendingFocus = { type: 'heading' };
    renderCurrentView({ restoreInput: true, debounceStatus: false, restoreScroll: true });
  }

  // สลับหมวดโดยเก็บ state แยกกันและพากลับ root มหาวิทยาลัยเมื่อเข้าจากหมวดอื่น
  function activateTab(tabName, moveFocus = false) {
    if (!tabStates[tabName]) return;
    const previousTab = activeTab;
    getCurrentView().scrollTop = window.scrollY;
    activeTab = tabName;
    if (tabName === 'universities' && previousTab !== 'universities') {
      tabStates.universities.splice(1);
    }
    tabButtons.forEach((button) => {
      const active = button.dataset.universityTab === activeTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    if (moveFocus) tabButtons.find((button) => button.dataset.universityTab === activeTab)?.focus();
    renderCurrentView({ restoreInput: true, debounceStatus: false, restoreScroll: true });
  }

  // รองรับลูกศรซ้ายขวาและ Home/End ในแท็บหมวด
  function handleTabKeydown(event) {
    const currentIndex = tabButtons.indexOf(event.currentTarget);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabButtons.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabButtons.length - 1;
    else return;
    event.preventDefault();
    activateTab(tabButtons[nextIndex].dataset.universityTab, true);
  }

  // ล้างคำค้นและตัวกรองของ view ปัจจุบันโดยยังคงบริบทที่เปิดอยู่
  function clearCurrentFilters() {
    const view = getCurrentView();
    view.query = '';
    view.province = 'all';
    view.scrollTop = window.scrollY;
    searchInput.value = '';
    provinceFilter.value = 'all';
    searchClearButton.hidden = true;
    renderCurrentView({ restoreInput: false, debounceStatus: false });
    searchInput.focus();
  }

  // จัดการการเลือกมหาวิทยาลัย คณะ สาขา และ breadcrumb ผ่าน event delegation
  function handleViewClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button || !viewContent.contains(button)) return;
    const { action, id } = button.dataset;
    if (action === 'clear-filters') {
      clearCurrentFilters();
      return;
    }
    if (action === 'back') {
      goBackOneLevel();
      return;
    }
    if (action === 'breadcrumb') {
      goToBreadcrumb(button.dataset.index);
      return;
    }
    if (action === 'toggle-faculty') {
      const view = getCurrentView();
      view.scrollTop = window.scrollY;
      view.openFacultyId = view.openFacultyId === id ? '' : id;
      pendingFocus = { type: 'key', value: `faculty-toggle-${id}` };
      renderCurrentView({ restoreInput: false, debounceStatus: false, restoreScroll: true });
      return;
    }
    if (action === 'toggle-admission') {
      const view = getCurrentView();
      const index = Number(button.dataset.index);
      view.scrollTop = window.scrollY;
      view.openAdmissionIndex = view.openAdmissionIndex === index ? -1 : index;
      pendingFocus = { type: 'key', value: `admission-toggle-${index}` };
      renderCurrentView({ restoreInput: false, debounceStatus: false, restoreScroll: true });
      return;
    }
    if (action === 'open-university') {
      openView({ type: 'university', universityId: id, openFacultyId: '' }, button);
      return;
    }
    if (action === 'open-faculty-group') {
      openView({ type: 'faculty-group', groupId: id }, button);
      return;
    }
    if (action === 'open-subject-group') {
      openView({ type: 'subject-group', groupId: id }, button);
      return;
    }
    if (action === 'open-faculty') {
      openView({ type: 'faculty', facultyId: id }, button);
      return;
    }
    if (action === 'open-program') {
      openView({ type: 'program', programId: id, openAdmissionIndex: -1 }, button);
    }
  }

  // เรนเดอร์รายการตามหมวดและบริบทโดยคงช่องค้นหาไว้นอกบริเวณที่เปลี่ยน
  function renderCurrentView(options = {}) {
    const view = getCurrentView();
    const savedScroll = view.scrollTop;
    updateSearchControls(view, options.restoreInput !== false);
    viewPanel.setAttribute('aria-labelledby', `university-tab-${activeTab}`);
    viewPanel.setAttribute('aria-label', `รายการ${getViewLabel(view)}`);
    viewContent.replaceChildren();

    let statusText = '';
    if (view.type === 'program') statusText = renderProgramDetail(view);
    else if (activeTab === 'universities' && view.type === 'root') statusText = renderUniversityRoot(view);
    else if (activeTab === 'universities' && view.type === 'university') statusText = renderUniversityDetail(view);
    else if (activeTab === 'faculties' && view.type === 'root') statusText = renderFacultyGroups(view);
    else if (activeTab === 'faculties' && view.type === 'faculty-group') statusText = renderUniversitiesInFacultyGroup(view);
    else if (activeTab === 'faculties' && view.type === 'faculty') statusText = renderFacultyDetail(view);
    else if (activeTab === 'subjects' && view.type === 'root') statusText = renderSubjectGroups(view);
    else if (activeTab === 'subjects' && view.type === 'subject-group') statusText = renderProgramsInSubjectGroup(view);
    else {
      viewContent.append(createEmptyState('ไม่พบข้อมูลในมุมมองนี้'));
      statusText = 'ไม่พบข้อมูลในมุมมองนี้';
    }

    setResultsStatus(statusText, options.debounceStatus === true);
    const focusRequest = pendingFocus;
    pendingFocus = null;
    requestAnimationFrame(() => {
      if (focusRequest && focusRequest.type === 'heading') viewContent.querySelector('[data-view-heading]')?.focus();
      if (focusRequest && focusRequest.type === 'key') {
        const target = [...viewContent.querySelectorAll('[data-focus-key]')]
          .find((element) => element.dataset.focusKey === focusRequest.value);
        target?.focus();
      }
      if (options.resetScroll) window.scrollTo(0, 0);
      else if (options.restoreScroll) window.scrollTo(0, savedScroll);
    });
  }

  // บันทึกคำค้นของ view ปัจจุบันและปรับผลลัพธ์โดยไม่ประกาศทุก keystroke
  function handleSearchInput() {
    const view = getCurrentView();
    view.query = searchInput.value;
    view.scrollTop = window.scrollY;
    searchClearButton.hidden = view.query.length === 0;
    renderCurrentView({ restoreInput: false, debounceStatus: true, restoreScroll: true });
  }

  // กรองรายการตามจังหวัดหรือพื้นที่ที่มีในชุดข้อมูล
  function handleProvinceChange() {
    const view = getCurrentView();
    view.province = provinceFilter.value;
    view.scrollTop = window.scrollY;
    renderCurrentView({ restoreInput: false, debounceStatus: false, restoreScroll: true });
  }

  // เตรียมพื้นที่หลักและเริ่มแสดงข้อมูลจากชุดตัวอย่าง
  function initializeUniversityExplorer() {
    document.querySelector('#university-data-notice').textContent = data.demoNotice;
    populateProvinceOptions();
    tabButtons.forEach((button) => {
      button.addEventListener('click', () => activateTab(button.dataset.universityTab));
      button.addEventListener('keydown', handleTabKeydown);
    });
    viewContent.addEventListener('click', handleViewClick);
    searchInput.addEventListener('input', handleSearchInput);
    searchClearButton.addEventListener('click', clearCurrentFilters);
    provinceFilter.addEventListener('change', handleProvinceChange);
    clearFiltersButton.addEventListener('click', clearCurrentFilters);
    filterDisclosure.addEventListener('toggle', () => { getCurrentView().filtersOpen = filterDisclosure.open; });
    document.querySelector('#university-search-form')?.addEventListener('submit', (event) => event.preventDefault());
    renderCurrentView({ restoreInput: true, debounceStatus: false });
  }

  initializeUniversityExplorer();
}());
