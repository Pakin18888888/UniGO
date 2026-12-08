// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   queryPath, data, normalizePost, annotateOperation
//   fileFromImage, normalizeComment, reportPost
// แสดงผลและสร้างส่วนหน้าจอ
//   formatMutationError
// อ่านข้อมูลและเรียก API
//   listPosts, getPost, listComments, searchUsers
//   searchHashtags, getHashtag, getFollowSummary, listFollow
//   listMyReports
// บันทึกและเปลี่ยนข้อมูล
//   createPost, updatePost, savePost, removePost
//   setLike, createComment, updateComment, removeComment
//   setFollow

// รวมคำขอโพสต์ ความคิดเห็น ติดตาม และรายงานปัญหา
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // ถ้า api เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!api) throw new Error('Shared API client must load before social-api.js.');

  // ประกอบ URL พร้อมเงื่อนไขค้นหาและแบ่งหน้า
  function queryPath(path, values) {
    // ค่าที่รับมา: path = เส้นทางที่จะเรียก / values = ชุดค่าที่รับเข้ามา

    // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน query
    const query = new URLSearchParams();
    // ทำคำสั่งด้านในทีละรายการของ Object.entries(values || {})
    Object.entries(values || {}).forEach(([key, value]) => {
      // ถ้า value ไม่เท่ากับ undefined และ value ไม่เท่ากับ null และ value ไม่เท่ากับ “” ให้ทำคำสั่งในเงื่อนไขนี้
      if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
    });
    // เรียก query.toString() แล้วเก็บผลไว้ใน suffix
    const suffix = query.toString();
    // ส่ง ค่าที่เลือกตามเงื่อนไข suffix เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return suffix ? path + '?' + suffix : path;
  }

  // ดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง
  function data(payload, key) {
    // ค่าที่รับมา: payload = ข้อมูลผลตอบกลับ / key

    // เก็บ ผลตรวจเงื่อนไข payload เป็นจริงหรือมีค่า และ payload.data เป็นจริงหรือมีค่า ไว้ใน value
    const value = payload && payload.data;
    // ถ้า value เป็นค่าว่างหรือ false หรือ key เป็นจริงหรือมีค่า และ value[key] เท่ากับ undefined ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!value || (key && value[key] === undefined)) throw new Error(uiText('ข้อมูลตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    // ส่ง ค่าที่เลือกตามเงื่อนไข key เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return key ? value[key] : value;
  }

  // จัดข้อมูลโพสต์จาก API ให้ใช้กับการ์ดได้
  function normalizePost(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ถ้า !post || typeof post.id !== 'string' หรือ !/^\d+$/.test(post.id) หรือ post.author เป็นค่าว่างหรือ false หรือ typeof post.author.id ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!post || typeof post.id !== 'string' || !/^\d+$/.test(post.id) || !post.author || typeof post.author.id !== 'string') {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('รูปแบบโพสต์จากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    }
    // ส่ง ออบเจ็กต์ที่รวม id, authorId, name, username, educationType, avatarUrl และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

  // แนบขั้นตอนที่เกิดข้อผิดพลาดไว้ช่วยแจ้งผล
  function annotateOperation(error, operation, method, path, succeeded) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / operation = ชื่อขั้นตอนที่กำลังทำ / method = วิธีส่งคำขอ / path = เส้นทางที่จะเรียก / succeeded

    // เก็บค่าจาก operation ไว้ใน error.operation
    error.operation = operation;
    // เก็บค่าจาก method ไว้ใน error.method
    error.method = method;
    // เก็บ ค่า String(path).split('?')[0] ไว้ใน error.path
    error.path = String(path).split('?')[0];
    // เก็บ คัดลอกข้อมูลบางช่วงจาก succeeded โดยไม่ลบต้นฉบับ ไว้ใน error.succeededOperations
    error.succeededOperations = succeeded.slice();
    // ส่งค่าใน error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return error;
  }

  // บอกส่วนที่สำเร็จและส่วนที่ยังต้องลองใหม่
  function formatMutationError(error, fallback) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / fallback

    // ถ้า error?.operation เป็นค่าว่างหรือ false และ error?.method เป็นค่าว่างหรือ false และ error?.path เป็นค่าว่างหรือ false ให้ส่ง fallback กลับไปทันที
    if (!error?.operation && !error?.method && !error?.path) return fallback;
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน details
    const details = [];
    // ถ้า error?.operation เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error?.operation) details.push(uiFormat`ขั้นตอน ${error.operation}`);
    // ถ้า error?.method เป็นจริงหรือมีค่า และ error?.path เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error?.method && error?.path) details.push(`${error.method} ${String(error.path).split('?')[0]}`);
    // ถ้า Number.isInteger(error?.status) เป็นจริงหรือมีค่า และ error.status มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number.isInteger(error?.status) && error.status > 0) details.push(`HTTP ${error.status}`);
    else details.push(uiText('ไม่ได้รับ HTTP response'));
    // ถ้า typeof error?.code เท่ากับ “string” และ /^[A-Z0-9_-]{1,64}$/i.test(error.code) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(error.code)) details.push(`code ${error.code}`);
    // ถ้า Array.isArray(error?.succeededOperations) เป็นจริงหรือมีค่า และ error.succeededOperations.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Array.isArray(error?.succeededOperations) && error.succeededOperations.length) {
      // เพิ่ม uiFormat`ก่อนหน้านี้สำเร็จ: ${error.succeededOperations.join(', ')}` ต่อท้ายรายการ details
      details.push(uiFormat`ก่อนหน้านี้สำเร็จ: ${error.succeededOperations.join(', ')}`);
    }
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `${fallback}${details.length ? ` (${details.join(' · ')})` : ''}`;
  }

  // โหลดโพสต์ตามตัวกรองและตำแหน่งเริ่มรายการ
  async function listPosts(filters = {}) {
    // ค่าที่รับมา: filters

    // รอส่งคำขอไป queryPath('/api/v1/posts', { limit: filters.limit || 20, cursor: filters.cursor, q: filters.q, แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(queryPath('/api/v1/posts', {
      limit: filters.limit || 20,
      cursor: filters.cursor,
      q: filters.q,
      hashtag: filters.hashtag,
      authorId: filters.authorId
    }));
    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(payload);
    // ถ้า Array.isArray(result.posts) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(result.posts)) throw new Error(uiText('รูปแบบรายการโพสต์จากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    // ส่ง ออบเจ็กต์ที่รวม posts กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...result, posts: result.posts.map(normalizePost) };
  }

  // โหลดข้อมูลล่าสุดของโพสต์ที่ระบุ
  async function getPost(postId) {
    // ค่าที่รับมา: postId = รหัสโพสต์

    // รอส่งคำขอไป '/api/v1/posts/' + encodeURIComponent(String(postId)) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)));
    // ส่ง เรียก normalizePost() เพื่อจัดข้อมูลโพสต์จาก API ให้ใช้กับการ์ดได้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return normalizePost(data(payload, 'post'));
  }

  // แปลงรูปที่แนบให้เป็นไฟล์สำหรับส่งขึ้นระบบ
  async function fileFromImage(image, index) {
    // ค่าที่รับมา: image = รูปที่จะใช้ / index = ลำดับรายการ

    // ถ้า typeof Blob ไม่เท่ากับ “undefined” และ image เป็นข้อมูลชนิด Blob ให้ส่ง image กลับไปทันที
    if (typeof Blob !== 'undefined' && image instanceof Blob) return image;
    // ถ้า typeof image ไม่เท่ากับ “string” หรือ image.startsWith('data:') เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (typeof image !== 'string' || !image.startsWith('data:')) return null;
    // รอส่งคำขอไป image แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน response
    const response = await fetch(image);
    // ถ้า response.ok เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!response.ok) throw new Error(uiText('อ่านรูปภาพเพื่ออัปโหลดไม่สำเร็จ'));
    // รอเรียก response.blob() และรอให้เสร็จ แล้วเก็บผลไว้ใน blob
    const blob = await response.blob();
    // เก็บ ค่าที่เลือกตามเงื่อนไข blob.type เท่ากับ “image/png” ไว้ใน ext
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    // ส่ง สร้าง File ตามค่าที่ส่งเข้าไป กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new File([blob], 'post-' + (index + 1) + '.' + ext, { type: blob.type });
  }

  // ส่งโพสต์ใหม่และไฟล์แนบไปยัง API
  async function createPost(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // แยกขั้นสร้างโพสต์กับอัปโหลดรูป เพื่อแจ้งได้ว่าโพสต์ถูกสร้างแล้วหรือยังเมื่อส่งรูปไม่สำเร็จ

    const form = new FormData();
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof post.text เท่ากับ “string” ไว้ใน content
    const content = typeof post.text === 'string' ? post.text.trim() : '';
    // ถ้า content เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (content) form.append('content', content);
    // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(post.images) เป็นจริงหรือมีค่า ไว้ใน images
    const images = Array.isArray(post.images) ? post.images : [];
    // ทำขั้นตอนในลูปซ้ำขณะที่ index น้อยกว่า images.length
    for (let index = 0; index < images.length; index += 1) {
      // รอเรียก fileFromImage() เพื่อแปลงรูปที่แนบให้เป็นไฟล์สำหรับส่งขึ้นระบบ แล้วเก็บผลไว้ใน file
      const file = await fileFromImage(images[index], index);
      // ถ้า file เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (file) form.append('images', file, file.name || ('post-' + (index + 1)));
    }
    // รอส่งคำขอไป “/api/v1/posts” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/posts', { method: 'POST', body: form });
    // ส่ง เรียก normalizePost() เพื่อจัดข้อมูลโพสต์จาก API ให้ใช้กับการ์ดได้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return normalizePost(data(payload, 'post'));
  }

  // บันทึกข้อมูลโพสต์ที่แก้ไข
  async function updatePost(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // รักษาข้อมูลที่บันทึกสำเร็จไว้ และแยกข้อผิดพลาดจากการแก้ข้อความกับการจัดการรูป

    const id = encodeURIComponent(String(post.id));
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน succeeded
    const succeeded = [];
    // เรียกขั้นตอนงานแล้วส่งผลลัพธ์กลับ
    const run = async (operation, method, path, options = {}) => {
      // ค่าที่รับมา: operation = ชื่อขั้นตอนที่กำลังทำ / method = วิธีส่งคำขอ / path = เส้นทางที่จะเรียก / options = ตัวเลือกเพิ่มเติมของการทำงาน

      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // รอส่งคำขอไป path แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน result
        const result = await api.request(path, { ...options, method });
        // เพิ่ม operation ต่อท้ายรายการ succeeded
        succeeded.push(operation);
        // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return result;
      } catch (error) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw annotateOperation(error, operation, method, path, succeeded);
      }
    };
    // เก็บ '/api/v1/posts/' + id ไว้ใน postPath
    const postPath = '/api/v1/posts/' + id;
    // รอเรียก run() โดยส่ง uiText('บันทึกข้อความโพสต์'), “PATCH”, postPath และรอให้เสร็จ แล้วเก็บผลไว้ใน payload
    const payload = await run(uiText('บันทึกข้อความโพสต์'), 'PATCH', postPath, { json: { content: post.text } });
    // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(post.media) เป็นจริงหรือมีค่า ไว้ใน previous
    const previous = Array.isArray(post.media) ? post.media : [];
    // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(post.images) เป็นจริงหรือมีค่า ไว้ใน desired
    const desired = Array.isArray(post.images)
      ? post.images
      : previous.map((item) => item && item.url).filter(Boolean);
    // เก็บ ออบเจ็กต์ที่รวม id, media, images, source ไว้ใน updated
    let updated = {
      ...post,
      id: String(post.id),
      media: previous,
      images: Array.isArray(post.images) ? post.images.slice() : previous.map((item) => item && item.url).filter(Boolean),
      source: 'api'
    };
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // PATCH intentionally returns only the updated post fields; fetch the full resource below.
      // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน saved
      const saved = data(payload, 'post');
      // ถ้า typeof saved.id !== 'string' || saved.id !== String(post.id) หรือ typeof saved.content !== 'string' หรือ Array.isArray(saved.hashtags) เป็นค่าว่างหรือ false หรือ typeof saved.updatedAt ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof saved.id !== 'string' || saved.id !== String(post.id)
          || typeof saved.content !== 'string' || !Array.isArray(saved.hashtags)
          || typeof saved.updatedAt !== 'string') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw annotateOperation(new Error(uiText('ข้อมูลโพสต์ที่บันทึกไม่ตรงรูปแบบ API')), uiText('ตรวจสอบข้อความที่บันทึก'), 'PATCH', postPath, succeeded);
      }
      // เก็บ ออบเจ็กต์ที่รวม text, tags, updatedAt ไว้ใน updated
      updated = { ...updated, text: saved.content, tags: saved.hashtags, updatedAt: saved.updatedAt };
      // อ่าน previous ทีละรายการแล้วทำคำสั่งในลูป
      for (const item of previous) {
        // ถ้า item และ item.id และ item.url เป็นจริงหรือมีค่า และ desired.includes(item.url) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (item && item.id && item.url && !desired.includes(item.url)) {
          // เรียก run() โดยส่ง uiText('ลบรูปที่เลือกเอาออก'), “DELETE”, postPath + '/media/' + encodeURIComponent(String(item.id)) และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
          await run(uiText('ลบรูปที่เลือกเอาออก'), 'DELETE', postPath + '/media/' + encodeURIComponent(String(item.id)));
        }
      }
      // ทำขั้นตอนในลูปซ้ำขณะที่ index น้อยกว่า desired.length
      for (let index = 0; index < desired.length; index += 1) {
        // เก็บ ค่า desired[index] ไว้ใน image
        const image = desired[index];
        // ถ้า typeof image เท่ากับ “string” และ image.startsWith('data:') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof image === 'string' && !image.startsWith('data:')) continue;
        // รอเรียก fileFromImage() เพื่อแปลงรูปที่แนบให้เป็นไฟล์สำหรับส่งขึ้นระบบ แล้วเก็บผลไว้ใน file
        const file = await fileFromImage(image, index);
        // ถ้า file เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!file) continue;
        // เก็บ รวบรวมค่าจากฟอร์มเพื่อเตรียมส่ง ไว้ใน form
        const form = new FormData();
        // เพิ่ม “image”, file, file.name || ('post-' + (index + 1)) ลงใน form
        form.append('image', file, file.name || ('post-' + (index + 1)));
        // เรียก run() โดยส่ง uiText('อัปโหลดรูปโพสต์'), “POST”, postPath + '/media' และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await run(uiText('อัปโหลดรูปโพสต์'), 'POST', postPath + '/media', { body: form });
      }
      // รอเรียก run() โดยส่ง uiText('ยืนยันข้อมูลโพสต์หลังบันทึก'), “GET”, postPath และรอให้เสร็จ แล้วเก็บผลไว้ใน refreshed
      const refreshed = await run(uiText('ยืนยันข้อมูลโพสต์หลังบันทึก'), 'GET', postPath);
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { updated = normalizePost(data(refreshed, 'post')); }
      catch (error) { throw annotateOperation(error, uiText('ยืนยันข้อมูลโพสต์หลังบันทึก'), 'GET', postPath, succeeded); }
      // ส่งค่าใน updated กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return updated;
    } catch (error) {
      // เก็บ true ไว้ใน error.partialSave
      error.partialSave = true;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { error.persistedPost = await getPost(post.id); } catch { error.persistedPost = updated; }
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // เลือกสร้างโพสต์ใหม่หรือบันทึกโพสต์เดิม
  async function savePost(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ส่ง ค่าที่เลือกตามเงื่อนไข typeof post.id เท่ากับ “string” และ /^\d+$/.test(post.id) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return typeof post.id === 'string' && /^\d+$/.test(post.id) ? updatePost(post) : createPost(post);
  }

  // ลบโพสต์ตามรหัสที่ระบุ
  async function removePost(postId) {
    // ค่าที่รับมา: postId = รหัสโพสต์

    // ส่ง ส่งคำขอไป '/api/v1/posts/' + encodeURIComponent(String(postId)) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return api.request('/api/v1/posts/' + encodeURIComponent(String(postId)), { method: 'DELETE' });
  }

  // เปลี่ยนสถานะถูกใจโพสต์ให้ตรงกับค่าที่ต้องการ
  async function setLike(postId, liked) {
    // ค่าที่รับมา: postId = รหัสโพสต์ / liked

    // รอส่งคำขอไป '/api/v1/posts/' + encodeURIComponent(String(postId)) + '/like' แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/like', { method: liked ? 'PUT' : 'DELETE' });
    // ส่ง เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data(payload);
  }

  // โหลดความคิดเห็นของโพสต์ตามหน้าที่เลือก
  async function listComments(postId, options = {}) {
    // ค่าที่รับมา: postId = รหัสโพสต์ / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // รอส่งคำขอไป queryPath('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/comments', options) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(queryPath('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/comments', options));
    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(payload);
    // ถ้า Array.isArray(result.comments) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(result.comments)) throw new Error(uiText('รูปแบบความคิดเห็นจากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result;
  }

  // จัดข้อมูลความคิดเห็นให้อยู่ในรูปแบบเดียวกัน
  function normalizeComment(comment) {
    // ค่าที่รับมา: comment

    // ถ้า comment เป็นค่าว่างหรือ false หรือ typeof comment.id ไม่เท่ากับ “string” หรือ comment.author เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!comment || typeof comment.id !== 'string' || !comment.author) throw new Error(uiText('รูปแบบความคิดเห็นจากเซิร์ฟเวอร์ไม่ถูกต้อง'));
    // ส่งค่าใน comment กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return comment;
  }

  // เพิ่มความคิดเห็นให้โพสต์
  async function createComment(postId, content) {
    // ค่าที่รับมา: postId = รหัสโพสต์ / content

    // รอส่งคำขอไป '/api/v1/posts/' + encodeURIComponent(String(postId)) + '/comments' แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/comments', { method: 'POST', json: { content } });
    // ส่ง เรียก normalizeComment() เพื่อจัดข้อมูลความคิดเห็นให้อยู่ในรูปแบบเดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return normalizeComment(data(payload, 'comment'));
  }

  // บันทึกข้อความความคิดเห็นที่แก้ไข
  async function updateComment(commentId, content) {
    // ค่าที่รับมา: commentId = รหัสความคิดเห็น / content

    // รอส่งคำขอไป '/api/v1/comments/' + encodeURIComponent(String(commentId)) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/comments/' + encodeURIComponent(String(commentId)), { method: 'PATCH', json: { content } });
    // ส่ง เรียก normalizeComment() เพื่อจัดข้อมูลความคิดเห็นให้อยู่ในรูปแบบเดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return normalizeComment(data(payload, 'comment'));
  }

  // ลบความคิดเห็นที่เลือก
  async function removeComment(commentId) {
    // ค่าที่รับมา: commentId = รหัสความคิดเห็น

    // ส่ง ส่งคำขอไป '/api/v1/comments/' + encodeURIComponent(String(commentId)) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return api.request('/api/v1/comments/' + encodeURIComponent(String(commentId)), { method: 'DELETE' });
  }

  // ค้นหารายชื่อผู้ใช้ตามคำที่ระบุ
  async function searchUsers(q, options = {}) {
    // ค่าที่รับมา: q = คำค้น / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // รอส่งคำขอไป queryPath('/api/v1/users/search', { q, limit: options.limit || 20, cursor: options.cursor }) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(queryPath('/api/v1/users/search', { q, limit: options.limit || 20, cursor: options.cursor }));
    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(payload);
    // ถ้า Array.isArray(result.users) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(result.users)) throw new Error(uiText('รูปแบบผลค้นหาสมาชิกไม่ถูกต้อง'));
    // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result;
  }

  // ค้นหาแฮชแท็กตามคำที่กรอก
  async function searchHashtags(query, limit = 10) {
    // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา / limit = จำนวนรายการต่อหน้า

    // รอส่งคำขอไป queryPath('/api/v1/hashtags', { query, limit }) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(queryPath('/api/v1/hashtags', { query, limit }));
    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(payload);
    // ถ้า Array.isArray(result.hashtags) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(result.hashtags)) throw new Error(uiText('รูปแบบผลค้นหาแฮชแท็กไม่ถูกต้อง'));
    // ส่ง ค่า result.hashtags กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result.hashtags;
  }

  // อ่านรายละเอียดของแฮชแท็กที่เลือก
  async function getHashtag(name) {
    // ค่าที่รับมา: name = ชื่อที่ใช้ระบุรายการ

    // รอส่งคำขอไป '/api/v1/hashtags/' + encodeURIComponent(String(name).replace(/^#/, '')) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/hashtags/' + encodeURIComponent(String(name).replace(/^#/, '')));
    // ส่ง เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data(payload, 'hashtag');
  }

  // ติดตามหรือเลิกติดตามผู้ใช้ตามสถานะที่ต้องการ
  async function setFollow(userId, following) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้ / following = สถานะติดตาม

    // รอส่งคำขอไป '/api/v1/users/' + encodeURIComponent(String(userId)) + '/follow' แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/users/' + encodeURIComponent(String(userId)) + '/follow', { method: following ? 'PUT' : 'DELETE' });
    // ส่ง เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data(payload);
  }

  // อ่านจำนวนผู้ติดตามและคนที่กำลังติดตาม
  async function getFollowSummary(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอส่งคำขอไป '/api/v1/users/' + encodeURIComponent(String(userId)) + '/follow-summary' แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/users/' + encodeURIComponent(String(userId)) + '/follow-summary');
    // ส่ง เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data(payload);
  }

  // อ่านรายชื่อผู้ติดตามหรือคนที่ผู้ใช้นั้นติดตาม
  async function listFollow(userId, kind, options = {}) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้ / kind / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // ถ้า ['followers', 'following'].includes(kind) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!['followers', 'following'].includes(kind)) throw new TypeError('Invalid follow list type.');
    // รอส่งคำขอไป queryPath('/api/v1/users/' + encodeURIComponent(String(userId)) + '/' + kind, options) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(queryPath('/api/v1/users/' + encodeURIComponent(String(userId)) + '/' + kind, options));
    // ส่ง เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data(payload);
  }

  // ส่งเหตุผลและรายละเอียดรายงานโพสต์
  async function reportPost(postId, reason, description) {
    // ค่าที่รับมา: postId = รหัสโพสต์ / reason / description

    // เก็บ ออบเจ็กต์ที่รวม reason ไว้ใน json
    const json = { reason };
    // ถ้า description เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (description) json.description = description;
    // รอส่งคำขอไป '/api/v1/posts/' + encodeURIComponent(String(postId)) + '/reports' แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/posts/' + encodeURIComponent(String(postId)) + '/reports', { method: 'POST', json });
    // ส่ง เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data(payload, 'report');
  }

  // อ่านรายงานที่บัญชีปัจจุบันเคยส่ง
  async function listMyReports(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // รอส่งคำขอไป queryPath('/api/v1/reports/me', options) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(queryPath('/api/v1/reports/me', options));
    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(payload);
    // ถ้า Array.isArray(result.reports) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(result.reports)) throw new Error(uiText('รูปแบบประวัติรายงานไม่ถูกต้อง'));
    // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result;
  }

  // เรียก Object.freeze() โดยส่ง { listPosts, getPost, savePost, removePost, setLike, listComments, createComment, updateComment แล้วเก็บผลไว้ใน window.UniGoSocialApi
  window.UniGoSocialApi = Object.freeze({
    listPosts, getPost, savePost, removePost, setLike,
    listComments, createComment, updateComment, removeComment,
    searchUsers, searchHashtags, getHashtag,
    setFollow, getFollowSummary, listFollow,
    reportPost, listMyReports, normalizePost, formatMutationError
  });
}());
