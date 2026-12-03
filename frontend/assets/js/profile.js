// แสดงข้อมูลโปรไฟล์จาก committed state และข้อมูลตัวอย่างที่แยกจากโพสต์จริง
(function () {
  const store = window.UniGoProfileStore;
  const tabButtons = [...document.querySelectorAll('[data-profile-tab]')];
  const tabPanels = [...document.querySelectorAll('.profile-panel[role="tabpanel"]')];
  const postList = document.querySelector('#profile-post-list');
  const portfolioList = document.querySelector('#profile-portfolio-list');
  const mediaList = document.querySelector('#profile-media-list');
  const portfolioEmpty = document.querySelector('#profile-portfolios-empty');
  const portfolioError = document.querySelector('#profile-portfolios-error');
  const portfolioOptions = window.UniGoPortfolio.options;
  const mediaDialog = document.querySelector('#profile-media-viewer');
  const mediaViewerImage = document.querySelector('#profile-media-viewer-image');
  const mediaViewerSource = document.querySelector('#profile-media-source');
  let currentPosts = store.getDemoPosts();
  let portfolios = [];
  let postImageUrls = [];
  let mediaImageUrls = [];
  let portfolioCoverUrls = [];
  const postInteractions = new Map();
  let mediaOpener = null;
  let selectedMediaSourcePost = '';

  const sampleReplyMedia = {
    id: 'demo-reply-media-001',
    src: 'assets/images/profile-reply-sample.svg',
    alt: 'ตัวอย่างสื่อจากการตอบกลับเกี่ยวกับการเตรียมพอร์ต',
    label: 'รูปภาพจากการตอบกลับตัวอย่าง',
    sourcePostId: 'demo-nina-post-001',
    isDemo: true,
  };

  // คืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
  function revokeUrls(urls) {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.length = 0;
  }

  // คืนสถานะ like และความคิดเห็นจาก model ในหน่วยความจำแทนการอ่านจากการ์ด
  function getPostInteraction(post) {
    if (!postInteractions.has(post.id)) {
      postInteractions.set(post.id, { likes: Number(post.likes) || 0, liked: false, comments: Number(post.comments) || 0, replies: [] });
    }
    return postInteractions.get(post.id);
  }

  // อัปเดตชื่อ โปรไฟล์ และค่าที่อนุญาตให้แสดงตาม preferences
  function updateProfileHeader(state = store.getState()) {
    const profile = state.profile;
    document.querySelector('#profile-display-name').textContent = `${profile.firstName} ${profile.lastName}`.trim();
    document.querySelector('#profile-username').textContent = `@${profile.username}`;
    document.querySelector('#profile-role').textContent = profile.role;
    document.querySelector('#profile-bio').textContent = profile.bio;
    document.querySelector('#profile-following').textContent = String(profile.followingCount);
    document.querySelector('#profile-followers').textContent = String(profile.followerCount);
    document.querySelector('#profile-connections').hidden = !state.preferences.showConnections;
    const education = document.querySelector('#profile-education');
    education.textContent = profile.education || '';
    education.hidden = !state.preferences.showEducationOnProfile || !profile.education;
  }

  // สร้างการ์ดโพสต์โดยแสดงข้อความผู้ใช้ผ่าน textContent
  function createProfilePost(post) {
    const profile = store.getState().profile;
    const isCurrentUser = post.authorId === profile.userId;
    const interaction = getPostInteraction(post);
    const article = document.createElement('article');
    article.className = 'post card profile-post';
    article.dataset.postId = post.id;
    article.dataset.authorId = post.authorId || '';
    const header = document.createElement('header');
    header.className = 'post-header';
    const avatar = document.createElement('span');
    avatar.className = isCurrentUser ? 'avatar avatar-user' : 'avatar';
    avatar.textContent = isCurrentUser ? 'N' : (post.name || '?').trim().charAt(0);
    const author = document.createElement('span');
    author.className = 'post-author';
    author.textContent = `${isCurrentUser ? `${profile.firstName} ${profile.lastName}`.trim() : post.name}  @${isCurrentUser ? profile.username : post.username} ·`;
    const role = document.createElement('span');
    role.className = 'post-role';
    role.textContent = isCurrentUser ? profile.role : post.role;
    role.dataset.role = role.textContent;
    const time = document.createElement('span');
    time.className = 'post-time';
    time.textContent = post.time || 'เมื่อสักครู่';
    header.append(avatar, author, role, time);

    const content = document.createElement('p');
    content.className = 'post-content';
    content.textContent = post.text || '';
    article.append(header, content);
    const imageUrl = post.imageBlob ? URL.createObjectURL(post.imageBlob) : post.image;
    if (post.imageBlob) postImageUrls.push(imageUrl);
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'post-media';
      image.src = imageUrl;
      image.alt = post.mediaKind === 'gif' ? 'GIF ในโพสต์' : 'รูปภาพในโพสต์';
      article.append(image);
    }
    const tags = document.createElement('div');
    tags.className = 'tags';
    (Array.isArray(post.tags) ? post.tags : []).forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'tag profile-tag';
      chip.textContent = `#${tag}`;
      tags.append(chip);
    });
    article.append(tags);

    const actions = document.createElement('div');
    actions.className = 'post-actions';
    const like = document.createElement('button');
    like.type = 'button';
    like.className = 'like-button';
    like.setAttribute('aria-pressed', String(interaction.liked));
    like.textContent = `${interaction.liked ? '♥' : '♡'} ${interaction.likes}`;
    const comment = document.createElement('button');
    comment.type = 'button';
    comment.className = 'comment-toggle';
    comment.textContent = `◌ ${interaction.comments}`;
    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'share-button';
    share.setAttribute('aria-label', 'แชร์โพสต์');
    share.textContent = '↗';
    actions.append(like, comment, share);
    article.append(actions);

    const comments = document.createElement('div');
    comments.className = 'comments';
    comments.hidden = true;
    comments.innerHTML = '<div class="comment-list"></div><form class="comment-form"><input aria-label="เขียนความคิดเห็น" placeholder="เขียนความคิดเห็น..." required><button class="primary-button" type="submit">ส่ง</button></form>';
    const commentList = comments.querySelector('.comment-list');
    interaction.replies.forEach((message) => {
      const reply = document.createElement('p');
      reply.textContent = `คุณ: ${message}`;
      commentList.append(reply);
    });
    article.append(comments);
    return article;
  }

  // วาดเฉพาะโพสต์ที่ authorId ตรงกับบัญชีปัจจุบัน
  function renderProfilePosts() {
    revokeUrls(postImageUrls);
    const userId = store.getState().profile.userId;
    const ownPosts = currentPosts.filter((post) => post.authorId === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    postList.replaceChildren(...ownPosts.map(createProfilePost));
    document.querySelector('#profile-posts-empty').hidden = ownPosts.length > 0;
  }

  // สร้างการ์ดพอร์ตที่กดถูกใจไว้โดยใช้ตัวดูพอร์ตเดิม
  function createLikedPortfolio(portfolio) {
    const university = portfolioOptions.universities.find((item) => item.id === portfolio.universityId);
    const faculty = portfolioOptions.faculties.find((item) => item.id === portfolio.facultyId);
    if (!university || !faculty || !portfolio.cover) return null;
    const card = document.createElement('article');
    card.className = 'portfolio-card';
    card.dataset.portfolioId = portfolio.id;
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'portfolio-card-open';
    open.setAttribute('aria-label', `เปิดพอร์ต ${university.name} คณะ${faculty.name}`);
    const cover = document.createElement('img');
    cover.className = 'portfolio-card-cover';
    cover.src = URL.createObjectURL(portfolio.cover);
    portfolioCoverUrls.push(cover.src);
    cover.alt = 'หน้าปกพอร์ต';
    const details = document.createElement('span');
    details.className = 'portfolio-card-details';
    const facultyName = document.createElement('strong');
    facultyName.textContent = faculty.name;
    const universityName = document.createElement('span');
    universityName.textContent = university.name;
    details.append(facultyName, universityName);
    if (portfolio.author && portfolio.author.displayName) {
      const author = document.createElement('span');
      author.className = 'portfolio-card-author';
      author.textContent = portfolio.author.displayName;
      details.append(author);
    }
    open.append(cover, details);
    open.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, open));
    const unlike = document.createElement('button');
    unlike.type = 'button';
    unlike.className = 'portfolio-like-button is-liked';
    unlike.setAttribute('aria-pressed', 'true');
    unlike.setAttribute('aria-label', `เลิกถูกใจพอร์ต ${university.name} คณะ${faculty.name}`);
    unlike.textContent = '♥';
    card.append(open, unlike);
    return card;
  }

  // แสดงรายการพอร์ตตาม liked IDs ที่บันทึกไว้เท่านั้น
  function renderLikedPortfolios() {
    revokeUrls(portfolioCoverUrls);
    const likedIds = new Set(store.getState().likedPortfolioIds);
    const likedItems = portfolios.filter((portfolio) => likedIds.has(portfolio.id));
    const cards = likedItems.map(createLikedPortfolio).filter(Boolean);
    portfolioList.replaceChildren(...cards);
    portfolioEmpty.hidden = cards.length > 0;
  }

  // แสดงรายการสื่อของโพสต์เจ้าของบัญชีและตัวอย่างสื่อจากการตอบกลับ
  function renderProfileMedia() {
    revokeUrls(mediaImageUrls);
    const profile = store.getState().profile;
    const media = [sampleReplyMedia];
    currentPosts.filter((post) => post.authorId === profile.userId && (post.imageBlob || post.image)).forEach((post) => {
      const src = post.imageBlob ? URL.createObjectURL(post.imageBlob) : post.image;
      if (post.imageBlob) mediaImageUrls.push(src);
      media.push({
        id: `post-media-${post.id}`,
        src,
        alt: post.mediaKind === 'gif' ? 'GIF ที่แนบในโพสต์' : 'รูปที่แนบในโพสต์',
        label: post.mediaKind === 'gif' ? 'GIF ในโพสต์' : 'สื่อจากโพสต์ของคุณ',
        sourcePostId: post.id,
      });
    });
    mediaList.replaceChildren(...media.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'profile-media-tile';
      button.dataset.mediaId = item.id;
      button.setAttribute('aria-label', `${item.label}. เปิดสื่อ`);
      const image = document.createElement('img');
      image.src = item.src;
      image.alt = item.alt;
      image.loading = 'lazy';
      const label = document.createElement('span');
      label.textContent = item.label;
      button.append(image, label);
      button.addEventListener('click', () => openMediaViewer(item, button));
      return button;
    }));
    document.querySelector('#profile-media-empty').hidden = media.length > 0;
  }

  // เปิดตัวดูสื่อพร้อมจำปุ่มเดิมสำหรับคืนโฟกัสและลิงก์ต้นทาง
  function openMediaViewer(item, opener) {
    mediaOpener = opener;
    selectedMediaSourcePost = item.sourcePostId;
    mediaViewerImage.src = item.src;
    mediaViewerImage.alt = item.alt;
    mediaViewerSource.textContent = item.isDemo ? 'ตัวอย่างสื่อจากการตอบกลับ · ข้อมูลตัวอย่างในเครื่อง' : item.label;
    mediaDialog.showModal();
    document.querySelector('#close-profile-media').focus();
  }

  // เปลี่ยนแท็บโปรไฟล์โดยอัปเดต aria-selected และ panel ที่มองเห็น
  function activateProfileTab(name, moveFocus = false) {
    tabButtons.forEach((button) => {
      const active = button.dataset.profileTab === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    tabPanels.forEach((panel) => { panel.hidden = panel.id !== `profile-panel-${name}`; });
    if (moveFocus) tabButtons.find((button) => button.dataset.profileTab === name)?.focus();
  }

  // รองรับปุ่มลูกศร Home และ End ในแถบแท็บแบบ keyboard
  function handleProfileTabKeydown(event) {
    const currentIndex = tabButtons.indexOf(event.currentTarget);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabButtons.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabButtons.length - 1;
    else return;
    event.preventDefault();
    const name = tabButtons[nextIndex].dataset.profileTab;
    activateProfileTab(name, true);
  }

  // เปิดหรือปิด like และ comment ในการ์ดโพสต์ของ Profile
  function handleProfilePostClick(event) {
    const article = event.target.closest('.profile-post');
    if (!article) return;
    const likeButton = event.target.closest('.like-button');
    if (likeButton) {
      const post = currentPosts.find((item) => item.id === article.dataset.postId);
      if (!post) return;
      const interaction = getPostInteraction(post);
      interaction.liked = !interaction.liked;
      interaction.likes = Math.max(0, interaction.likes + (interaction.liked ? 1 : -1));
      likeButton.setAttribute('aria-pressed', String(interaction.liked));
      likeButton.textContent = `${interaction.liked ? '♥' : '♡'} ${interaction.likes}`;
      return;
    }
    const commentButton = event.target.closest('.comment-toggle');
    if (commentButton) article.querySelector('.comments').hidden = !article.querySelector('.comments').hidden;
    if (event.target.closest('.share-button')) {
      const shareButton = event.target.closest('.share-button');
      if (!navigator.clipboard) { shareButton.textContent = 'คัดลอก URL จากแถบที่อยู่'; return; }
      navigator.clipboard.writeText(location.href)
        .then(() => { shareButton.textContent = 'คัดลอกแล้ว'; })
        .catch(() => { shareButton.textContent = 'คัดลอก URL จากแถบที่อยู่'; });
    }
  }

  // เพิ่มความคิดเห็นในหน้า Profile และอัปเดตจำนวนบนการ์ด
  function handleProfilePostComment(event) {
    if (!event.target.matches('.comment-form')) return;
    event.preventDefault();
    const input = event.target.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    const article = event.target.closest('.profile-post');
    const comment = document.createElement('p');
    comment.textContent = `คุณ: ${text}`;
    article.querySelector('.comment-list').append(comment);
    const post = currentPosts.find((item) => item.id === article.dataset.postId);
    if (!post) return;
    const interaction = getPostInteraction(post);
    interaction.replies.push(text);
    interaction.comments += 1;
    article.querySelector('.comment-toggle').textContent = `◌ ${interaction.comments}`;
    input.value = '';
  }

  // อ่านโพสต์เดโมและโพสต์จาก IndexedDB โดยไม่อ่านข้อมูลย้อนจาก DOM
  async function loadProfileContent() {
    updateProfileHeader();
    renderProfilePosts();
    renderProfileMedia();
    try {
      const savedPosts = await store.getCommunityPosts();
      currentPosts = [...store.getDemoPosts(), ...savedPosts];
      renderProfilePosts();
      renderProfileMedia();
    } catch {
      document.querySelector('#profile-status').textContent = 'โหลดโพสต์ที่สร้างในอุปกรณ์นี้ไม่สำเร็จ';
    }
    try {
      portfolios = await window.UniGoPortfolio.storage.getAll();
      renderLikedPortfolios();
    } catch {
      portfolioError.textContent = 'อ่านพอร์ตจาก IndexedDB ไม่สำเร็จ';
      portfolioError.hidden = false;
    }
  }

  // คืน Object URL ที่ใช้ในรายการสื่อและโพสต์เมื่อออกจากหน้า
  function cleanUpProfileUrls() {
    revokeUrls(postImageUrls);
    revokeUrls(mediaImageUrls);
    revokeUrls(portfolioCoverUrls);
  }

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => activateProfileTab(button.dataset.profileTab));
    button.addEventListener('keydown', handleProfileTabKeydown);
  });
  postList.addEventListener('click', handleProfilePostClick);
  postList.addEventListener('submit', handleProfilePostComment);
  document.querySelector('#profile-media-source-post').addEventListener('click', () => {
    // ไปยังโพสต์ต้นทางโดยไม่คืนโฟกัสให้ปุ่มสื่อในแท็บที่จะซ่อน
    mediaOpener = null;
    mediaDialog.close();
    activateProfileTab('posts');
    const source = [...postList.querySelectorAll('[data-post-id]')].find((post) => post.dataset.postId === selectedMediaSourcePost);
    if (source) {
      source.scrollIntoView({ block: 'center', behavior: 'smooth' });
      source.setAttribute('tabindex', '-1');
      source.focus();
    }
  });
  document.querySelector('#close-profile-media').addEventListener('click', () => mediaDialog.close());
  mediaDialog.addEventListener('close', () => { if (mediaOpener && document.contains(mediaOpener)) mediaOpener.focus(); mediaOpener = null; });
  document.querySelector('#profile-portfolio-list').addEventListener('click', (event) => {
    const unlikeButton = event.target.closest('.portfolio-like-button');
    if (!unlikeButton) return;
    try {
      store.toggleLikedPortfolio(unlikeButton.closest('.portfolio-card').dataset.portfolioId);
    } catch {
      portfolioError.textContent = 'บันทึกการเปลี่ยนรายการถูกใจไม่สำเร็จ';
      portfolioError.hidden = false;
    }
  });
  window.addEventListener('unigo-profile-state-change', (event) => {
    updateProfileHeader(event.detail);
    renderProfilePosts();
    renderProfileMedia();
    renderLikedPortfolios();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== 'unigo-profile-demo-v1') return;
    updateProfileHeader();
    renderProfilePosts();
    renderProfileMedia();
    renderLikedPortfolios();
  });
  window.addEventListener('pagehide', cleanUpProfileUrls);
  window.UniGoProfile = {
    activateTab: activateProfileTab,
    updateHeader: updateProfileHeader,
    showStatus(message) { document.querySelector('#profile-status').textContent = message; },
  };
  loadProfileContent();
}());
