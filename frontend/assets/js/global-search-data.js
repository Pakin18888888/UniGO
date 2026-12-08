// Shared search adapter over the existing public and catalog APIs.
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // เก็บ ออบเจ็กต์ที่รวม people, post, hashtag, portfolio, exam, university ไว้ใน types
  const types = {
    people: uiText('ผู้ใช้งาน'),
    post: uiText('โพสต์'),
    hashtag: uiText('แฮชแท็ก'),
    portfolio: uiText('พอร์ต'),
    exam: uiText('ข้อสอบ'),
    university: uiText('มหาวิทยาลัย')
  };
  // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน unsupported
  const unsupported = new Set();

  // ค้นหาข้อมูลตามคำค้น หมวด และเงื่อนไขที่เลือก
  async function search(query, category = 'all', cursors = {}) {
    // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา / category = หมวดที่เลือก / cursors

    // ตัดช่องว่างหน้าและหลังข้อความใน String(query || '') แล้วเก็บไว้ใน term
    const term = String(query || '').trim();
    // ถ้า term เป็นค่าว่างหรือ false ให้ส่ง { items: [], pagination: {}, unsupported: false } กลับไปทันที
    if (!term) return { items: [], pagination: {}, unsupported: false };
    // ถ้า Array.from(term).length มากกว่า 100 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (Array.from(term).length > 100) throw new Error('คำค้นหาต้องไม่เกิน 100 ตัวอักษร');
    // ถ้า unsupported.has(category) เป็นจริงหรือมีค่า ให้ส่ง { items: [], pagination: {}, unsupported: true } กลับไปทันที
    if (unsupported.has(category)) return { items: [], pagination: {}, unsupported: true };
    // เก็บ ค่าที่เลือกตามเงื่อนไข category เท่ากับ “all” ไว้ใน selected
    const selected = category === 'all' ? ['people', 'post', 'hashtag', 'portfolio', 'exam', 'university'] : [category];
    // แปลงแต่ละรายการใน selected แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน jobs
    const jobs = selected.map(async (type) => {
      // ถ้า type เท่ากับ “people” ให้ทำคำสั่งในเงื่อนไขนี้
      if (type === 'people') {
        // รอเรียก window.UniGoSocialApi.searchUsers() โดยส่ง term, { limit: 5, cursor: cursors.people } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoSocialApi.searchUsers(term, { limit: 5, cursor: cursors.people });
        // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { items: result.users.map((person) => ({
          type: 'people', id: person.id, person,
          title: person.displayName || person.username,
          detail: '@' + person.username,
          href: 'profile.html?user=' + encodeURIComponent(person.id)
        })), page: { nextCursor: result.nextCursor, hasMore: Boolean(result.hasMore) } };
      }
      // ถ้า type เท่ากับ “post” ให้ทำคำสั่งในเงื่อนไขนี้
      if (type === 'post') {
        // รอเรียก window.UniGoSocialApi.listPosts() โดยส่ง { q: term, limit: 5, cursor: cursors.post } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoSocialApi.listPosts({ q: term, limit: 5, cursor: cursors.post });
        // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { items: result.posts.map((post) => ({
          type: 'post', id: post.id, post,
          title: post.text || 'โพสต์รูปภาพ', detail: post.name,
          href: 'Search.html?type=post&id=' + encodeURIComponent(post.id)
        })), page: { nextCursor: result.nextCursor, hasMore: Boolean(result.hasMore) } };
      }
      // ถ้า type เท่ากับ “hashtag” ให้ทำคำสั่งในเงื่อนไขนี้
      if (type === 'hashtag') {
        // รอเรียก window.UniGoSocialApi.searchHashtags() โดยส่ง term.replace(/^#/, ''), 5 และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoSocialApi.searchHashtags(term.replace(/^#/, ''), 5);
        // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { items: result.map((hashtag) => ({
          type: 'hashtag', id: hashtag.id, hashtag,
          title: '#' + hashtag.name, detail: String(hashtag.postCount) + ' โพสต์',
          href: 'Search.html?type=hashtag&name=' + encodeURIComponent(hashtag.name)
        })), page: { nextCursor: null, hasMore: false } };
      }
      // ถ้า type เท่ากับ “portfolio” ให้ทำคำสั่งในเงื่อนไขนี้
      if (type === 'portfolio') {
        // รอเรียก window.UniGoPortfolio.storage.listPublic() โดยส่ง { limit: 5, cursor: cursors.portfolio, q: term } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoPortfolio.storage.listPublic({ limit: 5, cursor: cursors.portfolio, q: term });
        // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { items: result.portfolios.map((portfolio) => ({
          type: 'portfolio', id: portfolio.id, portfolio,
          title: portfolio.title,
          detail: (portfolio.author?.displayName || portfolio.author?.username || 'สมาชิก UniGO') + (portfolio.summary ? ' · ' + portfolio.summary : ''),
          href: 'profile.html?user=' + encodeURIComponent(portfolio.authorId)
        })), page: { nextCursor: result.nextCursor, hasMore: Boolean(result.hasMore) } };
      }
      // ถ้า type เท่ากับ “exam” ให้ทำคำสั่งในเงื่อนไขนี้
      if (type === 'exam') {
        // เรียก Math.max() โดยส่ง 1, Number(cursors.exam) || 1 แล้วเก็บผลไว้ใน page
        const page = Math.max(1, Number(cursors.exam) || 1);
        // รอเรียก window.UniGoExamService.listExams() โดยส่ง { q: term, page, limit: 5 } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoExamService.listExams({ q: term, page, limit: 5 });
        // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { items: result.items.map((exam) => ({
          type: 'exam', id: exam.id, exam,
          title: exam.title,
          detail: [exam.category_name || exam.category_slug, exam.subject, exam.exam_year].filter(Boolean).join(' · '),
          href: 'Exam%20Library.html?id=' + encodeURIComponent(exam.id)
        })), page: { nextCursor: page < Number(result.pagination.totalPages) ? String(page + 1) : null, hasMore: page < Number(result.pagination.totalPages) } };
      }
      // ถ้า type เท่ากับ “university” ให้ทำคำสั่งในเงื่อนไขนี้
      if (type === 'university') {
        // เรียก Math.max() โดยส่ง 1, Number(cursors.university) || 1 แล้วเก็บผลไว้ใน page
        const page = Math.max(1, Number(cursors.university) || 1);
        // รอเรียก window.UniGoUniversityApi.list() โดยส่ง { q: term, page, limit: 5 } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoUniversityApi.list({ q: term, page, limit: 5 });
        // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { items: result.items.map((university) => ({
          type: 'university', id: university.id, university,
          title: university.name,
          detail: [university.shortName, university.province].filter(Boolean).join(' · '),
          href: 'university.html?id=' + encodeURIComponent(university.id)
        })), page: { nextCursor: page < Number(result.pagination.totalPages) ? String(page + 1) : null, hasMore: page < Number(result.pagination.totalPages) } };
      }
      // ส่ง ออบเจ็กต์ที่รวม items, page กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return { items: [], page: { nextCursor: null, hasMore: false } };
    });
    // รอรอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ แล้วเก็บผลไว้ใน results
    const results = await Promise.allSettled(jobs);
    // หาตัวแรกใน results ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน firstFailure
    const firstFailure = results.find((result) => result.status === 'rejected');
    // ถ้า firstFailure เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (firstFailure) throw firstFailure.reason;
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน pagination
    const pagination = {};
    // ทำคำสั่งด้านในทีละรายการของ selected
    selected.forEach((type, index) => { pagination[type] = results[index].value.page; });
    // ส่ง ออบเจ็กต์ที่รวม items, pagination, unsupported กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { items: results.flatMap((result) => result.value.items), pagination, unsupported: false };
  }

  // เก็บ ออบเจ็กต์ที่รวม types, search, unsupported ไว้ใน window.UniGoSearch
  window.UniGoSearch = { types, search, unsupported };
}());
