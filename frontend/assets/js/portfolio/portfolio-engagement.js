// ถูกใจ คอมเมนต์ และแชร์พอร์ต โดยเก็บสถานะระหว่างที่เปิดหน้าเว็บนี้
(function () {
  const states = new Map();
  const like = document.querySelector('#portfolio-like');
  const comment = document.querySelector('#portfolio-comment');
  const share = document.querySelector('#portfolio-share');
  const list = document.querySelector('#portfolio-comment-list');
  const form = document.querySelector('#portfolio-comment-form');
  const status = document.querySelector('#portfolio-social-status');
  let current = null;
  let state = null;

  // สร้างแถวโปรไฟล์เดียวกันสำหรับเจ้าของพอร์ตและผู้คอมเมนต์
  function profile(author, createdAt) {
    const row = document.createElement('div');
    row.className = 'comment-item';
    const avatar = document.createElement('span');
    avatar.className = 'avatar avatar-user comment-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    if (window.UniGoPublicProfiles) {
      window.UniGoPublicProfiles.renderAvatar(avatar, { ...author, userId: author.id || author.userId });
    } else if (author.avatarUrl) {
      const image = document.createElement('img');
      image.src = author.avatarUrl;
      image.alt = '';
      avatar.append(image);
    }
    const body = document.createElement('div');
    body.className = 'comment-body';
    const heading = document.createElement('div');
    heading.className = 'comment-heading';
    const name = document.createElement('strong');
    name.textContent = author.displayName || 'คุณ';
    heading.append(name);
    if (author.username) {
      const username = document.createElement('strong');
      username.textContent = `@${author.username}`;
      heading.append(username);
    }
    if (author.role) {
      const role = document.createElement('span');
      role.className = 'portfolio-author-role';
      role.dataset.role = author.role;
      role.textContent = `· ${author.role}`;
      heading.append(role);
    }
    const time = document.createElement('time');
    const date = new Date(createdAt);
    if (!Number.isNaN(date.getTime())) {
      time.dateTime = date.toISOString();
      time.textContent = Date.now() - date.getTime() < 60000 ? 'เมื่อสักครู่' : date.toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
      heading.append(time);
    }
    body.append(heading);
    row.append(avatar, body);
    return row;
  }

  function render() {
    const liked = window.UniGoPortfolio.likes.has(current.id);
    like.setAttribute('aria-pressed', String(liked));
    like.querySelector('img').src = `assets/icons/heart${liked ? '-active' : ''}.svg`;
    like.querySelector('span').textContent = window.UniGoPortfolio.likes.count(current);
    comment.querySelector('span').textContent = state.comments.length;
    share.querySelector('span').textContent = state.shares;
    list.replaceChildren();
    state.comments.forEach((item) => {
      const row = profile(item.author, item.createdAt);
      const message = document.createElement('p');
      message.textContent = item.text;
      row.querySelector('.comment-body').append(message);
      list.append(row);
    });
  }

  function open(portfolio) {
    current = portfolio;
    if (!states.has(portfolio.id)) states.set(portfolio.id, { comments: [], shares: 0 });
    state = states.get(portfolio.id);
    document.querySelector('#portfolio-viewer-author').replaceChildren(profile(window.UniGoPortfolio.getAuthor(portfolio), portfolio.createdAt));
    form.reset();
    status.textContent = '';
    render();
  }
  like.addEventListener('click', () => {
    try { window.UniGoPortfolio.likes.toggle(current.id); }
    catch { status.textContent = 'บันทึกถูกใจไม่ได้ กรุณาลองใหม่'; }
  });
  document.addEventListener('portfolio:like-changed', () => { if (current) render(); });
  comment.addEventListener('click', () => form.querySelector('input').focus());
  // เพิ่มความคิดเห็นพร้อมชื่อ รูปโปรไฟล์ และเวลาที่ส่ง
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = form.querySelector('input');
    if (!input.value.trim()) return;
    state.comments.push({ text: input.value.trim(), author: { ...window.UniGoPortfolio.currentUser }, createdAt: new Date().toISOString() });
    input.value = '';
    render();
  });
  // แชร์ข้อความกับลิงก์หน้าพอร์ต หรือคัดลอกเมื่อเครื่องไม่มีเมนูแชร์
  share.addEventListener('click', async () => {
    const activeState = state;
    const text = current.caption || 'พอร์ตโฟลิโอ';
    try {
      if (navigator.share) await navigator.share({ text, url: location.href });
      else {
        await navigator.clipboard.writeText(`${text}\n${location.href}`);
        if (state === activeState) status.textContent = 'คัดลอกข้อความและลิงก์หน้าพอร์ตแล้ว';
      }
      activeState.shares++;
      if (state === activeState) render();
    } catch (error) {
      if (error.name !== 'AbortError' && state === activeState) status.textContent = 'แชร์ไม่สำเร็จ กรุณาลองอีกครั้ง';
    }
  });
  window.UniGoPortfolio.engagement = { open };
}());
