// Portfolio Hub API adapter. A user owns one portfolio; its images map to ordered portfolio items.
(function () {
  'use strict';
  const api = window.UniGoApi;
  const store = window.UniGoProfileStore;
  if (!api) throw new Error('api-client.js must load before portfolio-storage.js.');

  function requireId(value, label) {
    const id = String(value || '');
    if (!/^\d+$/.test(id)) throw new TypeError('Invalid ' + label + ' ID.');
    return id;
  }
  function unwrap(payload, key) {
    const value = payload?.data;
    if (!value || !Object.prototype.hasOwnProperty.call(value, key)) throw new Error('ข้อมูล Portfolio จากเซิร์ฟเวอร์ไม่ถูกต้อง');
    return value[key];
  }
  function asCard(portfolio, items, author) {
    const normalized = Array.isArray(items) ? items.map((item) => ({ ...item, id: String(item.id) })) : [];
    const ordered = normalized.filter((item) => !item.deletedAt).sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder) || a.id.localeCompare(b.id));
    return {
      id: String(portfolio.id),
      portfolioId: String(portfolio.id),
      authorId: String(portfolio.userId),
      author: author || { id: String(portfolio.userId), displayName: 'ผู้ใช้ UniGO', username: '' },
      title: portfolio.title,
      caption: portfolio.title,
      summary: portfolio.summary || '',
      visibility: portfolio.visibility,
      universityId: portfolio.universityId == null ? null : String(portfolio.universityId),
      facultyId: portfolio.facultyId == null ? null : String(portfolio.facultyId),
      deletedAt: portfolio.deletedAt || null,
      items: ordered,
      deletedItems: normalized.filter((item) => Boolean(item.deletedAt)),
      cover: portfolio.coverUrl || ordered[0]?.imageUrl || null,
      coverUrl: portfolio.coverUrl || null,
      images: ordered.slice(1).map((item) => item.imageUrl).filter(Boolean),
      createdAt: portfolio.createdAt,
      updatedAt: portfolio.updatedAt,
      source: 'api'
    };
  }

  async function getMineRecord() {
    const payload = await api.request('/api/v1/portfolios/me');
    return unwrap(payload, 'portfolio');
  }
  async function getMyItems(includeDeleted = false) {
    const path = '/api/v1/portfolios/me/items' + (includeDeleted ? '?includeDeleted=true' : '');
    return unwrap(await api.request(path), 'items');
  }
  async function getMine() {
    const userId = store.getVerifiedCurrentUserId?.();
    if (!userId || !store.isCurrentAccountVerified?.(userId)) throw new Error('กรุณาเข้าสู่ระบบเพื่อดูพอร์ตของคุณ');
    try {
      const portfolio = await getMineRecord();
      let items = [];
      try { items = await getMyItems(true); }
      catch (error) { if (error.status !== 404) throw error; }
      return asCard(portfolio, items, window.UniGoPortfolio.currentUser);
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }
  async function getPublic(userId) {
    const id = requireId(userId, 'user');
    try {
      const portfolio = unwrap(await api.request('/api/v1/users/' + encodeURIComponent(id) + '/portfolio'), 'portfolio');
      const items = unwrap(await api.request('/api/v1/users/' + encodeURIComponent(id) + '/portfolio/items'), 'items');
      const author = window.UniGoPublicProfiles?.getById(id) || { id, userId: id, displayName: 'ผู้ใช้ UniGO', username: '' };
      return asCard(portfolio, items, author);
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }

  async function listPublic(options = {}) {
    const limit = options.limit === undefined ? 20 : options.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new TypeError('Portfolio directory limit must be from 1 to 50.');
    const query = new URLSearchParams({ limit: String(limit) });
    if (options.cursor !== undefined && options.cursor !== null && options.cursor !== '') query.set('cursor', String(options.cursor));
    if (typeof options.q === 'string' && options.q.trim()) query.set('q', options.q.trim());
    const payload = await api.request('/api/v1/portfolios?' + query.toString());
    const result = unwrap(payload, 'portfolios');
    if (!Array.isArray(result)) throw new Error('รายการพอร์ตสาธารณะจากเซิร์ฟเวอร์ไม่ถูกต้อง');
    const portfolios = result.map((portfolio) => {
      const rawOwner = portfolio?.owner && typeof portfolio.owner === 'object' ? portfolio.owner : {};
      const ownerId = String(rawOwner.id || portfolio?.userId || '');
      const id = String(portfolio?.id || '');
      if (!/^\d+$/.test(id) || !/^\d+$/.test(ownerId) || portfolio.visibility !== 'public') {
        throw new Error('ข้อมูลพอร์ตสาธารณะจากเซิร์ฟเวอร์ไม่ถูกต้อง');
      }
      const owner = {
        id: ownerId,
        userId: ownerId,
        username: typeof rawOwner.username === 'string' ? rawOwner.username : '',
        displayName: typeof rawOwner.displayName === 'string' ? rawOwner.displayName : '',
        avatarUrl: typeof rawOwner.avatarUrl === 'string' ? rawOwner.avatarUrl : ''
      };
      return {
        id,
        portfolioId: id,
        userId: ownerId,
        authorId: ownerId,
        author: owner,
        title: portfolio.title,
        caption: portfolio.title,
        summary: portfolio.summary || '',
        visibility: 'public',
        universityId: portfolio.universityId == null ? null : String(portfolio.universityId),
        facultyId: portfolio.facultyId == null ? null : String(portfolio.facultyId),
        createdAt: portfolio.createdAt,
        cover: typeof portfolio.coverUrl === 'string' ? portfolio.coverUrl : null,
        coverUrl: typeof portfolio.coverUrl === 'string' ? portfolio.coverUrl : null,
        images: [],
        items: [],
        source: 'api',
        directory: true
      };
    });
    return { ...payload.data, portfolios };
  }

  function isBlob(value) { return typeof Blob !== 'undefined' && value instanceof Blob; }
  const pendingBlobItems = new WeakMap();

  async function requestStep(state, operation, method, path, options = {}) {
    try {
      const result = await api.request(path, { ...options, method });
      state.succeeded.push(operation);
      if (method !== 'GET') state.writeSucceeded = true;
      return result;
    } catch (error) {
      error.operation = operation;
      error.method = method;
      error.path = String(path).split('?')[0];
      error.succeededOperations = state.succeeded.slice();
      throw error;
    }
  }

  function unwrapStep(state, operation, payload, key, method, path) {
    try { return unwrap(payload, key); }
    catch (error) {
      error.operation = operation;
      error.method = method;
      error.path = String(path).split('?')[0];
      error.succeededOperations = state.succeeded.slice();
      error.responseInvalid = true;
      throw error;
    }
  }

  function formatError(error, fallback = 'บันทึกพอร์ตไม่สำเร็จ') {
    if (!error?.operation && !error?.method && !error?.path) return error?.message ? `${fallback}: ${error.message}` : fallback;
    const details = [];
    if (error.operation) details.push(`ขั้นตอน ${error.operation}`);
    if (error.method && error.path) details.push(`${error.method} ${String(error.path).split('?')[0]}`);
    if (Number.isInteger(error.status) && error.status > 0) details.push(`HTTP ${error.status}`);
    else if (error.responseInvalid) details.push('response ไม่ตรงรูปแบบ API');
    else details.push('ไม่ได้รับ HTTP response');
    if (typeof error.code === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(error.code)) details.push(`code ${error.code}`);
    if (Array.isArray(error.succeededOperations) && error.succeededOperations.length) details.push(`ก่อนหน้านี้สำเร็จ: ${error.succeededOperations.join(', ')}`);
    const partial = error.partialSave ? 'มีการบันทึกบางส่วนแล้ว; ' : '';
    return `${partial}${fallback} (${details.join(' · ')})`;
  }

  async function sendImage(itemId, file) {
    const form = new FormData();
    form.append('image', file, file.name || 'portfolio-image');
    return form;
  }

  async function save(card) {
    const userId = store.getVerifiedCurrentUserId?.();
    if (!userId || !store.isCurrentAccountVerified?.(userId)) throw new Error('กรุณายืนยันบัญชีก่อนบันทึกพอร์ต');
    const title = String(card.caption || card.title || '').trim();
    if (!title) throw new Error('กรุณาระบุชื่อพอร์ต');
    if (Array.from(title).length > 150) throw new Error('ชื่อพอร์ตต้องไม่เกิน 150 ตัวอักษรตาม API');

    const body = {
      title,
      summary: String(card.summary || '').trim() || null,
      visibility: ['public', 'private'].includes(card.visibility) ? card.visibility : 'private'
    };
    if (Object.hasOwn(card, 'universityId')) body.universityId = card.universityId == null ? null : String(card.universityId);
    if (Object.hasOwn(card, 'facultyId')) body.facultyId = card.facultyId == null ? null : String(card.facultyId);
    if (card.deletedAt) throw new Error('กู้คืนพอร์ตก่อนแก้ไข');
    const state = { succeeded: [], writeSucceeded: false };
    try {
      let portfolio = null;
      try { portfolio = unwrapStep(state, 'โหลดพอร์ตเดิม', await requestStep(state, 'โหลดพอร์ตเดิม', 'GET', '/api/v1/portfolios/me'), 'portfolio', 'GET', '/api/v1/portfolios/me'); }
      catch (error) { if (error.status !== 404) throw error; }
      if (!portfolio) {
        portfolio = unwrapStep(state, 'สร้างพอร์ต', await requestStep(state, 'สร้างพอร์ต', 'POST', '/api/v1/portfolios', { json: body }), 'portfolio', 'POST', '/api/v1/portfolios');
      } else if (portfolio.title !== body.title || (portfolio.summary ?? null) !== body.summary || portfolio.visibility !== body.visibility ||
          (Object.hasOwn(body, 'universityId') && String(portfolio.universityId || '') !== String(body.universityId || '')) ||
          (Object.hasOwn(body, 'facultyId') && String(portfolio.facultyId || '') !== String(body.facultyId || ''))) {
        portfolio = unwrapStep(state, 'อัปเดตข้อมูลพอร์ต', await requestStep(state, 'อัปเดตข้อมูลพอร์ต', 'PATCH', '/api/v1/portfolios/me', { json: body }), 'portfolio', 'PATCH', '/api/v1/portfolios/me');
      }

      let oldItems = [];
      try { oldItems = unwrapStep(state, 'โหลดรายการผลงานเดิม', await requestStep(state, 'โหลดรายการผลงานเดิม', 'GET', '/api/v1/portfolios/me/items'), 'items', 'GET', '/api/v1/portfolios/me/items'); }
      catch (error) { if (error.status !== 404) throw error; }
      if (isBlob(card.coverFile)) {
        const coverBody = new FormData();
        coverBody.append('image', card.coverFile, card.coverFile.name || 'portfolio-cover');
        await requestStep(state, 'อัปโหลดหน้าปก', 'PUT', '/api/v1/portfolios/me/cover', { body: coverBody });
      } else if (card.removeCover) {
        await requestStep(state, 'นำหน้าปกออก', 'DELETE', '/api/v1/portfolios/me/cover');
      }
      const desiredImages = (Array.isArray(card.cover) ? card.cover : card.cover ? [card.cover] : [])
        .concat(Array.isArray(card.images) ? card.images : []).filter(Boolean);
      const retainedItemIds = new Set((Array.isArray(card.pendingItemIds) ? card.pendingItemIds : [])
        .map((id) => String(id)).filter((id) => /^\d+$/.test(id)));
      if (!retainedItemIds.size && Array.isArray(card.items)) {
        card.items.filter((item) => item && !item.deletedAt && !item.imageUrl).forEach((item) => retainedItemIds.add(String(item.id)));
      }
      const assigned = new Set();
      const orderedIds = [];
      for (let index = 0; index < desiredImages.length; index += 1) {
        const image = desiredImages[index];
        const itemTitle = index === 0 ? title : (title.slice(0, 140) + ' (' + (index + 1) + ')');
        let item = null;
        let pending = isBlob(image) ? pendingBlobItems.get(image) : null;
        if (pending && (pending.userId !== userId || pending.portfolioId !== portfolio.id)) pending = null;
        if (pending) item = oldItems.find((candidate) => candidate.id === pending.itemId && !assigned.has(candidate.id)) || null;
        if (!item && !isBlob(image)) item = oldItems.find((candidate) => candidate.imageUrl === image && !assigned.has(candidate.id)) || null;
        if (!item && isBlob(image)) {
          item = oldItems.find((candidate) => retainedItemIds.has(candidate.id) && !assigned.has(candidate.id))
            || oldItems.find((candidate) => !candidate.imageUrl && !assigned.has(candidate.id))
            || null;
        }
        if (item) {
          assigned.add(item.id);
          retainedItemIds.delete(item.id);
          if (isBlob(image) && !pending) {
            pending = { userId, portfolioId: portfolio.id, itemId: item.id, uploaded: false };
            pendingBlobItems.set(image, pending);
          }
          if (item.title !== itemTitle) {
            await requestStep(state, 'อัปเดตชื่อรายการผลงาน', 'PATCH', '/api/v1/portfolios/me/items/' + encodeURIComponent(item.id), { json: { title: itemTitle } });
          }
          if (isBlob(image) && !pending.uploaded) {
            await requestStep(state, 'อัปโหลดรูปผลงาน', 'PUT', '/api/v1/portfolios/me/items/' + encodeURIComponent(item.id) + '/image', { body: await sendImage(item.id, image) });
            pending.uploaded = true;
          }
        } else {
          if (!isBlob(image)) {
            const error = new Error('ไม่สามารถนำ URL รูปที่ไม่รู้จักมาใช้แทนไฟล์อัปโหลดได้');
            error.operation = 'จับคู่รูปกับรายการผลงาน';
            error.method = 'LOCAL';
            error.path = '/api/v1/portfolios/me/items';
            error.succeededOperations = state.succeeded.slice();
            throw error;
          }
          const created = unwrapStep(state, 'สร้างรายการผลงาน', await requestStep(state, 'สร้างรายการผลงาน', 'POST', '/api/v1/portfolios/me/items', {
            json: { itemType: 'project', title: itemTitle, description: null }
          }), 'item', 'POST', '/api/v1/portfolios/me/items');
          assigned.add(created.id);
          pending = { userId, portfolioId: portfolio.id, itemId: created.id, uploaded: false };
          pendingBlobItems.set(image, pending);
          await requestStep(state, 'อัปโหลดรูปผลงาน', 'PUT', '/api/v1/portfolios/me/items/' + encodeURIComponent(created.id) + '/image', { body: await sendImage(created.id, image) });
          pending.uploaded = true;
          item = created;
        }
        orderedIds.push(String(item.id));
      }
      for (const id of retainedItemIds) {
        const item = oldItems.find((candidate) => candidate.id === id && !assigned.has(candidate.id));
        if (item) { assigned.add(item.id); orderedIds.push(String(item.id)); }
      }
      for (const item of oldItems) {
        if (!assigned.has(item.id)) await requestStep(state, 'ลบรายการผลงานที่นำออก', 'DELETE', '/api/v1/portfolios/me/items/' + encodeURIComponent(item.id));
      }
      if (orderedIds.length) await requestStep(state, 'จัดลำดับรายการผลงาน', 'PUT', '/api/v1/portfolios/me/items/order', { json: { itemIds: orderedIds } });
      const freshPortfolio = unwrapStep(state, 'ยืนยันพอร์ตหลังบันทึก', await requestStep(state, 'ยืนยันพอร์ตหลังบันทึก', 'GET', '/api/v1/portfolios/me'), 'portfolio', 'GET', '/api/v1/portfolios/me');
      let freshItems = [];
      try { freshItems = unwrapStep(state, 'ยืนยันรายการผลงานหลังบันทึก', await requestStep(state, 'ยืนยันรายการผลงานหลังบันทึก', 'GET', '/api/v1/portfolios/me/items?includeDeleted=true'), 'items', 'GET', '/api/v1/portfolios/me/items?includeDeleted=true'); }
      catch (error) { if (error.status !== 404) throw error; }
      return asCard(freshPortfolio, freshItems, window.UniGoPortfolio.currentUser);
    } catch (error) {
      error.partialSave = state.writeSucceeded;
      throw error;
    }
  }

  async function remove() { return api.request('/api/v1/portfolios/me', { method: 'DELETE' }); }
  async function restore() { return unwrap(await api.request('/api/v1/portfolios/me/restore', { method: 'POST' }), 'portfolio'); }
  async function createItem(body) { return unwrap(await api.request('/api/v1/portfolios/me/items', { method: 'POST', json: body }), 'item'); }
  async function updateItem(itemId, body) { return unwrap(await api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')), { method: 'PATCH', json: body }), 'item'); }
  async function removeItem(itemId) { return api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')), { method: 'DELETE' }); }
  async function restoreItem(itemId) { return unwrap(await api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')) + '/restore', { method: 'POST' }), 'item'); }
  async function reorder(itemIds) {
    if (!Array.isArray(itemIds) || itemIds.some((id) => !/^\d+$/.test(String(id)))) throw new TypeError('Portfolio item IDs must be BIGINT strings.');
    return api.request('/api/v1/portfolios/me/items/order', { method: 'PUT', json: { itemIds: itemIds.map(String) } });
  }
  async function removeImage(itemId) { return api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')) + '/image', { method: 'DELETE' }); }

  window.UniGoPortfolio.storage = Object.freeze({
    async getAll() { const portfolio = await getMine(); return portfolio ? [portfolio] : []; },
    async getForUser(userId) { const portfolio = await getPublic(userId); return portfolio ? [portfolio] : []; },
    save, remove, restore, createItem, updateItem, removeItem, restoreItem, reorder, removeImage,
    getMine, getPublic, listPublic, formatError
  });
}());
