// Only search endpoints that exist in the API are surfaced as shared results.
(function () {
  'use strict';
  const types = {
    people: 'ผู้ใช้งาน',
    post: 'โพสต์',
    hashtag: 'แฮชแท็ก',
    portfolio: 'พอร์ต (ยังไม่มี API ค้นหาสาธารณะ)',
    exam: 'ข้อสอบ (ยังไม่มี API ค้นหาทั่วไป)',
    university: 'มหาวิทยาลัย (ยังไม่มี API ค้นหาทั่วไป)'
  };
  const unsupported = new Set(['portfolio', 'exam', 'university']);

  async function search(query, category = 'all', cursors = {}) {
    const term = String(query || '').trim();
    if (!term) return { items: [], pagination: {}, unsupported: false };
    if (unsupported.has(category)) return { items: [], pagination: {}, unsupported: true };
    const selected = category === 'all' ? ['people', 'post', 'hashtag'] : [category];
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
