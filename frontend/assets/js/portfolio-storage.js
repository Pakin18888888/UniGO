// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   requireId, isBlob
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   unwrap, asCard, unwrapStep
// อ่านข้อมูลและเรียก API
//   getMineRecord, getMyItems, getMine, getPublic
//   listPublic, requestStep
// แสดงผลและสร้างส่วนหน้าจอ
//   formatError
// บันทึกและเปลี่ยนข้อมูล
//   sendImage, save, remove, restore
//   createItem, updateItem, removeItem, restoreItem
//   reorder, removeImage

// บันทึกพอร์ตและรูปผลงานผ่าน API ตามลำดับขั้นตอน
// Portfolio Hub API adapter. A user owns one portfolio; its images map to ordered portfolio items.
(function () {
  'use strict';
  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // ถ้า api เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!api) throw new Error('api-client.js must load before portfolio-storage.js.');

  // ตรวจรหัสรายการก่อนนำไปเรียก API
  function requireId(value, label) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / label = ข้อความหัวข้อ

    // เรียก String() โดยส่ง value || '' แล้วเก็บผลไว้ใน id
    const id = String(value || '');
    // ถ้า /^\d+$/.test(id) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!/^\d+$/.test(id)) throw new TypeError('Invalid ' + label + ' ID.');
    // ส่งค่าใน id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return id;
  }
  // ดึงข้อมูลตามคีย์จากผลตอบกลับของ API
  function unwrap(payload, key) {
    // ค่าที่รับมา: payload = ข้อมูลผลตอบกลับ / key

    // เก็บ payload?.data ไว้ใน value
    const value = payload?.data;
    // ถ้า value เป็นค่าว่างหรือ false หรือ Object.prototype.hasOwnProperty.call(value, key) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!value || !Object.prototype.hasOwnProperty.call(value, key)) throw new Error('ข้อมูล Portfolio จากเซิร์ฟเวอร์ไม่ถูกต้อง');
    // ส่ง ค่า value[key] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return value[key];
  }
  // รวมข้อมูลพอร์ตกับรูปให้อยู่ในรูปแบบการ์ด
  function asCard(portfolio, items, author) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต / items / author = ข้อมูลผู้เขียน

    // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(items) เป็นจริงหรือมีค่า ไว้ใน normalized
    const normalized = Array.isArray(items) ? items.map((item) => ({ ...item, id: String(item.id) })) : [];
    // เก็บ เรียงลำดับ normalized.filter((item) => !item.deletedAt) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน ordered
    const ordered = normalized.filter((item) => !item.deletedAt).sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder) || a.id.localeCompare(b.id));
    // ส่ง ออบเจ็กต์ที่รวม id, portfolioId, authorId, author, title, caption และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

  // อ่านข้อมูลพอร์ตหลักของบัญชีปัจจุบัน
  async function getMineRecord() {
    // รอส่งคำขอไป “/api/v1/portfolios/me” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/portfolios/me');
    // ส่ง เรียก unwrap() เพื่อดึงข้อมูลตามคีย์จากผลตอบกลับของ API กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return unwrap(payload, 'portfolio');
  }
  // อ่านรายการผลงานภายในพอร์ตของเรา
  async function getMyItems(includeDeleted = false) {
    // ค่าที่รับมา: includeDeleted

    // เก็บ '/api/v1/portfolios/me/items' + (includeDeleted ? '?includeDeleted=true' : '') ไว้ใน path
    const path = '/api/v1/portfolios/me/items' + (includeDeleted ? '?includeDeleted=true' : '');
    // ส่ง เรียก unwrap() เพื่อดึงข้อมูลตามคีย์จากผลตอบกลับของ API กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return unwrap(await api.request(path), 'items');
  }
  // โหลดพอร์ตของเราพร้อมรูปผลงาน
  async function getMine() {
    // เก็บ store.getVerifiedCurrentUserId?.() ไว้ใน userId
    const userId = store.getVerifiedCurrentUserId?.();
    // ถ้า userId เป็นค่าว่างหรือ false หรือ store.isCurrentAccountVerified?.(userId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!userId || !store.isCurrentAccountVerified?.(userId)) throw new Error('กรุณาเข้าสู่ระบบเพื่อดูพอร์ตของคุณ');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก getMineRecord() เพื่ออ่านข้อมูลพอร์ตหลักของบัญชีปัจจุบัน แล้วเก็บผลไว้ใน portfolio
      const portfolio = await getMineRecord();
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน items
      let items = [];
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { items = await getMyItems(true); }
      catch (error) { if (error.status !== 404) throw error; }
      // ส่ง เรียก asCard() เพื่อรวมข้อมูลพอร์ตกับรูปให้อยู่ในรูปแบบการ์ด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return asCard(portfolio, items, window.UniGoPortfolio.currentUser);
    } catch (error) {
      // ถ้า error.status เท่ากับ 404 ให้ส่ง null กลับไปทันที
      if (error.status === 404) return null;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }
  // โหลดพอร์ตสาธารณะของเจ้าของที่ระบุ
  async function getPublic(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // เรียก requireId() เพื่อตรวจรหัสรายการก่อนนำไปเรียก API แล้วเก็บผลไว้ใน id
    const id = requireId(userId, 'user');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก unwrap() เพื่อดึงข้อมูลตามคีย์จากผลตอบกลับของ API แล้วเก็บผลไว้ใน portfolio
      const portfolio = unwrap(await api.request('/api/v1/users/' + encodeURIComponent(id) + '/portfolio'), 'portfolio');
      // เรียก unwrap() เพื่อดึงข้อมูลตามคีย์จากผลตอบกลับของ API แล้วเก็บผลไว้ใน items
      const items = unwrap(await api.request('/api/v1/users/' + encodeURIComponent(id) + '/portfolio/items'), 'items');
      // เก็บ window.UniGoPublicProfiles?.getById(id) ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม id, userId, displayName, username ไว้ใน author
      const author = window.UniGoPublicProfiles?.getById(id) || { id, userId: id, displayName: 'ผู้ใช้ UniGO', username: '' };
      // ส่ง เรียก asCard() เพื่อรวมข้อมูลพอร์ตกับรูปให้อยู่ในรูปแบบการ์ด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return asCard(portfolio, items, author);
    } catch (error) {
      // ถ้า error.status เท่ากับ 404 ให้ส่ง null กลับไปทันที
      if (error.status === 404) return null;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // โหลดพอร์ตสาธารณะตามคำค้นและหน้าที่ต้องการ
  async function listPublic(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // เก็บ ค่าที่เลือกตามเงื่อนไข options.limit เท่ากับ undefined ไว้ใน limit
    const limit = options.limit === undefined ? 20 : options.limit;
    // ถ้า Number.isInteger(limit) เป็นค่าว่างหรือ false หรือ limit น้อยกว่า 1 หรือ limit มากกว่า 50 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new TypeError('Portfolio directory limit must be from 1 to 50.');
    // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน query
    const query = new URLSearchParams({ limit: String(limit) });
    // ถ้า options.cursor ไม่เท่ากับ undefined และ options.cursor ไม่เท่ากับ null และ options.cursor ไม่เท่ากับ “” ให้ทำคำสั่งในเงื่อนไขนี้
    if (options.cursor !== undefined && options.cursor !== null && options.cursor !== '') query.set('cursor', String(options.cursor));
    // ถ้า typeof options.q เท่ากับ “string” และ options.q.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof options.q === 'string' && options.q.trim()) query.set('q', options.q.trim());
    // รอส่งคำขอไป '/api/v1/portfolios?' + query.toString() แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/portfolios?' + query.toString());
    // เรียก unwrap() เพื่อดึงข้อมูลตามคีย์จากผลตอบกลับของ API แล้วเก็บผลไว้ใน result
    const result = unwrap(payload, 'portfolios');
    // ถ้า Array.isArray(result) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(result)) throw new Error('รายการพอร์ตสาธารณะจากเซิร์ฟเวอร์ไม่ถูกต้อง');
    // แปลงแต่ละรายการใน result แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน portfolios
    const portfolios = result.map((portfolio) => {
      // เก็บ ค่าที่เลือกตามเงื่อนไข portfolio?.owner เป็นจริงหรือมีค่า และ typeof portfolio.owner เท่ากับ “object” ไว้ใน rawOwner
      const rawOwner = portfolio?.owner && typeof portfolio.owner === 'object' ? portfolio.owner : {};
      // เรียก String() โดยส่ง rawOwner.id || portfolio?.userId || '' แล้วเก็บผลไว้ใน ownerId
      const ownerId = String(rawOwner.id || portfolio?.userId || '');
      // เรียก String() โดยส่ง portfolio?.id || '' แล้วเก็บผลไว้ใน id
      const id = String(portfolio?.id || '');
      // ถ้า /^\d+$/.test(id) เป็นค่าว่างหรือ false หรือ /^\d+$/.test(ownerId) เป็นค่าว่างหรือ false หรือ portfolio.visibility ไม่เท่ากับ “public” ให้ทำคำสั่งในเงื่อนไขนี้
      if (!/^\d+$/.test(id) || !/^\d+$/.test(ownerId) || portfolio.visibility !== 'public') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('ข้อมูลพอร์ตสาธารณะจากเซิร์ฟเวอร์ไม่ถูกต้อง');
      }
      // เก็บ ออบเจ็กต์ที่รวม id, userId, username, displayName, avatarUrl ไว้ใน owner
      const owner = {
        id: ownerId,
        userId: ownerId,
        username: typeof rawOwner.username === 'string' ? rawOwner.username : '',
        displayName: typeof rawOwner.displayName === 'string' ? rawOwner.displayName : '',
        avatarUrl: typeof rawOwner.avatarUrl === 'string' ? rawOwner.avatarUrl : ''
      };
      // ส่ง ออบเจ็กต์ที่รวม id, portfolioId, userId, authorId, author, title และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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
    // ส่ง ออบเจ็กต์ที่รวม portfolios กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...payload.data, portfolios };
  }

  // ตรวจว่าเป็นไฟล์ในเครื่องแทนลิงก์รูปหรือไม่
  function isBlob(value) { return typeof Blob !== 'undefined' && value instanceof Blob; }
  // สร้าง WeakMap ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน pendingBlobItems
  const pendingBlobItems = new WeakMap();

  // ส่งงานแต่ละขั้นและจำจุดที่บันทึกสำเร็จแล้ว
  async function requestStep(state, operation, method, path, options = {}) {
    // ค่าที่รับมา: state = สถานะปัจจุบัน / operation = ชื่อขั้นตอนที่กำลังทำ / method = วิธีส่งคำขอ / path = เส้นทางที่จะเรียก / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // แนบชื่อขั้นตอนและผลที่สำเร็จแล้วไว้กับข้อผิดพลาด เพื่อบอกได้ว่าต้องลองใหม่ตรงไหน

    try {
      // รอส่งคำขอไป path แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน result
      const result = await api.request(path, { ...options, method });
      // เพิ่ม operation ต่อท้ายรายการ state.succeeded
      state.succeeded.push(operation);
      // ถ้า method ไม่เท่ากับ “GET” ให้ทำคำสั่งในเงื่อนไขนี้
      if (method !== 'GET') state.writeSucceeded = true;
      // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return result;
    } catch (error) {
      // เก็บค่าจาก operation ไว้ใน error.operation
      error.operation = operation;
      // เก็บค่าจาก method ไว้ใน error.method
      error.method = method;
      // เก็บ ค่า String(path).split('?')[0] ไว้ใน error.path
      error.path = String(path).split('?')[0];
      // เก็บ คัดลอกข้อมูลบางช่วงจาก state.succeeded โดยไม่ลบต้นฉบับ ไว้ใน error.succeededOperations
      error.succeededOperations = state.succeeded.slice();
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // ตรวจผลตอบกลับของขั้นตอนบันทึกพอร์ต
  function unwrapStep(state, operation, payload, key, method, path) {
    // ค่าที่รับมา: state = สถานะปัจจุบัน / operation = ชื่อขั้นตอนที่กำลังทำ / payload = ข้อมูลผลตอบกลับ / key / method = วิธีส่งคำขอ / path = เส้นทางที่จะเรียก

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { return unwrap(payload, key); }
    catch (error) {
      // เก็บค่าจาก operation ไว้ใน error.operation
      error.operation = operation;
      // เก็บค่าจาก method ไว้ใน error.method
      error.method = method;
      // เก็บ ค่า String(path).split('?')[0] ไว้ใน error.path
      error.path = String(path).split('?')[0];
      // เก็บ คัดลอกข้อมูลบางช่วงจาก state.succeeded โดยไม่ลบต้นฉบับ ไว้ใน error.succeededOperations
      error.succeededOperations = state.succeeded.slice();
      // เก็บ true ไว้ใน error.responseInvalid
      error.responseInvalid = true;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // เรียบเรียงข้อผิดพลาดให้บอกจุดที่ทำรายการไม่สำเร็จ
  function formatError(error, fallback = 'บันทึกพอร์ตไม่สำเร็จ') {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / fallback

    // ถ้า error?.operation เป็นค่าว่างหรือ false และ error?.method เป็นค่าว่างหรือ false และ error?.path เป็นค่าว่างหรือ false ให้ส่ง error?.message ? `${fallback}: ${error.message}` : fallback กลับไปทันที
    if (!error?.operation && !error?.method && !error?.path) return error?.message ? `${fallback}: ${error.message}` : fallback;
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน details
    const details = [];
    // ถ้า error.operation เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error.operation) details.push(`ขั้นตอน ${error.operation}`);
    // ถ้า error.method เป็นจริงหรือมีค่า และ error.path เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error.method && error.path) details.push(`${error.method} ${String(error.path).split('?')[0]}`);
    // ถ้า Number.isInteger(error.status) เป็นจริงหรือมีค่า และ error.status มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number.isInteger(error.status) && error.status > 0) details.push(`HTTP ${error.status}`);
    else if (error.responseInvalid) details.push('response ไม่ตรงรูปแบบ API');
    else details.push('ไม่ได้รับ HTTP response');
    // ถ้า typeof error.code เท่ากับ “string” และ /^[A-Z0-9_-]{1,64}$/i.test(error.code) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof error.code === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(error.code)) details.push(`code ${error.code}`);
    // ถ้า Array.isArray(error.succeededOperations) เป็นจริงหรือมีค่า และ error.succeededOperations.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Array.isArray(error.succeededOperations) && error.succeededOperations.length) details.push(`ก่อนหน้านี้สำเร็จ: ${error.succeededOperations.join(', ')}`);
    // เก็บ ค่าที่เลือกตามเงื่อนไข error.partialSave เป็นจริงหรือมีค่า ไว้ใน partial
    const partial = error.partialSave ? 'มีการบันทึกบางส่วนแล้ว; ' : '';
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `${partial}${fallback} (${details.join(' · ')})`;
  }

  // ส่งไฟล์รูปให้รายการผลงานที่ระบุ
  async function sendImage(itemId, file) {
    // ค่าที่รับมา: itemId = รหัสผลงาน / file = ไฟล์ที่เลือก

    // เก็บ รวบรวมค่าจากฟอร์มเพื่อเตรียมส่ง ไว้ใน form
    const form = new FormData();
    // เพิ่ม “image”, file, file.name || 'portfolio-image' ลงใน form
    form.append('image', file, file.name || 'portfolio-image');
    // ส่งค่าใน form กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return form;
  }

  // บันทึกข้อมูลที่ส่งมาในที่จัดเก็บของส่วนนี้
  async function save(card) {
    // ค่าที่รับมา: card

    // งานนี้มีหลายคำขอ ถ้าบางขั้นสำเร็จแล้วให้เก็บรหัสไว้ เพื่อกดลองใหม่โดยไม่สร้างรายการซ้ำ

    const userId = store.getVerifiedCurrentUserId?.();
    // ถ้า userId เป็นค่าว่างหรือ false หรือ store.isCurrentAccountVerified?.(userId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!userId || !store.isCurrentAccountVerified?.(userId)) throw new Error('กรุณายืนยันบัญชีก่อนบันทึกพอร์ต');
    // ตัดช่องว่างหน้าและหลังข้อความใน String(card.caption || card.title || '') แล้วเก็บไว้ใน title
    const title = String(card.caption || card.title || '').trim();
    // ถ้า title เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!title) throw new Error('กรุณาระบุชื่อพอร์ต');
    // ถ้า Array.from(title).length มากกว่า 150 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (Array.from(title).length > 150) throw new Error('ชื่อพอร์ตต้องไม่เกิน 150 ตัวอักษรตาม API');

    // เก็บ ออบเจ็กต์ที่รวม title, summary, visibility ไว้ใน body
    const body = {
      title,
      summary: String(card.summary || '').trim() || null,
      visibility: ['public', 'private'].includes(card.visibility) ? card.visibility : 'private'
    };
    // ถ้า Object.hasOwn(card, 'universityId') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(card, 'universityId')) body.universityId = card.universityId == null ? null : String(card.universityId);
    // ถ้า Object.hasOwn(card, 'facultyId') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Object.hasOwn(card, 'facultyId')) body.facultyId = card.facultyId == null ? null : String(card.facultyId);
    // ถ้า card.deletedAt เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (card.deletedAt) throw new Error('กู้คืนพอร์ตก่อนแก้ไข');
    // เก็บ ออบเจ็กต์ที่รวม succeeded, writeSucceeded ไว้ใน state
    const state = { succeeded: [], writeSucceeded: false };
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ null ไว้ใน portfolio
      let portfolio = null;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { portfolio = unwrapStep(state, 'โหลดพอร์ตเดิม', await requestStep(state, 'โหลดพอร์ตเดิม', 'GET', '/api/v1/portfolios/me'), 'portfolio', 'GET', '/api/v1/portfolios/me'); }
      catch (error) { if (error.status !== 404) throw error; }
      // ถ้า portfolio เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!portfolio) {
        // เรียก unwrapStep() เพื่อตรวจผลตอบกลับของขั้นตอนบันทึกพอร์ต แล้วเก็บผลไว้ใน portfolio
        portfolio = unwrapStep(state, 'สร้างพอร์ต', await requestStep(state, 'สร้างพอร์ต', 'POST', '/api/v1/portfolios', { json: body }), 'portfolio', 'POST', '/api/v1/portfolios');
      } else if (portfolio.title !== body.title || (portfolio.summary ?? null) !== body.summary || portfolio.visibility !== body.visibility ||
          (Object.hasOwn(body, 'universityId') && String(portfolio.universityId || '') !== String(body.universityId || '')) ||
          (Object.hasOwn(body, 'facultyId') && String(portfolio.facultyId || '') !== String(body.facultyId || ''))) {
        // เรียก unwrapStep() เพื่อตรวจผลตอบกลับของขั้นตอนบันทึกพอร์ต แล้วเก็บผลไว้ใน portfolio
        portfolio = unwrapStep(state, 'อัปเดตข้อมูลพอร์ต', await requestStep(state, 'อัปเดตข้อมูลพอร์ต', 'PATCH', '/api/v1/portfolios/me', { json: body }), 'portfolio', 'PATCH', '/api/v1/portfolios/me');
      }

      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน oldItems
      let oldItems = [];
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { oldItems = unwrapStep(state, 'โหลดรายการผลงานเดิม', await requestStep(state, 'โหลดรายการผลงานเดิม', 'GET', '/api/v1/portfolios/me/items'), 'items', 'GET', '/api/v1/portfolios/me/items'); }
      catch (error) { if (error.status !== 404) throw error; }
      // ถ้า isBlob(card.coverFile) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (isBlob(card.coverFile)) {
        // เก็บ รวบรวมค่าจากฟอร์มเพื่อเตรียมส่ง ไว้ใน coverBody
        const coverBody = new FormData();
        // เพิ่ม “image”, card.coverFile, card.coverFile.name || 'portfolio-cover' ลงใน coverBody
        coverBody.append('image', card.coverFile, card.coverFile.name || 'portfolio-cover');
        // เรียก requestStep() เพื่อส่งงานแต่ละขั้นและจำจุดที่บันทึกสำเร็จแล้ว ก่อนทำคำสั่งถัดไป
        await requestStep(state, 'อัปโหลดหน้าปก', 'PUT', '/api/v1/portfolios/me/cover', { body: coverBody });
      } else if (card.removeCover) {
        // เรียก requestStep() เพื่อส่งงานแต่ละขั้นและจำจุดที่บันทึกสำเร็จแล้ว ก่อนทำคำสั่งถัดไป
        await requestStep(state, 'นำหน้าปกออก', 'DELETE', '/api/v1/portfolios/me/cover');
      }
      // คัดรายการใน (Array.isArray(card.cover) ? card.cover : card.cover ? [card.cover] : []) .concat(Array.isArray ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน desiredImages
      const desiredImages = (Array.isArray(card.cover) ? card.cover : card.cover ? [card.cover] : [])
        .concat(Array.isArray(card.images) ? card.images : []).filter(Boolean);
      // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน retainedItemIds
      const retainedItemIds = new Set((Array.isArray(card.pendingItemIds) ? card.pendingItemIds : [])
        .map((id) => String(id)).filter((id) => /^\d+$/.test(id)));
      // ถ้า retainedItemIds.size เป็นค่าว่างหรือ false และ Array.isArray(card.items) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (!retainedItemIds.size && Array.isArray(card.items)) {
        // ทำคำสั่งด้านในทีละรายการของ card.items.filter((item) => item && !item.deletedAt && !item.imageUrl)
        card.items.filter((item) => item && !item.deletedAt && !item.imageUrl).forEach((item) => retainedItemIds.add(String(item.id)));
      }
      // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน assigned
      const assigned = new Set();
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน orderedIds
      const orderedIds = [];
      // ทำขั้นตอนในลูปซ้ำขณะที่ index น้อยกว่า desiredImages.length
      for (let index = 0; index < desiredImages.length; index += 1) {
        // เก็บ ค่า desiredImages[index] ไว้ใน image
        const image = desiredImages[index];
        // เก็บ ค่าที่เลือกตามเงื่อนไข index เท่ากับ 0 ไว้ใน itemTitle
        const itemTitle = index === 0 ? title : (title.slice(0, 140) + ' (' + (index + 1) + ')');
        // เก็บ null ไว้ใน item
        let item = null;
        // เก็บ ค่าที่เลือกตามเงื่อนไข isBlob(image) เป็นจริงหรือมีค่า ไว้ใน pending
        let pending = isBlob(image) ? pendingBlobItems.get(image) : null;
        // ถ้า pending เป็นจริงหรือมีค่า และ pending.userId ไม่เท่ากับ userId หรือ pending.portfolioId ไม่เท่ากับ portfolio.id ให้ทำคำสั่งในเงื่อนไขนี้
        if (pending && (pending.userId !== userId || pending.portfolioId !== portfolio.id)) pending = null;
        // ถ้า pending เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (pending) item = oldItems.find((candidate) => candidate.id === pending.itemId && !assigned.has(candidate.id)) || null;
        // ถ้า item เป็นค่าว่างหรือ false และ isBlob(image) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!item && !isBlob(image)) item = oldItems.find((candidate) => candidate.imageUrl === image && !assigned.has(candidate.id)) || null;
        // ถ้า item เป็นค่าว่างหรือ false และ isBlob(image) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (!item && isBlob(image)) {
          // หาตัวแรกใน oldItems ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ หาตัวแรกใน oldItems ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ null แล้วเก็บไว้ใน item
          item = oldItems.find((candidate) => retainedItemIds.has(candidate.id) && !assigned.has(candidate.id))
            || oldItems.find((candidate) => !candidate.imageUrl && !assigned.has(candidate.id))
            || null;
        }
        // ถ้า item เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (item) {
          // เรียก assigned.add() โดยส่ง item.id
          assigned.add(item.id);
          // เรียก retainedItemIds.delete() โดยส่ง item.id
          retainedItemIds.delete(item.id);
          // ถ้า isBlob(image) เป็นจริงหรือมีค่า และ pending เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (isBlob(image) && !pending) {
            // เก็บ ออบเจ็กต์ที่รวม userId, portfolioId, itemId, uploaded ไว้ใน pending
            pending = { userId, portfolioId: portfolio.id, itemId: item.id, uploaded: false };
            // เรียก pendingBlobItems.set() โดยส่ง image, pending
            pendingBlobItems.set(image, pending);
          }
          // ถ้า item.title ไม่เท่ากับ itemTitle ให้ทำคำสั่งในเงื่อนไขนี้
          if (item.title !== itemTitle) {
            // เรียก requestStep() เพื่อส่งงานแต่ละขั้นและจำจุดที่บันทึกสำเร็จแล้ว ก่อนทำคำสั่งถัดไป
            await requestStep(state, 'อัปเดตชื่อรายการผลงาน', 'PATCH', '/api/v1/portfolios/me/items/' + encodeURIComponent(item.id), { json: { title: itemTitle } });
          }
          // ถ้า isBlob(image) เป็นจริงหรือมีค่า และ pending.uploaded เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (isBlob(image) && !pending.uploaded) {
            // เรียก requestStep() เพื่อส่งงานแต่ละขั้นและจำจุดที่บันทึกสำเร็จแล้ว ก่อนทำคำสั่งถัดไป
            await requestStep(state, 'อัปโหลดรูปผลงาน', 'PUT', '/api/v1/portfolios/me/items/' + encodeURIComponent(item.id) + '/image', { body: await sendImage(item.id, image) });
            // เก็บ true ไว้ใน pending.uploaded
            pending.uploaded = true;
          }
        } else {
          // ถ้า isBlob(image) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (!isBlob(image)) {
            // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
            const error = new Error('ไม่สามารถนำ URL รูปที่ไม่รู้จักมาใช้แทนไฟล์อัปโหลดได้');
            // เก็บ “จับคู่รูปกับรายการผลงาน” ไว้ใน error.operation
            error.operation = 'จับคู่รูปกับรายการผลงาน';
            // เก็บ “LOCAL” ไว้ใน error.method
            error.method = 'LOCAL';
            // เก็บ “/api/v1/portfolios/me/items” ไว้ใน error.path
            error.path = '/api/v1/portfolios/me/items';
            // เก็บ คัดลอกข้อมูลบางช่วงจาก state.succeeded โดยไม่ลบต้นฉบับ ไว้ใน error.succeededOperations
            error.succeededOperations = state.succeeded.slice();
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw error;
          }
          // เรียก unwrapStep() เพื่อตรวจผลตอบกลับของขั้นตอนบันทึกพอร์ต แล้วเก็บผลไว้ใน created
          const created = unwrapStep(state, 'สร้างรายการผลงาน', await requestStep(state, 'สร้างรายการผลงาน', 'POST', '/api/v1/portfolios/me/items', {
            json: { itemType: 'project', title: itemTitle, description: null }
          }), 'item', 'POST', '/api/v1/portfolios/me/items');
          // เรียก assigned.add() โดยส่ง created.id
          assigned.add(created.id);
          // เก็บ ออบเจ็กต์ที่รวม userId, portfolioId, itemId, uploaded ไว้ใน pending
          pending = { userId, portfolioId: portfolio.id, itemId: created.id, uploaded: false };
          // เรียก pendingBlobItems.set() โดยส่ง image, pending
          pendingBlobItems.set(image, pending);
          // เรียก requestStep() เพื่อส่งงานแต่ละขั้นและจำจุดที่บันทึกสำเร็จแล้ว ก่อนทำคำสั่งถัดไป
          await requestStep(state, 'อัปโหลดรูปผลงาน', 'PUT', '/api/v1/portfolios/me/items/' + encodeURIComponent(created.id) + '/image', { body: await sendImage(created.id, image) });
          // เก็บ true ไว้ใน pending.uploaded
          pending.uploaded = true;
          // เก็บค่าจาก created ไว้ใน item
          item = created;
        }
        // เพิ่ม String(item.id) ต่อท้ายรายการ orderedIds
        orderedIds.push(String(item.id));
      }
      // อ่าน retainedItemIds ทีละรายการแล้วทำคำสั่งในลูป
      for (const id of retainedItemIds) {
        // หาตัวแรกใน oldItems ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน item
        const item = oldItems.find((candidate) => candidate.id === id && !assigned.has(candidate.id));
        // ถ้า item เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (item) { assigned.add(item.id); orderedIds.push(String(item.id)); }
      }
      // อ่าน oldItems ทีละรายการแล้วทำคำสั่งในลูป
      for (const item of oldItems) {
        // ถ้า assigned.has(item.id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!assigned.has(item.id)) await requestStep(state, 'ลบรายการผลงานที่นำออก', 'DELETE', '/api/v1/portfolios/me/items/' + encodeURIComponent(item.id));
      }
      // ถ้า orderedIds.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (orderedIds.length) await requestStep(state, 'จัดลำดับรายการผลงาน', 'PUT', '/api/v1/portfolios/me/items/order', { json: { itemIds: orderedIds } });
      // เรียก unwrapStep() เพื่อตรวจผลตอบกลับของขั้นตอนบันทึกพอร์ต แล้วเก็บผลไว้ใน freshPortfolio
      const freshPortfolio = unwrapStep(state, 'ยืนยันพอร์ตหลังบันทึก', await requestStep(state, 'ยืนยันพอร์ตหลังบันทึก', 'GET', '/api/v1/portfolios/me'), 'portfolio', 'GET', '/api/v1/portfolios/me');
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน freshItems
      let freshItems = [];
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { freshItems = unwrapStep(state, 'ยืนยันรายการผลงานหลังบันทึก', await requestStep(state, 'ยืนยันรายการผลงานหลังบันทึก', 'GET', '/api/v1/portfolios/me/items?includeDeleted=true'), 'items', 'GET', '/api/v1/portfolios/me/items?includeDeleted=true'); }
      catch (error) { if (error.status !== 404) throw error; }
      // ส่ง เรียก asCard() เพื่อรวมข้อมูลพอร์ตกับรูปให้อยู่ในรูปแบบการ์ด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return asCard(freshPortfolio, freshItems, window.UniGoPortfolio.currentUser);
    } catch (error) {
      // เก็บ ค่า state.writeSucceeded ไว้ใน error.partialSave
      error.partialSave = state.writeSucceeded;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // นำรายการที่ระบุออกจากที่จัดเก็บ
  async function remove() { return api.request('/api/v1/portfolios/me', { method: 'DELETE' }); }
  // คืนรายการที่ลบไว้ชั่วคราว
  async function restore() { return unwrap(await api.request('/api/v1/portfolios/me/restore', { method: 'POST' }), 'portfolio'); }
  // เพิ่มรายการผลงานใหม่เข้าในพอร์ต
  async function createItem(body) { return unwrap(await api.request('/api/v1/portfolios/me/items', { method: 'POST', json: body }), 'item'); }
  // บันทึกรายการผลงานที่แก้ไข
  async function updateItem(itemId, body) { return unwrap(await api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')), { method: 'PATCH', json: body }), 'item'); }
  // ลบรายการผลงานออกจากพอร์ต
  async function removeItem(itemId) { return api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')), { method: 'DELETE' }); }
  // คืนรายการผลงานที่ลบไว้
  async function restoreItem(itemId) { return unwrap(await api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')) + '/restore', { method: 'POST' }), 'item'); }
  // บันทึกลำดับรายการตามที่ผู้ใช้จัดไว้
  async function reorder(itemIds) {
    // ค่าที่รับมา: itemIds

    // ถ้า Array.isArray(itemIds) เป็นค่าว่างหรือ false หรือ itemIds.some((id) => !/^\d+$/.test(String(id))) เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(itemIds) || itemIds.some((id) => !/^\d+$/.test(String(id)))) throw new TypeError('Portfolio item IDs must be BIGINT strings.');
    // ส่ง ส่งคำขอไป “/api/v1/portfolios/me/items/order” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return api.request('/api/v1/portfolios/me/items/order', { method: 'PUT', json: { itemIds: itemIds.map(String) } });
  }
  // นำรูปออกจากรายการผลงาน
  async function removeImage(itemId) { return api.request('/api/v1/portfolios/me/items/' + encodeURIComponent(requireId(itemId, 'item')) + '/image', { method: 'DELETE' }); }

  // เรียก Object.freeze() โดยส่ง { // อ่านรายการทั้งหมดตามเงื่อนไขของส่วนนี้ async getAll() { const portfolio = await getMine(); แล้วเก็บผลไว้ใน window.UniGoPortfolio.storage
  window.UniGoPortfolio.storage = Object.freeze({
    // อ่านรายการทั้งหมดตามเงื่อนไขของส่วนนี้
    async getAll() { const portfolio = await getMine(); return portfolio ? [portfolio] : []; },
    // อ่านรายการของผู้ใช้ตามรหัสที่ระบุ
    async getForUser(userId) { const portfolio = await getPublic(userId); return portfolio ? [portfolio] : []; },
    save, remove, restore, createItem, updateItem, removeItem, restoreItem, reorder, removeImage,
    getMine, getPublic, listPublic, formatError
  });
}());
