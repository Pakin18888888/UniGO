// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   message, syncCounters
// แสดงผลและสร้างส่วนหน้าจอ
//   renderComment
// อ่านข้อมูลและเรียก API
//   loadComments

// จัดการถูกใจ ความคิดเห็น และตัวเลขบนการ์ดโพสต์
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // หาส่วนของหน้าเว็บที่ตรงกับ “#posts” จาก document แล้วเก็บไว้ใน feedPosts
  const feedPosts = document.querySelector('#posts');
  // ถ้า feedPosts เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!feedPosts) return;

  // แสดงข้อความแจ้งผลไว้กับโพสต์
  function message(post, text) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์ / text = ข้อความที่ต้องแสดงหรือบันทึก

    // หาส่วนของหน้าเว็บที่ตรงกับ “[data-feed-action-status]” จาก post แล้วเก็บไว้ใน status
    let status = post.querySelector('[data-feed-action-status]');
    // ถ้า text เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!text) { status?.remove(); return; }
    // ถ้า status เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!status) {
      // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
      status = document.createElement('p');
      // เก็บ “true” ไว้ใน status.dataset.feedActionStatus
      status.dataset.feedActionStatus = 'true';
      // กำหนดคลาสให้ status เพื่อใช้จัดหน้าตาด้วย CSS
      status.className = 'feed-action-status';
      // กำหนดคุณสมบัติ “role” ของ status เป็น “status”
      status.setAttribute('role', 'status');
      // เพิ่ม status ลงใน post
      post.append(status);
    }
    // นำค่า text ไปแสดงเป็นข้อความใน status
    status.textContent = text;
  }

  // อัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
  function syncCounters(post, values) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์ / values = ชุดค่าที่รับเข้ามา

    // ถ้า typeof values.likeCount เท่ากับ “number” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof values.likeCount === 'number') {
      // เรียก String() โดยส่ง values.likeCount แล้วเก็บผลไว้ใน post.dataset.likes
      post.dataset.likes = String(values.likeCount);
      // ใส่ เรียก String() โดยส่ง values.likeCount เป็นข้อความที่แสดงใน post.querySelector('.like-count')
      post.querySelector('.like-count').textContent = String(values.likeCount);
    }
    // ถ้า typeof values.commentCount เท่ากับ “number” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof values.commentCount === 'number') {
      // เรียก String() โดยส่ง values.commentCount แล้วเก็บผลไว้ใน post.dataset.comments
      post.dataset.comments = String(values.commentCount);
      // ใส่ เรียก String() โดยส่ง values.commentCount เป็นข้อความที่แสดงใน post.querySelector('.comment-count')
      post.querySelector('.comment-count').textContent = String(values.commentCount);
    }
    // หาตัวแรกใน window.UniGoPublicPosts ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน model
    const model = window.UniGoPublicPosts.find((item) => item.id === post.dataset.id);
    // ถ้า model เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (model) {
      // ถ้า typeof values.likeCount เท่ากับ “number” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof values.likeCount === 'number') model.likes = values.likeCount;
      // ถ้า typeof values.commentCount เท่ากับ “number” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof values.commentCount === 'number') model.comments = values.commentCount;
      // ถ้า typeof values.isLikedByMe เท่ากับ “boolean” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof values.isLikedByMe === 'boolean') model.isLikedByMe = values.isLikedByMe;
      // ถ้า typeof values.isCommentedByMe เท่ากับ “boolean” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof values.isCommentedByMe === 'boolean') model.isCommentedByMe = values.isCommentedByMe;
    }
  }

  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => {
    // เรียก event.target.closest() โดยส่ง “.tag, #trending-tags button” แล้วเก็บผลไว้ใน tag
    const tag = event.target.closest('.tag, #trending-tags button');
    // ถ้า tag เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!tag) return;
    // เก็บ ค่า tag.dataset.hashtag ถ้าเป็นค่าว่างหรือ false จึงใช้ ตัดช่องว่างหน้าและหลังข้อความใน tag.textContent.replace(/^#/, '') ไว้ใน value
    const value = tag.dataset.hashtag || tag.textContent.replace(/^#/, '').trim();
    // ถ้า value เป็นค่าว่างหรือ false หรือ window.UniGoSetFeedFilter เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!value || !window.UniGoSetFeedFilter) return;
    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
    const url = new URL(location.href);
    // เรียก url.searchParams.set() โดยส่ง “tag”, value
    url.searchParams.set('tag', value);
    // เรียก url.searchParams.delete() โดยส่ง “q”
    url.searchParams.delete('q');
    // เรียก history.replaceState() โดยส่ง null, “”, url
    history.replaceState(null, '', url);
    // เรียก window.UniGoSetFeedFilter() โดยส่ง { hashtag: value, q: '' }
    window.UniGoSetFeedFilter({ hashtag: value, q: '' });
  });

  // สร้างความคิดเห็นพร้อมข้อมูลผู้เขียน
  function renderComment(comment, post) {
    // ค่าที่รับมา: comment / post = ข้อมูลโพสต์

    // เรียก window.UniGoPublicProfiles.createComment() โดยส่ง { userId: comment.author.id, username: comment.author.username, displayName: comment.author.dis, comment.content, comment.createdAt แล้วเก็บผลไว้ใน row
    const row = window.UniGoPublicProfiles.createComment({
      userId: comment.author.id,
      username: comment.author.username,
      displayName: comment.author.displayName,
      avatarUrl: comment.author.avatarUrl || '',
      educationType: comment.author.educationType || ''
    }, comment.content, comment.createdAt);
    // เก็บ ค่า comment.id ไว้ใน row.dataset.commentId
    row.dataset.commentId = comment.id;
    // เรียก window.UniGoProfileStore.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    // เก็บ verifiedProfile?.userId ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน currentId
    const currentId = verifiedProfile?.userId || '';
    // เก็บ ผลตรวจเงื่อนไข currentId เป็นจริงหรือมีค่า และ currentId เท่ากับ comment.author.id ไว้ใน ownComment
    const ownComment = currentId && currentId === comment.author.id;
    // ถ้า currentId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (currentId) {
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน controls
      const controls = document.createElement('div');
      // กำหนดคลาสให้ controls เพื่อใช้จัดหน้าตาด้วย CSS
      controls.className = 'comment-more';
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน toggle
      const toggle = document.createElement('button');
      // เปลี่ยนชนิดของ toggle เป็น “button”
      toggle.type = 'button';
      // กำหนดคลาสให้ toggle เพื่อใช้จัดหน้าตาด้วย CSS
      toggle.className = 'comment-more-button';
      // กำหนดคุณสมบัติ “aria-label” ของ toggle เป็น uiText('ตัวเลือกความคิดเห็น')
      toggle.setAttribute('aria-label', uiText('ตัวเลือกความคิดเห็น'));
      // กำหนดคุณสมบัติ “aria-expanded” ของ toggle เป็น “false”
      toggle.setAttribute('aria-expanded', 'false');
      // ใส่ “•••” เป็นข้อความที่แสดงใน toggle
      toggle.textContent = '•••';
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน menu
      const menu = document.createElement('div');
      // กำหนดคลาสให้ menu เพื่อใช้จัดหน้าตาด้วย CSS
      menu.className = 'comment-more-menu';
      // ตั้ง menu.hidden เป็น true เพื่อซ่อนส่วนนี้
      menu.hidden = true;
      // ทำคำสั่งด้านในทีละรายการของ ownComment ? [['edit', 'แก้ไข'], ['delete', 'ลบ']] : [['report', 'รายงาน']]
      (ownComment ? [['edit', 'แก้ไข'], ['delete', 'ลบ']] : [['report', 'รายงาน']]).forEach(([action, label]) => {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
        const button = document.createElement('button');
        // เปลี่ยนชนิดของ button เป็น “button”
        button.type = 'button';
        // เก็บค่าจาก action ไว้ใน button.dataset.commentAction
        button.dataset.commentAction = action;
        // ใส่ เรียก uiText() โดยส่ง label เป็นข้อความที่แสดงใน button
        button.textContent = uiText(label);
        // เพิ่ม button ลงใน menu
        menu.append(button);
      });
      // เพิ่ม toggle, menu ลงใน controls
      controls.append(toggle, menu);
      // เพิ่ม controls ลงใน row
      row.append(controls);
    }
    // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return row;
  }

  // โหลดความคิดเห็นของโพสต์ทีละชุด
  async function loadComments(post, cursor, limit = 3) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์ / cursor = จุดเริ่มต้นของรายการหน้าถัดไป / limit = จำนวนรายการต่อหน้า

    // หาส่วนของหน้าเว็บที่ตรงกับ “.comments” จาก post แล้วเก็บไว้ใน panel
    const panel = post.querySelector('.comments');
    // หาส่วนของหน้าเว็บที่ตรงกับ “.comment-list” จาก panel แล้วเก็บไว้ใน list
    const list = panel.querySelector('.comment-list');
    // เก็บ ค่าที่เลือกตามเงื่อนไข cursor เป็นจริงหรือมีค่า ไว้ใน requestVersion
    const requestVersion = cursor ? panel.dataset.requestVersion : String(Number(panel.dataset.requestVersion || 0) + 1);
    // ถ้า cursor เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!cursor) panel.dataset.requestVersion = requestVersion;
    // รอเรียก window.UniGoSocialApi.listComments() โดยส่ง post.dataset.id, { limit, cursor } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
    const result = await window.UniGoSocialApi.listComments(post.dataset.id, { limit, cursor });
    // ถ้า post.isConnected เป็นค่าว่างหรือ false หรือ panel.dataset.requestVersion ไม่เท่ากับ requestVersion ให้จบฟังก์ชันตรงนี้
    if (!post.isConnected || panel.dataset.requestVersion !== requestVersion) return;
    // ถ้า cursor เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!cursor) list.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ result.comments
    result.comments.forEach((item) => list.append(renderComment(item, post)));
    // เก็บ “true” ไว้ใน panel.dataset.loaded
    panel.dataset.loaded = 'true';
    // เก็บ ค่า result.nextCursor ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน panel.dataset.cursor
    panel.dataset.cursor = result.nextCursor || '';
    // เรียก String() โดยส่ง Boolean(result.hasMore) แล้วเก็บผลไว้ใน panel.dataset.hasMore
    panel.dataset.hasMore = String(Boolean(result.hasMore));
    // หาส่วนของหน้าเว็บที่ตรงกับ “[data-comment-more]” จาก panel แล้วเก็บไว้ใน more
    let more = panel.querySelector('[data-comment-more]');
    // ถ้า result.hasMore เป็นจริงหรือมีค่า และ result.nextCursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (result.hasMore && result.nextCursor) {
      // ถ้า more เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!more) {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน more
        more = document.createElement('button');
        // เปลี่ยนชนิดของ more เป็น “button”
        more.type = 'button';
        // เก็บ “true” ไว้ใน more.dataset.commentMore
        more.dataset.commentMore = 'true';
        // กำหนดคลาสให้ more เพื่อใช้จัดหน้าตาด้วย CSS
        more.className = 'comment-load-more';
        // ใส่ เรียก uiText() โดยส่ง “ดูความคิดเห็นเพิ่มเติม” เป็นข้อความที่แสดงใน more
        more.textContent = uiText('ดูความคิดเห็นเพิ่มเติม');
        // เรียก list.after() โดยส่ง more
        list.after(more);
        // เมื่อกดที่ more ให้ทำคำสั่งในฟังก์ชันด้านใน
        more.addEventListener('click', async () => {
          // ตั้ง more.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
          more.disabled = true;
          // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
          try { await loadComments(post, panel.dataset.cursor, 20); }
          catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้')); }
          finally { more.disabled = false; }
        });
      }
      // ตั้ง more.hidden เป็น false เพื่อแสดงส่วนนี้
      more.hidden = false;
    } else if (more) more.hidden = true;
    // เรียก syncCounters() เพื่ออัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
    syncCounters(post, { commentCount: Number(post.dataset.comments) });
  }

  // แสดงความคิดเห็นแบบย่อบนการ์ดโพสต์
  window.UniGoShowCommentPreview = async (post) => {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // หาส่วนของหน้าเว็บที่ตรงกับ “.comments” จาก post แล้วเก็บไว้ใน panel
    const panel = post.querySelector('.comments');
    // กำหนดว่าจะแสดงหรือซ่อน panel ตาม Number(post.dataset.comments) === 0
    panel.hidden = Number(post.dataset.comments) === 0;
    // ตั้ง panel.querySelector('.comment-form').hidden เป็น true เพื่อซ่อนส่วนนี้
    panel.querySelector('.comment-form').hidden = true;
    // ถ้า panel.hidden เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (panel.hidden) return;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { await loadComments(post, null, 3); }
    catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
  };

  // แสดงความคิดเห็นทั้งหมดในส่วนดูโพสต์
  window.UniGoShowAllComments = async (post) => {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // หาส่วนของหน้าเว็บที่ตรงกับ “.comments” จาก post แล้วเก็บไว้ใน panel
    const panel = post.querySelector('.comments');
    // ตั้ง panel.hidden เป็น false เพื่อแสดงส่วนนี้
    panel.hidden = false;
    // ตั้ง panel.querySelector('.comment-form').hidden เป็น false เพื่อแสดงส่วนนี้
    panel.querySelector('.comment-form').hidden = false;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { await loadComments(post, null, 20); }
    catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
  };

  // เมื่อกดที่ feedPosts ให้ทำคำสั่งในฟังก์ชันด้านใน
  feedPosts.addEventListener('click', async (event) => {
    // เรียก event.target.closest() โดยส่ง “.post” แล้วเก็บผลไว้ใน post
    const post = event.target.closest('.post');
    // ถ้า post เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!post) return;
    // เรียก event.target.closest() โดยส่ง “.comment-more-button” แล้วเก็บผลไว้ใน commentMore
    const commentMore = event.target.closest('.comment-more-button');
    // ถ้า commentMore เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (commentMore) {
      // เก็บ ค่า commentMore.nextElementSibling ไว้ใน menu
      const menu = commentMore.nextElementSibling;
      // เก็บ สถานะซ่อนของ menu ไว้ใน open
      const open = menu.hidden;
      // ทำคำสั่งด้านในทีละรายการของ feedPosts.querySelectorAll('.comment-more-menu')
      feedPosts.querySelectorAll('.comment-more-menu').forEach((item) => { item.hidden = true; });
      // ทำคำสั่งด้านในทีละรายการของ feedPosts.querySelectorAll('.comment-more-button')
      feedPosts.querySelectorAll('.comment-more-button').forEach((item) => item.setAttribute('aria-expanded', 'false'));
      // ถ้า open มีค่าให้แสดง menu ถ้าค่าว่างหรือ false ให้ซ่อน
      menu.hidden = !open;
      // กำหนดคุณสมบัติ “aria-expanded” ของ commentMore เป็น String(open)
      commentMore.setAttribute('aria-expanded', String(open));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก event.target.closest() โดยส่ง “.like-button” แล้วเก็บผลไว้ใน likeButton
    const likeButton = event.target.closest('.like-button');
    // ถ้า likeButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (likeButton) {
      // ถ้า likeButton.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
      if (likeButton.disabled) return;
      // เก็บ likeButton.getAttribute('aria-pressed') !== 'true' ไว้ใน desired
      const desired = likeButton.getAttribute('aria-pressed') !== 'true';
      // ตั้ง likeButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      likeButton.disabled = true;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
      try {
        // รอเรียก window.UniGoSocialApi.setLike() โดยส่ง post.dataset.id, desired และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoSocialApi.setLike(post.dataset.id, desired);
        // กำหนดคุณสมบัติ “aria-pressed” ของ likeButton เป็น String(result.isLikedByMe)
        likeButton.setAttribute('aria-pressed', String(result.isLikedByMe));
        // กำหนดลิงก์ของ likeButton.querySelector('img') เป็น ค่าที่เลือกตามเงื่อนไข result.isLikedByMe เป็นจริงหรือมีค่า
        likeButton.querySelector('img').src = result.isLikedByMe ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
        // เรียก syncCounters() เพื่ออัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
        syncCounters(post, result);
        // เรียก message() เพื่อแสดงข้อความแจ้งผลไว้กับโพสต์
        message(post, '');
      } catch (error) {
        // เรียก message() เพื่อแสดงข้อความแจ้งผลไว้กับโพสต์
        message(post, error.message || uiText('บันทึกการถูกใจไม่ได้ กรุณาลองใหม่'));
      } finally { likeButton.disabled = false; }
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก event.target.closest() โดยส่ง “.comment-toggle” แล้วเก็บผลไว้ใน toggle
    const toggle = event.target.closest('.comment-toggle');
    // ถ้า toggle เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (toggle) {
      // หาส่วนของหน้าเว็บที่ตรงกับ “.comments” จาก post แล้วเก็บไว้ใน panel
      const panel = post.querySelector('.comments');
      // ตั้ง panel.hidden เป็น false เพื่อแสดงส่วนนี้
      panel.hidden = false;
      // ตั้ง panel.querySelector('.comment-form').hidden เป็น false เพื่อแสดงส่วนนี้
      panel.querySelector('.comment-form').hidden = false;
      // ถ้า panel.dataset.loaded ไม่เท่ากับ “true” ให้ทำคำสั่งในเงื่อนไขนี้
      if (panel.dataset.loaded !== 'true') {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { await loadComments(post, null, post.classList.contains('post-detail-card') ? 20 : 3); }
        catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
      }
      // ย้ายจุดกรอกหรือจุดกดไปที่ panel.querySelector('.comment-form input') เพื่อให้ใช้งานต่อได้ทันที
      panel.querySelector('.comment-form input').focus();
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก event.target.closest() โดยส่ง “[data-comment-action]” แล้วเก็บผลไว้ใน commentAction
    const commentAction = event.target.closest('[data-comment-action]');
    // ถ้า commentAction เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (commentAction) {
      // เรียก commentAction.closest() โดยส่ง “[data-comment-id]” แล้วเก็บผลไว้ใน row
      const row = commentAction.closest('[data-comment-id]');
      // เก็บ row?.dataset.commentId ไว้ใน id
      const id = row?.dataset.commentId;
      // ถ้า id เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!id) return;
      // เก็บ ค่า commentAction.dataset.commentAction ไว้ใน action
      const action = commentAction.dataset.commentAction;
      // ตั้ง row.querySelector('.comment-more-menu').hidden เป็น true เพื่อซ่อนส่วนนี้
      row.querySelector('.comment-more-menu').hidden = true;
      // กำหนดคุณสมบัติ “aria-expanded” ของ row.querySelector('.comment-more-button') เป็น “false”
      row.querySelector('.comment-more-button').setAttribute('aria-expanded', 'false');
      // ถ้า action เท่ากับ “report” ให้ทำคำสั่งในเงื่อนไขนี้
      if (action === 'report') {
        // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
        document.dispatchEvent(new CustomEvent('comment:report', { detail: { post, commentId: id, content: row.querySelector('.comment-body p')?.textContent || '' } }));
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // ตั้ง commentAction.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      commentAction.disabled = true;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
      try {
        // ถ้า action เท่ากับ “edit” ให้ทำคำสั่งในเงื่อนไขนี้
        if (action === 'edit') {
          // เรียก window.prompt() โดยส่ง uiText('แก้ไขความคิดเห็น'), row.querySelector('.comment-body p')?.textContent || '' แล้วเก็บผลไว้ใน content
          const content = window.prompt(uiText('แก้ไขความคิดเห็น'), row.querySelector('.comment-body p')?.textContent || '');
          // ถ้า content เท่ากับ null ให้จบฟังก์ชันตรงนี้
          if (content === null) return;
          // รอเรียก window.UniGoSocialApi.updateComment() โดยส่ง id, content และรอให้เสร็จ แล้วเก็บผลไว้ใน updated
          const updated = await window.UniGoSocialApi.updateComment(id, content);
          // ใส่ ค่า updated.content เป็นข้อความที่แสดงใน row.querySelector('.comment-body p')
          row.querySelector('.comment-body p').textContent = updated.content;
        } else if (action === 'delete' && window.confirm(uiText('ลบความคิดเห็นนี้หรือไม่?'))) {
          // เรียก window.UniGoSocialApi.removeComment() โดยส่ง id และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
          await window.UniGoSocialApi.removeComment(id);
          // นำ row ออกจากองค์ประกอบแม่หรือรายการเดิม
          row.remove();
          // เรียก syncCounters() เพื่ออัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
          syncCounters(post, { commentCount: Math.max(0, Number(post.dataset.comments) - 1) });
          // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
          try {
            // รอเรียก window.UniGoSocialApi.getPost() โดยส่ง post.dataset.id และรอให้เสร็จ แล้วเก็บผลไว้ใน updatedPost
            const updatedPost = await window.UniGoSocialApi.getPost(post.dataset.id);
            // เรียก String() โดยส่ง updatedPost.isCommentedByMe === true แล้วเก็บผลไว้ใน post.dataset.commentedByMe
            post.dataset.commentedByMe = String(updatedPost.isCommentedByMe === true);
            // กำหนดลิงก์ของ post.querySelector('.comment-toggle img') เป็น ค่าที่เลือกตามเงื่อนไข updatedPost.isCommentedByMe เป็นจริงหรือมีค่า
            post.querySelector('.comment-toggle img').src = updatedPost.isCommentedByMe ? 'assets/icons/comment-active.svg' : 'assets/icons/comment.svg';
            // เรียก syncCounters() เพื่ออัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
            syncCounters(post, { isCommentedByMe: updatedPost.isCommentedByMe });
          } catch { /* The comment was deleted; the next feed refresh will update the icon. */ }
          // ถ้า post.classList.contains('post-detail-card') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (!post.classList.contains('post-detail-card')) window.UniGoShowCommentPreview(post);
        }
      } catch (error) { message(post, error.message || uiText('บันทึกความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
      finally { commentAction.disabled = false; }
    }
  });

  // เมื่อส่งฟอร์มที่ feedPosts ให้ทำคำสั่งในฟังก์ชันด้านใน
  feedPosts.addEventListener('submit', async (event) => {
    // ถ้า event.target.matches('.comment-form') เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!event.target.matches('.comment-form')) return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เก็บ ค่า event.target ไว้ใน form
    const form = event.target;
    // หาส่วนของหน้าเว็บที่ตรงกับ “input” จาก form แล้วเก็บไว้ใน input
    const input = form.querySelector('input');
    // ตัดช่องว่างหน้าและหลังข้อความใน input.value แล้วเก็บไว้ใน content
    const content = input.value.trim();
    // เรียก form.closest() โดยส่ง “.post” แล้วเก็บผลไว้ใน post
    const post = form.closest('.post');
    // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก form แล้วเก็บไว้ใน submit
    const submit = form.querySelector('[type="submit"]');
    // ถ้า content เป็นค่าว่างหรือ false หรือ submit.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!content || submit.disabled) return;
    // ตั้ง submit.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    submit.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก window.UniGoSocialApi.createComment() โดยส่ง post.dataset.id, content และรอให้เสร็จ แล้วเก็บผลไว้ใน comment
      const comment = await window.UniGoSocialApi.createComment(post.dataset.id, content);
      // หาส่วนของหน้าเว็บที่ตรงกับ “.comment-list” จาก post แล้วเก็บไว้ใน list
      const list = post.querySelector('.comment-list');
      // เพิ่ม renderComment(comment, post) ลงใน list
      list.append(renderComment(comment, post));
      // เรียก syncCounters() เพื่ออัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
      syncCounters(post, { commentCount: Number(post.dataset.comments) + 1 });
      // กำหนดลิงก์ของ post.querySelector('.comment-toggle img') เป็น “assets/icons/comment-active.svg”
      post.querySelector('.comment-toggle img').src = 'assets/icons/comment-active.svg';
      // เก็บ “true” ไว้ใน post.dataset.commentedByMe
      post.dataset.commentedByMe = 'true';
      // เรียก syncCounters() เพื่ออัปเดตตัวเลขถูกใจและความคิดเห็นของโพสต์
      syncCounters(post, { isCommentedByMe: true });
      // ล้างค่าที่กรอกในช่อง input
      input.value = '';
      // เรียก message() เพื่อแสดงข้อความแจ้งผลไว้กับโพสต์
      message(post, '');
      // ถ้า post.classList.contains('post-detail-card') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!post.classList.contains('post-detail-card')) window.UniGoShowCommentPreview(post);
    } catch (error) {
      // เรียก message() เพื่อแสดงข้อความแจ้งผลไว้กับโพสต์
      message(post, error.message || uiText('ส่งความคิดเห็นไม่ได้ กรุณาลองใหม่'));
    } finally { submit.disabled = false; }
  });
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => {
    // ถ้า event.target.closest('.comment-more') เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (event.target.closest('.comment-more')) return;
    // ทำคำสั่งด้านในทีละรายการของ feedPosts.querySelectorAll('.comment-more-menu')
    feedPosts.querySelectorAll('.comment-more-menu').forEach((menu) => { menu.hidden = true; });
    // ทำคำสั่งด้านในทีละรายการของ feedPosts.querySelectorAll('.comment-more-button')
    feedPosts.querySelectorAll('.comment-more-button').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  });
}());
