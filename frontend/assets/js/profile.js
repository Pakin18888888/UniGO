// แสดงข้อมูลโปรไฟล์จาก committed state และข้อมูลตัวอย่างที่แยกจากโพสต์จริง
(function () {
  const store = window.UniGoProfileStore;
  const publicProfiles = window.UniGoPublicProfiles;
  let currentUser = store.getState().profile;
  const profileParams = new URL(window.location.href).searchParams;
  const hasRequestedUser = profileParams.has('user');
  const requestedUserId = profileParams.get('user');
  let viewedUser = hasRequestedUser ? publicProfiles.getById(requestedUserId) : publicProfiles.getById(currentUser.userId);
  const isOwnProfile = Boolean(viewedUser && viewedUser.userId === currentUser.userId);
  const profileLayout = document.querySelector('#profile-layout');
  const notFoundPanel = document.querySelector('#profile-not-found');
  if (!viewedUser) {
    profileLayout.hidden = true;
    notFoundPanel.hidden = false;
    document.title = 'ไม่พบผู้ใช้ | UniGO!';
    return;
  }
  if (!isOwnProfile) {
    document.querySelector('.profile-tabs')?.classList.add('profile-tabs--three');
    document.querySelector('#profile-tab-saved')?.remove();
    document.querySelector('#profile-panel-saved')?.remove();
    document.querySelector('#saved-post-viewer')?.remove();
  }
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
  const savedList = document.querySelector('#saved-items-list');
  const savedFilters = [...document.querySelectorAll('[data-saved-filter]')];
  const savedCount = document.querySelector('#saved-count');
  const savedEmpty = document.querySelector('#saved-empty');
  const savedError = document.querySelector('#saved-error');
  const profileStatus = document.querySelector('#profile-status');
  const savedPostDialog = document.querySelector('#saved-post-viewer');
  const savedPostContent = document.querySelector('#saved-post-viewer-content');
  const savedPostClose = document.querySelector('#close-saved-post-viewer');
  let currentPosts = store.getDemoPosts();
  let portfolios = [];
  let postsReadFailed = false;
  let portfoliosReadFailed = false;
  let profileContentLoaded = false;
  let savedFilter = 'all';
  let savedPostOpener = null;
  let savedPostObjectUrls = [];
  let updatingSavedItems = false;
  let postImageUrls = [];
  let mediaImageUrls = [];
  let portfolioCoverUrls = [];
  const postInteractions = new Map();
  let mediaOpener = null;
  let selectedMediaSourcePost = '';
  let profileCoverUrl = '';
  let profileCoverLoad = 0;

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

  // ตั้งสถานะปุ่ม bookmark ให้ตรงกับ store กลาง
  function updatePostBookmarkState(button, postId) {
    const saved = store.hasSavedItem('post', postId);
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', `${saved ? 'ยกเลิกบันทึก' : 'บันทึก'}โพสต์`);
  }

  // ซิงก์ปุ่ม bookmark ของโพสต์และพอร์ตโดยไม่วาดการ์ดซ้ำ
  function syncProfileBookmarkButtons() {
    postList.querySelectorAll('.saved-post-bookmark-button').forEach((button) => {
      const article = button.closest('.profile-post');
      if (article) updatePostBookmarkState(button, article.dataset.postId);
    });
    portfolioList.querySelectorAll('.saved-portfolio-bookmark-button').forEach((button) => {
      const card = button.closest('.portfolio-card');
      const saved = card && store.hasSavedItem('portfolio', card.dataset.portfolioId);
      button.setAttribute('aria-pressed', String(Boolean(saved)));
      button.setAttribute('aria-label', `${saved ? 'ยกเลิกบันทึก' : 'บันทึก'}พอร์ต`);
    });
  }

  // แสดง currentUser หรือ viewedUser และเคารพ preferences ของเจ้าของหน้า
  function updateProfileHeader(state = store.getState()) {
    if (isOwnProfile) viewedUser = publicProfiles.getById(currentUser.userId);
    const profile = isOwnProfile ? state.profile : viewedUser;
    const preferences = isOwnProfile ? state.preferences : viewedUser.preferences || {};
    document.title = `${publicProfiles.getDisplayName(profile)} | UniGO!`;
    document.querySelector('#profile-display-name').textContent = publicProfiles.getDisplayName(profile);
    document.querySelector('#profile-username').textContent = `@${profile.username}`;
    document.querySelector('#profile-role').textContent = profile.role;
    document.querySelector('#profile-bio').textContent = profile.bio || '';
    document.querySelector('#profile-following').textContent = String(profile.followingCount);
    document.querySelector('#profile-followers').textContent = String(profile.followerCount);
    document.querySelector('#profile-connections').hidden = preferences.showConnections === false;
    const education = document.querySelector('#profile-education');
    education.textContent = profile.education || '';
    education.hidden = !preferences.showEducationOnProfile || !profile.education;
    document.querySelector('#open-edit-profile').hidden = !isOwnProfile;
    const avatar = document.querySelector('#profile-avatar');
    avatar.setAttribute('aria-label', `รูปโปรไฟล์ของ ${publicProfiles.getDisplayName(profile)}`);
    publicProfiles.renderAvatar(avatar, profile);
    renderProfileCover(profile);
  }

  // แสดงรูปปกจาก IndexedDB เฉพาะ currentUser และคืน URL เก่า
  async function renderProfileCover(profile) {
    const cover = document.querySelector('#profile-cover');
    const token = ++profileCoverLoad;
    if (profileCoverUrl) URL.revokeObjectURL(profileCoverUrl);
    profileCoverUrl = '';
    cover.querySelector('img')?.remove();
    if (profile.userId !== store.currentUserId) return;
    try {
      const assets = await store.getProfileAssets(store.currentUserId);
      if (!assets.cover || token !== profileCoverLoad || !cover.isConnected) return;
      profileCoverUrl = URL.createObjectURL(assets.cover);
      const image = document.createElement('img');
      image.src = profileCoverUrl;
      image.alt = '';
      image.setAttribute('aria-hidden', 'true');
      cover.append(image);
    } catch {
      // ใช้พื้นหลังเดิมเมื่ออ่านรูปปกในเครื่องไม่สำเร็จ
    }
  }

  // สร้างการ์ดโพสต์โดยแสดงข้อความผู้ใช้ผ่าน textContent
  function createProfilePost(post) {
    const authorProfile = publicProfiles.getById(post.authorId) || { ...post, userId: post.authorId, nickname: post.name };
    const isCurrentUser = post.authorId === store.currentUserId;
    const authorUrl = authorProfile.userId ? publicProfiles.getProfileUrl(authorProfile.userId) : '';
    const interaction = getPostInteraction(post);
    const article = document.createElement('article');
    article.className = 'post card profile-post';
    article.dataset.postId = post.id;
    article.dataset.authorId = post.authorId || '';
    const header = document.createElement('header');
    header.className = 'post-header';
    const avatarLink = document.createElement(authorUrl ? 'a' : 'span');
    avatarLink.className = 'post-avatar-link';
    if (authorUrl) avatarLink.href = authorUrl;
    const avatar = document.createElement('span');
    avatar.className = isCurrentUser ? 'avatar avatar-user' : 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    publicProfiles.renderAvatar(avatar, authorProfile);
    avatarLink.append(avatar);
    const author = document.createElement(authorUrl ? 'a' : 'span');
    author.className = 'post-author';
    if (authorUrl) author.href = authorUrl;
    author.textContent = `${publicProfiles.getDisplayName(authorProfile)}  @${authorProfile.username || post.username || ''} ·`;
    const role = document.createElement('span');
    role.className = 'post-role';
    role.textContent = authorProfile.role || post.role || '';
    role.dataset.role = role.textContent;
    const time = document.createElement('span');
    time.className = 'post-time';
    time.textContent = post.time || 'เมื่อสักครู่';
    header.append(avatarLink, author, role, time);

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
    const bookmark = document.createElement('button');
    bookmark.type = 'button';
    bookmark.className = 'saved-post-bookmark-button';
    bookmark.append(Object.assign(document.createElement('span'), { className: 'saved-bookmark-icon' }));
    bookmark.firstElementChild.setAttribute('aria-hidden', 'true');
    updatePostBookmarkState(bookmark, post.id);
    actions.append(like, comment, share, bookmark);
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

  // วาดเฉพาะโพสต์ที่ authorId ตรงกับ viewedUser
  function renderProfilePosts() {
    revokeUrls(postImageUrls);
    const userId = viewedUser.userId;
    const ownPosts = currentPosts.filter((post) => post.authorId === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    postList.replaceChildren(...ownPosts.map(createProfilePost));
    const empty = document.querySelector('#profile-posts-empty');
    empty.textContent = isOwnProfile ? 'ยังไม่มีโพสต์ของคุณ' : 'ผู้ใช้นี้ยังไม่มีโพสต์';
    empty.hidden = ownPosts.length > 0;
  }

  // สร้างการ์ดพอร์ตที่ authorId ตรงกับ viewedUser
  function createOwnedPortfolio(portfolio) {
    if (!portfolio || typeof portfolio.id !== 'string') return null;
    const university = portfolioOptions.universities.find((item) => item.id === portfolio.universityId);
    const faculty = portfolioOptions.faculties.find((item) => item.id === portfolio.facultyId);
    const card = document.createElement('article');
    card.className = 'portfolio-card';
    card.dataset.portfolioId = portfolio.id;
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'portfolio-card-open';
    const fallbackTitle = typeof portfolio.caption === 'string' && portfolio.caption.trim()
      ? portfolio.caption.trim() : faculty && faculty.name || university && university.name || 'พอร์ตโฟลิโอ';
    open.setAttribute('aria-label', `เปิดพอร์ต ${fallbackTitle}`);
    if (portfolio.cover) {
      try {
        const cover = document.createElement('img');
        cover.className = 'portfolio-card-cover';
        cover.src = URL.createObjectURL(portfolio.cover);
        portfolioCoverUrls.push(cover.src);
        cover.alt = 'หน้าปกพอร์ต';
        open.append(cover);
      } catch {
        open.append(createPortfolioCoverFallback());
      }
    } else {
      open.append(createPortfolioCoverFallback());
    }
    const details = document.createElement('span');
    details.className = 'portfolio-card-details';
    const facultyName = document.createElement('strong');
    facultyName.textContent = faculty ? faculty.name : fallbackTitle;
    const universityName = document.createElement('span');
    universityName.textContent = university ? university.name : 'มหาวิทยาลัยยังไม่ระบุ';
    details.append(facultyName, universityName);
    const authorProfile = publicProfiles.getById(portfolio.authorId);
    const displayName = authorProfile ? publicProfiles.getDisplayName(authorProfile)
      : portfolio.author && portfolio.author.displayName;
    if (displayName) {
      const author = document.createElement('span');
      author.className = 'portfolio-card-author';
      author.textContent = displayName;
      details.append(author);
    }
    open.append(details);
    open.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, open));
    const bookmark = document.createElement('button');
    bookmark.type = 'button';
    bookmark.className = 'saved-portfolio-bookmark-button';
    bookmark.append(createBookmarkIcon());
    const saved = store.hasSavedItem('portfolio', portfolio.id);
    bookmark.setAttribute('aria-pressed', String(saved));
    bookmark.setAttribute('aria-label', `${saved ? 'ยกเลิกบันทึก' : 'บันทึก'}พอร์ต`);
    card.append(open, bookmark);
    return card;
  }

  // สร้าง placeholder เมื่อพอร์ตเดิมไม่มีหน้าปกที่อ่านได้
  function createPortfolioCoverFallback() {
    const cover = document.createElement('span');
    cover.className = 'portfolio-card-cover-placeholder';
    cover.textContent = 'พอร์ตโฟลิโอ';
    return cover;
  }

  // สร้างไอคอน bookmark ที่แยกจากปุ่มหัวใจ
  function createBookmarkIcon() {
    const icon = document.createElement('span');
    icon.className = 'saved-bookmark-icon';
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  // แสดงเฉพาะพอร์ตที่ authorId ตรงกับผู้ใช้ที่กำลังดู
  function renderOwnedPortfolios() {
    revokeUrls(portfolioCoverUrls);
    const userId = viewedUser.userId;
    const ownedItems = portfolios.filter((portfolio) => portfolio && portfolio.authorId === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const cards = ownedItems.map(createOwnedPortfolio).filter(Boolean);
    portfolioList.replaceChildren(...cards);
    if (isOwnProfile) {
      const link = document.createElement('a');
      link.href = 'Portfolio.html';
      link.textContent = 'ไปที่ Portfolio Hub';
      portfolioEmpty.replaceChildren('คุณยังไม่ได้โพสต์พอร์ตโฟลิโอ', document.createElement('br'), link);
    } else {
      portfolioEmpty.textContent = 'ผู้ใช้นี้ยังไม่มีพอร์ตโฟลิโอ';
    }
    portfolioEmpty.hidden = cards.length > 0;
    if (!portfoliosReadFailed) portfolioError.hidden = true;
  }

  // คืนข้อความและต้นฉบับจากรายการตามชนิดกับ stable ID
  function getSavedItemInfo(item) {
    const typeLabels = { post: 'โพสต์', portfolio: 'พอร์ตโฟลิโอ', exam: 'ข้อสอบ' };
    const sources = { post: 'Social Feed', portfolio: 'Portfolio Hub', exam: 'Exam Library' };
    let source = null;
    let title = '';
    let summary = '';

    if (item.type === 'post') {
      source = currentPosts.find((post) => post.id === item.itemId) || null;
      if (source) {
        title = source.text && source.text.trim()
          ? source.text.trim()
          : (source.imageBlob || source.image ? 'โพสต์รูปภาพ' : 'โพสต์');
        summary = `${source.name || source.username || 'ไม่ระบุผู้เขียน'} · ${sources.post}`;
      }
    } else if (item.type === 'portfolio') {
      source = portfolios.find((portfolio) => portfolio && portfolio.id === item.itemId) || null;
      if (source) {
        const university = portfolioOptions.universities.find((entry) => entry.id === source.universityId);
        const faculty = portfolioOptions.faculties.find((entry) => entry.id === source.facultyId);
        const ownerProfile = publicProfiles.getById(source.authorId);
        const owner = ownerProfile ? publicProfiles.getDisplayName(ownerProfile)
          : source.author && typeof source.author.displayName === 'string' && source.author.displayName.trim()
            ? source.author.displayName.trim() : 'ผู้สร้างไม่ระบุชื่อ';
        title = typeof source.caption === 'string' && source.caption.trim()
          ? source.caption.trim()
          : faculty ? `ผลงาน ${faculty.name}` : university ? `ผลงาน ${university.name}` : 'พอร์ตโฟลิโอ';
        summary = [owner, university && university.name, faculty && faculty.name, sources.portfolio].filter(Boolean).join(' · ');
      }
    }

    const unavailableReason = source ? '' : item.type === 'post' && postsReadFailed
      ? 'ยังอ่านโพสต์ต้นฉบับไม่สำเร็จ'
      : item.type === 'portfolio' && portfoliosReadFailed
        ? 'ยังอ่านพอร์ตต้นฉบับไม่สำเร็จ'
        : `เนื้อหา ${typeLabels[item.type] || 'รายการ'} ไม่พร้อมใช้งาน`;
    if (!source) {
      title = unavailableReason;
      summary = sources[item.type] || 'แหล่งข้อมูล';
    }
    return { source, title, summary, sourceLabel: sources[item.type] || 'แหล่งข้อมูล', typeLabel: typeLabels[item.type] || 'รายการ', unavailableReason };
  }

  // สร้างแถวรายการที่บันทึกโดยแยกปุ่มเปิดและปุ่มยกเลิก bookmark
  function createSavedItemRow(item) {
    const info = getSavedItemInfo(item);
    const row = document.createElement('article');
    row.className = 'saved-row';
    row.dataset.savedType = item.type;
    row.dataset.savedItemId = item.itemId;
    const icon = document.createElement('span');
    icon.className = 'saved-item-icon';
    icon.setAttribute('aria-hidden', 'true');
    const iconImage = document.createElement('img');
    iconImage.alt = '';
    iconImage.src = item.type === 'post' ? 'assets/icons/home-outline.svg'
      : item.type === 'portfolio' ? 'assets/icons/portfolio.svg' : 'assets/icons/exam.svg';
    icon.append(iconImage);

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'saved-open-button';
    open.disabled = !info.source;
    open.setAttribute('aria-label', info.source ? `เปิด${info.typeLabel} ${info.title}` : info.unavailableReason);
    const title = document.createElement('strong');
    title.className = 'saved-item-title';
    title.textContent = info.title;
    const summary = document.createElement('span');
    summary.className = 'saved-item-summary';
    summary.textContent = info.summary;
    const sourceLabel = document.createElement('span');
    sourceLabel.className = 'saved-item-source';
    sourceLabel.textContent = info.sourceLabel;
    open.append(title, summary, sourceLabel);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'saved-remove-button';
    remove.setAttribute('aria-pressed', 'true');
    remove.setAttribute('aria-label', `ยกเลิกบันทึก${info.typeLabel} ${info.source ? info.title : 'ที่ไม่พร้อมใช้งาน'}`);
    remove.append(createBookmarkIcon());
    row.append(icon, open, remove);
    return row;
  }

  // วาดรายการตามตัวกรองและเรียงด้วยเวลาที่บันทึกล่าสุด
  function renderSavedItems() {
    if (!isOwnProfile || !savedList) return;
    savedList.replaceChildren();
    savedError.hidden = true;
    if (!profileContentLoaded) {
      savedCount.textContent = 'กำลังโหลดรายการที่บันทึก…';
      savedEmpty.hidden = true;
      return;
    }
    let items;
    try {
      items = store.getSavedItems().sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
    } catch {
      savedCount.textContent = '';
      savedEmpty.hidden = true;
      savedError.textContent = 'อ่านรายการที่บันทึกไม่สำเร็จ';
      savedError.hidden = false;
      return;
    }
    const visible = savedFilter === 'all' ? items : items.filter((item) => item.type === savedFilter);
    visible.forEach((item) => savedList.append(createSavedItemRow(item)));
    savedCount.textContent = `${visible.length} รายการ`;
    savedEmpty.textContent = ({
      all: 'ยังไม่มีรายการที่บันทึก',
      post: 'ยังไม่มีโพสต์ที่บันทึก',
      portfolio: 'ยังไม่มีพอร์ตโฟลิโอที่บันทึก',
      exam: 'ยังไม่มีข้อสอบที่บันทึก',
    })[savedFilter];
    savedEmpty.hidden = visible.length > 0;
    const hasContentReadError = visible.some((item) => (
      (item.type === 'post' && postsReadFailed) || (item.type === 'portfolio' && portfoliosReadFailed)
    ));
    if (hasContentReadError) {
      savedError.textContent = 'อ่านเนื้อหาต้นฉบับบางรายการไม่สำเร็จ แต่ยังยกเลิกบันทึกได้';
      savedError.hidden = false;
    }
  }

  // เปิดโพสต์ต้นฉบับในตัวดูของ Profile และคืนโฟกัสเมื่อปิด
  function openSavedPost(post, opener) {
    revokeUrls(savedPostObjectUrls);
    savedPostContent.replaceChildren();
    savedPostOpener = opener;
    const author = document.createElement('p');
    author.className = 'saved-post-viewer-author';
    const authorProfile = publicProfiles.getById(post.authorId) || { ...post, nickname: post.name };
    author.textContent = `${publicProfiles.getDisplayName(authorProfile)} · ${post.time || post.createdAt || ''}`;
    const text = document.createElement('p');
    text.className = 'saved-post-viewer-text';
    text.textContent = post.text || (post.imageBlob || post.image ? 'โพสต์รูปภาพ' : 'โพสต์ที่ไม่มีข้อความ');
    savedPostContent.append(author, text);
    const imageUrl = post.imageBlob ? URL.createObjectURL(post.imageBlob) : post.image;
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'saved-post-viewer-image';
      image.src = imageUrl;
      image.alt = post.mediaKind === 'gif' ? 'GIF ในโพสต์ที่บันทึก' : 'รูปภาพในโพสต์ที่บันทึก';
      if (post.imageBlob) savedPostObjectUrls.push(imageUrl);
      savedPostContent.append(image);
    }
    (Array.isArray(post.tags) ? post.tags : []).forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'tag profile-tag';
      chip.textContent = `#${tag}`;
      savedPostContent.append(chip);
    });
    savedPostDialog.showModal();
    savedPostClose.focus();
  }

  // ยกเลิกบันทึกแล้วโฟกัสรายการข้างเคียงหรือปุ่มตัวกรอง
  function handleSavedItemRemoval(event) {
    const button = event.target.closest('.saved-remove-button');
    if (!button) return;
    const row = button.closest('.saved-row');
    const rows = [...savedList.querySelectorAll('.saved-row')];
    const rowIndex = rows.indexOf(row);
    const { savedType: type, savedItemId: itemId } = row.dataset;
    updatingSavedItems = true;
    try {
      store.removeSavedItem(type, itemId);
    } catch {
      savedError.textContent = 'ยกเลิกบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
      savedError.hidden = false;
      updatingSavedItems = false;
      return;
    }
    updatingSavedItems = false;
    renderSavedItems();
    profileStatus.textContent = `ยกเลิกบันทึก${type === 'post' ? 'โพสต์' : type === 'portfolio' ? 'พอร์ตโฟลิโอ' : 'ข้อสอบ'}แล้ว`;
    requestAnimationFrame(() => {
      const remainingRows = [...savedList.querySelectorAll('.saved-row')];
      const focusRow = remainingRows[Math.min(Math.max(rowIndex, 0), remainingRows.length - 1)];
      const focusTarget = focusRow && focusRow.querySelector('.saved-remove-button');
      if (focusTarget) focusTarget.focus();
      else savedFilters.find((filter) => filter.dataset.savedFilter === savedFilter)?.focus();
    });
  }

  // เปิดเนื้อหาต้นฉบับตามชนิดโดยคงตัวกรองรายการบันทึกไว้
  function handleSavedItemOpen(event) {
    const button = event.target.closest('.saved-open-button');
    if (!button || button.disabled) return;
    const row = button.closest('.saved-row');
    const item = { type: row.dataset.savedType, itemId: row.dataset.savedItemId };
    const info = getSavedItemInfo(item);
    if (!info.source) return;
    if (item.type === 'post') openSavedPost(info.source, button);
    else if (item.type === 'portfolio') window.UniGoPortfolio.viewer.open(info.source, button);
  }

  // แสดงสื่อของ viewedUser และ reply demo เฉพาะเจ้าของข้อมูลเดิม
  function renderProfileMedia() {
    revokeUrls(mediaImageUrls);
    const media = isOwnProfile ? [sampleReplyMedia] : [];
    currentPosts.filter((post) => post.authorId === viewedUser.userId && (post.imageBlob || post.image)).forEach((post) => {
      const src = post.imageBlob ? URL.createObjectURL(post.imageBlob) : post.image;
      if (post.imageBlob) mediaImageUrls.push(src);
      media.push({
        id: `post-media-${post.id}`,
        src,
        alt: post.mediaKind === 'gif' ? 'GIF ที่แนบในโพสต์' : 'รูปที่แนบในโพสต์',
        label: post.mediaKind === 'gif' ? 'GIF ในโพสต์' : `สื่อจากโพสต์ของ ${publicProfiles.getDisplayName(viewedUser)}`,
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
    const empty = document.querySelector('#profile-media-empty');
    empty.textContent = isOwnProfile ? 'ยังไม่มีสื่อที่คุณโพสต์หรือแนบไว้' : 'ผู้ใช้นี้ยังไม่มีสื่อ';
    empty.hidden = media.length > 0;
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

  // เปิดหรือปิด like, bookmark และ comment ในการ์ดโพสต์ของ Profile
  function handleProfilePostClick(event) {
    const article = event.target.closest('.profile-post');
    if (!article) return;
    const bookmarkButton = event.target.closest('.saved-post-bookmark-button');
    if (bookmarkButton) {
      try {
        const saved = store.toggleSavedItem('post', article.dataset.postId);
        profileStatus.textContent = saved ? 'บันทึกโพสต์ไว้แล้ว' : 'ยกเลิกบันทึกโพสต์แล้ว';
      } catch {
        profileStatus.textContent = 'บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองอีกครั้ง';
      }
      return;
    }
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
      postsReadFailed = false;
      renderProfilePosts();
      renderProfileMedia();
    } catch {
      postsReadFailed = true;
      profileStatus.textContent = 'โหลดโพสต์ที่สร้างในอุปกรณ์นี้ไม่สำเร็จ';
    }
    try {
      portfolios = await window.UniGoPortfolio.storage.getAll();
      portfoliosReadFailed = false;
      renderOwnedPortfolios();
    } catch {
      portfoliosReadFailed = true;
      portfolioError.textContent = 'อ่านพอร์ตจาก IndexedDB ไม่สำเร็จ';
      portfolioError.hidden = false;
    }
    profileContentLoaded = true;
    renderSavedItems();
  }

  // คืน Object URL ที่ใช้ในรายการสื่อและโพสต์เมื่อออกจากหน้า
  function cleanUpProfileUrls() {
    revokeUrls(postImageUrls);
    revokeUrls(mediaImageUrls);
    revokeUrls(portfolioCoverUrls);
    revokeUrls(savedPostObjectUrls);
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
  portfolioList.addEventListener('click', (event) => {
    const bookmarkButton = event.target.closest('.saved-portfolio-bookmark-button');
    if (!bookmarkButton) return;
    const card = bookmarkButton.closest('.portfolio-card');
    try {
      const saved = store.toggleSavedItem('portfolio', card.dataset.portfolioId);
      profileStatus.textContent = saved ? 'บันทึกพอร์ตไว้แล้ว' : 'ยกเลิกบันทึกพอร์ตแล้ว';
    } catch {
      profileStatus.textContent = 'บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองอีกครั้ง';
    }
  });
  if (isOwnProfile) {
    savedList.addEventListener('click', (event) => {
      if (event.target.closest('.saved-remove-button')) handleSavedItemRemoval(event);
      else handleSavedItemOpen(event);
    });
    savedFilters.forEach((button) => button.addEventListener('click', () => {
      savedFilter = button.dataset.savedFilter;
      savedFilters.forEach((filter) => {
        const active = filter === button;
        filter.classList.toggle('is-active', active);
        filter.setAttribute('aria-pressed', String(active));
      });
      renderSavedItems();
    }));
    savedPostClose.addEventListener('click', () => savedPostDialog.close());
    savedPostDialog.addEventListener('click', (event) => {
      if (event.target === savedPostDialog) savedPostDialog.close();
    });
    savedPostDialog.addEventListener('close', () => {
      revokeUrls(savedPostObjectUrls);
      savedPostContent.replaceChildren();
      if (savedPostOpener && document.contains(savedPostOpener)) savedPostOpener.focus();
      else if (document.querySelector('#profile-tab-saved')?.getAttribute('aria-selected') === 'true') {
        savedFilters.find((filter) => filter.dataset.savedFilter === savedFilter)?.focus();
      }
      savedPostOpener = null;
    });
  }
  window.addEventListener('unigo-profile-state-change', (event) => {
    currentUser = event.detail.profile;
    if (isOwnProfile) {
      viewedUser = publicProfiles.getById(currentUser.userId);
      updateProfileHeader(event.detail);
      renderProfilePosts();
      renderProfileMedia();
      renderOwnedPortfolios();
      renderSavedItems();
    }
    syncProfileBookmarkButtons();
  });
  window.addEventListener('unigo-saved-items-change', () => {
    syncProfileBookmarkButtons();
    const savedTab = document.querySelector('#profile-tab-saved');
    if (isOwnProfile && !updatingSavedItems && savedTab && savedTab.getAttribute('aria-selected') === 'true') renderSavedItems();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== 'unigo-profile-demo-v1') return;
    currentUser = store.getState().profile;
    if (isOwnProfile) {
      viewedUser = publicProfiles.getById(currentUser.userId);
      updateProfileHeader();
      renderProfilePosts();
      renderProfileMedia();
      renderOwnedPortfolios();
      renderSavedItems();
    }
    syncProfileBookmarkButtons();
  });
  window.addEventListener('pagehide', () => {
    cleanUpProfileUrls();
    if (profileCoverUrl) URL.revokeObjectURL(profileCoverUrl);
  });
  window.UniGoProfile = {
    isOwnProfile,
    get currentUser() { return store.getState().profile; },
    get viewedUser() { return viewedUser; },
    activateTab: activateProfileTab,
    updateHeader: updateProfileHeader,
    showStatus(message) { document.querySelector('#profile-status').textContent = message; },
  };
  loadProfileContent();
}());
