// Submit reports to the API; status remains server-owned and read-only for this UI.
(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);
  const posts = document.querySelector('#posts, .profile-column');
  const overlay = document.querySelector('#report-overlay');
  const form = document.querySelector('#report-form');
  const status = document.querySelector('#report-status');
  const reportsButton = document.querySelector('#my-reports-button');
  const reportsList = document.querySelector('#my-reports-list');
  let selectedPost = null;
  let selectedComment = null;
  let lastButton = null;
  let submitting = false;

  function closeMenus() {
    posts.querySelectorAll('.post-more-menu').forEach((menu) => { menu.hidden = true; });
    posts.querySelectorAll('.post-more-button').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  }
  function closeReport() {
    overlay.hidden = true;
    selectedPost = null;
    selectedComment = null;
    if (lastButton?.isConnected) lastButton.focus();
  }
  posts.addEventListener('click', (event) => {
    const more = event.target.closest('.post-more-button');
    if (more) {
      const menu = more.nextElementSibling;
      const willOpen = menu.hidden;
      closeMenus();
      menu.hidden = !willOpen;
      more.setAttribute('aria-expanded', String(willOpen));
      return;
    }
    const report = event.target.closest('.post-report-button');
    if (!report) return;
    selectedPost = report.closest('.post');
    selectedComment = null;
    document.querySelector('#report-title').textContent = uiText('รายงานปัญหาโพสต์');
    lastButton = selectedPost.querySelector('.post-more-button');
    closeMenus();
    form.reset();
    form.hidden = false;
    status.hidden = true;
    reportsList.hidden = true;
    reportsList.replaceChildren();
    overlay.hidden = false;
    form.querySelector('input[name="reason"]').focus();
  });
  document.addEventListener('comment:report', (event) => {
    selectedPost = event.detail.post;
    selectedComment = event.detail;
    document.querySelector('#report-title').textContent = uiText('รายงานความคิดเห็น');
    lastButton = selectedPost.querySelector(`[data-comment-id="${selectedComment.commentId}"] .comment-more-button`);
    form.reset();
    form.hidden = false;
    status.hidden = true;
    reportsList.hidden = true;
    reportsList.replaceChildren();
    overlay.hidden = false;
    form.querySelector('input[name="reason"]').focus();
  });
  document.addEventListener('click', (event) => { if (!event.target.closest('.post-more')) closeMenus(); });
  document.querySelector('#close-report').addEventListener('click', closeReport);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeReport(); });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!overlay.hidden) closeReport(); else closeMenus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedPost || submitting) return;
    const values = new FormData(form);
    const reason = String(values.get('reason') || '');
    const description = String(values.get('detail') || '').trim();
    const reportDescription = selectedComment
      ? `ความคิดเห็น #${selectedComment.commentId}: ${selectedComment.content.slice(0, 350)}${description ? `\nรายละเอียด: ${description}` : ''}`.slice(0, 1000)
      : description;
    const button = form.querySelector('[type="submit"]');
    submitting = true;
    button.disabled = true;
    status.hidden = true;
    try {
      await window.UniGoSocialApi.reportPost(selectedPost.dataset.id, reason, reportDescription);
      form.hidden = true;
      status.textContent = uiText('ส่งรายงานแล้ว สถานะปัจจุบันคือ “รอตรวจสอบ”');
      status.hidden = false;
      document.dispatchEvent(new Event('social:report-created'));
    } catch (error) {
      status.textContent = error.status === 409
        ? uiText('คุณรายงานโพสต์นี้ไว้แล้ว')
        : (error.message || uiText('ส่งรายงานไม่ได้ กรุณาลองใหม่'));
      status.hidden = false;
    } finally {
      submitting = false;
      button.disabled = false;
    }
  });

  reportsButton.addEventListener('click', async () => {
    if (reportsButton.disabled) return;
    reportsButton.disabled = true;
    reportsList.hidden = false;
    reportsList.textContent = uiText('กำลังโหลดรายงาน…');
    try {
      const result = await window.UniGoSocialApi.listMyReports({ limit: 20 });
      reportsList.replaceChildren();
      if (!result.reports.length) {
        reportsList.textContent = uiText('ยังไม่มีรายงาน');
        return;
      }
      result.reports.forEach((report) => {
        const row = document.createElement('article');
        row.className = 'my-report-row';
        const title = document.createElement('strong');
        title.textContent = uiText('โพสต์') + ' #' + report.postId;
        const detail = document.createElement('p');
        detail.textContent = report.description || report.reason;
        const state = document.createElement('small');
        state.textContent = report.status;
        row.append(title, detail, state);
        reportsList.append(row);
      });
    } catch (error) {
      reportsList.textContent = error.message || uiText('โหลดรายงานไม่ได้ กรุณาลองใหม่');
    } finally { reportsButton.disabled = false; }
  });
}());
