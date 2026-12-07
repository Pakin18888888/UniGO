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
    const menu = document.querySelector('#portfolio-viewer .portfolio-manage');
    root.replaceChildren();
    const id = String(portfolio.authorId || portfolio.author?.id || portfolio.author?.userId || '');
    const author = window.UniGoPublicProfiles?.getById(id) || portfolio.author || {};
    const row = document.createElement('div');
    row.className = 'post-header';
    const avatar = document.createElement('span');
    avatar.className = 'avatar avatar-user';
    window.UniGoPublicProfiles?.renderAvatar(avatar, { ...author, userId: id });
    const identity = document.createElement('div'); identity.className = 'portfolio-author-identity';
    const name = document.createElement('div'); name.className = 'post-author';
    const nickname = document.createElement('span');
    nickname.className = 'portfolio-author-name';
    nickname.textContent = author.nickname || author.displayName || author.username || uiText('ผู้ใช้ UniGO');
    name.append(nickname);
    if (author.role) {
      const role = document.createElement('span'); role.className = 'post-role';
      role.dataset.role = author.role; role.textContent = author.role;
      name.append(' - ', role);
    }
    identity.append(name);
    if (author.username) {
      const username = document.createElement('div'); username.className = 'portfolio-author-username';
      username.textContent = '@' + author.username; identity.append(username);
    }
    row.append(avatar, identity);
    if (portfolio.createdAt) {
      const time = document.createElement('time'); time.className = 'portfolio-author-time';
      const date = new Date(portfolio.createdAt);
      if (!Number.isNaN(date.getTime())) {
        time.dateTime = date.toISOString();
        time.title = date.toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'medium' });
        const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
        if (minutes < 1) time.textContent = uiText('เมื่อสักครู่');
        else {
          const units = [[525600, 'ปี'], [43200, 'เดือน'], [1440, 'วัน'], [60, 'ชั่วโมง'], [1, 'นาที']];
          const [size, label] = units.find(([size]) => minutes >= size);
          time.textContent = uiFormat`เมื่อ ${Math.floor(minutes / size)} ${label}ที่แล้ว`;
        }
        row.append(time);
      }
    }
    root.append(row);
    if (menu) root.append(menu);
  }

  function open(portfolio) {
    current = portfolio;
    renderAuthor(portfolio);
    list.replaceChildren();
    form.hidden = false;
    form.querySelectorAll('input, button').forEach(control => { control.disabled = true; });
    like.disabled = true;
    comment.disabled = true;
    like.querySelector('span').textContent = '0';
    comment.querySelector('span').textContent = '0';
    like.title = uiText('Portfolio Like API ยังไม่รองรับ');
    comment.title = uiText('Portfolio Comment API ยังไม่รองรับ');
    share.querySelector('span').hidden = true;
    status.textContent = uiText('การถูกใจและความคิดเห็นยังไม่พร้อมใช้งาน');
    const oldSave = share.parentElement.querySelector('.save-button');
    oldSave?.remove();
    share.parentElement.append(window.createSavedButton({ type: 'portfolio', id: portfolio.id, title: portfolio.title || portfolio.caption || 'พอร์ตโฟลิโอ', iconOnly: true }));
    const id = String(portfolio.authorId || portfolio.author?.id || '');
    if (id && window.UniGoAuth?.getPublicProfile) {
      window.UniGoAuth.getPublicProfile(id).then(() => { if (current === portfolio) renderAuthor(portfolio); }).catch(() => {});
    }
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
