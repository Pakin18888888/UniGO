// รวมเฉพาะข้อมูลสาธารณะสำหรับค้นหา ไม่อ่านแชท Saved Items หรือรายงานปัญหา
(function () {
  const types = { people: 'ผู้ใช้งาน', post: 'โพสต์', portfolio: 'พอร์ตโฟลิโอ', exam: 'ข้อสอบ', university: 'มหาวิทยาลัย', hashtag: 'แฮชแท็ก' };
  function isPublic(item) { return item && !item.demo && !String(item.id || '').startsWith('demo-') && item.visibility !== 'private' && item.status !== 'draft' && !item.isDraft; }

  async function load() {
    const options = window.UniGoPortfolio.options;
    let portfolios;
    let exams;
    // ใช้เฉพาะข้อมูลที่โหลดได้ ไม่เติมข้อมูลจำลองเมื่อฐานข้อมูลว่างหรือ API ไม่พร้อม
    const results = await Promise.allSettled([
      window.UniGoPortfolio.storage.getAll(), window.UniGoExamService.listExams(), window.UniGoPostStorage.getAll()
    ]);
    portfolios = results[0].status === 'fulfilled' ? results[0].value : [];
    exams = results[1].status === 'fulfilled' ? results[1].value : [];
    const storedPosts = results[2].status === 'fulfilled' ? results[2].value : [];
    const postsById = new Map([...storedPosts, ...(window.UniGoPublicPosts || [])].map((post) => [post.id, post]));
    const posts = [...postsById.values()].filter(isPublic);
    const items = [];
    const people = new Map();
    const publicUsers = Array.isArray(window.UniGoPublicUsers) ? window.UniGoPublicUsers : [];
    publicUsers.filter(isPublic).forEach((person) => people.set(person.id, {
      type: 'people', id: person.id, person, title: person.displayName,
      detail: [person.username ? `@${person.username}` : '', person.role, person.university].filter(Boolean).join(' · ')
    }));
    const tags = new Set();
    posts.forEach((post) => {
      items.push({ type: 'post', id: post.id, title: post.text || 'โพสต์รูปภาพ', detail: post.name, demo: post.demo, href: `Search.html?type=post&id=${encodeURIComponent(post.id)}` });
      (post.tags || []).forEach((tag) => tags.add(tag));
    });
    portfolios.filter(isPublic).forEach((portfolio) => {
      const university = options.universities.find((item) => item.id === portfolio.universityId)?.name || '';
      const faculty = window.UniGoPortfolio.getFaculty(portfolio)?.name || '';
      items.push({ type: 'portfolio', id: portfolio.id, title: `พอร์ต ${faculty} · ${university}`, detail: portfolio.caption || '', demo: portfolio.demo, href: `Search.html?type=portfolio&id=${encodeURIComponent(portfolio.id)}` });
    });
    exams.filter(isPublic).forEach((exam) => {
      try { if (new URL(exam.url).protocol !== 'https:') return; } catch { return; }
      items.push({ type: 'exam', title: `${exam.title} · ปี ${exam.year}`, detail: `${exam.examType} ${exam.subject} · ${exam.source}`, demo: exam.demo, href: exam.url });
    });
    options.universities.forEach((university) => {
      const aliases = { kmutt: 'KMUTT มจธ', kmitl: 'KMITL สจล', kmutnb: 'KMUTNB มจพ' };
      items.push({ type: 'university', title: university.name, detail: `${university.initials} ${aliases[university.id] || ''}` });
    });
    tags.forEach((tag) => items.push({ type: 'hashtag', title: `#${tag}`, detail: 'ดูโพสต์ในหัวข้อนี้', href: `Search.html?type=post&q=${encodeURIComponent('#' + tag)}` }));
    return [...people.values(), ...items];
  }

  // ค้นหาจากชื่อ เนื้อหา และรายละเอียดในหมวดที่เลือก
  function search(items, query, type) {
    const words = query.trim().toLocaleLowerCase('th-TH').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return items.filter((item) => (type === 'all' || item.type === type) && words.every((word) => `${item.title} ${item.detail || ''}`.toLocaleLowerCase('th-TH').includes(word)));
  }
  // จัดรายการที่เลือกไว้ก่อน ตามด้วยรายการที่ตรงคำค้นและรายการอื่น
  function orderResults(items, id, matches) {
    return [...items].sort((a, b) => {
      const rank = (item) => item.id === id ? 0 : matches(item) ? 1 : 2;
      return rank(a) - rank(b);
    });
  }
  window.UniGoSearch = { load, search, types, orderResults };
}());
