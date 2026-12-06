// เก็บตัวเลือกและเส้นทางตรากลาง เพื่อให้ตัวกรองกับฟอร์มใช้ข้อมูลชุดเดียวกัน
(function () {
  window.UniGoPortfolio = window.UniGoPortfolio || {};
  // ใช้ชื่อกลางสำหรับงานที่สร้างในเครื่อง จนกว่าจะมีข้อมูลบัญชีจริงจาก Backend
  Object.defineProperty(window.UniGoPortfolio, 'currentUser', {
    get() {
      const store = window.UniGoProfileStore;
      const profile = store.getState().profile;
      return { ...profile, id: profile.userId, displayName: store.getDisplayName(profile) };
    }
  });
  // รองรับเจ้าของข้อมูลเก่าที่สร้างในเครื่อง ก่อนเพิ่มรหัสบัญชี
  window.UniGoPortfolio.isOwnPost = function (post) {
    if (!post || post.demo) return false;
    if (post.authorId) return post.authorId === window.UniGoPortfolio.currentUser.id || (post.authorId === 'demo-me' && window.UniGoPortfolio.currentUser.id === 'local-user');
    return post.name === 'คุณ' || post.name === 'แจน' || post.name === window.UniGoPortfolio.currentUser.displayName;
  };
  window.UniGoPortfolio.isOwnPortfolio = function (portfolio) {
    if (!portfolio || portfolio.demo) return false;
    const author = portfolio.author;
    if (author?.id) return author.id === window.UniGoPortfolio.currentUser.id || (author.id === 'demo-me' && window.UniGoPortfolio.currentUser.id === 'local-user');
    return !author?.displayName || author.displayName === 'คุณ' || author.displayName === 'แจน' || author.displayName === window.UniGoPortfolio.currentUser.displayName;
  };
  // รองรับพอร์ตเก่าที่แชร์ในเครื่องตอนยังไม่มีข้อมูลบัญชีจำลอง
  window.UniGoPortfolio.getAuthor = function (portfolio) {
    const author = portfolio.author;
    if (window.UniGoPortfolio.isOwnPortfolio(portfolio)) return { ...window.UniGoPortfolio.currentUser };
    if (!author) return { id: portfolio.authorId, displayName: 'ผู้ใช้ UniGO', role: '' };
    return { ...author, role: author.role || 'บุคคลทั่วไป' };
  };
  // เติมตัวเลือกจากข้อมูลกลางให้ dropdown ของทั้งฟีดและฟอร์มแชร์
  window.UniGoPortfolio.fillSelect = function (select, items, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));
    items.forEach((item) => select.add(new Option(item.name, item.id)));
  };

  window.UniGoPortfolio.options = {
    universities: [
      { id: 'chulalongkorn', name: 'จุฬาลงกรณ์', logo: 'assets/images/universities/chulalongkorn.webp', initials: 'จฬ' },
      { id: 'mahidol', name: 'มหิดล', logo: 'assets/images/universities/mahidol.svg', initials: 'ม' },
      { id: 'chiang-mai', name: 'เชียงใหม่', logo: 'assets/images/universities/chiang-mai.png', initials: 'ชม' },
      { id: 'thammasat', name: 'ธรรมศาสตร์', logo: 'assets/images/universities/thammasat.svg', initials: 'มธ' },
      { id: 'kasetsart', name: 'เกษตรศาสตร์', logo: 'assets/images/universities/kasetsart.svg', initials: 'มก' },
      { id: 'prince-of-songkla', name: 'สงขลานครินทร์', logo: 'assets/images/universities/prince-of-songkla.svg', initials: 'มอ' },
      { id: 'khon-kaen', name: 'ขอนแก่น', logo: 'assets/images/universities/khon-kaen.jpg', initials: 'มข' },
      { id: 'kmutt', name: 'เทคโนโลยีพระจอมเกล้าธนบุรี', logo: 'assets/images/universities/kmutt.svg', initials: 'มจธ' },
      { id: 'kmitl', name: 'พระจอมเกล้าเจ้าคุณทหารลาดกระบัง', logo: 'assets/images/universities/kmitl.svg', initials: 'สจล' },
      { id: 'kmutnb', name: 'เทคโนโลยีพระจอมเกล้าพระนครเหนือ', logo: 'assets/images/universities/kmutnb.png', initials: 'มจพ' }
    ],
    faculties: [
      { id: 'engineering', name: 'วิศวกรรมศาสตร์' },
      { id: 'architecture', name: 'สถาปัตยกรรมศาสตร์' },
      { id: 'medicine', name: 'แพทยศาสตร์' },
      { id: 'dentistry', name: 'ทันตแพทยศาสตร์' },
      { id: 'pharmacy', name: 'เภสัชศาสตร์' },
      { id: 'science', name: 'วิทยาศาสตร์' },
      { id: 'business', name: 'บริหารธุรกิจ' },
      { id: 'law', name: 'นิติศาสตร์' },
      { id: 'communication-arts', name: 'นิเทศศาสตร์' },
      { id: 'fine-arts', name: 'ศิลปกรรมศาสตร์' }
    ]
  };
  // สร้างตัวเลือกจากรายชื่อจริง คณะชื่อเดียวกันใช้ id เดียวกันเพื่อกรองรวมได้
  const facultyByName = new Map(window.UniGoPortfolio.options.faculties.map((faculty) => [faculty.name, faculty]));
  const universityFaculties = {};
  Object.entries(window.UniGoUniversityFaculties).forEach(([universityId, names]) => {
    universityFaculties[universityId] = names.map((name) => {
      if (!facultyByName.has(name)) {
        // id เป็นข้อความได้ ใช้ชื่อคณะเพื่อให้เพิ่มข้อมูลได้โดยไม่ต้องกำหนดเลขใหม่
        facultyByName.set(name, { id: `faculty-${name}`, name });
      }
      return facultyByName.get(name);
    });
  });
  window.UniGoPortfolio.options.faculties = Array.from(facultyByName.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));

  // ไม่เลือกมหาวิทยาลัย = คณะทั้งหมด; เลือกแล้ว = รายชื่อจริงของมหาวิทยาลัยนั้น
  window.UniGoPortfolio.getFaculties = function (universityId) {
    return universityId ? (universityFaculties[universityId] || []) : window.UniGoPortfolio.options.faculties;
  };

  // รองรับพอร์ตเก่าที่ใช้ชื่อหมวดกว้าง ก่อนเปลี่ยนเป็นชื่อคณะจริง
  const oldFacultyNames = {
    'chulalongkorn': { business: 'พาณิชยศาสตร์และการบัญชี' },
    'chiang-mai': { 'communication-arts': 'การสื่อสารมวลชน', 'fine-arts': 'วิจิตรศิลป์' },
    'thammasat': { architecture: 'สถาปัตยกรรมศาสตร์และการผังเมือง', science: 'วิทยาศาสตร์และเทคโนโลยี', business: 'พาณิชยศาสตร์และการบัญชี', 'communication-arts': 'วารสารศาสตร์และสื่อสารมวลชน' },
    'prince-of-songkla': { business: 'วิทยาการจัดการ', 'communication-arts': 'วิทยาการสื่อสาร' },
    'khon-kaen': { business: 'บริหารธุรกิจและการบัญชี' },
    'kmutt': { architecture: 'สถาปัตยกรรมศาสตร์และการออกแบบ' },
    'kmitl': { architecture: 'สถาปัตยกรรม ศิลปะและการออกแบบ' },
    'kmutnb': { architecture: 'สถาปัตยกรรมและการออกแบบ', science: 'วิทยาศาสตร์ประยุกต์' }
  };
  window.UniGoPortfolio.getFaculty = function (portfolio) {
    const name = oldFacultyNames[portfolio.universityId]?.[portfolio.facultyId];
    if (name) return facultyByName.get(name);
    return window.UniGoPortfolio.options.faculties.find((faculty) => faculty.id === portfolio.facultyId);
  };

  // เปลี่ยนรายการคณะ และเก็บค่าเดิมไว้เฉพาะเมื่อมหาวิทยาลัยใหม่มีคณะนั้น
  window.UniGoPortfolio.updateFacultySelect = function (select, universityId, isUpload = false) {
    const previous = select.value;
    const disabled = isUpload && !universityId;
    const faculties = disabled ? [] : window.UniGoPortfolio.getFaculties(universityId);
    window.UniGoPortfolio.fillSelect(select, faculties, disabled ? 'เลือกมหาวิทยาลัยก่อน' : (isUpload ? 'เลือกคณะ' : 'คณะ'));
    select.disabled = disabled;
    select.value = faculties.some((faculty) => faculty.id === previous) ? previous : '';
    select.dispatchEvent(new Event('portfolio:options-updated'));
  };
}());
