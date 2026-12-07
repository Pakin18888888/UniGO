// Shared search adapter over the existing public and catalog APIs.
(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);
  const types = {
    people: uiText('ผู้ใช้งาน'),
    post: uiText('โพสต์'),
    hashtag: uiText('แฮชแท็ก'),
    portfolio: uiText('พอร์ต'),
    exam: uiText('ข้อสอบ'),
    university: uiText('มหาวิทยาลัย')
  };
  const unsupported = new Set();

  async function search(query, category = 'all', cursors = {}) {
    const term = String(query || '').trim();
    if (!term) return { items: [], pagination: {}, unsupported: false };
    if (Array.from(term).length > 100) throw new Error('คำค้นหาต้องไม่เกิน 100 ตัวอักษร');
    if (unsupported.has(category)) return { items: [], pagination: {}, unsupported: true };
    const selected = category === 'all' ? ['people', 'post', 'hashtag', 'portfolio', 'exam', 'university'] : [category];
    const jobs = selected.map(async (type) => {
      if (type === 'people') {
        const result = await window.UniGoSocialApi.searchUsers(term, { limit: 5, cursor: cursors.people });
        return { items: result.users.map((person) => ({
          type: 'people', id: person.id, person,
          title: person.displayName || person.username,
          detail: '@' + person.username,
          href: 'profile.html?user=' + encodeURIComponent(person.id)
        })), page: { nextCursor: result.nextCursor, hasMore: Boolean(result.hasMore) } };
      }
      if (type === 'post') {
        const result = await window.UniGoSocialApi.listPosts({ q: term, limit: 5, cursor: cursors.post });
        return { items: result.posts.map((post) => ({
          type: 'post', id: post.id, post,
          title: post.text || 'โพสต์รูปภาพ', detail: post.name,
          href: 'Search.html?type=post&id=' + encodeURIComponent(post.id)
        })), page: { nextCursor: result.nextCursor, hasMore: Boolean(result.hasMore) } };
      }
      if (type === 'hashtag') {
        const result = await window.UniGoSocialApi.searchHashtags(term.replace(/^#/, ''), 5);
        return { items: result.map((hashtag) => ({
          type: 'hashtag', id: hashtag.id, hashtag,
          title: '#' + hashtag.name, detail: String(hashtag.postCount) + ' โพสต์',
          href: 'Search.html?type=hashtag&name=' + encodeURIComponent(hashtag.name)
        })), page: { nextCursor: null, hasMore: false } };
      }
      if (type === 'portfolio') {
        const result = await window.UniGoPortfolio.storage.listPublic({ limit: 5, cursor: cursors.portfolio, q: term });
        return { items: result.portfolios.map((portfolio) => ({
          type: 'portfolio', id: portfolio.id, portfolio,
          title: portfolio.title,
          detail: (portfolio.author?.displayName || portfolio.author?.username || 'สมาชิก UniGO') + (portfolio.summary ? ' · ' + portfolio.summary : ''),
          href: 'profile.html?user=' + encodeURIComponent(portfolio.authorId)
        })), page: { nextCursor: result.nextCursor, hasMore: Boolean(result.hasMore) } };
      }
      if (type === 'exam') {
        const page = Math.max(1, Number(cursors.exam) || 1);
        const result = await window.UniGoExamService.listExams({ q: term, page, limit: 5 });
        return { items: result.items.map((exam) => ({
          type: 'exam', id: exam.id, exam,
          title: exam.title,
          detail: [exam.category_name || exam.category_slug, exam.subject, exam.exam_year].filter(Boolean).join(' · '),
          href: 'Exam%20Library.html?id=' + encodeURIComponent(exam.id)
        })), page: { nextCursor: page < Number(result.pagination.totalPages) ? String(page + 1) : null, hasMore: page < Number(result.pagination.totalPages) } };
      }
      if (type === 'university') {
        const page = Math.max(1, Number(cursors.university) || 1);
        const result = await window.UniGoUniversityApi.list({ q: term, page, limit: 5 });
        return { items: result.items.map((university) => ({
          type: 'university', id: university.id, university,
          title: university.name,
          detail: [university.shortName, university.province].filter(Boolean).join(' · '),
          href: 'university.html?id=' + encodeURIComponent(university.id)
        })), page: { nextCursor: page < Number(result.pagination.totalPages) ? String(page + 1) : null, hasMore: page < Number(result.pagination.totalPages) } };
      }
      return { items: [], page: { nextCursor: null, hasMore: false } };
    });
    const results = await Promise.allSettled(jobs);
    const firstFailure = results.find((result) => result.status === 'rejected');
    if (firstFailure) throw firstFailure.reason;
    const pagination = {};
    selected.forEach((type, index) => { pagination[type] = results[index].value.page; });
    return { items: results.flatMap((result) => result.value.items), pagination, unsupported: false };
  }

  window.UniGoSearch = { types, search, unsupported };
}());
