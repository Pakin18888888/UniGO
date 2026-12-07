'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const socialSource = fs.readFileSync(path.join(root, 'frontend/assets/js/social-api.js'), 'utf8');
const portfolioSource = fs.readFileSync(path.join(root, 'frontend/assets/js/portfolio-storage.js'), 'utf8');
const searchSource = fs.readFileSync(path.join(root, 'frontend/assets/js/global-search-data.js'), 'utf8');
const gifSource = fs.readFileSync(path.join(root, 'frontend/assets/js/feed/gif-search.js'), 'utf8');
const recommendationsSource = fs.readFileSync(path.join(root, 'frontend/assets/js/community-recommendations.js'), 'utf8');
const discoverySource = fs.readFileSync(path.join(root, 'frontend/assets/js/community-discovery.js'), 'utf8');
const portfolioFeedSource = fs.readFileSync(path.join(root, 'frontend/assets/js/portfolio/portfolio-feed.js'), 'utf8');
const socialHtml = fs.readFileSync(path.join(root, 'frontend/Social Community.html'), 'utf8');
const profileSource = fs.readFileSync(path.join(root, 'frontend/assets/js/profile.js'), 'utf8');

function loadSocialApi(respond) {
  const calls = [];
  const window = { UniGoApi: { request: async (url, options) => {
    calls.push({ url, options: options || {} });
    return respond(url, options || {});
  } } };
  vm.runInNewContext(socialSource, { window, URLSearchParams, Blob, FormData });
  return { api: window.UniGoSocialApi, calls };
}

test('Feed query preserves opaque cursor, filters, and BIGINT string IDs', async () => {
  const { api, calls } = loadSocialApi(() => ({ success: true, data: {
    posts: [{ id: '9007199254740993', author: { id: '9007199254740995', username: 'u', displayName: 'ชื่อ', educationType: 'school' }, content: 'ไทย', media: [], likeCount: 2, commentCount: 3 }],
    nextCursor: 'opaque', hasMore: true
  } }));
  const result = await api.listPosts({ q: 'ไทย%', hashtag: 'ทดสอบ', authorId: '9007199254740995', cursor: 'cursor-token', limit: 7 });
  assert.equal(result.posts[0].educationType, 'school');
  const url = new URL(calls[0].url, 'http://localhost');
  assert.equal(url.pathname, '/api/v1/posts');
  assert.equal(url.searchParams.get('q'), 'ไทย%');
  assert.equal(url.searchParams.get('hashtag'), 'ทดสอบ');
  assert.equal(url.searchParams.get('authorId'), '9007199254740995');
  assert.equal(url.searchParams.get('cursor'), 'cursor-token');
  assert.equal(result.posts[0].id, '9007199254740993');
  assert.equal(result.posts[0].authorId, '9007199254740995');
  assert.equal(result.hasMore, true);
});

test('Post detail and like mutations use the documented routes', async () => {
  const { api, calls } = loadSocialApi((url, options) => ({ success: true, data: {
    ...(options.method ? {} : { post: { id: '23', author: { id: '7' }, content: '', media: [], likeCount: 0, commentCount: 0 } })
  } }));
  await api.getPost('23');
  await api.setLike('23', true);
  await api.setLike('23', false);
  assert.equal(calls[0].url, '/api/v1/posts/23');
  assert.equal(calls[1].url, '/api/v1/posts/23/like');
  assert.equal(calls[1].options.method, 'PUT');
  assert.equal(calls[2].options.method, 'DELETE');
});

test('Post create sends text and image as multipart and returns only the server post', async () => {
  const { api, calls } = loadSocialApi((url, options) => ({ success: true, data: {
    post: { id: '9007199254740993', author: { id: '7' }, content: 'hello', media: [], likeCount: 0, commentCount: 0 }
  } }));
  const saved = await api.savePost({ text: ' hello ', images: [new Blob(['image'], { type: 'image/png' })] });
  assert.equal(calls[0].url, '/api/v1/posts');
  assert.equal(calls[0].options.method, 'POST');
  assert.ok(calls[0].options.body instanceof FormData);
  assert.equal(calls[0].options.body.get('content'), 'hello');
  assert.equal(calls[0].options.body.getAll('images').length, 1);
  assert.equal(saved.id, '9007199254740993');
  assert.equal(saved.source, 'api');
});

test('Post media partial failure reports persisted server state without retrying the mutation', async () => {
  const calls = [];
  const { api } = loadSocialApi((url, options) => {
    calls.push({ url, options });
    if (url === '/api/v1/posts/55' && options.method === 'PATCH') return { success: true, data: {
      post: { id: '55', content: 'edited', hashtags: [], updatedAt: '2026-01-01T00:00:00Z' }
    } };
    if (url === '/api/v1/posts/55' && !options.method) return { success: true, data: {
      post: { id: '55', author: { id: '7' }, content: 'edited', media: [], likeCount: 0, commentCount: 0 }
    } };
    if (url.endsWith('/media/9')) return { success: true, data: null };
    if (url.endsWith('/media') && options.method === 'POST') { const error = new Error('upload failed'); error.status = 500; throw error; }
    throw new Error('Unexpected request');
  });
  await assert.rejects(api.savePost({
    id: '55', text: 'edited', media: [{ id: '9', url: '/old.jpg' }],
    images: [new Blob(['image'], { type: 'image/jpeg' })]
  }), (error) => {
    assert.equal(error.partialSave, true);
    assert.equal(error.persistedPost.id, '55');
    assert.equal(error.persistedPost.text, 'edited');
    assert.equal(error.operation, 'อัปโหลดรูปโพสต์');
    assert.equal(error.method, 'POST');
    assert.equal(error.path, '/api/v1/posts/55/media');
    assert.equal(error.status, 500);
    assert.deepEqual(Array.from(error.succeededOperations), ['บันทึกข้อความโพสต์', 'ลบรูปที่เลือกเอาออก']);
    return true;
  });
  assert.deepEqual(calls.map((call) => [call.url, call.options.method || 'GET']), [
    ['/api/v1/posts/55', 'PATCH'],
    ['/api/v1/posts/55/media/9', 'DELETE'],
    ['/api/v1/posts/55/media', 'POST'],
    ['/api/v1/posts/55', 'GET']
  ]);
});

test('Text-only post edit preserves server media and BIGINT post ID', async () => {
  const calls = [];
  const media = [{ id: '9007199254741001', url: '/uploads/post.jpg' }];
  const { api } = loadSocialApi((url, options) => {
    calls.push({ url, options });
    if (options.method === 'PATCH') return { success: true, data: { post: {
      id: '9007199254740993', content: 'edited', hashtags: [], updatedAt: '2026-01-01T00:00:00Z'
    } } };
    const post = { id: '9007199254740993', author: { id: '7' }, content: 'edited', media, hashtags: [], likeCount: 0, commentCount: 0 };
    return { success: true, data: { post } };
  });
  const saved = await api.savePost({
    id: '9007199254740993', text: 'edited',
    media: media.map(item => ({ ...item })),
    images: media.map(item => item.url)
  });
  assert.deepEqual(calls.map(call => [call.url, call.options.method || 'GET']), [
    ['/api/v1/posts/9007199254740993', 'PATCH'],
    ['/api/v1/posts/9007199254740993', 'GET']
  ]);
  assert.equal(calls[0].options.json.content, 'edited');
  assert.equal(saved.id, '9007199254740993');
  assert.equal(saved.images[0], '/uploads/post.jpg');
});

test('PATCH success with a partial response is treated as persisted before full post refresh', async () => {
  const { api, calls } = loadSocialApi((url, options) => {
    if (options.method === 'PATCH') return { success: true, data: { post: {
      id: '39', content: 'saved text', hashtags: ['tag'], updatedAt: '2026-01-01T00:00:00Z'
    } } };
    return { success: true, data: { post: {
      id: '39', author: { id: '7', username: 'owner' }, content: 'saved text', media: [], hashtags: ['tag'], likeCount: 0, commentCount: 0
    } } };
  });
  const saved = await api.savePost({ id: '39', authorId: '7', text: 'saved text', media: [], images: [] });
  assert.equal(saved.id, '39');
  assert.equal(saved.text, 'saved text');
  assert.deepEqual(calls.map(call => [call.options.method || 'GET', call.url]), [
    ['PATCH', '/api/v1/posts/39'], ['GET', '/api/v1/posts/39']
  ]);
});

test('Comment CRUD uses post-scoped create and comment-scoped update/delete', async () => {
  const { api, calls } = loadSocialApi((url, options) => options.method === 'DELETE'
    ? { success: true, data: null }
    : options.method
      ? { success: true, data: { comment: { id: '9007199254740999', author: { id: '1' }, content: 'text' } } }
      : { success: true, data: { comments: [], nextCursor: null, hasMore: false } });
  await api.listComments('10', { limit: 5, cursor: 'c1' });
  await api.createComment('10', 'hello');
  await api.updateComment('9007199254740999', 'updated');
  await api.removeComment('9007199254740999');
  assert.equal(calls[0].url, '/api/v1/posts/10/comments?limit=5&cursor=c1');
  assert.equal(calls[1].url, '/api/v1/posts/10/comments');
  assert.equal(calls[1].options.method, 'POST');
  assert.equal(calls[2].url, '/api/v1/comments/9007199254740999');
  assert.equal(calls[3].options.method, 'DELETE');
});

test('User and hashtag search/detail match actual API response containers', async () => {
  const { api, calls } = loadSocialApi((url) => url.includes('/users/search')
    ? { success: true, data: { users: [], nextCursor: 'users-cursor', hasMore: true } }
    : url.includes('/hashtags?')
      ? { success: true, data: { hashtags: [{ id: '9', name: 'ไทย', postCount: 2 }] } }
      : { success: true, data: { hashtag: { id: '9', name: 'ไทย', postCount: 2 } } });
  const users = await api.searchUsers('ไทย', { limit: 5, cursor: 'users-cursor-in' });
  const hashtags = await api.searchHashtags('ไทย', 5);
  const detail = await api.getHashtag('ไทย');
  assert.equal(new URL(calls[0].url, 'http://localhost').searchParams.get('cursor'), 'users-cursor-in');
  assert.equal(users.hasMore, true);
  assert.equal(hashtags[0].name, 'ไทย');
  assert.equal(detail.postCount, 2);
  assert.match(calls[2].url, /^\/api\/v1\/hashtags\//);
});

test('Follow summary, lists, and mutations preserve string IDs and status shape', async () => {
  const { api, calls } = loadSocialApi((url) => url.includes('follow-summary')
    ? { success: true, data: { userId: '9007199254740995', followerCount: 4, followingCount: 2, isFollowing: true } }
      : url.includes('/followers')
      ? { success: true, data: { followers: [{ user: {
        id: '9007199254740997', username: 'follower', displayName: 'ผู้ติดตาม', avatarUrl: '/avatars/follower.webp'
      }, followedAt: '2026-01-01T00:00:00Z' }], nextCursor: 'next-followers', hasMore: true } }
      : url.endsWith('/following?limit=10&cursor=next')
        ? { success: true, data: { following: [], nextCursor: null, hasMore: false } }
      : { success: true, data: { userId: '9007199254740995', isFollowing: true, followerCount: 4 } });
  const summary = await api.getFollowSummary('9007199254740995');
  await api.setFollow('9007199254740995', true);
  const followers = await api.listFollow('9007199254740995', 'followers', { limit: 10 });
  const following = await api.listFollow('9007199254740995', 'following', { limit: 10, cursor: 'next' });
  assert.equal(summary.userId, '9007199254740995');
  assert.equal(summary.isFollowing, true);
  assert.equal(calls[1].options.method, 'PUT');
  assert.equal(calls[2].url, '/api/v1/users/9007199254740995/followers?limit=10');
  assert.equal(followers.followers[0].user.id, '9007199254740997');
  assert.equal(followers.followers[0].user.displayName, 'ผู้ติดตาม');
  assert.equal(followers.followers[0].user.username, 'follower');
  assert.equal(followers.followers[0].user.avatarUrl, '/avatars/follower.webp');
  assert.equal(followers.nextCursor, 'next-followers');
  assert.equal(following.hasMore, false);
  assert.equal(calls[3].url, '/api/v1/users/9007199254740995/following?limit=10&cursor=next');
  assert.match(profileSource, /UniGoPublicProfiles\.renderAvatar/);
  assert.match(profileSource, /profile\.html\?user=/);
  assert.match(profileSource, /@' \+ user\.username/);
  assert.match(profileSource, /data-follow-more/);
});

test('Report creation and My Reports use only server-owned report status', async () => {
  const { api, calls } = loadSocialApi((url, options) => url.includes('/reports/me')
    ? { success: true, data: { reports: [], nextCursor: null, hasMore: false } }
    : { success: true, data: { report: { id: '8', reason: 'spam', status: 'pending' } } });
  const report = await api.reportPost('12', 'spam', 'รายละเอียด');
  const mine = await api.listMyReports({ limit: 10 });
  assert.equal(calls[0].url, '/api/v1/posts/12/reports');
  assert.equal(calls[0].options.json.reason, 'spam');
  assert.equal(calls[0].options.json.description, 'รายละเอียด');
  assert.equal(report.status, 'pending');
  assert.equal(calls[1].url, '/api/v1/reports/me?limit=10');
  assert.equal(mine.reports.length, 0);
});

test('Public Portfolio reads only the requested public owner and items', async () => {
  const calls = [];
  const window = {
    UniGoApi: { request: async (url) => {
      calls.push(url);
      if (url.endsWith('/portfolio')) return { success: true, data: { portfolio: {
        id: '9007199254740993', userId: '9007199254740995', title: 'Portfolio', summary: null,
        visibility: 'public', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z'
      } } };
      return { success: true, data: { items: [{ id: '9007199254740997', sortOrder: 0, imageUrl: '/portfolio/file.jpg' }] } };
    } },
    UniGoProfileStore: {},
    UniGoPortfolio: {},
    UniGoPublicProfiles: { getById: (id) => ({ id, userId: id, displayName: 'Public User' }) }
  };
  vm.runInNewContext(portfolioSource, { window });
  const [portfolio] = await window.UniGoPortfolio.storage.getForUser('9007199254740995');
  assert.deepEqual(calls, [
    '/api/v1/users/9007199254740995/portfolio',
    '/api/v1/users/9007199254740995/portfolio/items'
  ]);
  assert.equal(portfolio.id, '9007199254740993');
  assert.equal(portfolio.items[0].id, '9007199254740997');
  assert.equal(portfolio.author.displayName, 'Public User');
  await assert.rejects(window.UniGoPortfolio.storage.getForUser('not-an-id'), /Invalid user ID/);
});

test('Public Portfolio directory uses bounded cursor/search API and safe string-ID cards', async () => {
  const calls = [];
  const window = { UniGoApi: { request: async url => {
    calls.push(url);
    return { success: true, data: {
      portfolios: [{ id: '9007199254740993', userId: '9007199254740995', title: 'งานสาธารณะ', summary: 'รายละเอียด', visibility: 'public', createdAt: '2026-01-01T00:00:00Z', owner: { id: '9007199254740995', username: 'public-user', displayName: 'เจ้าของ', avatarUrl: '/avatar.webp' }, coverUrl: '/uploads/portfolio/cover.webp' }],
      nextCursor: 'opaque-next', hasMore: true
    } };
  } }, UniGoProfileStore: {}, UniGoPortfolio: {} };
  vm.runInNewContext(portfolioSource, { window, URLSearchParams });
  const result = await window.UniGoPortfolio.storage.listPublic({ limit: 12, cursor: 'opaque-next', q: 'ทุนเรียน' });
  assert.equal(calls[0], '/api/v1/portfolios?limit=12&cursor=opaque-next&q=%E0%B8%97%E0%B8%B8%E0%B8%99%E0%B9%80%E0%B8%A3%E0%B8%B5%E0%B8%A2%E0%B8%99');
  assert.equal(result.portfolios[0].id, '9007199254740993');
  assert.equal(result.portfolios[0].authorId, '9007199254740995');
  assert.equal(result.portfolios[0].directory, true);
  assert.equal(result.portfolios[0].cover, '/uploads/portfolio/cover.webp');
  assert.equal(result.portfolios[0].visibility, 'public');
  assert.equal(result.hasMore, true);
  await assert.rejects(window.UniGoPortfolio.storage.listPublic({ limit: 51 }), /limit/);
});

test('Global Search queries all six categories with independent cursors and real API response shapes', async () => {
  const calls = [];
  const window = { UniGoSocialApi: {
    async searchUsers(q, options) { calls.push({ type: 'people', q, options }); return { users: [], nextCursor: 'u-next', hasMore: true }; },
    async listPosts(options) { calls.push({ type: 'post', options }); return { posts: [], nextCursor: 'p-next', hasMore: true }; },
    async searchHashtags() { calls.push({ type: 'hashtag' }); return []; }
  },
  UniGoPortfolio: { storage: { async listPublic(options) { calls.push({ type: 'portfolio', options }); return { portfolios: [{ id: '90', authorId: '91', title: 'Portfolio scholarship', summary: 'public work', author: { displayName: 'Owner' } }], nextCursor: 'opaque-next', hasMore: true }; } } },
  UniGoExamService: { async listExams(options) { calls.push({ type: 'exam', options }); return { items: [{ id: '92', title: 'Exam guide', category_name: 'TGAT', exam_year: 2569 }], pagination: { page: 2, totalPages: 3 } }; } },
  UniGoUniversityApi: { async list(options) { calls.push({ type: 'university', options }); return { items: [{ id: '93', name: 'Example University', shortName: 'EU', province: 'Bangkok' }], pagination: { page: 3, totalPages: 4 } }; } } };
  vm.runInNewContext(searchSource, { window, encodeURIComponent });
  const result = await window.UniGoSearch.search('ไทย', 'all', { people: 'u-start', post: 'p-start', portfolio: 'opaque-start', exam: '2', university: '3' });
  assert.equal(calls[0].options.cursor, 'u-start');
  assert.equal(calls[1].options.cursor, 'p-start');
  assert.equal(calls[2].type, 'hashtag');
  assert.equal(calls[3].options.cursor, 'opaque-start');
  assert.equal(calls[3].options.q, 'ไทย');
  assert.equal(calls[4].options.page, 2);
  assert.equal(calls[5].options.page, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(result.items.map(item => item.type))), ['portfolio', 'exam', 'university']);
  assert.equal(result.items[0].href, 'profile.html?user=91');
  assert.equal(result.items[1].href, 'Exam%20Library.html?id=92');
  assert.equal(result.items[2].href, 'university.html?id=93');
  assert.equal(result.pagination.people.nextCursor, 'u-next');
  assert.equal(result.pagination.post.nextCursor, 'p-next');
  assert.equal(result.pagination.portfolio.nextCursor, 'opaque-next');
  assert.equal(result.pagination.exam.nextCursor, '3');
  assert.equal(result.pagination.university.nextCursor, '4');
  assert.deepEqual([...window.UniGoSearch.unsupported], []);
});

test('Portfolio Hub and Social Feed share the target-university ranking endpoint and display empty states', () => {
  assert.match(portfolioFeedSource, /\/api\/v1\/portfolios\/university-ranking/);
  assert.match(discoverySource, /\/api\/v1\/portfolios\/university-ranking/);
  assert.match(portfolioFeedSource, /popular-rank-/);
  assert.match(portfolioFeedSource, /ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ/);
  assert.match(discoverySource, /ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ/);
});

test('Portfolio create maps the existing form to portfolio, item, image upload and order APIs', async () => {
  const calls = [];
  let itemListCalls = 0;
  const portfolio = { id: '9007199254740993', userId: '9007199254740995', title: 'งานของฉัน', summary: 'สรุป', visibility: 'public', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
  const item = { id: '9007199254740997', portfolioId: portfolio.id, title: 'งานของฉัน', itemType: 'project', sortOrder: 0, imageUrl: '/portfolio/one.jpg', deletedAt: null };
  const window = {
    UniGoApi: { request: async (url, options = {}) => {
      calls.push({ url, options });
      if (url === '/api/v1/portfolios/me') {
        if (options.method === 'GET' && !calls.some(call => call.url === '/api/v1/portfolios' && call.options.method === 'POST')) {
          const error = new Error('Not found'); error.status = 404; throw error;
        }
        return { success: true, data: { portfolio } };
      }
      if (url === '/api/v1/portfolios') return { success: true, data: { portfolio } };
      if (url === '/api/v1/portfolios/me/items' && options.method === 'POST') return { success: true, data: { item } };
      if (url === '/api/v1/portfolios/me/items' || url === '/api/v1/portfolios/me/items?includeDeleted=true') {
        itemListCalls += 1;
        return { success: true, data: { items: itemListCalls === 1 ? [] : [item] } };
      }
      return { success: true, data: null };
    } },
    UniGoProfileStore: { getVerifiedCurrentUserId: () => '9007199254740995', isCurrentAccountVerified: id => id === '9007199254740995' },
    UniGoPortfolio: { currentUser: { id: '9007199254740995', displayName: 'เจ้าของ' } }
  };
  vm.runInNewContext(portfolioSource, { window, Blob, FormData });
  const saved = await window.UniGoPortfolio.storage.save({
    caption: 'งานของฉัน', summary: 'สรุป', visibility: 'public',
    cover: new Blob(['image'], { type: 'image/jpeg' }), images: []
  });
  assert.ok(calls.some(call => call.url === '/api/v1/portfolios' && call.options.method === 'POST'));
  assert.ok(calls.some(call => call.url === '/api/v1/portfolios/me/items' && call.options.method === 'POST'));
  const upload = calls.find(call => call.url.endsWith('/image') && call.options.method === 'PUT');
  assert.ok(upload?.options.body instanceof FormData);
  assert.ok(calls.some(call => call.url.endsWith('/items/order') && call.options.method === 'PUT'));
  assert.equal(saved.id, portfolio.id);
  assert.equal(saved.items[0].id, item.id);
});

test('Existing Portfolio is loaded and updated in place with visibility and image order preserved', async () => {
  const calls = [];
  const oldPortfolio = { id: '9007199254740993', userId: '9007199254740995', title: 'เดิม', summary: 'ก่อนแก้', visibility: 'private', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
  const updatedPortfolio = { ...oldPortfolio, title: 'พอร์ตใหม่', summary: 'รายละเอียดใหม่', visibility: 'public' };
  const item = { id: '9007199254740997', portfolioId: oldPortfolio.id, title: 'พอร์ตใหม่', itemType: 'project', sortOrder: 0, imageUrl: '/portfolio/existing.jpg', deletedAt: null };
  const window = {
    UniGoApi: { request: async (url, options = {}) => {
      calls.push({ url, options });
      if (url === '/api/v1/portfolios/me' && options.method === 'GET') return { success: true, data: { portfolio: calls.some(call => call.options.method === 'PATCH') ? updatedPortfolio : oldPortfolio } };
      if (url === '/api/v1/portfolios/me' && options.method === 'PATCH') return { success: true, data: { portfolio: updatedPortfolio } };
      if (url === '/api/v1/portfolios/me/items' && options.method === 'GET') return { success: true, data: { items: [item] } };
      if (url === '/api/v1/portfolios/me/items?includeDeleted=true') return { success: true, data: { items: [item] } };
      if (url.endsWith('/items/order')) return { success: true, data: null };
      throw new Error('Unexpected request: ' + url);
    } },
    UniGoProfileStore: { getVerifiedCurrentUserId: () => '9007199254740995', isCurrentAccountVerified: id => id === '9007199254740995' },
    UniGoPortfolio: { currentUser: { id: '9007199254740995', displayName: 'เจ้าของ' } }
  };
  vm.runInNewContext(portfolioSource, { window, Blob, FormData });
  const saved = await window.UniGoPortfolio.storage.save({
    id: oldPortfolio.id, caption: 'พอร์ตใหม่', summary: 'รายละเอียดใหม่', visibility: 'public',
    cover: null, images: ['/portfolio/existing.jpg'], items: [item]
  });
  assert.equal(calls[0].url, '/api/v1/portfolios/me');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls.filter(call => call.url === '/api/v1/portfolios' && call.options.method === 'POST').length, 0);
  const update = calls.find(call => call.url === '/api/v1/portfolios/me' && call.options.method === 'PATCH');
  assert.equal(update.options.json.title, 'พอร์ตใหม่');
  assert.equal(update.options.json.summary, 'รายละเอียดใหม่');
  assert.equal(update.options.json.visibility, 'public');
  assert.equal(calls.filter(call => call.url === '/api/v1/portfolios/me/items' && call.options.method === 'POST').length, 0);
  assert.equal(calls.filter(call => call.url.includes('/items/9007199254740997') && call.options.method === 'DELETE').length, 0);
  assert.equal(saved.id, oldPortfolio.id);
  assert.equal(saved.visibility, 'public');
  assert.equal(saved.items[0].id, item.id);
});

test('Portfolio image upload retry reuses the created item and reports the failed API step', async () => {
  const calls = [];
  const portfolio = { id: '9007199254740993', userId: '9007199254740995', title: 'งาน retry', summary: null, visibility: 'private', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
  const item = { id: '9007199254740997', portfolioId: portfolio.id, title: 'งาน retry', itemType: 'project', sortOrder: 0, imageUrl: null, deletedAt: null };
  let portfolioExists = false;
  let itemExists = false;
  let uploaded = false;
  let failFirstUpload = true;
  const window = {
    UniGoApi: { request: async (url, options = {}) => {
      calls.push({ url, options });
      if (url === '/api/v1/portfolios/me') {
        if (!portfolioExists) { const error = new Error('Not found'); error.status = 404; throw error; }
        return { success: true, data: { portfolio } };
      }
      if (url === '/api/v1/portfolios' && options.method === 'POST') {
        portfolioExists = true;
        return { success: true, data: { portfolio } };
      }
      if (url === '/api/v1/portfolios/me/items' && options.method === 'POST') {
        itemExists = true;
        return { success: true, data: { item } };
      }
      if (url === '/api/v1/portfolios/me/items') {
        return { success: true, data: { items: itemExists ? [{ ...item, imageUrl: uploaded ? '/portfolio/retry.jpg' : null }] : [] } };
      }
      if (url === '/api/v1/portfolios/me/items/9007199254740997/image' && options.method === 'PUT') {
        if (failFirstUpload) { failFirstUpload = false; const error = new Error('upload failed'); error.status = 413; throw error; }
        uploaded = true;
        return { success: true, data: { item: { ...item, imageUrl: '/portfolio/retry.jpg' } } };
      }
      if (url.endsWith('/items/order')) return { success: true, data: null };
      if (url === '/api/v1/portfolios/me/items?includeDeleted=true') {
        return { success: true, data: { items: [{ ...item, imageUrl: uploaded ? '/portfolio/retry.jpg' : null }] } };
      }
      throw new Error('Unexpected request: ' + url);
    } },
    UniGoProfileStore: { getVerifiedCurrentUserId: () => '9007199254740995', isCurrentAccountVerified: id => id === '9007199254740995' },
    UniGoPortfolio: { currentUser: { id: '9007199254740995', displayName: 'เจ้าของ' } }
  };
  vm.runInNewContext(portfolioSource, { window, Blob, FormData });
  const image = new Blob(['image'], { type: 'image/jpeg' });
  const card = { caption: 'งาน retry', summary: '', visibility: 'private', cover: null, images: [image] };
  await assert.rejects(window.UniGoPortfolio.storage.save(card), (error) => {
    assert.equal(error.partialSave, true);
    assert.equal(error.operation, 'อัปโหลดรูปผลงาน');
    assert.equal(error.method, 'PUT');
    assert.equal(error.path, '/api/v1/portfolios/me/items/9007199254740997/image');
    assert.equal(error.status, 413);
    assert.deepEqual(Array.from(error.succeededOperations), ['สร้างพอร์ต', 'โหลดรายการผลงานเดิม', 'สร้างรายการผลงาน']);
    const message = window.UniGoPortfolio.storage.formatError(error);
    assert.match(message, /PUT \/api\/v1\/portfolios\/me\/items\/9007199254740997\/image/);
    assert.match(message, /HTTP 413/);
    return true;
  });
  const saved = await window.UniGoPortfolio.storage.save(card);
  assert.equal(saved.items[0].id, '9007199254740997');
  assert.equal(saved.items[0].imageUrl, '/portfolio/retry.jpg');
  assert.equal(calls.filter(call => call.url === '/api/v1/portfolios/me/items' && call.options.method === 'POST').length, 1);
  assert.equal(calls.filter(call => call.url.endsWith('/image') && call.options.method === 'PUT').length, 2);
  assert.equal(calls.filter(call => call.url.endsWith('/items/order') && call.options.method === 'PUT').length, 1);
});

test('Portfolio malformed success response reports the responsible request without inventing an HTTP status', async () => {
  const window = {
    UniGoApi: { request: async (url, options = {}) => {
      if (url === '/api/v1/portfolios/me') { const error = new Error('Not found'); error.status = 404; throw error; }
      if (url === '/api/v1/portfolios' && options.method === 'POST') return { success: true, data: {} };
      throw new Error('Unexpected request');
    } },
    UniGoProfileStore: { getVerifiedCurrentUserId: () => '9007199254740995', isCurrentAccountVerified: id => id === '9007199254740995' },
    UniGoPortfolio: { currentUser: { id: '9007199254740995', displayName: 'เจ้าของ' } }
  };
  vm.runInNewContext(portfolioSource, { window, Blob, FormData });
  await assert.rejects(window.UniGoPortfolio.storage.save({ caption: 'งาน', visibility: 'private', images: [] }), (error) => {
    assert.equal(error.partialSave, true);
    assert.equal(error.operation, 'สร้างพอร์ต');
    assert.equal(error.method, 'POST');
    assert.equal(error.path, '/api/v1/portfolios');
    assert.equal(error.responseInvalid, true);
    assert.equal(Number.isInteger(error.status), false);
    const message = window.UniGoPortfolio.storage.formatError(error);
    assert.match(message, /response ไม่ตรงรูปแบบ API/);
    assert.doesNotMatch(message, /HTTP 0/);
    return true;
  });
});

test('Portfolio item create, update, delete, restore, reorder, and image removal use scoped API routes', async () => {
  const calls = [];
  const item = { id: '9007199254740997', title: 'ผลงาน' };
  const portfolio = { id: '9007199254740993', userId: '9007199254740995', title: 'พอร์ต', visibility: 'private' };
  const window = {
    UniGoApi: { request: async (url, options = {}) => {
      calls.push({ url, options });
      if (url.endsWith('/items') && options.method === 'POST') return { success: true, data: { item } };
      if (url.endsWith('/9007199254740997') && options.method === 'PATCH') return { success: true, data: { item } };
      if (url === '/api/v1/portfolios/me/restore') return { success: true, data: { portfolio } };
      if (url.endsWith('/9007199254740997/restore')) return { success: true, data: { item } };
      return { success: true, data: null };
    } },
    UniGoProfileStore: {},
    UniGoPortfolio: {}
  };
  vm.runInNewContext(portfolioSource, { window });
  await window.UniGoPortfolio.storage.restore();
  await window.UniGoPortfolio.storage.createItem({ itemType: 'project', title: 'ผลงาน' });
  await window.UniGoPortfolio.storage.updateItem('9007199254740997', { title: 'ผลงานใหม่' });
  await window.UniGoPortfolio.storage.removeItem('9007199254740997');
  await window.UniGoPortfolio.storage.restoreItem('9007199254740997');
  await window.UniGoPortfolio.storage.reorder(['9007199254740997']);
  await window.UniGoPortfolio.storage.removeImage('9007199254740997');
  assert.deepEqual(calls.map(call => [call.url, call.options.method]), [
    ['/api/v1/portfolios/me/restore', 'POST'],
    ['/api/v1/portfolios/me/items', 'POST'],
    ['/api/v1/portfolios/me/items/9007199254740997', 'PATCH'],
    ['/api/v1/portfolios/me/items/9007199254740997', 'DELETE'],
    ['/api/v1/portfolios/me/items/9007199254740997/restore', 'POST'],
    ['/api/v1/portfolios/me/items/order', 'PUT'],
    ['/api/v1/portfolios/me/items/9007199254740997/image', 'DELETE']
  ]);
  assert.deepEqual(Array.from(calls[5].options.json.itemIds), ['9007199254740997']);
  await assert.rejects(window.UniGoPortfolio.storage.updateItem('9007199254740993.5', { title: 'bad' }), /Invalid item ID/);
});

test('Portfolio cover uses the schema-gated API while retaining first-image fallback', () => {
  const portfolioHtml = fs.readFileSync(path.join(root, 'frontend/Portfolio.html'), 'utf8');
  const uploadSource = fs.readFileSync(path.join(root, 'frontend/assets/js/portfolio/portfolio-upload.js'), 'utf8');
  const storageSource = fs.readFileSync(path.join(root, 'frontend/assets/js/portfolio-storage.js'), 'utf8');
  assert.match(portfolioHtml, /id="portfolio-cover-input"/);
  assert.match(uploadSource, /separateCover/);
  assert.match(storageSource, /\/api\/v1\/portfolios\/me\/cover/);
  assert.match(uploadSource, /images: imageFiles\.slice\(\)/);
  assert.match(uploadSource, /coverFile/);
});

test('Unsupported GIF search and user recommendations do not call fake APIs or show demo results', () => {
  assert.doesNotMatch(gifSource, /\/api\/gifs/);
  assert.match(gifSource, /ยังไม่มี API รองรับในขณะนี้/);
  assert.match(socialHtml, /id="gif-query"[^>]*disabled/);
  assert.match(socialHtml, /id="search-gif"[^>]*disabled/);
  assert.match(recommendationsSource, /\/api\/v1\/users\/recommendations\?limit=5/);
  assert.match(recommendationsSource, /ยังไม่มีสมาชิกแนะนำในขณะนี้/);
  assert.doesNotMatch(recommendationsSource, /getSuggestions\(/);
  assert.doesNotMatch(socialHtml, /ยังไม่มี API สำหรับแนะนำสมาชิก/);
});
