// แสดงข้อมูลโปรไฟล์จาก committed state และโพสต์จากแหล่งเดียวกับหน้าฟีด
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
  }
  const tabButtons = [...document.querySelectorAll('[data-profile-tab]')];
  const tabPanels = [...document.querySelectorAll('.profile-panel[role="tabpanel"]')];
  const postList = document.querySelector('#profile-post-list');
  const portfolioList = document.querySelector('#profile-portfolio-list');
  const mediaList = document.querySelector('#profile-media-list');
  const portfolioEmpty = document.querySelector('#profile-portfolios-empty');
  const portfolioError = document.querySelector('#profile-portfolios-error');
  const portfolioOptions = window.UniGoPortfolio.options;
  const savedList = document.querySelector('#saved-items-list');
  const savedFilters = [...document.querySelectorAll('[data-saved-filter]')];
  const savedCount = document.querySelector('#saved-count');
  const savedEmpty = document.querySelector('#saved-empty');
  const savedError = document.querySelector('#saved-error');
  const profileStatus = document.querySelector('#profile-status');
  let currentPosts = [];
  let portfolios = [];
  let savedSnapshots = [];
  let postsReadFailed = false;
  let portfoliosReadFailed = false;
  let profileContentLoaded = false;
  let savedFilter = 'all';
  let savedPostObjectUrls = [];
  let updatingSavedItems = false;
  let postImageUrls = [];
  let mediaImageUrls = [];
  let portfolioCoverUrls = [];
  const postInteractions = new Map();
  let profileCoverUrl = '';
  let profileCoverLoad = 0;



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

  // ซิงก์ปุ่มบันทึกพอร์ต ส่วนโพสต์ใช้ปุ่มบันทึกกลางของหน้าฟีด
  function syncProfileBookmarkButtons() {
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
    document.querySelector('#profile-role').dataset.role = profile.role;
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

  // รูปปกใช้ URL ของบัญชีก่อนรูปในเครื่อง แบบเดียวกับหน้าต่างแก้ไข
  async function renderProfileCover(profile) {
    const cover = document.querySelector('#profile-cover');
    const token = ++profileCoverLoad;
    if (profileCoverUrl) URL.revokeObjectURL(profileCoverUrl);
    profileCoverUrl = '';
    cover.querySelector('img')?.remove();
    try {
      let source = profile.coverUrl;
      if (!source && profile.userId === store.currentUserId) {
        const assets = await store.getProfileAssets(store.currentUserId);
        source = assets.cover;
      }
      if (!source || token !== profileCoverLoad || !cover.isConnected) return;
      const image = document.createElement('img');
      if (typeof source === 'string') image.src = source;
      else { profileCoverUrl = URL.createObjectURL(source); image.src = profileCoverUrl; }
      image.alt = '';
      image.setAttribute('aria-hidden', 'true');
      cover.append(image);
    } catch {
      // ใช้พื้นหลังสีน้ำเงินเมื่ออ่านรูปปกไม่สำเร็จ
    }
  }

  // ใช้การ์ดเดียวกับหน้าฟีด พร้อมรูปหลายภาพและปุ่มชุดเดียวกัน
  function createProfilePost(post, objectUrls = postImageUrls) {
    const author = publicProfiles.getById(post.authorId);
    const interaction = getPostInteraction(post);
    const images = post.imageBlob ? [post.imageBlob] : (post.images || (post.image ? [post.image] : []));
    const imageSources = images.map(image => {
      if (!(image instanceof Blob)) return image;
      const url = URL.createObjectURL(image);
      objectUrls.push(url);
      return url;
    });
    const card = createPost({ ...post, images: imageSources,
      name: author ? publicProfiles.getDisplayName(author) : post.name,
      role: author?.role || post.role,
      likes: interaction.likes, comments: interaction.comments,
    });
    card.classList.add('profile-post');
    card.dataset.postId = post.id;
    const like = card.querySelector('.like-button');
    like.setAttribute('aria-pressed', String(interaction.liked));
    like.querySelector('img').src = interaction.liked ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
    interaction.replies.forEach(message => card.querySelector('.comment-list').append(
      publicProfiles.createComment(store.getState().profile, message.text, message.createdAt)));
    return card;
  }

  // วาดเฉพาะโพสต์ที่ authorId ตรงกับ viewedUser
  function renderProfilePosts() {
    document.dispatchEvent(new Event('post:close-detail'));
    revokeUrls(postImageUrls);
    const userId = viewedUser.userId;
    const ownPosts = currentPosts.filter((post) => post.authorId === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    postList.replaceChildren(...ownPosts.map(post => createProfilePost(post)));
    const empty = document.querySelector('#profile-posts-empty');
    empty.textContent = isOwnProfile ? 'แชร์เรื่องราวของคุณสิ' : 'ผู้ใช้นี้ยังไม่มีโพสต์';
    empty.hidden = ownPosts.length > 0;
  }

  // ใช้การ์ดพอร์ตเดียวกับหน้าหลัก ทั้งรูป A4 ชื่อ โรล หัวใจ และปุ่มบันทึก
  function createOwnedPortfolio(portfolio) {
    return window.UniGoPortfolio.createCard(portfolio, portfolioCoverUrls);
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
    const ownedItems = portfolios.filter((portfolio) => portfolio && (portfolio.authorId || portfolio.author?.id) === userId)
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
        const ownerProfile = publicProfiles.getById(source.authorId || source.author?.id);
        const owner = ownerProfile ? publicProfiles.getDisplayName(ownerProfile)
          : source.author && typeof source.author.displayName === 'string' && source.author.displayName.trim()
            ? source.author.displayName.trim() : 'ผู้สร้างไม่ระบุชื่อ';
        title = typeof source.caption === 'string' && source.caption.trim()
          ? source.caption.trim()
          : faculty ? `ผลงาน ${faculty.name}` : university ? `ผลงาน ${university.name}` : 'พอร์ตโฟลิโอ';
        summary = [owner, university && university.name, faculty && faculty.name, sources.portfolio].filter(Boolean).join(' · ');
      }
    }

    if (item.type === 'exam') {
      source = savedSnapshots.find((entry) => entry.type === 'exam' && entry.id === item.itemId) || null;
      if (source) {
        try { if (new URL(source.url).protocol !== 'https:') source = null; } catch { source = null; }
      }
      if (source) { title = source.title; summary = source.detail || 'ข้อสอบ'; }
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

  // เปิดการ์ดเดียวกับฟีด ใช้ตัวดูภาพเมื่อมีรูป และคืน URL ชั่วคราวเมื่อปิด
  function openSavedPost(post, opener) {
    document.dispatchEvent(new Event('post:close-detail'));
    let card = [...postList.querySelectorAll('.profile-post')].find(item => item.dataset.postId === post.id);
    let staging = null;
    if (!card) {
      card = createProfilePost(post, savedPostObjectUrls);
      staging = document.createElement('div');
      staging.hidden = true;
      staging.append(card);
      document.querySelector('.profile-column').append(staging);
    }
    const source = window.UniGoPublicPosts.find(item => item.id === post.id);
    card.dispatchEvent(new CustomEvent('post:open', {
      bubbles: true,
      detail: {
        images: source?.images || [], index: 0, opener,
        onClose() {
          staging?.remove();
          revokeUrls(savedPostObjectUrls);
        },
      },
    }));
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
    else if (item.type === 'exam') window.open(info.source.url, '_blank', 'noopener,noreferrer');
  }

  // แสดงสื่อที่แนบในโพสต์ของเจ้าของโปรไฟล์
  function renderProfileMedia() {
    revokeUrls(mediaImageUrls);
    const media = [];
    currentPosts.filter((post) => post.authorId === viewedUser.userId).forEach((post) => {
      const images = post.imageBlob ? [post.imageBlob] : (post.images || (post.image ? [post.image] : []));
      if (!images.length) return;
      const sources = images.map(image => {
        const src = image instanceof Blob ? URL.createObjectURL(image) : image;
        if (image instanceof Blob) mediaImageUrls.push(src);
        return src;
      });
      // หนึ่งโพสต์แสดงเพียงรูปแรก เก็บรูปที่เหลือไว้เปิดดูในหน้าต่างเดิม
      media.push({ id: 'post-media-' + post.id + '-0', src: sources[0], images: sources,
        alt: 'รูปแรกของโพสต์', remaining: sources.length - 1,
        label: 'สื่อจากโพสต์ของ ' + publicProfiles.getDisplayName(viewedUser), sourcePostId: post.id, index: 0 });
    });
    mediaList.replaceChildren(...media.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'profile-media-tile';
      button.dataset.mediaId = item.id;
      button.setAttribute('aria-label', `${item.label} จำนวน ${item.images.length} รูป. เปิดสื่อ`);
      const image = document.createElement('img');
      image.src = item.src;
      image.alt = item.alt;
      image.loading = 'lazy';
      button.append(image);
      if (item.remaining > 0) {
        const badge = document.createElement('span');
        badge.className = 'profile-media-count';
        badge.textContent = '+' + item.remaining;
        badge.setAttribute('aria-hidden', 'true');
        button.append(badge);
      }
      button.addEventListener('click', () => openMediaViewer(item, button));
      return button;
    }));
    const empty = document.querySelector('#profile-media-empty');
    empty.textContent = isOwnProfile ? 'ยังไม่มีสื่อที่คุณโพสต์หรือแนบไว้' : 'ผู้ใช้นี้ยังไม่มีสื่อ';
    empty.hidden = media.length > 0;
  }

  // เปิดรูปในโพสต์ต้นทางด้วยตัวดูรูปเดียวกับหน้าฟีด และคืนโฟกัสมาที่รูปสื่อเมื่อปิด
  function openMediaViewer(item, opener) {
    const card = [...postList.querySelectorAll('.profile-post')].find(post => post.dataset.postId === item.sourcePostId);
    if (!card) return;
    const post = currentPosts.find(post => post.id === item.sourcePostId);
    const images = post.imageBlob ? [post.imageBlob] : (post.images || (post.image ? [post.image] : []));
    const sources = item.images || images;
    card.dispatchEvent(new CustomEvent('post:open-image', {
      bubbles: true, detail: { images: sources, index: item.index, opener },
    }));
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
    if (name === 'posts') window.UniGoPostText.refresh(postList);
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

  // กดใจและเปิดความคิดเห็นบนการ์ดโพสต์หรือตัวดูรูปของโปรไฟล์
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
      likeButton.querySelector('img').src = interaction.liked ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
      likeButton.querySelector('.like-count').textContent = interaction.likes;
      article.dataset.likes = interaction.likes;
      return;
    }
    const commentButton = event.target.closest('.comment-toggle');
    if (commentButton) {
      const comments = article.querySelector('.comments');
      comments.hidden = !comments.hidden;
      commentButton.querySelector('img').src = comments.hidden ? 'assets/icons/comment.svg' : 'assets/icons/comment-active.svg';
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
    const comment = publicProfiles.createComment(store.getState().profile, text);
    article.querySelector('.comment-list').append(comment);
    const post = currentPosts.find((item) => item.id === article.dataset.postId);
    if (!post) return;
    const interaction = getPostInteraction(post);
    interaction.replies.push({ text, createdAt: new Date().toISOString() });
    interaction.comments += 1;
    article.querySelector('.comment-count').textContent = interaction.comments;
    article.dataset.comments = interaction.comments;
    input.value = '';
  }

  // อ่านโพสต์จาก IndexedDB กลาง โดยไม่อ่านข้อมูลย้อนจาก DOM
  async function loadProfileContent() {
    updateProfileHeader();
    renderProfilePosts();
    renderProfileMedia();
    try {
      const savedPosts = await store.getCommunityPosts();
      currentPosts = savedPosts;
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
    try { savedSnapshots = await window.UniGoSaved.getAll(); }
    catch { profileStatus.textContent = 'อ่านรายละเอียดรายการบันทึกบางส่วนไม่ได้ กรุณาลองใหม่'; }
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
  const postRoot = document.querySelector('.profile-column');
  postRoot.addEventListener('click', handleProfilePostClick);
  postRoot.addEventListener('submit', handleProfilePostComment);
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

  }
  window.addEventListener('unigo-profile-state-change', (event) => {
    const profileChanged = JSON.stringify(currentUser) !== JSON.stringify(event.detail.profile);
    currentUser = event.detail.profile;
    if (isOwnProfile && profileChanged) {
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
    if (event.key !== 'unigo-profile-v1') return;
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
  document.addEventListener('portfolio:removed', loadProfileContent);
  window.addEventListener('pagehide', () => {
    cleanUpProfileUrls();
    if (profileCoverUrl) URL.revokeObjectURL(profileCoverUrl);
  });
  // แก้ข้อความของโพสต์เดิม โดยคงรูปแนบไว้และตรวจเจ้าของก่อนบันทึก
  const editor = document.querySelector('#profile-post-editor');
  const editForm = document.querySelector('#profile-post-edit-form');
  const editText = document.querySelector('#profile-post-edit-text');
  const editError = document.querySelector('#profile-post-edit-error');
  let editingPost = null;
  window.UniGoPostEditor = function (post) {
    if (!window.UniGoPortfolio.isOwnPost(post)) return;
    document.dispatchEvent(new Event('post:close-detail'));
    editingPost = currentPosts.find(item => item.id === post.id) || post;
    editText.value = editingPost.text;
    editError.hidden = true;
    editor.showModal();
    editText.focus();
  };
  editForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!editingPost || !window.UniGoPortfolio.isOwnPost(editingPost)) return;
    const text = editText.value.trim();
    if (!text && !editingPost.images?.length && !editingPost.image && !editingPost.imageBlob) {
      editError.textContent = 'กรุณาเขียนข้อความหรือแนบรูปภาพในโพสต์';
      editError.hidden = false;
      return;
    }
    const submit = editForm.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map(tag => tag.slice(1)))];
      await window.UniGoPostStorage.save({ ...editingPost, text, tags, updatedAt: new Date().toISOString() });
      editor.close();
      editingPost = null;
      await loadProfileContent();
      document.dispatchEvent(new Event('social:post-created'));
    } catch {
      editError.textContent = 'บันทึกโพสต์ไม่สำเร็จ กรุณาลองอีกครั้ง';
      editError.hidden = false;
    } finally { submit.disabled = false; }
  });
  document.querySelector('#close-profile-post-editor').addEventListener('click', () => editor.close());
  editor.addEventListener('click', event => { if (event.target === editor) editor.close(); });
  document.addEventListener('social:post-created', loadProfileContent);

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
