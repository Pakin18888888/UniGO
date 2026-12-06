// Compatibility facade used by profile and composer code; all shared posts come from the API.
(function () {
  'use strict';
  const social = window.UniGoSocialApi;
  if (!social) throw new Error('social-api.js must load before social-storage.js.');

  async function getAll(options = {}) {
    const result = await social.listPosts({ limit: options.limit || 50, authorId: options.authorId });
    if (!result || !Array.isArray(result.posts)) throw new Error('รายการโพสต์จากเซิร์ฟเวอร์ไม่ถูกต้อง');
    return result.posts;
  }
  async function getByAuthor(authorId) {
    return getAll({ authorId: String(authorId), limit: 50 });
  }
  async function save(post) {
    return social.savePost(post);
  }
  async function remove(id) {
    return social.removePost(String(id));
  }
  window.UniGoPostStorage = Object.freeze({ getAll, getByAuthor, save, remove });
}());
