(function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);

  const api = window.UniGoApi;
  if (!api) throw new Error('Shared API client must load before social-api.js.');

  function queryPath(path, values) {
    const query = new URLSearchParams();
    Object.entries(values || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
    });
    const suffix = query.toString();
    return suffix ? path + '?' + suffix : path;
  }

  function data(payload, key) {
    const value = payload && payload.data;
    if (!value || (key && value[key] === undefined)) throw new Error(uiText('ข้อมูลตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    return key ? value[key] : value;
  }

  function normalizePost(post) {
    if (!post || typeof post.id !== 'string' || !/^\d+$/.test(post.id) || !post.author || typeof post.author.id !== 'string') {
      throw new Error(uiText('รูปแบบโพสต์จากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    }
    return {
      id: post.id,
      authorId: post.author.id,
      name: post.author.displayName || post.author.username || uiText('ผู้ใช้ UniGO'),
      username: post.author.username || '',
      educationType: post.author.educationType || '',
      avatarUrl: post.author.avatarUrl || '',
      text: post.content || '',
      tags: Array.isArray(post.hashtags) ? post.hashtags : [],
      media: Array.isArray(post.media) ? post.media : [],
      images: Array.isArray(post.media) ? post.media.map((item) => item.url).filter(Boolean) : [],
      likes: Number(post.likeCount) || 0,
      comments: Number(post.commentCount) || 0,
      isLikedByMe: post.isLikedByMe,
      isCommentedByMe: post.isCommentedByMe,
      shares: 0,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      time: post.createdAt ? new Date(post.createdAt).toLocaleString((window.UniGoPreferences?.locale || 'th-TH')) : '',
      source: 'api'
    };
  }

  function annotateOperation(error, operation, method, path, succeeded) {
    error.operation = operation;
    error.method = method;
    error.path = String(path).split('?')[0];
    error.succeededOperations = succeeded.slice();
    return error;
  }

  function formatMutationError(error, fallback) {
    if (!error?.operation && !error?.method && !error?.path) return fallback;
    const details = [];
    if (error?.operation) details.push(uiFormat`ขั้นตอน ${error.operation}`);
    if (error?.method && error?.path) details.push(`${error.method} ${String(error.path).split('?')[0]}`);
    if (Number.isInteger(error?.status) && error.status > 0) details.push(`HTTP ${error.status}`);
    else details.push(uiText('ไม่ได้รับ HTTP response'));
    if (typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(error.code)) details.push(`code ${error.code}`);
    if (Array.isArray(error?.succeededOperations) && error.succeededOperations.length) {
      details.push(uiFormat`ก่อนหน้านี้สำเร็จ: ${error.succeededOperations.join(', ')}`);
    }
    return `${fallback}${details.length ? ` (${details.join(' · ')})` : ''}`;
  }

  async function listPosts(filters = {}) {
    const payload = await api.request(queryPath('/api/v1/posts', {
      limit: filters.limit || 20,
      cursor: filters.cursor,
      q: filters.q,
      hashtag: filters.hashtag,
      authorId: filters.authorId
    }));
    const result = data(payload);
    if (!Array.isArray(result.posts)) throw new Error(uiText('รูปแบบรายการโพสต์จากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    return { ...result, posts: result.posts.map(normalizePost) };
  }

  async function getPost(postId) {
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)));
    return normalizePost(data(payload, 'post'));
  }

  async function fileFromImage(image, index) {
    if (typeof Blob !== 'undefined' && image instanceof Blob) return image;
    if (typeof image !== 'string' || !image.startsWith('data:')) return null;
    const response = await fetch(image);
    if (!response.ok) throw new Error(uiText('อ่านรูปภาพเพื่ออัปโหลดไม่สำเร็จ'));
    const blob = await response.blob();
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], 'post-' + (index + 1) + '.' + ext, { type: blob.type });
  }

  async function createPost(post) {
    const form = new FormData();
    const content = typeof post.text === 'string' ? post.text.trim() : '';
    if (content) form.append('content', content);
    const images = Array.isArray(post.images) ? post.images : [];
    for (let index = 0; index < images.length; index += 1) {
      const file = await fileFromImage(images[index], index);
      if (file) form.append('images', file, file.name || ('post-' + (index + 1)));
    }
    const payload = await api.request('/api/v1/posts', { method: 'POST', body: form });
    return normalizePost(data(payload, 'post'));
  }

  async function updatePost(post) {
    const id = encodeURIComponent(String(post.id));
    const succeeded = [];
    const run = async (operation, method, path, options = {}) => {
      try {
        const result = await api.request(path, { ...options, method });
        succeeded.push(operation);
        return result;
      } catch (error) {
        throw annotateOperation(error, operation, method, path, succeeded);
      }
    };
    const postPath = '/api/v1/posts/' + id;
    const payload = await run(uiText('บันทึกข้อความโพสต์'), 'PATCH', postPath, { json: { content: post.text } });
    const previous = Array.isArray(post.media) ? post.media : [];
    const desired = Array.isArray(post.images)
      ? post.images
      : previous.map((item) => item && item.url).filter(Boolean);
    let updated = {
      ...post,
      id: String(post.id),
      media: previous,
      images: Array.isArray(post.images) ? post.images.slice() : previous.map((item) => item && item.url).filter(Boolean),
      source: 'api'
    };
    try {
      // PATCH intentionally returns only the updated post fields; fetch the full resource below.
      const saved = data(payload, 'post');
      if (typeof saved.id !== 'string' || saved.id !== String(post.id)
          || typeof saved.content !== 'string' || !Array.isArray(saved.hashtags)
          || typeof saved.updatedAt !== 'string') {
        throw annotateOperation(new Error(uiText('ข้อมูลโพสต์ที่บันทึกไม่ตรงรูปแบบ API')), uiText('ตรวจสอบข้อความที่บันทึก'), 'PATCH', postPath, succeeded);
      }
      updated = { ...updated, text: saved.content, tags: saved.hashtags, updatedAt: saved.updatedAt };
      for (const item of previous) {
        if (item && item.id && item.url && !desired.includes(item.url)) {
          await run(uiText('ลบรูปที่เลือกเอาออก'), 'DELETE', postPath + '/media/' + encodeURIComponent(String(item.id)));
        }
      }
      for (let index = 0; index < desired.length; index += 1) {
        const image = desired[index];
        if (typeof image === 'string' && !image.startsWith('data:')) continue;
        const file = await fileFromImage(image, index);
        if (!file) continue;
        const form = new FormData();
        form.append('image', file, file.name || ('post-' + (index + 1)));
        await run(uiText('อัปโหลดรูปโพสต์'), 'POST', postPath + '/media', { body: form });
      }
      const refreshed = await run(uiText('ยืนยันข้อมูลโพสต์หลังบันทึก'), 'GET', postPath);
      try { updated = normalizePost(data(refreshed, 'post')); }
      catch (error) { throw annotateOperation(error, uiText('ยืนยันข้อมูลโพสต์หลังบันทึก'), 'GET', postPath, succeeded); }
      return updated;
    } catch (error) {
      error.partialSave = true;
      try { error.persistedPost = await getPost(post.id); } catch { error.persistedPost = updated; }
      throw error;
    }
  }

  async function savePost(post) {
    return typeof post.id === 'string' && /^\d+$/.test(post.id) ? updatePost(post) : createPost(post);
  }

  async function removePost(postId) {
    return api.request('/api/v1/posts/' + encodeURIComponent(String(postId)), { method: 'DELETE' });
  }

  async function setLike(postId, liked) {
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/like', { method: liked ? 'PUT' : 'DELETE' });
    return data(payload);
  }

  async function listComments(postId, options = {}) {
    const payload = await api.request(queryPath('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/comments', options));
    const result = data(payload);
    if (!Array.isArray(result.comments)) throw new Error(uiText('รูปแบบความคิดเห็นจากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    return result;
  }

  function normalizeComment(comment) {
    if (!comment || typeof comment.id !== 'string' || !comment.author) throw new Error(uiText('รูปแบบความคิดเห็นจากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    return comment;
  }

  async function createComment(postId, content) {
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/comments', { method: 'POST', json: { content } });
    return normalizeComment(data(payload, 'comment'));
  }

  async function updateComment(commentId, content) {
    const payload = await api.request('/api/v1/comments/' + encodeURIComponent(String(commentId)), { method: 'PATCH', json: { content } });
    return normalizeComment(data(payload, 'comment'));
  }

  async function removeComment(commentId) {
    return api.request('/api/v1/comments/' + encodeURIComponent(String(commentId)), { method: 'DELETE' });
  }

  async function searchUsers(q, options = {}) {
    const payload = await api.request(queryPath('/api/v1/users/search', { q, limit: options.limit || 20, cursor: options.cursor }));
    const result = data(payload);
    if (!Array.isArray(result.users)) throw new Error(uiText('รูปแบบผลค้นหาสมาชิกไม่ถูกต้อง'));
    return result;
  }

  async function searchHashtags(query, limit = 10) {
    const payload = await api.request(queryPath('/api/v1/hashtags', { query, limit }));
    const result = data(payload);
    if (!Array.isArray(result.hashtags)) throw new Error(uiText('รูปแบบผลค้นหาแฮชแท็กไม่ถูกต้อง'));
    return result.hashtags;
  }

  async function getHashtag(name) {
    const payload = await api.request('/api/v1/hashtags/' + encodeURIComponent(String(name).replace(/^#/, '')));
    return data(payload, 'hashtag');
  }

  async function setFollow(userId, following) {
    const payload = await api.request('/api/v1/users/' + encodeURIComponent(String(userId)) + '/follow', { method: following ? 'PUT' : 'DELETE' });
    return data(payload);
  }

  async function getFollowSummary(userId) {
    const payload = await api.request('/api/v1/users/' + encodeURIComponent(String(userId)) + '/follow-summary');
    return data(payload);
  }

  async function listFollow(userId, kind, options = {}) {
    if (!['followers', 'following'].includes(kind)) throw new TypeError('Invalid follow list type.');
    const payload = await api.request(queryPath('/api/v1/users/' + encodeURIComponent(String(userId)) + '/' + kind, options));
    return data(payload);
  }

  async function reportPost(postId, reason, description) {
    const json = { reason };
    if (description) json.description = description;
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/reports', { method: 'POST', json });
    return data(payload, 'report');
  }

  async function listMyReports(options = {}) {
    const payload = await api.request(queryPath('/api/v1/reports/me', options));
    const result = data(payload);
    if (!Array.isArray(result.reports)) throw new Error(uiText('รูปแบบประวัติรายงานไม่ถูกต้อง'));
    return result;
  }

  window.UniGoSocialApi = Object.freeze({
    listPosts, getPost, savePost, removePost, setLike,
    listComments, createComment, updateComment, removeComment,
    searchUsers, searchHashtags, getHashtag,
    setFollow, getFollowSummary, listFollow,
    reportPost, listMyReports, normalizePost, formatMutationError
  });
}());
