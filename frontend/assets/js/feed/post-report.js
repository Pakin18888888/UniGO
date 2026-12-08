// ส่งรายงานโพสต์และเปิดดูรายงานที่เราเคยส่ง
// Submit reports to the API; status remains server-owned and read-only for this UI.
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // หาส่วนของหน้าเว็บที่ตรงกับ “#posts, .profile-column” จาก document แล้วเก็บไว้ใน posts
  const posts = document.querySelector('#posts, .profile-column');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#report-overlay” จาก document แล้วเก็บไว้ใน overlay
  const overlay = document.querySelector('#report-overlay');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#report-form” จาก document แล้วเก็บไว้ใน form
  const form = document.querySelector('#report-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#report-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#report-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#my-reports-button” จาก document แล้วเก็บไว้ใน reportsButton
  const reportsButton = document.querySelector('#my-reports-button');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#my-reports-list” จาก document แล้วเก็บไว้ใน reportsList
  const reportsList = document.querySelector('#my-reports-list');
  // ถ้า !posts หรือ !overlay หรือ form เป็นค่าว่างหรือ false หรือ status เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!posts || !overlay || !form || !status) return;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#close-report” จาก document แล้วเก็บไว้ใน closeButton
  const closeButton = document.querySelector('#close-report');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#report-title” จาก document แล้วเก็บไว้ใน reportTitle
  const reportTitle = document.querySelector('#report-title');
  // เก็บ null ไว้ใน selectedPost
  let selectedPost = null;
  // เก็บ null ไว้ใน selectedComment
  let selectedComment = null;
  // เก็บ null ไว้ใน lastButton
  let lastButton = null;
  // เก็บ false ไว้ใน submitting
  let submitting = false;

  // ปิดเมนูตัวเลือกโพสต์ที่เปิดค้างอยู่
  function closeMenus() {
    // ทำคำสั่งด้านในทีละรายการของ posts.querySelectorAll('.post-more-menu')
    posts.querySelectorAll('.post-more-menu').forEach((menu) => { menu.hidden = true; });
    // ทำคำสั่งด้านในทีละรายการของ posts.querySelectorAll('.post-more-button')
    posts.querySelectorAll('.post-more-button').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  }
  // ปิดหน้าต่างรายงานและล้างรายการที่เลือก
  function closeReport() {
    // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
    overlay.hidden = true;
    // เก็บ null ไว้ใน selectedPost
    selectedPost = null;
    // เก็บ null ไว้ใน selectedComment
    selectedComment = null;
    // ถ้า lastButton?.isConnected เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (lastButton?.isConnected) lastButton.focus();
  }
  // เมื่อกดที่ posts ให้ทำคำสั่งในฟังก์ชันด้านใน
  posts.addEventListener('click', (event) => {
    // เรียก event.target.closest() โดยส่ง “.post-more-button” แล้วเก็บผลไว้ใน more
    const more = event.target.closest('.post-more-button');
    // ถ้า more เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (more) {
      // เก็บ ค่า more.nextElementSibling ไว้ใน menu
      const menu = more.nextElementSibling;
      // ถ้า menu เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!menu) return;
      // เก็บ สถานะซ่อนของ menu ไว้ใน willOpen
      const willOpen = menu.hidden;
      // เรียก closeMenus() เพื่อปิดเมนูตัวเลือกโพสต์ที่เปิดค้างอยู่
      closeMenus();
      // ถ้า willOpen มีค่าให้แสดง menu ถ้าค่าว่างหรือ false ให้ซ่อน
      menu.hidden = !willOpen;
      // กำหนดคุณสมบัติ “aria-expanded” ของ more เป็น String(willOpen)
      more.setAttribute('aria-expanded', String(willOpen));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก event.target.closest() โดยส่ง “.post-report-button” แล้วเก็บผลไว้ใน report
    const report = event.target.closest('.post-report-button');
    // ถ้า report เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!report) return;
    // เรียก report.closest() โดยส่ง “.post” แล้วเก็บผลไว้ใน selectedPost
    selectedPost = report.closest('.post');
    // ถ้า selectedPost เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!selectedPost) return;
    // เก็บ null ไว้ใน selectedComment
    selectedComment = null;
    // ถ้า reportTitle เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reportTitle) reportTitle.textContent = uiText('รายงานปัญหาโพสต์');
    // หาส่วนของหน้าเว็บที่ตรงกับ “.post-more-button” จาก selectedPost แล้วเก็บไว้ใน lastButton
    lastButton = selectedPost.querySelector('.post-more-button');
    // เรียก closeMenus() เพื่อปิดเมนูตัวเลือกโพสต์ที่เปิดค้างอยู่
    closeMenus();
    // เรียก form.reset()
    form.reset();
    // ตั้ง form.hidden เป็น false เพื่อแสดงส่วนนี้
    form.hidden = false;
    // ตั้ง overlay.querySelector('[form="report-form"]').hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.querySelector('[form="report-form"]').hidden = false;
    // ตั้ง status.hidden เป็น true เพื่อซ่อนส่วนนี้
    status.hidden = true;
    // ถ้า reportsList เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reportsList) {
      // ตั้ง reportsList.hidden เป็น true เพื่อซ่อนส่วนนี้
      reportsList.hidden = true;
      // ล้างเนื้อหาที่อยู่ภายใน reportsList
      reportsList.replaceChildren();
    }
    // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.hidden = false;
    form.querySelector('input[name="reason"]')?.focus();
  });
  // เมื่อเกิดเหตุการณ์ comment:reportที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('comment:report', (event) => {
    // เก็บ event.detail?.post ถ้าเป็นค่าว่างหรือ false จึงใช้ null ไว้ใน selectedPost
    selectedPost = event.detail?.post || null;
    // ถ้า selectedPost เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!selectedPost) return;
    // เก็บ ค่า event.detail ไว้ใน selectedComment
    selectedComment = event.detail;
    // ถ้า reportTitle เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reportTitle) reportTitle.textContent = uiText('รายงานความคิดเห็น');
    // หาส่วนของหน้าเว็บที่ตรงกับ `[data-comment-id="${selectedComment.commentId}"] .comment-more-button` จาก selectedPost แล้วเก็บไว้ใน lastButton
    lastButton = selectedPost.querySelector(`[data-comment-id="${selectedComment.commentId}"] .comment-more-button`);
    // เรียก form.reset()
    form.reset();
    // ตั้ง form.hidden เป็น false เพื่อแสดงส่วนนี้
    form.hidden = false;
    // ตั้ง overlay.querySelector('[form="report-form"]').hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.querySelector('[form="report-form"]').hidden = false;
    // ตั้ง status.hidden เป็น true เพื่อซ่อนส่วนนี้
    status.hidden = true;
    // ถ้า reportsList เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reportsList) {
      // ตั้ง reportsList.hidden เป็น true เพื่อซ่อนส่วนนี้
      reportsList.hidden = true;
      // ล้างเนื้อหาที่อยู่ภายใน reportsList
      reportsList.replaceChildren();
    }
    // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.hidden = false;
    form.querySelector('input[name="reason"]')?.focus();
  });
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => { if (!event.target.closest('.post-more')) closeMenus(); });
  // ถ้า closeButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (closeButton) closeButton.addEventListener('click', closeReport);
  // เมื่อกดที่ overlay ให้ทำคำสั่งในฟังก์ชันด้านใน
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeReport(); });
  // เมื่อกดแป้นพิมพ์ที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('keydown', (event) => {
    // ถ้า event.key ไม่เท่ากับ “Escape” ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'Escape') return;
    // ถ้า overlay.hidden เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!overlay.hidden) closeReport(); else closeMenus();
  });

  // เมื่อส่งฟอร์มที่ form ให้ทำคำสั่งในฟังก์ชันด้านใน
  form.addEventListener('submit', async (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ถ้า selectedPost เป็นค่าว่างหรือ false หรือ submitting เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!selectedPost || submitting) return;
    // เก็บ รวบรวมค่าจากฟอร์มเพื่อเตรียมส่ง ไว้ใน values
    const values = new FormData(form);
    // เรียก String() โดยส่ง values.get('reason') || '' แล้วเก็บผลไว้ใน reason
    const reason = String(values.get('reason') || '');
    // ตัดช่องว่างหน้าและหลังข้อความใน String(values.get('detail') || '') แล้วเก็บไว้ใน description
    const description = String(values.get('detail') || '').trim();
    // เก็บ ค่าที่เลือกตามเงื่อนไข selectedComment เป็นจริงหรือมีค่า ไว้ใน reportDescription
    const reportDescription = selectedComment
      ? `ความคิดเห็น #${selectedComment.commentId}: ${selectedComment.content.slice(0, 350)}${description ? `\nรายละเอียด: ${description}` : ''}`.slice(0, 1000)
      : description;
    // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก overlay แล้วเก็บไว้ใน button
    const button = overlay.querySelector('[type="submit"]');
    // เก็บ true ไว้ใน submitting
    submitting = true;
    // ถ้า button เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (button) button.disabled = true;
    // ตั้ง status.hidden เป็น true เพื่อซ่อนส่วนนี้
    status.hidden = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoSocialApi.reportPost() โดยส่ง selectedPost.dataset.id, reason, reportDescription และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoSocialApi.reportPost(selectedPost.dataset.id, reason, reportDescription);
      // ตั้ง form.hidden เป็น true เพื่อซ่อนส่วนนี้
      form.hidden = true;
      // ถ้า button เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (button) button.hidden = true;
      // ใส่ เรียก uiText() โดยส่ง “ส่งรายงานแล้ว สถานะปัจจุบันคือ “รอตรวจสอบ”” เป็นข้อความที่แสดงใน status
      status.textContent = uiText('ส่งรายงานแล้ว สถานะปัจจุบันคือ “รอตรวจสอบ”');
      // ตั้ง status.hidden เป็น false เพื่อแสดงส่วนนี้
      status.hidden = false;
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
      document.dispatchEvent(new Event('social:report-created'));
    } catch (error) {
      // ใส่ ค่าที่เลือกตามเงื่อนไข error.status เท่ากับ 409 เป็นข้อความที่แสดงใน status
      status.textContent = error.status === 409
        ? uiText('คุณรายงานโพสต์นี้ไว้แล้ว')
        : (error.message || uiText('ส่งรายงานไม่ได้ กรุณาลองใหม่'));
      // ตั้ง status.hidden เป็น false เพื่อแสดงส่วนนี้
      status.hidden = false;
    } finally {
      // เก็บ false ไว้ใน submitting
      submitting = false;
      // ถ้า button เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (button) button.disabled = false;
    }
  });

  // ถ้า reportsButton เป็นจริงหรือมีค่า และ reportsList เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (reportsButton && reportsList) {
    // เมื่อกดที่ reportsButton ให้ทำคำสั่งในฟังก์ชันด้านใน
    reportsButton.addEventListener('click', async () => {
      // ถ้า reportsButton.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
      if (reportsButton.disabled) return;
      // ตั้ง reportsButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      reportsButton.disabled = true;
      // ตั้ง reportsList.hidden เป็น false เพื่อแสดงส่วนนี้
      reportsList.hidden = false;
      // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดรายงาน…” เป็นข้อความที่แสดงใน reportsList
      reportsList.textContent = uiText('กำลังโหลดรายงาน…');
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
      try {
        // รอเรียก window.UniGoSocialApi.listMyReports() โดยส่ง { limit: 20 } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoSocialApi.listMyReports({ limit: 20 });
        // ล้างเนื้อหาที่อยู่ภายใน reportsList
        reportsList.replaceChildren();
        // ถ้า result.reports.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!result.reports.length) {
          // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีรายงาน” เป็นข้อความที่แสดงใน reportsList
          reportsList.textContent = uiText('ยังไม่มีรายงาน');
          // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
          return;
        }
        // ทำคำสั่งด้านในทีละรายการของ result.reports
        result.reports.forEach((report) => {
          // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
          const row = document.createElement('article');
          // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
          row.className = 'my-report-row';
          // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
          const title = document.createElement('strong');
          // ใส่ uiText('โพสต์') + ' #' + report.postId เป็นข้อความที่แสดงใน title
          title.textContent = uiText('โพสต์') + ' #' + report.postId;
          // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน detail
          const detail = document.createElement('p');
          // ใส่ ค่า report.description ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า report.reason เป็นข้อความที่แสดงใน detail
          detail.textContent = report.description || report.reason;
          // สร้างแท็ก “small” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน state
          const state = document.createElement('small');
          // ใส่ ค่า report.status เป็นข้อความที่แสดงใน state
          state.textContent = report.status;
          // เพิ่ม title, detail, state ลงใน row
          row.append(title, detail, state);
          // เพิ่ม row ลงใน reportsList
          reportsList.append(row);
        });
      } catch (error) {
        // ใส่ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “โหลดรายงานไม่ได้ กรุณาลองใหม่” เป็นข้อความที่แสดงใน reportsList
        reportsList.textContent = error.message || uiText('โหลดรายงานไม่ได้ กรุณาลองใหม่');
      } finally { reportsButton.disabled = false; }
    });
  }
}());
