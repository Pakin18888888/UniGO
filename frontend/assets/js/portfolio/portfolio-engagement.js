var uiText = window.UniGoPreferences?.t || (text => text);
// Portfolio Like/Comment endpoints do not exist; only native sharing/copying is available.
(function () {
  const like = document.querySelector('#portfolio-like');
  const comment = document.querySelector('#portfolio-comment');
  const share = document.querySelector('#portfolio-share');
  const list = document.querySelector('#portfolio-comment-list');
  const form = document.querySelector('#portfolio-comment-form');
  const status = document.querySelector('#portfolio-social-status');
  let current = null;

  function renderAuthor(portfolio) {
    const root = document.querySelector('#portfolio-viewer-author');
    root.replaceChildren();
    const author = portfolio.author || {};
    const row = document.createElement('div');
    row.className = 'comment-item';
    const avatar = document.createElement('span');
    avatar.className = 'avatar avatar-user comment-avatar';
    if (window.UniGoPublicProfiles) window.UniGoPublicProfiles.renderAvatar(avatar, { ...author, userId: author.id || author.userId });
    const name = document.createElement('strong');
    name.textContent = author.displayName || author.username || uiText('ผู้ใช้ UniGO');
    row.append(avatar, name);
    root.append(row);
  }

  function open(portfolio) {
    current = portfolio;
    renderAuthor(portfolio);
    list.replaceChildren();
    form.hidden = true;
    like.disabled = true;
    comment.disabled = true;
    like.title = uiText('Portfolio Like API ยังไม่รองรับ');
    comment.title = uiText('Portfolio Comment API ยังไม่รองรับ');
    share.querySelector('span').hidden = true;
    status.textContent = uiText('ระบบยังไม่มี API สำหรับยอดถูกใจและความคิดเห็นพอร์ต');
  }

  share.addEventListener('click', async () => {
    if (!current) return;
    const text = current.title || uiText('พอร์ตโฟลิโอ');
    try {
      if (navigator.share) await navigator.share({ text, url: location.href });
      else {
        await navigator.clipboard.writeText(`${text}\n${location.href}`);
        status.textContent = uiText('คัดลอกข้อความและลิงก์หน้าพอร์ตแล้ว');
      }
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = uiText('แชร์ไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  });
  window.UniGoPortfolio.engagement = Object.freeze({ open });
}());
