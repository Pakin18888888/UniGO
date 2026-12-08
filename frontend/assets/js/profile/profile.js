// สารบัญฟังก์ชันในไฟล์นี้
// แสดงผลและสร้างส่วนหน้าจอ
//   hideOwnProfileUntilVerified, showVerifiedOwnProfile, updateProfileHeader, showFollowList
//   renderProfileCover, renderProfilePosts, createBookmarkIcon, renderOwnedPortfolios
//   createSavedItemRow, renderSavedItems, renderProfileMedia
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   revokeUrls, syncProfileBookmarkButtons, cleanUpProfileUrls
// อ่านข้อมูลและเรียก API
//   getPostInteraction, loadFollowSummary, getSavedItemInfo, loadProfileContent
//   loadMoreProfilePosts
// บันทึกและเปลี่ยนข้อมูล
//   createProfilePost, createOwnedPortfolio
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openSavedPost, handleSavedItemRemoval, handleSavedItemOpen, openMediaViewer
//   activateProfileTab, handleProfileTabKeydown, handleProfilePostClick, handleProfilePostComment

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// แสดงข้อมูลโปรไฟล์จาก committed state และโพสต์จากแหล่งเดียวกับหน้าฟีด
(async function () {
  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // เก็บ ค่า window.UniGoPublicProfiles ไว้ใน publicProfiles
  const publicProfiles = window.UniGoPublicProfiles;
  // เก็บ ออบเจ็กต์ที่รวม ไว้ใน profileApi
  const profileApi = {};
  // เก็บค่าจาก profileApi ไว้ใน window.UniGoProfile
  window.UniGoProfile = profileApi;
  // เตรียมตัวแปร resolveProfileReady ไว้รับค่าภายหลัง
  let resolveProfileReady;
  // เก็บ เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject ไว้ใน profileApi.ready
  profileApi.ready = new Promise(resolve => { resolveProfileReady = resolve; });
  // แสดงข้อความแจ้งผลให้ผู้ใช้เห็น
  profileApi.showStatus = message => { document.querySelector('#profile-status').textContent = message; };
  // เก็บ null ไว้ใน currentUser
  let currentUser = null;
  // เก็บ ค่า new URL(window.location.href).searchParams ไว้ใน profileParams
  const profileParams = new URL(window.location.href).searchParams;
  // เรียก profileParams.has() โดยส่ง “user” แล้วเก็บผลไว้ใน hasRequestedUser
  const hasRequestedUser = profileParams.has('user');
  // เก็บ อ่านค่า “user” จากเงื่อนไขใน URL ไว้ใน requestedUserId
  const requestedUserId = profileParams.get('user');
  // เก็บ null ไว้ใน viewedUser
  let viewedUser = null;
  // เก็บ false ไว้ใน isOwnProfile
  let isOwnProfile = false;
  // เก็บ null ไว้ใน verifiedAccount
  let verifiedAccount = null;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try { verifiedAccount = await window.UniGoAuth.getCurrentAccount(); } catch { /* Public profile may be viewed as Guest. */ }
  // ถ้า verifiedAccount เป็นจริงหรือมีค่า และ hasRequestedUser เป็นค่าว่างหรือ false หรือ verifiedAccount.user.id เท่ากับ requestedUserId ให้ทำคำสั่งในเงื่อนไขนี้
  if (verifiedAccount && (!hasRequestedUser || verifiedAccount.user.id === requestedUserId)) {
    // เก็บ ค่า verifiedAccount.profile ไว้ใน currentUser
    currentUser = verifiedAccount.profile;
    // เรียก publicProfiles.setRemoteProfile() โดยส่ง verifiedAccount.profile
    publicProfiles.setRemoteProfile(verifiedAccount.profile);
    // เรียก publicProfiles.getById() โดยส่ง verifiedAccount.user.id แล้วเก็บผลไว้ใน viewedUser
    viewedUser = publicProfiles.getById(verifiedAccount.user.id);
    // เก็บ true ไว้ใน isOwnProfile
    isOwnProfile = true;
  } else if (hasRequestedUser) {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก window.UniGoAuth.getPublicProfile() โดยส่ง requestedUserId และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAuth.getPublicProfile(requestedUserId);
      // เรียก publicProfiles.getById() โดยส่ง requestedUserId แล้วเก็บผลไว้ใน viewedUser
      viewedUser = publicProfiles.getById(requestedUserId);
    } catch { viewedUser = null; }
  }
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-layout” จาก document แล้วเก็บไว้ใน profileLayout
  const profileLayout = document.querySelector('#profile-layout');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-not-found” จาก document แล้วเก็บไว้ใน notFoundPanel
  const notFoundPanel = document.querySelector('#profile-not-found');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-not-found-title” จาก document แล้วเก็บไว้ใน notFoundTitle
  const notFoundTitle = document.querySelector('#profile-not-found-title');
  // หาส่วนของหน้าเว็บที่ตรงกับ “p” จาก notFoundPanel แล้วเก็บไว้ใน notFoundMessage
  const notFoundMessage = notFoundPanel.querySelector('p');

  // ซ่อนข้อมูลส่วนตัวจนกว่าจะยืนยันบัญชีสำเร็จ
  function hideOwnProfileUntilVerified() {
    // ถ้า isOwnProfile เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!isOwnProfile) return;
    // ตั้ง profileLayout.hidden เป็น true เพื่อซ่อนส่วนนี้
    profileLayout.hidden = true;
    // ปรับค่า profileContentGeneration ด้วย += 1
    profileContentGeneration += 1;
    // เก็บ “” ไว้ใน profileContentUserId
    profileContentUserId = '';
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน currentPosts
    currentPosts = [];
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
    portfolios = [];
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน savedSnapshots
    savedSnapshots = [];
    // เรียก postInteractions.clear()
    postInteractions.clear();
    // ตั้ง notFoundPanel.hidden เป็น false เพื่อแสดงส่วนนี้
    notFoundPanel.hidden = false;
    // ใส่ เรียก uiText() โดยส่ง “กำลังตรวจสอบบัญชี” เป็นข้อความที่แสดงใน notFoundTitle
    notFoundTitle.textContent = uiText('กำลังตรวจสอบบัญชี');
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดข้อมูลโปรไฟล์” เป็นข้อความที่แสดงใน notFoundMessage
    notFoundMessage.textContent = uiText('กำลังโหลดข้อมูลโปรไฟล์');
    // เก็บ null ไว้ใน currentUser
    currentUser = null;
    // เก็บ null ไว้ใน viewedUser
    viewedUser = null;
  }

  // แสดงโปรไฟล์ของเราจากข้อมูลที่ยืนยันแล้ว
  function showVerifiedOwnProfile(profile) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์

    // ถ้า isOwnProfile เป็นค่าว่างหรือ false หรือ profile เป็นค่าว่างหรือ false หรือ store.isCurrentAccountVerified(profile.userId) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!isOwnProfile || !profile || !store.isCurrentAccountVerified(profile.userId)) return;
    // เก็บค่าจาก profile ไว้ใน currentUser
    currentUser = profile;
    // เรียก publicProfiles.getById() โดยส่ง profile.userId แล้วเก็บผลไว้ใน viewedUser
    viewedUser = publicProfiles.getById(profile.userId);
    // ถ้า viewedUser เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!viewedUser) return;
    // ตั้ง profileLayout.hidden เป็น false เพื่อแสดงส่วนนี้
    profileLayout.hidden = false;
    // ตั้ง notFoundPanel.hidden เป็น true เพื่อซ่อนส่วนนี้
    notFoundPanel.hidden = true;
    // ใส่ เรียก uiText() โดยส่ง “ไม่พบผู้ใช้” เป็นข้อความที่แสดงใน notFoundTitle
    notFoundTitle.textContent = uiText('ไม่พบผู้ใช้');
    // ใส่ เรียก uiText() โดยส่ง “ไม่พบโปรไฟล์ที่ตรงกับรหัสผู้ใช้นี้” เป็นข้อความที่แสดงใน notFoundMessage
    notFoundMessage.textContent = uiText('ไม่พบโปรไฟล์ที่ตรงกับรหัสผู้ใช้นี้');
    // เรียก updateProfileHeader() เพื่อแสดง currentUser หรือ viewedUser และเคารพ preferences ของเจ้าของหน้า
    updateProfileHeader();
    // เรียก loadFollowSummary() เพื่อโหลดจำนวนผู้ติดตามและคนที่เราติดตาม
    loadFollowSummary();
    // เรียก loadProfileContent() เพื่ออ่านโพสต์และพอร์ตจาก API โดยไม่ให้ response จากบัญชีก่อนเขียนทับหน้าปัจจุบัน
    loadProfileContent();
  }
  // ถ้า viewedUser เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!viewedUser) {
    // ตั้ง profileLayout.hidden เป็น true เพื่อซ่อนส่วนนี้
    profileLayout.hidden = true;
    // ตั้ง notFoundPanel.hidden เป็น false เพื่อแสดงส่วนนี้
    notFoundPanel.hidden = false;
    // เรียก uiText() โดยส่ง “ไม่พบผู้ใช้ | UniGO!” แล้วเก็บผลไว้ใน document.title
    document.title = uiText('ไม่พบผู้ใช้ | UniGO!');
    // เรียก resolveProfileReady()
    resolveProfileReady();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ถ้า isOwnProfile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!isOwnProfile) {
    document.querySelector('.profile-tabs')?.classList.add('profile-tabs--three');
    document.querySelector('#profile-tab-saved')?.remove();
    document.querySelector('#profile-panel-saved')?.remove();
  }
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tabButtons
  const tabButtons = [...document.querySelectorAll('[data-profile-tab]')];
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tabPanels
  const tabPanels = [...document.querySelectorAll('.profile-panel[role="tabpanel"]')];
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-post-list” จาก document แล้วเก็บไว้ใน postList
  const postList = document.querySelector('#profile-post-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-posts-more” จาก document แล้วเก็บไว้ใน profilePostsMore
  const profilePostsMore = document.querySelector('#profile-posts-more');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-portfolio-list” จาก document แล้วเก็บไว้ใน portfolioList
  const portfolioList = document.querySelector('#profile-portfolio-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-media-list” จาก document แล้วเก็บไว้ใน mediaList
  const mediaList = document.querySelector('#profile-media-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-portfolios-empty” จาก document แล้วเก็บไว้ใน portfolioEmpty
  const portfolioEmpty = document.querySelector('#profile-portfolios-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-portfolios-error” จาก document แล้วเก็บไว้ใน portfolioError
  const portfolioError = document.querySelector('#profile-portfolios-error');
  // เก็บ ค่า window.UniGoPortfolio.options ไว้ใน portfolioOptions
  const portfolioOptions = window.UniGoPortfolio.options;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#saved-items-list” จาก document แล้วเก็บไว้ใน savedList
  const savedList = document.querySelector('#saved-items-list');
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน savedFilters
  const savedFilters = [...document.querySelectorAll('[data-saved-filter]')];
  // หาส่วนของหน้าเว็บที่ตรงกับ “#saved-count” จาก document แล้วเก็บไว้ใน savedCount
  const savedCount = document.querySelector('#saved-count');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#saved-empty” จาก document แล้วเก็บไว้ใน savedEmpty
  const savedEmpty = document.querySelector('#saved-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#saved-error” จาก document แล้วเก็บไว้ใน savedError
  const savedError = document.querySelector('#saved-error');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-status” จาก document แล้วเก็บไว้ใน profileStatus
  const profileStatus = document.querySelector('#profile-status');
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน currentPosts
  let currentPosts = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
  let portfolios = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน savedSnapshots
  let savedSnapshots = [];
  // เก็บ false ไว้ใน postsReadFailed
  let postsReadFailed = false;
  // เก็บ false ไว้ใน portfoliosReadFailed
  let portfoliosReadFailed = false;
  // เก็บ false ไว้ใน profileContentLoaded
  let profileContentLoaded = false;
  // เก็บ 0 ไว้ใน profileContentGeneration
  let profileContentGeneration = 0;
  // เก็บ “” ไว้ใน profileContentUserId
  let profileContentUserId = '';
  // เก็บ 0 ไว้ใน followListGeneration
  let followListGeneration = 0;
  // เก็บ null ไว้ใน profilePostsCursor
  let profilePostsCursor = null;
  // เก็บ false ไว้ใน profilePostsHasMore
  let profilePostsHasMore = false;
  // เก็บ false ไว้ใน profilePostsLoading
  let profilePostsLoading = false;
  // เก็บ “all” ไว้ใน savedFilter
  let savedFilter = 'all';
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน savedPostObjectUrls
  let savedPostObjectUrls = [];
  // เก็บ false ไว้ใน updatingSavedItems
  let updatingSavedItems = false;
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน postImageUrls
  let postImageUrls = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน mediaImageUrls
  let mediaImageUrls = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolioCoverUrls
  let portfolioCoverUrls = [];
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน postInteractions
  const postInteractions = new Map();
  // เก็บ “” ไว้ใน profileCoverUrl
  let profileCoverUrl = '';
  // เก็บ 0 ไว้ใน profileCoverLoad
  let profileCoverLoad = 0;



  // คืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
  function revokeUrls(urls) {
    // ค่าที่รับมา: urls

    // ทำคำสั่งด้านในทีละรายการของ urls
    urls.forEach((url) => URL.revokeObjectURL(url));
    // เก็บ 0 ไว้ใน urls.length
    urls.length = 0;
  }

  // คืนสถานะ like และความคิดเห็นจาก model ในหน่วยความจำแทนการอ่านจากการ์ด
  function getPostInteraction(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ถ้า postInteractions.has(post.id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!postInteractions.has(post.id)) {
      // เรียก postInteractions.set() โดยส่ง post.id, { likes: Number(post.likes) || 0, liked: post.isLikedByMe === true, comments: Number(post.comme
      postInteractions.set(post.id, { likes: Number(post.likes) || 0, liked: post.isLikedByMe === true, comments: Number(post.comments) || 0, replies: [] });
    }
    // ส่ง เรียก postInteractions.get() โดยส่ง post.id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return postInteractions.get(post.id);
  }

  // ซิงก์ปุ่มบันทึกพอร์ต ส่วนโพสต์ใช้ปุ่มบันทึกกลางของหน้าฟีด
  function syncProfileBookmarkButtons() {
    // ทำคำสั่งด้านในทีละรายการของ portfolioList.querySelectorAll('.saved-portfolio-bookmark-button')
    portfolioList.querySelectorAll('.saved-portfolio-bookmark-button').forEach((button) => {
      // เรียก button.closest() โดยส่ง “.portfolio-card” แล้วเก็บผลไว้ใน card
      const card = button.closest('.portfolio-card');
      // เก็บ ผลตรวจเงื่อนไข card เป็นจริงหรือมีค่า และ store.hasSavedItem('portfolio', card.dataset.portfolioId) เป็นจริงหรือมีค่า ไว้ใน saved
      const saved = card && store.hasSavedItem('portfolio', card.dataset.portfolioId);
      // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(Boolean(saved))
      button.setAttribute('aria-pressed', String(Boolean(saved)));
      // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiFormat`${saved ? uiText('ยกเลิกบันทึก') : uiText('บันทึก')}พอร์ต`
      button.setAttribute('aria-label', uiFormat`${saved ? uiText('ยกเลิกบันทึก') : uiText('บันทึก')}พอร์ต`);
    });
  }

  // แสดง currentUser หรือ viewedUser และเคารพ preferences ของเจ้าของหน้า
  function updateProfileHeader(state = store.getState()) {
    // ค่าที่รับมา: state = สถานะปัจจุบัน

    // เก็บ ค่าที่เลือกตามเงื่อนไข isOwnProfile เป็นจริงหรือมีค่า ไว้ใน verifiedProfile
    const verifiedProfile = isOwnProfile ? store.getVerifiedCurrentProfile() : null;
    // ถ้า isOwnProfile เป็นจริงหรือมีค่า และ verifiedProfile เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (isOwnProfile && !verifiedProfile) return;
    // ถ้า isOwnProfile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (isOwnProfile) {
      // เก็บค่าจาก verifiedProfile ไว้ใน currentUser
      currentUser = verifiedProfile;
      // เรียก publicProfiles.getById() โดยส่ง verifiedProfile.userId แล้วเก็บผลไว้ใน viewedUser
      viewedUser = publicProfiles.getById(verifiedProfile.userId);
    }
    // เก็บ ค่าที่เลือกตามเงื่อนไข isOwnProfile เป็นจริงหรือมีค่า ไว้ใน profile
    const profile = isOwnProfile ? verifiedProfile : viewedUser;
    // เก็บ ค่าที่เลือกตามเงื่อนไข isOwnProfile เป็นจริงหรือมีค่า ไว้ใน preferences
    const preferences = isOwnProfile ? state.preferences : viewedUser.preferences || {};
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน document.title
    document.title = `${publicProfiles.getDisplayName(profile)} | UniGO!`;
    // ใส่ เรียก publicProfiles.getDisplayName() โดยส่ง profile เป็นข้อความที่แสดงใน document.querySelector('#profile-display-name')
    document.querySelector('#profile-display-name').textContent = publicProfiles.getDisplayName(profile);
    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน document.querySelector('#profile-username')
    document.querySelector('#profile-username').textContent = `@${profile.username}`;
    // ใส่ ค่า profile.role เป็นข้อความที่แสดงใน document.querySelector('#profile-role')
    document.querySelector('#profile-role').textContent = profile.role;
    // เก็บ ค่า profile.role ไว้ใน document.querySelector('#profile-role').dataset.role
    document.querySelector('#profile-role').dataset.role = profile.role;
    // ใส่ ค่า profile.bio ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน document.querySelector('#profile-bio')
    document.querySelector('#profile-bio').textContent = profile.bio || '';
    // ใส่ เรียก String() โดยส่ง profile.followingCount เป็นข้อความที่แสดงใน document.querySelector('#profile-following')
    document.querySelector('#profile-following').textContent = String(profile.followingCount);
    // ใส่ เรียก String() โดยส่ง profile.followerCount เป็นข้อความที่แสดงใน document.querySelector('#profile-followers')
    document.querySelector('#profile-followers').textContent = String(profile.followerCount);
    // กำหนดว่าจะแสดงหรือซ่อน document.querySelector('#profile-connections') ตาม preferences.showConnections === false
    document.querySelector('#profile-connections').hidden = preferences.showConnections === false;
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-education” จาก document แล้วเก็บไว้ใน education
    const education = document.querySelector('#profile-education');
    // ใส่ ค่า profile.education ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน education
    education.textContent = profile.education || '';
    // ถ้า preferences.showEducationOnProfile ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ profile.education มีค่าให้แสดง education ถ้าค่าว่างหรือ false ให้ซ่อน
    education.hidden = !preferences.showEducationOnProfile || !profile.education;
    // ถ้า isOwnProfile มีค่าให้แสดง document.querySelector('#open-edit-profile') ถ้าค่าว่างหรือ false ให้ซ่อน
    document.querySelector('#open-edit-profile').hidden = !isOwnProfile;
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-avatar” จาก document แล้วเก็บไว้ใน avatar
    const avatar = document.querySelector('#profile-avatar');
    // กำหนดคุณสมบัติ “aria-label” ของ avatar เป็น uiFormat`รูปโปรไฟล์ของ ${publicProfiles.getDisplayName(profile)}`
    avatar.setAttribute('aria-label', uiFormat`รูปโปรไฟล์ของ ${publicProfiles.getDisplayName(profile)}`);
    // เรียก publicProfiles.renderAvatar() โดยส่ง avatar, profile
    publicProfiles.renderAvatar(avatar, profile);
    // เรียก renderProfileCover() เพื่อรูปปกใช้ URL ของบัญชีก่อนรูปในเครื่อง แบบเดียวกับหน้าต่างแก้ไข
    renderProfileCover(profile);
  }

  // เก็บ null ไว้ใน currentFollowSummary
  let currentFollowSummary = null;
  // โหลดจำนวนผู้ติดตามและคนที่เราติดตาม
  async function loadFollowSummary() {
    // เรียก String() โดยส่ง viewedUser?.userId || '' แล้วเก็บผลไว้ใน profileId
    const profileId = String(viewedUser?.userId || '');
    // ถ้า /^\d+$/.test(profileId) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!/^\d+$/.test(profileId)) return;
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-follow-button” จาก document แล้วเก็บไว้ใน followButton
    const followButton = document.querySelector('#profile-follow-button');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก window.UniGoSocialApi.getFollowSummary() โดยส่ง profileId และรอให้เสร็จ แล้วเก็บผลไว้ใน summary
      const summary = await window.UniGoSocialApi.getFollowSummary(profileId);
      // ถ้า String(viewedUser?.userId || '') ไม่เท่ากับ profileId ให้จบฟังก์ชันตรงนี้
      if (String(viewedUser?.userId || '') !== profileId) return;
      // เก็บค่าจาก summary ไว้ใน currentFollowSummary
      currentFollowSummary = summary;
      // ใส่ เรียก String() โดยส่ง summary.followerCount เป็นข้อความที่แสดงใน document.querySelector('#profile-followers')
      document.querySelector('#profile-followers').textContent = String(summary.followerCount);
      // ใส่ เรียก String() โดยส่ง summary.followingCount เป็นข้อความที่แสดงใน document.querySelector('#profile-following')
      document.querySelector('#profile-following').textContent = String(summary.followingCount);
      // ถ้า followButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (followButton) {
        // เก็บ store.getVerifiedCurrentUserId?.() ไว้ใน viewerId
        const viewerId = store.getVerifiedCurrentUserId?.();
        // กำหนดว่าจะแสดงหรือซ่อน followButton ตาม ค่าใน isOwnProfile ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ viewerId ถ้าเป็นค่าว่างหรือ false จึงใช้ viewerId === profileId
        followButton.hidden = isOwnProfile || !viewerId || viewerId === profileId;
        // ตั้ง followButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
        followButton.disabled = false;
        // ใส่ ค่าที่เลือกตามเงื่อนไข summary.isFollowing เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน followButton
        followButton.textContent = summary.isFollowing ? uiText('กำลังติดตาม') : uiText('ติดตาม');
        // กำหนดคุณสมบัติ “aria-pressed” ของ followButton เป็น String(summary.isFollowing === true)
        followButton.setAttribute('aria-pressed', String(summary.isFollowing === true));
      }
    } catch {
      // ถ้า followButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (followButton) followButton.hidden = true;
      // ใส่ เรียก uiText() โดยส่ง “โหลดจำนวนผู้ติดตามไม่ได้” เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = uiText('โหลดจำนวนผู้ติดตามไม่ได้');
    }
  }

  // แสดงรายชื่อผู้ติดตามหรือคนที่กำลังติดตาม
  async function showFollowList(kind, cursor, append = false) {
    // ค่าที่รับมา: kind / cursor = จุดเริ่มต้นของรายการหน้าถัดไป / append

    // เรียก String() โดยส่ง viewedUser?.userId || '' แล้วเก็บผลไว้ใน targetId
    const targetId = String(viewedUser?.userId || '');
    // ถ้า /^\d+$/.test(targetId) เป็นค่าว่างหรือ false หรือ ['followers', 'following'].includes(kind) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!/^\d+$/.test(targetId) || !['followers', 'following'].includes(kind)) return;
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-follow-list” จาก document แล้วเก็บไว้ใน panel
    const panel = document.querySelector('#profile-follow-list');
    // ถ้า append เป็นจริงหรือมีค่า และ panel.dataset.kind ไม่เท่ากับ kind ให้จบฟังก์ชันตรงนี้
    if (append && panel.dataset.kind !== kind) return;
    // เก็บ ++followListGeneration ไว้ใน generation
    const generation = ++followListGeneration;
    // ตั้ง panel.hidden เป็น false เพื่อแสดงส่วนนี้
    panel.hidden = false;
    // เก็บค่าจาก kind ไว้ใน panel.dataset.kind
    panel.dataset.kind = kind;
    // กำหนดคุณสมบัติ “aria-busy” ของ panel เป็น “true”
    panel.setAttribute('aria-busy', 'true');
    // ถ้า append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!append) panel.replaceChildren();
    panel.querySelector('[data-follow-status]')?.remove();
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
    const status = document.createElement('p');
    // เก็บ “true” ไว้ใน status.dataset.followStatus
    status.dataset.followStatus = 'true';
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดรายชื่อ…” เป็นข้อความที่แสดงใน status
    status.textContent = uiText('กำลังโหลดรายชื่อ…');
    // เพิ่ม status ลงใน panel
    panel.append(status);
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก window.UniGoSocialApi.listFollow() โดยส่ง targetId, kind, { limit: 20, cursor } และรอให้เสร็จ แล้วเก็บผลไว้ใน page
      const page = await window.UniGoSocialApi.listFollow(targetId, kind, { limit: 20, cursor });
      // ถ้า generation ไม่เท่ากับ followListGeneration หรือ String(viewedUser?.userId || '') ไม่เท่ากับ targetId หรือ panel.dataset.kind ไม่เท่ากับ kind ให้จบฟังก์ชันตรงนี้
      if (generation !== followListGeneration || String(viewedUser?.userId || '') !== targetId || panel.dataset.kind !== kind) return;
      // นำ status ออกจากองค์ประกอบแม่หรือรายการเดิม
      status.remove();
      // เก็บ ค่า page[kind] ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน rows
      const rows = page[kind] || [];
      // ทำคำสั่งด้านในทีละรายการของ rows
      rows.forEach((entry) => {
        // เก็บ ค่า entry.user ไว้ใน user
        const user = entry.user;
        // ถ้า user เป็นค่าว่างหรือ false หรือ typeof user.id ไม่เท่ากับ “string” ให้จบฟังก์ชันตรงนี้
        if (!user || typeof user.id !== 'string') return;
        // เก็บ 'profile.html?user=' + encodeURIComponent(user.id) ไว้ใน href
        const href = 'profile.html?user=' + encodeURIComponent(user.id);
        // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
        const row = document.createElement('div');
        // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
        row.className = 'profile-follow-user';
        // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
        const avatar = document.createElement('a');
        // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
        avatar.className = 'avatar avatar-user profile-follow-user-avatar';
        // กำหนดลิงก์ของ avatar เป็น ค่าใน href
        avatar.href = href;
        // กำหนดคุณสมบัติ “aria-label” ของ avatar เป็น uiFormat`โปรไฟล์ของ ${user.displayName || user.username}`
        avatar.setAttribute('aria-label', uiFormat`โปรไฟล์ของ ${user.displayName || user.username}`);
        // เรียก window.UniGoPublicProfiles.renderAvatar() โดยส่ง avatar, { userId: user.id, username: user.username, displayName: user.displayName || '', avatarUrl: use
        window.UniGoPublicProfiles.renderAvatar(avatar, {
          userId: user.id, username: user.username, displayName: user.displayName || '', avatarUrl: user.avatarUrl || ''
        });
        // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน identity
        const identity = document.createElement('a');
        // กำหนดคลาสให้ identity เพื่อใช้จัดหน้าตาด้วย CSS
        identity.className = 'profile-follow-user-identity';
        // กำหนดลิงก์ของ identity เป็น ค่าใน href
        identity.href = href;
        // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน name
        const name = document.createElement('strong');
        // ใส่ ค่า user.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า user.username เป็นข้อความที่แสดงใน name
        name.textContent = user.displayName || user.username;
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
        const username = document.createElement('span');
        // ใส่ '@' + user.username เป็นข้อความที่แสดงใน username
        username.textContent = '@' + user.username;
        // เพิ่ม name, username ลงใน identity
        identity.append(name, username);
        // เพิ่ม avatar, identity ลงใน row
        row.append(avatar, identity);
        // เพิ่ม row ลงใน panel
        panel.append(row);
      });
      panel.querySelector('[data-follow-more]')?.remove();
      // ถ้า page.hasMore เป็นจริงหรือมีค่า และ page.nextCursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (page.hasMore && page.nextCursor) {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน more
        const more = document.createElement('button');
        // เปลี่ยนชนิดของ more เป็น “button”
        more.type = 'button';
        // เก็บ “true” ไว้ใน more.dataset.followMore
        more.dataset.followMore = 'true';
        // ใส่ เรียก uiText() โดยส่ง “โหลดเพิ่มเติม” เป็นข้อความที่แสดงใน more
        more.textContent = uiText('โหลดเพิ่มเติม');
        // เมื่อกดที่ more ให้ทำคำสั่งในฟังก์ชันด้านใน
        more.addEventListener('click', async () => {
          // ถ้า more.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
          if (more.disabled) return;
          // ตั้ง more.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
          more.disabled = true;
          // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
          try { await showFollowList(kind, page.nextCursor, true); }
          finally { if (more.isConnected) more.disabled = false; }
        });
        // เพิ่ม more ลงใน panel
        panel.append(more);
      }
      // ถ้า rows.length เป็นค่าว่างหรือ false และ append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!rows.length && !append) {
        // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน empty
        const empty = document.createElement('p');
        // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีรายชื่อ” เป็นข้อความที่แสดงใน empty
        empty.textContent = uiText('ยังไม่มีรายชื่อ');
        // เพิ่ม empty ลงใน panel
        panel.append(empty);
      }
    } catch (error) {
      // ถ้า generation ไม่เท่ากับ followListGeneration หรือ String(viewedUser?.userId || '') ไม่เท่ากับ targetId ให้จบฟังก์ชันตรงนี้
      if (generation !== followListGeneration || String(viewedUser?.userId || '') !== targetId) return;
      // ใส่ ค่าที่เลือกตามเงื่อนไข Number.isInteger(error?.status) เป็นจริงหรือมีค่า และ error.status มากกว่า 0 เป็นข้อความที่แสดงใน status
      status.textContent = Number.isInteger(error?.status) && error.status > 0
        ? uiFormat`โหลดรายชื่อไม่ได้ (HTTP ${error.status})`
        : uiText('เชื่อมต่อเพื่อโหลดรายชื่อไม่ได้');
    } finally {
      // ถ้า generation เท่ากับ followListGeneration ให้ทำคำสั่งในเงื่อนไขนี้
      if (generation === followListGeneration) panel.setAttribute('aria-busy', 'false');
    }
  }

  // รูปปกใช้ URL ของบัญชีก่อนรูปในเครื่อง แบบเดียวกับหน้าต่างแก้ไข
  async function renderProfileCover(profile) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์

    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-cover” จาก document แล้วเก็บไว้ใน cover
    const cover = document.querySelector('#profile-cover');
    // เก็บ ++profileCoverLoad ไว้ใน token
    const token = ++profileCoverLoad;
    // ถ้า profileCoverUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (profileCoverUrl) URL.revokeObjectURL(profileCoverUrl);
    // เก็บ “” ไว้ใน profileCoverUrl
    profileCoverUrl = '';
    cover.querySelector('img')?.remove();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ค่า profile.coverUrl ไว้ใน source
      const source = profile.coverUrl;
      // ถ้า source เป็นค่าว่างหรือ false หรือ token ไม่เท่ากับ profileCoverLoad หรือ cover.isConnected เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!source || token !== profileCoverLoad || !cover.isConnected) return;
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // ถ้า typeof source เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof source === 'string') image.src = source;
      else { profileCoverUrl = URL.createObjectURL(source); image.src = profileCoverUrl; }
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // กำหนดคุณสมบัติ “aria-hidden” ของ image เป็น “true”
      image.setAttribute('aria-hidden', 'true');
      // เพิ่ม image ลงใน cover
      cover.append(image);
    } catch {
      // ใช้พื้นหลังสีน้ำเงินเมื่ออ่านรูปปกไม่สำเร็จ
    }
  }

  // ใช้การ์ดเดียวกับหน้าฟีด พร้อมรูปหลายภาพและปุ่มชุดเดียวกัน
  function createProfilePost(post, objectUrls = postImageUrls) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์ / objectUrls

    // เรียก publicProfiles.getById() โดยส่ง post.authorId แล้วเก็บผลไว้ใน author
    const author = publicProfiles.getById(post.authorId);
    // เรียก getPostInteraction() เพื่อคืนสถานะ like และความคิดเห็นจาก model ในหน่วยความจำแทนการอ่านจากการ์ด แล้วเก็บผลไว้ใน interaction
    const interaction = getPostInteraction(post);
    // เก็บ ค่าที่เลือกตามเงื่อนไข post.imageBlob เป็นจริงหรือมีค่า ไว้ใน images
    const images = post.imageBlob ? [post.imageBlob] : (post.images || (post.image ? [post.image] : []));
    // แปลงแต่ละรายการใน images แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน imageSources
    const imageSources = images.map(image => {
      // ถ้า image instanceof Blob เป็นค่าว่างหรือ false ให้ส่ง image กลับไปทันที
      if (!(image instanceof Blob)) return image;
      // สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง แล้วเก็บไว้ใน url
      const url = URL.createObjectURL(image);
      // เพิ่ม url ต่อท้ายรายการ objectUrls
      objectUrls.push(url);
      // ส่งค่าใน url กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return url;
    });
    // เรียก createPost() โดยส่ง { ...post, images: imageSources, name: author ? publicProfiles.getDisplayName(author) : post.na แล้วเก็บผลไว้ใน card
    const card = createPost({ ...post, images: imageSources,
      name: author ? publicProfiles.getDisplayName(author) : post.name,
      role: author?.role || post.role,
      likes: interaction.likes, comments: interaction.comments,
    });
    // เพิ่มคลาส “profile-post” ของ card เพื่ออัปเดตหน้าตาหรือสถานะ
    card.classList.add('profile-post');
    // เก็บ ค่า post.id ไว้ใน card.dataset.postId
    card.dataset.postId = post.id;
    // หาส่วนของหน้าเว็บที่ตรงกับ “.like-button” จาก card แล้วเก็บไว้ใน like
    const like = card.querySelector('.like-button');
    // กำหนดคุณสมบัติ “aria-pressed” ของ like เป็น String(interaction.liked)
    like.setAttribute('aria-pressed', String(interaction.liked));
    // กำหนดลิงก์ของ like.querySelector('img') เป็น ค่าที่เลือกตามเงื่อนไข interaction.liked เป็นจริงหรือมีค่า
    like.querySelector('img').src = interaction.liked ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
    // ทำคำสั่งด้านในทีละรายการของ interaction.replies
    interaction.replies.forEach(message => card.querySelector('.comment-list').append(
      publicProfiles.createComment(store.getVerifiedCurrentProfile(), message.text, message.createdAt)));
    // ส่งค่าใน card กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return card;
  }

  // วาดเฉพาะโพสต์ที่ authorId ตรงกับ viewedUser
  function renderProfilePosts() {
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('post:close-detail'));
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(postImageUrls);
    // เก็บ ค่า viewedUser.userId ไว้ใน userId
    const userId = viewedUser.userId;
    // เก็บ เรียงลำดับ currentPosts.filter((post) => post.authorId === userId) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน ownPosts
    const ownPosts = currentPosts.filter((post) => post.authorId === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    // แทนเนื้อหาเดิมของ postList ด้วย ...ownPosts.map(post => createProfilePost(post))
    postList.replaceChildren(...ownPosts.map(post => createProfilePost(post)));
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-posts-empty” จาก document แล้วเก็บไว้ใน empty
    const empty = document.querySelector('#profile-posts-empty');
    // ใส่ ค่าที่เลือกตามเงื่อนไข isOwnProfile เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน empty
    empty.textContent = isOwnProfile ? uiText('แชร์เรื่องราวของคุณสิ') : uiText('ผู้ใช้นี้ยังไม่มีโพสต์');
    // กำหนดว่าจะแสดงหรือซ่อน empty ตาม ownPosts.length > 0
    empty.hidden = ownPosts.length > 0;
    // ถ้า profilePostsHasMore มีค่าให้แสดง profilePostsMore ถ้าค่าว่างหรือ false ให้ซ่อน
    profilePostsMore.hidden = !profilePostsHasMore;
    // เปิดหรือปิด profilePostsMore ตาม ค่าใน profilePostsLoading
    profilePostsMore.disabled = profilePostsLoading;
  }

  // ใช้การ์ดพอร์ตเดียวกับหน้าหลัก ทั้งรูป A4 ชื่อ โรล หัวใจ และปุ่มบันทึก
  function createOwnedPortfolio(portfolio) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต

    // ส่ง เรียก window.UniGoPortfolio.createCard() โดยส่ง portfolio, portfolioCoverUrls กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return window.UniGoPortfolio.createCard(portfolio, portfolioCoverUrls);
  }

  // สร้างไอคอน bookmark ที่แยกจากปุ่มหัวใจ
  function createBookmarkIcon() {
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน icon
    const icon = document.createElement('span');
    // กำหนดคลาสให้ icon เพื่อใช้จัดหน้าตาด้วย CSS
    icon.className = 'saved-bookmark-icon';
    // กำหนดคุณสมบัติ “aria-hidden” ของ icon เป็น “true”
    icon.setAttribute('aria-hidden', 'true');
    // ส่งค่าใน icon กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return icon;
  }

  // แสดงเฉพาะพอร์ตที่ authorId ตรงกับผู้ใช้ที่กำลังดู
  function renderOwnedPortfolios() {
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(portfolioCoverUrls);
    // เก็บ ค่า viewedUser.userId ไว้ใน userId
    const userId = viewedUser.userId;
    // เก็บ เรียงลำดับ portfolios.filter((portfolio) => portfolio && (portfolio.authorId || portfolio.author?.id) === ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน ownedItems
    const ownedItems = portfolios.filter((portfolio) => portfolio && (portfolio.authorId || portfolio.author?.id) === userId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    // คัดรายการใน ownedItems.map(createOwnedPortfolio) ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน cards
    const cards = ownedItems.map(createOwnedPortfolio).filter(Boolean);
    // แทนเนื้อหาเดิมของ portfolioList ด้วย ...cards
    portfolioList.replaceChildren(...cards);
    // ถ้า isOwnProfile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (isOwnProfile) {
      // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
      const link = document.createElement('a');
      // กำหนดลิงก์ของ link เป็น “Portfolio.html”
      link.href = 'Portfolio.html';
      // ใส่ เรียก uiText() โดยส่ง “ไปที่ Portfolio Hub” เป็นข้อความที่แสดงใน link
      link.textContent = uiText('ไปที่ Portfolio Hub');
      // แทนเนื้อหาเดิมของ portfolioEmpty ด้วย uiText('คุณยังไม่ได้โพสต์พอร์ตโฟลิโอ'), document.createElement('br'), link
      portfolioEmpty.replaceChildren(uiText('คุณยังไม่ได้โพสต์พอร์ตโฟลิโอ'), document.createElement('br'), link);
    } else {
      // ใส่ เรียก uiText() โดยส่ง “ผู้ใช้นี้ยังไม่มีพอร์ตโฟลิโอ” เป็นข้อความที่แสดงใน portfolioEmpty
      portfolioEmpty.textContent = uiText('ผู้ใช้นี้ยังไม่มีพอร์ตโฟลิโอ');
    }
    // กำหนดว่าจะแสดงหรือซ่อน portfolioEmpty ตาม cards.length > 0
    portfolioEmpty.hidden = cards.length > 0;
    // ถ้า portfoliosReadFailed เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!portfoliosReadFailed) portfolioError.hidden = true;
  }

  // คืนข้อความและต้นฉบับจากรายการตามชนิดกับ stable ID
  function getSavedItemInfo(item) {
    // ค่าที่รับมา: item

    // เก็บ ออบเจ็กต์ที่รวม post, portfolio, exam ไว้ใน typeLabels
    const typeLabels = { post: 'โพสต์', portfolio: uiText('พอร์ตโฟลิโอ'), exam: 'ข้อสอบ' };
    // เก็บ ออบเจ็กต์ที่รวม post, portfolio, exam ไว้ใน sources
    const sources = { post: 'Social Feed', portfolio: 'Portfolio Hub', exam: 'Exam Library' };
    // เก็บ null ไว้ใน source
    let source = null;
    // เก็บ “” ไว้ใน title
    let title = '';
    // เก็บ “” ไว้ใน summary
    let summary = '';

    // ถ้า item.type เท่ากับ “post” ให้ทำคำสั่งในเงื่อนไขนี้
    if (item.type === 'post') {
      // หาตัวแรกใน currentPosts ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ null แล้วเก็บไว้ใน source
      source = currentPosts.find((post) => post.id === item.itemId) || null;
      // ถ้า source เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (source) {
        // เก็บ ค่าที่เลือกตามเงื่อนไข source.text เป็นจริงหรือมีค่า และ source.text.trim() เป็นจริงหรือมีค่า ไว้ใน title
        title = source.text && source.text.trim()
          ? source.text.trim()
          : (source.imageBlob || source.image ? uiText('โพสต์รูปภาพ') : 'โพสต์');
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน summary
        summary = `${source.name || source.username || uiText('ไม่ระบุผู้เขียน')} · ${sources.post}`;
      }
    } else if (item.type === 'portfolio') {
      // หาตัวแรกใน portfolios ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ null แล้วเก็บไว้ใน source
      source = portfolios.find((portfolio) => portfolio && portfolio.id === item.itemId) || null;
      // ถ้า source เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (source) {
        // หาตัวแรกใน portfolioOptions.universities ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน university
        const university = portfolioOptions.universities.find((entry) => entry.id === source.universityId);
        // หาตัวแรกใน portfolioOptions.faculties ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน faculty
        const faculty = portfolioOptions.faculties.find((entry) => entry.id === source.facultyId);
        // เรียก publicProfiles.getById() โดยส่ง source.authorId || source.author?.id แล้วเก็บผลไว้ใน ownerProfile
        const ownerProfile = publicProfiles.getById(source.authorId || source.author?.id);
        // เก็บ ค่าที่เลือกตามเงื่อนไข ownerProfile เป็นจริงหรือมีค่า ไว้ใน owner
        const owner = ownerProfile ? publicProfiles.getDisplayName(ownerProfile)
          : source.author && typeof source.author.displayName === 'string' && source.author.displayName.trim()
            ? source.author.displayName.trim() : uiText('ผู้สร้างไม่ระบุชื่อ');
        // เก็บ ค่าที่เลือกตามเงื่อนไข typeof source.caption เท่ากับ “string” และ source.caption.trim() เป็นจริงหรือมีค่า ไว้ใน title
        title = typeof source.caption === 'string' && source.caption.trim()
          ? source.caption.trim()
          : faculty ? uiFormat`ผลงาน ${faculty.name}` : university ? uiFormat`ผลงาน ${university.name}` : uiText('พอร์ตโฟลิโอ');
        // รวมข้อความใน [owner, university && university.name, faculty && faculty.name, sources.portfolio].filter(Boole โดยคั่นด้วย “ · ” แล้วเก็บไว้ใน summary
        summary = [owner, university && university.name, faculty && faculty.name, sources.portfolio].filter(Boolean).join(' · ');
      }
    }

    // ถ้า item.type เท่ากับ “exam” ให้ทำคำสั่งในเงื่อนไขนี้
    if (item.type === 'exam') {
      // หาตัวแรกใน savedSnapshots ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ null แล้วเก็บไว้ใน source
      source = savedSnapshots.find((entry) => entry.type === 'exam' && entry.id === item.itemId) || null;
      // ถ้า source เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (source) {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { if (new URL(source.url).protocol !== 'https:') source = null; } catch { source = null; }
      }
      // ถ้า source เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (source) { title = source.title; summary = source.detail || 'ข้อสอบ'; }
    }
    // เก็บ ค่าที่เลือกตามเงื่อนไข source เป็นจริงหรือมีค่า ไว้ใน unavailableReason
    const unavailableReason = source ? '' : item.type === 'post' && postsReadFailed
      ? uiText('ยังอ่านโพสต์ต้นฉบับไม่สำเร็จ')
      : item.type === 'portfolio' && portfoliosReadFailed
        ? uiText('ยังอ่านพอร์ตต้นฉบับไม่สำเร็จ')
        : uiFormat`เนื้อหา ${typeLabels[item.type] || uiText('รายการ')} ไม่พร้อมใช้งาน`;
    // ถ้า source เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!source) {
      // เก็บค่าจาก unavailableReason ไว้ใน title
      title = unavailableReason;
      // เก็บ ค่า sources[item.type] ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “แหล่งข้อมูล” ไว้ใน summary
      summary = sources[item.type] || uiText('แหล่งข้อมูล');
    }
    // ส่ง ออบเจ็กต์ที่รวม source, title, summary, sourceLabel, typeLabel, unavailableReason กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { source, title, summary, sourceLabel: sources[item.type] || uiText('แหล่งข้อมูล'), typeLabel: typeLabels[item.type] || uiText('รายการ'), unavailableReason };
  }

  // สร้างแถวรายการที่บันทึกโดยแยกปุ่มเปิดและปุ่มยกเลิก bookmark
  function createSavedItemRow(item) {
    // ค่าที่รับมา: item

    // เรียก getSavedItemInfo() เพื่อคืนข้อความและต้นฉบับจากรายการตามชนิดกับ stable ID แล้วเก็บผลไว้ใน info
    const info = getSavedItemInfo(item);
    // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement('article');
    // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
    row.className = 'saved-row';
    // เก็บ ค่า item.type ไว้ใน row.dataset.savedType
    row.dataset.savedType = item.type;
    // เก็บ ค่า item.itemId ไว้ใน row.dataset.savedItemId
    row.dataset.savedItemId = item.itemId;
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน icon
    const icon = document.createElement('span');
    // กำหนดคลาสให้ icon เพื่อใช้จัดหน้าตาด้วย CSS
    icon.className = 'saved-item-icon';
    // กำหนดคุณสมบัติ “aria-hidden” ของ icon เป็น “true”
    icon.setAttribute('aria-hidden', 'true');
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน iconImage
    const iconImage = document.createElement('img');
    // เก็บ “” ไว้ใน iconImage.alt
    iconImage.alt = '';
    // กำหนดลิงก์ของ iconImage เป็น ค่าที่เลือกตามเงื่อนไข item.type เท่ากับ “post”
    iconImage.src = item.type === 'post' ? 'assets/icons/home-outline.svg'
      : item.type === 'portfolio' ? 'assets/icons/portfolio.svg' : 'assets/icons/exam.svg';
    // เพิ่ม iconImage ลงใน icon
    icon.append(iconImage);

    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน open
    const open = document.createElement('button');
    // เปลี่ยนชนิดของ open เป็น “button”
    open.type = 'button';
    // กำหนดคลาสให้ open เพื่อใช้จัดหน้าตาด้วย CSS
    open.className = 'saved-open-button';
    // เปิดหรือปิด open ตาม ค่าตรงข้ามของ info.source
    open.disabled = !info.source;
    // กำหนดคุณสมบัติ “aria-label” ของ open เป็น info.source ? uiFormat`เปิด${info.typeLabel} ${info.title}` : info.unavailableReason
    open.setAttribute('aria-label', info.source ? uiFormat`เปิด${info.typeLabel} ${info.title}` : info.unavailableReason);
    // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
    const title = document.createElement('strong');
    // กำหนดคลาสให้ title เพื่อใช้จัดหน้าตาด้วย CSS
    title.className = 'saved-item-title';
    // ใส่ ค่า info.title เป็นข้อความที่แสดงใน title
    title.textContent = info.title;
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน summary
    const summary = document.createElement('span');
    // กำหนดคลาสให้ summary เพื่อใช้จัดหน้าตาด้วย CSS
    summary.className = 'saved-item-summary';
    // ใส่ ค่า info.summary เป็นข้อความที่แสดงใน summary
    summary.textContent = info.summary;
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน sourceLabel
    const sourceLabel = document.createElement('span');
    // กำหนดคลาสให้ sourceLabel เพื่อใช้จัดหน้าตาด้วย CSS
    sourceLabel.className = 'saved-item-source';
    // ใส่ ค่า info.sourceLabel เป็นข้อความที่แสดงใน sourceLabel
    sourceLabel.textContent = info.sourceLabel;
    // เพิ่ม title, summary, sourceLabel ลงใน open
    open.append(title, summary, sourceLabel);

    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน remove
    const remove = document.createElement('button');
    // เปลี่ยนชนิดของ remove เป็น “button”
    remove.type = 'button';
    // กำหนดคลาสให้ remove เพื่อใช้จัดหน้าตาด้วย CSS
    remove.className = 'saved-remove-button';
    // กำหนดคุณสมบัติ “aria-pressed” ของ remove เป็น “true”
    remove.setAttribute('aria-pressed', 'true');
    // กำหนดคุณสมบัติ “aria-label” ของ remove เป็น uiFormat`ยกเลิกบันทึก${info.typeLabel} ${info.source ? info.title : uiText('ที่ไม่พร้อมใช้งาน')
    remove.setAttribute('aria-label', uiFormat`ยกเลิกบันทึก${info.typeLabel} ${info.source ? info.title : uiText('ที่ไม่พร้อมใช้งาน')}`);
    // เพิ่ม createBookmarkIcon() ลงใน remove
    remove.append(createBookmarkIcon());
    // เพิ่ม icon, open, remove ลงใน row
    row.append(icon, open, remove);
    // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return row;
  }

  // วาดรายการตามตัวกรองและเรียงด้วยเวลาที่บันทึกล่าสุด
  function renderSavedItems() {
    // ถ้า isOwnProfile เป็นค่าว่างหรือ false หรือ savedList เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!isOwnProfile || !savedList) return;
    // ล้างเนื้อหาที่อยู่ภายใน savedList
    savedList.replaceChildren();
    // ตั้ง savedError.hidden เป็น true เพื่อซ่อนส่วนนี้
    savedError.hidden = true;
    // ถ้า profileContentLoaded เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!profileContentLoaded) {
      // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดรายการที่บันทึก…” เป็นข้อความที่แสดงใน savedCount
      savedCount.textContent = uiText('กำลังโหลดรายการที่บันทึก…');
      // ตั้ง savedEmpty.hidden เป็น true เพื่อซ่อนส่วนนี้
      savedEmpty.hidden = true;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เตรียมตัวแปร items ไว้รับค่าภายหลัง
    let items;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ เรียงลำดับ store.getSavedItems() ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน items
      items = store.getSavedItems().sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
    } catch {
      // ล้างข้อความที่แสดงใน savedCount
      savedCount.textContent = '';
      // ตั้ง savedEmpty.hidden เป็น true เพื่อซ่อนส่วนนี้
      savedEmpty.hidden = true;
      // ใส่ เรียก uiText() โดยส่ง “อ่านรายการที่บันทึกไม่สำเร็จ” เป็นข้อความที่แสดงใน savedError
      savedError.textContent = uiText('อ่านรายการที่บันทึกไม่สำเร็จ');
      // ตั้ง savedError.hidden เป็น false เพื่อแสดงส่วนนี้
      savedError.hidden = false;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ค่าที่เลือกตามเงื่อนไข savedFilter เท่ากับ “all” ไว้ใน visible
    const visible = savedFilter === 'all' ? items : items.filter((item) => item.type === savedFilter);
    // ทำคำสั่งด้านในทีละรายการของ visible
    visible.forEach((item) => savedList.append(createSavedItemRow(item)));
    // ใส่ uiFormat`${visible.length} รายการ` เป็นข้อความที่แสดงใน savedCount
    savedCount.textContent = uiFormat`${visible.length} รายการ`;
    // ใส่ ค่า { all: uiText('ยังไม่มีรายการที่บันทึก'), post: uiText('ยังไม่มีโพสต์ที่บันทึก'), portfolio: ui[savedFilter] เป็นข้อความที่แสดงใน savedEmpty
    savedEmpty.textContent = ({
      all: uiText('ยังไม่มีรายการที่บันทึก'),
      post: uiText('ยังไม่มีโพสต์ที่บันทึก'),
      portfolio: uiText('ยังไม่มีพอร์ตโฟลิโอที่บันทึก'),
      exam: uiText('ยังไม่มีข้อสอบที่บันทึก'),
    })[savedFilter];
    // กำหนดว่าจะแสดงหรือซ่อน savedEmpty ตาม visible.length > 0
    savedEmpty.hidden = visible.length > 0;
    // เก็บ ตรวจว่าใน visible มีอย่างน้อยหนึ่งรายการที่ผ่านเงื่อนไขหรือไม่ ไว้ใน hasContentReadError
    const hasContentReadError = visible.some((item) => (
      (item.type === 'post' && postsReadFailed) || (item.type === 'portfolio' && portfoliosReadFailed)
    ));
    // ถ้า hasContentReadError เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (hasContentReadError) {
      // ใส่ เรียก uiText() โดยส่ง “อ่านเนื้อหาต้นฉบับบางรายการไม่สำเร็จ แต่ยังยกเลิกบันทึกได้” เป็นข้อความที่แสดงใน savedError
      savedError.textContent = uiText('อ่านเนื้อหาต้นฉบับบางรายการไม่สำเร็จ แต่ยังยกเลิกบันทึกได้');
      // ตั้ง savedError.hidden เป็น false เพื่อแสดงส่วนนี้
      savedError.hidden = false;
    }
  }

  // เปิดการ์ดเดียวกับฟีด ใช้ตัวดูภาพเมื่อมีรูป และคืน URL ชั่วคราวเมื่อปิด
  function openSavedPost(post, opener) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์ / opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // โพสต์ไม่มีรูปใช้การ์ดเต็ม ส่วนโพสต์มีรูปใช้ตัวดูรูปชุดเดียวกับหน้าฟีต

    document.dispatchEvent(new Event('post:close-detail'));
    // หาตัวแรกใน [...postList.querySelectorAll('.profile-post')] ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน card
    let card = [...postList.querySelectorAll('.profile-post')].find(item => item.dataset.postId === post.id);
    // เก็บ null ไว้ใน staging
    let staging = null;
    // ถ้า card เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!card) {
      // เรียก createProfilePost() เพื่อใช้การ์ดเดียวกับหน้าฟีด พร้อมรูปหลายภาพและปุ่มชุดเดียวกัน แล้วเก็บผลไว้ใน card
      card = createProfilePost(post, savedPostObjectUrls);
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน staging
      staging = document.createElement('div');
      // ตั้ง staging.hidden เป็น true เพื่อซ่อนส่วนนี้
      staging.hidden = true;
      // เพิ่ม card ลงใน staging
      staging.append(card);
      // เพิ่ม staging ลงใน document.querySelector('.profile-column')
      document.querySelector('.profile-column').append(staging);
    }
    // หาตัวแรกใน window.UniGoPublicPosts ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน source
    const source = window.UniGoPublicPosts.find(item => item.id === post.id);
    // ส่ง เรียก card.dispatchEvent() โดยส่ง new CustomEvent('post:open', { bubbles: true, detail: { images: source?.images || [], index: 0, กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return card.dispatchEvent(new CustomEvent('post:open', {
      bubbles: true,
      detail: {
        images: source?.images || [], index: 0, opener,
        // เก็บกวาดข้อมูลชั่วคราวเมื่อปิดหน้าต่าง
        onClose() {
          staging?.remove();
          // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
          revokeUrls(savedPostObjectUrls);
        },
      },
    }));
  }

  // ยกเลิกบันทึกแล้วโฟกัสรายการข้างเคียงหรือปุ่มตัวกรอง
  function handleSavedItemRemoval(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // เรียก event.target.closest() โดยส่ง “.saved-remove-button” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('.saved-remove-button');
    // ถ้า button เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!button) return;
    // เรียก button.closest() โดยส่ง “.saved-row” แล้วเก็บผลไว้ใน row
    const row = button.closest('.saved-row');
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน rows
    const rows = [...savedList.querySelectorAll('.saved-row')];
    // เรียก rows.indexOf() โดยส่ง row แล้วเก็บผลไว้ใน rowIndex
    const rowIndex = rows.indexOf(row);
    // เก็บ ค่า row.dataset ไว้ใน { savedType: type, savedItemId: itemId }
    const { savedType: type, savedItemId: itemId } = row.dataset;
    // เก็บ true ไว้ใน updatingSavedItems
    updatingSavedItems = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก store.removeSavedItem() โดยส่ง type, itemId
      store.removeSavedItem(type, itemId);
    } catch {
      // ใส่ เรียก uiText() โดยส่ง “ยกเลิกบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง” เป็นข้อความที่แสดงใน savedError
      savedError.textContent = uiText('ยกเลิกบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง');
      // ตั้ง savedError.hidden เป็น false เพื่อแสดงส่วนนี้
      savedError.hidden = false;
      // เก็บ false ไว้ใน updatingSavedItems
      updatingSavedItems = false;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ false ไว้ใน updatingSavedItems
    updatingSavedItems = false;
    // เรียก renderSavedItems() เพื่อวาดรายการตามตัวกรองและเรียงด้วยเวลาที่บันทึกล่าสุด
    renderSavedItems();
    // ใส่ uiFormat`ยกเลิกบันทึก${type === 'post' ? 'โพสต์' : type === 'portfolio' ? uiText('พอร์ตโฟลิโอ') เป็นข้อความที่แสดงใน profileStatus
    profileStatus.textContent = uiFormat`ยกเลิกบันทึก${type === 'post' ? 'โพสต์' : type === 'portfolio' ? uiText('พอร์ตโฟลิโอ') : 'ข้อสอบ'}แล้ว`;
    // เรียก requestAnimationFrame() โดยส่ง () => { const remainingRows = [...savedList.querySelectorAll('.saved-row')]; const focusRow = r
    requestAnimationFrame(() => {
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน remainingRows
      const remainingRows = [...savedList.querySelectorAll('.saved-row')];
      // เก็บ ค่า remainingRows[Math.min(Math.max(rowIndex, 0), remainingRows.length - 1)] ไว้ใน focusRow
      const focusRow = remainingRows[Math.min(Math.max(rowIndex, 0), remainingRows.length - 1)];
      // เก็บ ผลตรวจเงื่อนไข focusRow เป็นจริงหรือมีค่า และ focusRow.querySelector('.saved-remove-button') เป็นจริงหรือมีค่า ไว้ใน focusTarget
      const focusTarget = focusRow && focusRow.querySelector('.saved-remove-button');
      // ถ้า focusTarget เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (focusTarget) focusTarget.focus();
      else savedFilters.find((filter) => filter.dataset.savedFilter === savedFilter)?.focus();
    });
  }

  // เปิดเนื้อหาต้นฉบับตามชนิดโดยคงตัวกรองรายการบันทึกไว้
  function handleSavedItemOpen(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // เรียก event.target.closest() โดยส่ง “.saved-open-button” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('.saved-open-button');
    // ถ้า button เป็นค่าว่างหรือ false หรือ button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!button || button.disabled) return;
    // เรียก button.closest() โดยส่ง “.saved-row” แล้วเก็บผลไว้ใน row
    const row = button.closest('.saved-row');
    // เก็บ ออบเจ็กต์ที่รวม type, itemId ไว้ใน item
    const item = { type: row.dataset.savedType, itemId: row.dataset.savedItemId };
    // เรียก getSavedItemInfo() เพื่อคืนข้อความและต้นฉบับจากรายการตามชนิดกับ stable ID แล้วเก็บผลไว้ใน info
    const info = getSavedItemInfo(item);
    // ถ้า info.source เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!info.source) return;
    // ถ้า item.type เท่ากับ “post” ให้ทำคำสั่งในเงื่อนไขนี้
    if (item.type === 'post') openSavedPost(info.source, button);
    else if (item.type === 'portfolio') window.UniGoPortfolio.viewer.open(info.source, button);
    else if (item.type === 'exam') window.open(info.source.url, '_blank', 'noopener,noreferrer');
  }

  // แสดงสื่อที่แนบในโพสต์ของเจ้าของโปรไฟล์
  function renderProfileMedia() {
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(mediaImageUrls);
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน media
    const media = [];
    // ทำคำสั่งด้านในทีละรายการของ currentPosts.filter((post) => post.authorId === viewedUser.userId)
    currentPosts.filter((post) => post.authorId === viewedUser.userId).forEach((post) => {
      // เก็บ ค่าที่เลือกตามเงื่อนไข post.imageBlob เป็นจริงหรือมีค่า ไว้ใน images
      const images = post.imageBlob ? [post.imageBlob] : (post.images || (post.image ? [post.image] : []));
      // ถ้า images.length เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!images.length) return;
      // แปลงแต่ละรายการใน images แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน sources
      const sources = images.map(image => {
        // เก็บ ค่าที่เลือกตามเงื่อนไข image เป็นข้อมูลชนิด Blob ไว้ใน src
        const src = image instanceof Blob ? URL.createObjectURL(image) : image;
        // ถ้า image เป็นข้อมูลชนิด Blob ให้ทำคำสั่งในเงื่อนไขนี้
        if (image instanceof Blob) mediaImageUrls.push(src);
        // ส่งค่าใน src กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return src;
      });
      // หนึ่งโพสต์แสดงเพียงรูปแรก เก็บรูปที่เหลือไว้เปิดดูในหน้าต่างเดิม
      media.push({ id: 'post-media-' + post.id + '-0', src: sources[0], images: sources,
        alt: uiText('รูปแรกของโพสต์'), remaining: sources.length - 1,
        label: 'สื่อจากโพสต์ของ ' + publicProfiles.getDisplayName(viewedUser), sourcePostId: post.id, index: 0 });
    });
    // แทนเนื้อหาเดิมของ mediaList ด้วย ...media.map((item) => { const button = document.createElement('button'); button.type = 'button
    mediaList.replaceChildren(...media.map((item) => {
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button';
      // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
      button.className = 'profile-media-tile';
      // เก็บ ค่า item.id ไว้ใน button.dataset.mediaId
      button.dataset.mediaId = item.id;
      // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiFormat`${item.label} จำนวน ${item.images.length} รูป. เปิดสื่อ`
      button.setAttribute('aria-label', uiFormat`${item.label} จำนวน ${item.images.length} รูป. เปิดสื่อ`);
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น ค่า item.src
      image.src = item.src;
      // เก็บ ค่า item.alt ไว้ใน image.alt
      image.alt = item.alt;
      // เก็บ “lazy” ไว้ใน image.loading
      image.loading = 'lazy';
      // เพิ่ม image ลงใน button
      button.append(image);
      // ถ้า item.remaining มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
      if (item.remaining > 0) {
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน badge
        const badge = document.createElement('span');
        // กำหนดคลาสให้ badge เพื่อใช้จัดหน้าตาด้วย CSS
        badge.className = 'profile-media-count';
        // ใส่ '+' + item.remaining เป็นข้อความที่แสดงใน badge
        badge.textContent = '+' + item.remaining;
        // กำหนดคุณสมบัติ “aria-hidden” ของ badge เป็น “true”
        badge.setAttribute('aria-hidden', 'true');
        // เพิ่ม badge ลงใน button
        button.append(badge);
      }
      // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
      button.addEventListener('click', () => openMediaViewer(item, button));
      // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return button;
    }));
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-media-empty” จาก document แล้วเก็บไว้ใน empty
    const empty = document.querySelector('#profile-media-empty');
    // ใส่ ค่าที่เลือกตามเงื่อนไข isOwnProfile เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน empty
    empty.textContent = isOwnProfile ? uiText('ยังไม่มีสื่อที่คุณโพสต์หรือแนบไว้') : uiText('ผู้ใช้นี้ยังไม่มีสื่อ');
    // กำหนดว่าจะแสดงหรือซ่อน empty ตาม media.length > 0
    empty.hidden = media.length > 0;
  }

  // เปิดรูปในโพสต์ต้นทางด้วยตัวดูรูปเดียวกับหน้าฟีด และคืนโฟกัสมาที่รูปสื่อเมื่อปิด
  function openMediaViewer(item, opener) {
    // ค่าที่รับมา: item / opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // หาตัวแรกใน [...postList.querySelectorAll('.profile-post')] ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน card
    const card = [...postList.querySelectorAll('.profile-post')].find(post => post.dataset.postId === item.sourcePostId);
    // ถ้า card เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!card) return;
    // หาตัวแรกใน currentPosts ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน post
    const post = currentPosts.find(post => post.id === item.sourcePostId);
    // เก็บ ค่าที่เลือกตามเงื่อนไข post.imageBlob เป็นจริงหรือมีค่า ไว้ใน images
    const images = post.imageBlob ? [post.imageBlob] : (post.images || (post.image ? [post.image] : []));
    // เก็บ ค่า item.images ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าใน images ไว้ใน sources
    const sources = item.images || images;
    // ส่ง เรียก card.dispatchEvent() โดยส่ง new CustomEvent('post:open-image', { bubbles: true, detail: { images: sources, index: item.inde กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return card.dispatchEvent(new CustomEvent('post:open-image', {
      bubbles: true, detail: { images: sources, index: item.index, opener },
    }));
  }

  // เปลี่ยนแท็บโปรไฟล์โดยอัปเดต aria-selected และ panel ที่มองเห็น
  function activateProfileTab(name, moveFocus = false) {
    // ค่าที่รับมา: name = ชื่อที่ใช้ระบุรายการ / moveFocus

    // ทำคำสั่งด้านในทีละรายการของ tabButtons
    tabButtons.forEach((button) => {
      // เก็บ button.dataset.profileTab === name ไว้ใน active
      const active = button.dataset.profileTab === name;
      // สลับคลาส “is-active” ของ button เพื่ออัปเดตหน้าตาหรือสถานะ
      button.classList.toggle('is-active', active);
      // กำหนดคุณสมบัติ “aria-selected” ของ button เป็น String(active)
      button.setAttribute('aria-selected', String(active));
      // เก็บ ค่าที่เลือกตามเงื่อนไข active เป็นจริงหรือมีค่า ไว้ใน button.tabIndex
      button.tabIndex = active ? 0 : -1;
    });
    // ทำคำสั่งด้านในทีละรายการของ tabPanels
    tabPanels.forEach((panel) => { panel.hidden = panel.id !== `profile-panel-${name}`; });
    // ถ้า name เท่ากับ “posts” ให้ทำคำสั่งในเงื่อนไขนี้
    if (name === 'posts') window.UniGoPostText.refresh(postList);
    // ถ้า moveFocus เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (moveFocus) tabButtons.find((button) => button.dataset.profileTab === name)?.focus();
  }

  // รองรับปุ่มลูกศร Home และ End ในแถบแท็บแบบ keyboard
  function handleProfileTabKeydown(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // เรียก tabButtons.indexOf() โดยส่ง event.currentTarget แล้วเก็บผลไว้ใน currentIndex
    const currentIndex = tabButtons.indexOf(event.currentTarget);
    // เก็บค่าจาก currentIndex ไว้ใน nextIndex
    let nextIndex = currentIndex;
    // ถ้า event.key เท่ากับ “ArrowRight” หรือ event.key เท่ากับ “ArrowDown” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % tabButtons.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabButtons.length - 1;
    else return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เก็บ ค่า tabButtons[nextIndex].dataset.profileTab ไว้ใน name
    const name = tabButtons[nextIndex].dataset.profileTab;
    // เรียก activateProfileTab() เพื่อเปลี่ยนแท็บโปรไฟล์โดยอัปเดต aria-selected และ panel ที่มองเห็น
    activateProfileTab(name, true);
  }

  // กดใจและเปิดความคิดเห็นบนการ์ดโพสต์หรือตัวดูรูปของโปรไฟล์
  async function handleProfilePostClick(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // เรียก event.target.closest() โดยส่ง “.profile-post” แล้วเก็บผลไว้ใน article
    const article = event.target.closest('.profile-post');
    // ถ้า article เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!article) return;
    // เรียก event.target.closest() โดยส่ง “.like-button” แล้วเก็บผลไว้ใน likeButton
    const likeButton = event.target.closest('.like-button');
    // ถ้า likeButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (likeButton) {
      // หาตัวแรกใน currentPosts ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน post
      const post = currentPosts.find((item) => item.id === article.dataset.postId);
      // ถ้า post เป็นค่าว่างหรือ false หรือ likeButton.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
      if (!post || likeButton.disabled) return;
      // ตั้ง likeButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      likeButton.disabled = true;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
      try {
        // รอเรียก window.UniGoSocialApi.setLike() โดยส่ง post.id, post.isLikedByMe !== true และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await window.UniGoSocialApi.setLike(post.id, post.isLikedByMe !== true);
        // เก็บ ค่า result.isLikedByMe ไว้ใน post.isLikedByMe
        post.isLikedByMe = result.isLikedByMe;
        // เก็บ ค่า result.likeCount ไว้ใน post.likes
        post.likes = result.likeCount;
        // เรียก getPostInteraction() เพื่อคืนสถานะ like และความคิดเห็นจาก model ในหน่วยความจำแทนการอ่านจากการ์ด แล้วเก็บผลไว้ใน interaction
        const interaction = getPostInteraction(post);
        // เก็บ ค่า result.isLikedByMe ไว้ใน interaction.liked
        interaction.liked = result.isLikedByMe;
        // เก็บ ค่า result.likeCount ไว้ใน interaction.likes
        interaction.likes = result.likeCount;
        // กำหนดคุณสมบัติ “aria-pressed” ของ likeButton เป็น String(result.isLikedByMe)
        likeButton.setAttribute('aria-pressed', String(result.isLikedByMe));
        // กำหนดลิงก์ของ likeButton.querySelector('img') เป็น ค่าที่เลือกตามเงื่อนไข result.isLikedByMe เป็นจริงหรือมีค่า
        likeButton.querySelector('img').src = result.isLikedByMe ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
        // ใส่ ค่า result.likeCount เป็นข้อความที่แสดงใน likeButton.querySelector('.like-count')
        likeButton.querySelector('.like-count').textContent = result.likeCount;
        // เก็บ ค่า result.likeCount ไว้ใน article.dataset.likes
        article.dataset.likes = result.likeCount;
      } catch (error) { profileStatus.textContent = error.message || uiText('บันทึกการถูกใจไม่ได้'); }
      finally { likeButton.disabled = false; }
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก event.target.closest() โดยส่ง “.comment-toggle” แล้วเก็บผลไว้ใน commentButton
    const commentButton = event.target.closest('.comment-toggle');
    // ถ้า commentButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (commentButton) {
      // หาส่วนของหน้าเว็บที่ตรงกับ “.comments” จาก article แล้วเก็บไว้ใน comments
      const comments = article.querySelector('.comments');
      // ถ้า comments.hidden มีค่าให้แสดง comments ถ้าค่าว่างหรือ false ให้ซ่อน
      comments.hidden = !comments.hidden;
      // กำหนดลิงก์ของ commentButton.querySelector('img') เป็น ค่าที่เลือกตามเงื่อนไข comments.hidden เป็นจริงหรือมีค่า
      commentButton.querySelector('img').src = comments.hidden ? 'assets/icons/comment.svg' : 'assets/icons/comment-active.svg';
      // ถ้า comments.hidden เป็นค่าว่างหรือ false และ comments.dataset.loaded ไม่เท่ากับ “true” ให้ทำคำสั่งในเงื่อนไขนี้
      if (!comments.hidden && comments.dataset.loaded !== 'true') {
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
          // รอเรียก window.UniGoSocialApi.listComments() โดยส่ง article.dataset.postId, { limit: 20 } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
          const result = await window.UniGoSocialApi.listComments(article.dataset.postId, { limit: 20 });
          // หาส่วนของหน้าเว็บที่ตรงกับ “.comment-list” จาก article แล้วเก็บไว้ใน list
          const list = article.querySelector('.comment-list');
          // แทนเนื้อหาเดิมของ list ด้วย ...result.comments.map((item) => publicProfiles.createComment({ userId: item.author.id, usernam
          list.replaceChildren(...result.comments.map((item) => publicProfiles.createComment({
            userId: item.author.id, username: item.author.username, displayName: item.author.displayName, avatarUrl: item.author.avatarUrl,
            educationType: item.author.educationType
          }, item.content, item.createdAt)));
          // เก็บ “true” ไว้ใน comments.dataset.loaded
          comments.dataset.loaded = 'true';
        } catch (error) { profileStatus.textContent = error.message || uiText('โหลดความคิดเห็นไม่ได้'); }
      }
    }

  }

  // เพิ่มความคิดเห็นในหน้า Profile และอัปเดตจำนวนบนการ์ด
  async function handleProfilePostComment(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // ถ้า event.target.matches('.comment-form') เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!event.target.matches('.comment-form')) return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // หาส่วนของหน้าเว็บที่ตรงกับ “input” จาก event.target แล้วเก็บไว้ใน input
    const input = event.target.querySelector('input');
    // ตัดช่องว่างหน้าและหลังข้อความใน input.value แล้วเก็บไว้ใน text
    const text = input.value.trim();
    // ถ้า text เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!text) return;
    // เรียก event.target.closest() โดยส่ง “.profile-post” แล้วเก็บผลไว้ใน article
    const article = event.target.closest('.profile-post');
    // หาตัวแรกใน currentPosts ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน post
    const post = currentPosts.find((item) => item.id === article.dataset.postId);
    // ถ้า post เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!post) return;
    // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก event.target แล้วเก็บไว้ใน submit
    const submit = event.target.querySelector('[type="submit"]');
    // ถ้า submit.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (submit.disabled) return;
    // ตั้ง submit.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    submit.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก window.UniGoSocialApi.createComment() โดยส่ง post.id, text และรอให้เสร็จ แล้วเก็บผลไว้ใน saved
      const saved = await window.UniGoSocialApi.createComment(post.id, text);
      // เรียก publicProfiles.createComment() โดยส่ง { userId: saved.author.id, username: saved.author.username, displayName: saved.author.displayNa, saved.content, saved.createdAt แล้วเก็บผลไว้ใน comment
      const comment = publicProfiles.createComment({ userId: saved.author.id, username: saved.author.username,
        displayName: saved.author.displayName, avatarUrl: saved.author.avatarUrl,
        educationType: saved.author.educationType }, saved.content, saved.createdAt);
      // เพิ่ม comment ลงใน article.querySelector('.comment-list')
      article.querySelector('.comment-list').append(comment);
      // เรียก getPostInteraction() เพื่อคืนสถานะ like และความคิดเห็นจาก model ในหน่วยความจำแทนการอ่านจากการ์ด แล้วเก็บผลไว้ใน interaction
      const interaction = getPostInteraction(post);
      // ปรับค่า interaction.comments ด้วย += 1
      interaction.comments += 1;
      // เก็บ ค่า interaction.comments ไว้ใน post.comments
      post.comments = interaction.comments;
      // ใส่ ค่า interaction.comments เป็นข้อความที่แสดงใน article.querySelector('.comment-count')
      article.querySelector('.comment-count').textContent = interaction.comments;
      // เก็บ ค่า interaction.comments ไว้ใน article.dataset.comments
      article.dataset.comments = interaction.comments;
      // เก็บ “true” ไว้ใน article.querySelector('.comments').dataset.loaded
      article.querySelector('.comments').dataset.loaded = 'true';
      // ล้างค่าที่กรอกในช่อง input
      input.value = '';
    } catch (error) { profileStatus.textContent = error.message || uiText('ส่งความคิดเห็นไม่ได้'); }
    finally { submit.disabled = false; }
  }

  // อ่านโพสต์และพอร์ตจาก API โดยไม่ให้ response จากบัญชีก่อนเขียนทับหน้าปัจจุบัน
  async function loadProfileContent() {
    // ใช้ข้อมูลของเจ้าของโปรไฟล์ที่เปิดอยู่ ไม่สลับไปใช้บัญชีเราเมื่อดูโปรไฟล์คนอื่น

    const generation = ++profileContentGeneration;
    // เรียก String() โดยส่ง viewedUser?.userId || '' แล้วเก็บผลไว้ใน expectedUserId
    const expectedUserId = String(viewedUser?.userId || '');
    // ถ้า expectedUserId ไม่เท่ากับ profileContentUserId ให้ทำคำสั่งในเงื่อนไขนี้
    if (expectedUserId !== profileContentUserId) {
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน currentPosts
      currentPosts = [];
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
      portfolios = [];
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน savedSnapshots
      savedSnapshots = [];
      // เรียก postInteractions.clear()
      postInteractions.clear();
      // เก็บค่าจาก expectedUserId ไว้ใน profileContentUserId
      profileContentUserId = expectedUserId;
    }
    // เก็บ null ไว้ใน profilePostsCursor
    profilePostsCursor = null;
    // เก็บ false ไว้ใน profilePostsHasMore
    profilePostsHasMore = false;
    // เรียก updateProfileHeader() เพื่อแสดง currentUser หรือ viewedUser และเคารพ preferences ของเจ้าของหน้า
    updateProfileHeader();
    // เรียก renderProfilePosts() เพื่อวาดเฉพาะโพสต์ที่ authorId ตรงกับ viewedUser
    renderProfilePosts();
    // เรียก renderProfileMedia() เพื่อแสดงสื่อที่แนบในโพสต์ของเจ้าของโปรไฟล์
    renderProfileMedia();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก window.UniGoSocialApi.listPosts() โดยส่ง { authorId: expectedUserId, limit: 20 } และรอให้เสร็จ แล้วเก็บผลไว้ใน page
      const page = await window.UniGoSocialApi.listPosts({ authorId: expectedUserId, limit: 20 });
      // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
      if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
      // เก็บ ค่า page.posts ไว้ใน currentPosts
      currentPosts = page.posts;
      // เก็บ ค่า page.nextCursor ไว้ใน profilePostsCursor
      profilePostsCursor = page.nextCursor;
      // เรียก Boolean() โดยส่ง page.hasMore && page.nextCursor แล้วเก็บผลไว้ใน profilePostsHasMore
      profilePostsHasMore = Boolean(page.hasMore && page.nextCursor);
      // เก็บ false ไว้ใน postsReadFailed
      postsReadFailed = false;
      // เรียก renderProfilePosts() เพื่อวาดเฉพาะโพสต์ที่ authorId ตรงกับ viewedUser
      renderProfilePosts();
      // เรียก renderProfileMedia() เพื่อแสดงสื่อที่แนบในโพสต์ของเจ้าของโปรไฟล์
      renderProfileMedia();
    } catch {
      // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
      if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
      // เก็บ true ไว้ใน postsReadFailed
      postsReadFailed = true;
      // ใส่ เรียก uiText() โดยส่ง “โหลดโพสต์จากเซิร์ฟเวอร์ไม่สำเร็จ” เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = uiText('โหลดโพสต์จากเซิร์ฟเวอร์ไม่สำเร็จ');
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ค่าที่เลือกตามเงื่อนไข isOwnProfile เป็นจริงหรือมีค่า ไว้ใน portfolios
      portfolios = isOwnProfile
        ? await window.UniGoPortfolio.storage.getAll()
        : await window.UniGoPortfolio.storage.getForUser(String(viewedUser.userId));
      // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
      if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
      // เก็บ false ไว้ใน portfoliosReadFailed
      portfoliosReadFailed = false;
      // เรียก renderOwnedPortfolios() เพื่อแสดงเฉพาะพอร์ตที่ authorId ตรงกับผู้ใช้ที่กำลังดู
      renderOwnedPortfolios();
    } catch {
      // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
      if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
      // เก็บ true ไว้ใน portfoliosReadFailed
      portfoliosReadFailed = true;
      // ใส่ เรียก uiText() โดยส่ง “โหลดพอร์ตจากเซิร์ฟเวอร์ไม่สำเร็จ” เป็นข้อความที่แสดงใน portfolioError
      portfolioError.textContent = uiText('โหลดพอร์ตจากเซิร์ฟเวอร์ไม่สำเร็จ');
      // ตั้ง portfolioError.hidden เป็น false เพื่อแสดงส่วนนี้
      portfolioError.hidden = false;
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { savedSnapshots = await window.UniGoSaved.getAll(); }
    catch {
      // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
      if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
      // ใส่ เรียก uiText() โดยส่ง “อ่านรายละเอียดรายการบันทึกบางส่วนไม่ได้ กรุณาลองใหม่” เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = uiText('อ่านรายละเอียดรายการบันทึกบางส่วนไม่ได้ กรุณาลองใหม่');
    }
    // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
    if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
    // เก็บ true ไว้ใน profileContentLoaded
    profileContentLoaded = true;
    // เรียก renderSavedItems() เพื่อวาดรายการตามตัวกรองและเรียงด้วยเวลาที่บันทึกล่าสุด
    renderSavedItems();
  }

  // โหลดโพสต์ชุดถัดไปมาต่อในโปรไฟล์
  async function loadMoreProfilePosts() {
    // ถ้า profilePostsLoading เป็นจริงหรือมีค่า หรือ profilePostsHasMore เป็นค่าว่างหรือ false หรือ profilePostsCursor เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (profilePostsLoading || !profilePostsHasMore || !profilePostsCursor) return;
    // เก็บค่าจาก profileContentGeneration ไว้ใน generation
    const generation = profileContentGeneration;
    // เรียก String() โดยส่ง viewedUser?.userId || '' แล้วเก็บผลไว้ใน expectedUserId
    const expectedUserId = String(viewedUser?.userId || '');
    // เก็บ true ไว้ใน profilePostsLoading
    profilePostsLoading = true;
    // ตั้ง profilePostsMore.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    profilePostsMore.disabled = true;
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลด…” เป็นข้อความที่แสดงใน profilePostsMore
    profilePostsMore.textContent = uiText('กำลังโหลด…');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก window.UniGoSocialApi.listPosts() โดยส่ง { authorId: expectedUserId, limit: 20, cursor: profilePostsCursor } และรอให้เสร็จ แล้วเก็บผลไว้ใน page
      const page = await window.UniGoSocialApi.listPosts({ authorId: expectedUserId, limit: 20, cursor: profilePostsCursor });
      // ถ้า generation ไม่เท่ากับ profileContentGeneration หรือ expectedUserId ไม่เท่ากับ String(viewedUser?.userId || '') ให้จบฟังก์ชันตรงนี้
      if (generation !== profileContentGeneration || expectedUserId !== String(viewedUser?.userId || '')) return;
      // เรียก currentPosts.concat() โดยส่ง page.posts แล้วเก็บผลไว้ใน currentPosts
      currentPosts = currentPosts.concat(page.posts);
      // เก็บ ค่า page.nextCursor ไว้ใน profilePostsCursor
      profilePostsCursor = page.nextCursor;
      // เรียก Boolean() โดยส่ง page.hasMore && page.nextCursor แล้วเก็บผลไว้ใน profilePostsHasMore
      profilePostsHasMore = Boolean(page.hasMore && page.nextCursor);
      // เรียก renderProfilePosts() เพื่อวาดเฉพาะโพสต์ที่ authorId ตรงกับ viewedUser
      renderProfilePosts();
    } catch (error) {
      // ถ้า generation เท่ากับ profileContentGeneration และ expectedUserId เท่ากับ String(viewedUser?.userId || '') ให้ทำคำสั่งในเงื่อนไขนี้
      if (generation === profileContentGeneration && expectedUserId === String(viewedUser?.userId || '')) {
        // ใส่ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “โหลดโพสต์เพิ่มเติมไม่ได้” เป็นข้อความที่แสดงใน profileStatus
        profileStatus.textContent = error.message || uiText('โหลดโพสต์เพิ่มเติมไม่ได้');
      }
    } finally {
      // เก็บ false ไว้ใน profilePostsLoading
      profilePostsLoading = false;
      // ตั้ง profilePostsMore.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      profilePostsMore.disabled = false;
      // ใส่ เรียก uiText() โดยส่ง “โหลดโพสต์เพิ่มเติม” เป็นข้อความที่แสดงใน profilePostsMore
      profilePostsMore.textContent = uiText('โหลดโพสต์เพิ่มเติม');
      // ถ้า profilePostsHasMore มีค่าให้แสดง profilePostsMore ถ้าค่าว่างหรือ false ให้ซ่อน
      profilePostsMore.hidden = !profilePostsHasMore;
    }
  }

  // คืน Object URL ที่ใช้ในรายการสื่อและโพสต์เมื่อออกจากหน้า
  function cleanUpProfileUrls() {
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(postImageUrls);
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(mediaImageUrls);
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(portfolioCoverUrls);
    // เรียก revokeUrls() เพื่อคืน object URL ที่สร้างจากโพสต์ก่อนวาดรายการใหม่
    revokeUrls(savedPostObjectUrls);
  }

  // ทำคำสั่งด้านในทีละรายการของ tabButtons
  tabButtons.forEach((button) => {
    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', () => activateProfileTab(button.dataset.profileTab));
    // เมื่อกดแป้นพิมพ์ที่ button ให้เรียก handleProfileTabKeydown() ต่อ
    button.addEventListener('keydown', handleProfileTabKeydown);
  });
  // หาส่วนของหน้าเว็บที่ตรงกับ “.profile-column” จาก document แล้วเก็บไว้ใน postRoot
  const postRoot = document.querySelector('.profile-column');
  // เมื่อกดที่ profilePostsMore ให้เรียก loadMoreProfilePosts() ต่อ
  profilePostsMore.addEventListener('click', loadMoreProfilePosts);
  // เมื่อกดที่ postRoot ให้เรียก handleProfilePostClick() ต่อ
  postRoot.addEventListener('click', handleProfilePostClick);
  // เมื่อส่งฟอร์มที่ postRoot ให้เรียก handleProfilePostComment() ต่อ
  postRoot.addEventListener('submit', handleProfilePostComment);
  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-follow-list]')
  document.querySelectorAll('[data-follow-list]').forEach((button) => button.addEventListener('click', () => {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-follow-list” จาก document แล้วเก็บไว้ใน panel
    const panel = document.querySelector('#profile-follow-list');
    // ถ้า panel.hidden เป็นค่าว่างหรือ false และ panel.dataset.kind เท่ากับ button.dataset.followList ให้ทำคำสั่งในเงื่อนไขนี้
    if (!panel.hidden && panel.dataset.kind === button.dataset.followList) {
      // ปรับค่า followListGeneration ด้วย += 1
      followListGeneration += 1;
      // ตั้ง panel.hidden เป็น true เพื่อซ่อนส่วนนี้
      panel.hidden = true;
      // กำหนดคุณสมบัติ “aria-expanded” ของ button เป็น “false”
      button.setAttribute('aria-expanded', 'false');
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-follow-list]')
    document.querySelectorAll('[data-follow-list]').forEach((entry) => entry.setAttribute('aria-expanded', String(entry === button)));
    // เรียก showFollowList() เพื่อแสดงรายชื่อผู้ติดตามหรือคนที่กำลังติดตาม
    showFollowList(button.dataset.followList, null, false);
  }));
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-follow-button” จาก document แล้วเก็บไว้ใน profileFollowButton
  const profileFollowButton = document.querySelector('#profile-follow-button');
  profileFollowButton?.addEventListener('click', async () => {
    // เรียก String() โดยส่ง viewedUser?.userId || '' แล้วเก็บผลไว้ใน targetId
    const targetId = String(viewedUser?.userId || '');
    // เก็บ store.getVerifiedCurrentUserId?.() ไว้ใน viewerId
    const viewerId = store.getVerifiedCurrentUserId?.();
    // ถ้า viewerId เป็นค่าว่างหรือ false หรือ currentFollowSummary เป็นค่าว่างหรือ false หรือ profileFollowButton.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!viewerId || !currentFollowSummary || profileFollowButton.disabled) return;
    // ตั้ง profileFollowButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    profileFollowButton.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoSocialApi.setFollow() โดยส่ง targetId, currentFollowSummary.isFollowing !== true และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoSocialApi.setFollow(targetId, currentFollowSummary.isFollowing !== true);
      // เรียก loadFollowSummary() เพื่อโหลดจำนวนผู้ติดตามและคนที่เราติดตาม ก่อนทำคำสั่งถัดไป
      await loadFollowSummary();
    } catch (error) {
      // ใส่ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “เปลี่ยนสถานะติดตามไม่ได้” เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = error.message || uiText('เปลี่ยนสถานะติดตามไม่ได้');
    } finally { profileFollowButton.disabled = false; }
  });
  // เมื่อกดที่ portfolioList ให้ทำคำสั่งในฟังก์ชันด้านใน
  portfolioList.addEventListener('click', (event) => {
    // เรียก event.target.closest() โดยส่ง “.saved-portfolio-bookmark-button” แล้วเก็บผลไว้ใน bookmarkButton
    const bookmarkButton = event.target.closest('.saved-portfolio-bookmark-button');
    // ถ้า bookmarkButton เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!bookmarkButton) return;
    // เรียก bookmarkButton.closest() โดยส่ง “.portfolio-card” แล้วเก็บผลไว้ใน card
    const card = bookmarkButton.closest('.portfolio-card');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก store.toggleSavedItem() โดยส่ง “portfolio”, card.dataset.portfolioId แล้วเก็บผลไว้ใน saved
      const saved = store.toggleSavedItem('portfolio', card.dataset.portfolioId);
      // ใส่ ค่าที่เลือกตามเงื่อนไข saved เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = saved ? uiText('บันทึกพอร์ตไว้แล้ว') : uiText('ยกเลิกบันทึกพอร์ตแล้ว');
    } catch {
      // ใส่ เรียก uiText() โดยส่ง “บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองอีกครั้ง” เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = uiText('บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  });
  // ถ้า isOwnProfile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (isOwnProfile) {
    // เมื่อกดที่ savedList ให้ทำคำสั่งในฟังก์ชันด้านใน
    savedList.addEventListener('click', (event) => {
      // ถ้า event.target.closest('.saved-remove-button') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (event.target.closest('.saved-remove-button')) handleSavedItemRemoval(event);
      else handleSavedItemOpen(event);
    });
    // ทำคำสั่งด้านในทีละรายการของ savedFilters
    savedFilters.forEach((button) => button.addEventListener('click', () => {
      // เก็บ ค่า button.dataset.savedFilter ไว้ใน savedFilter
      savedFilter = button.dataset.savedFilter;
      // ทำคำสั่งด้านในทีละรายการของ savedFilters
      savedFilters.forEach((filter) => {
        // เก็บ filter === button ไว้ใน active
        const active = filter === button;
        // สลับคลาส “is-active” ของ filter เพื่ออัปเดตหน้าตาหรือสถานะ
        filter.classList.toggle('is-active', active);
        // กำหนดคุณสมบัติ “aria-pressed” ของ filter เป็น String(active)
        filter.setAttribute('aria-pressed', String(active));
      });
      // เรียก renderSavedItems() เพื่อวาดรายการตามตัวกรองและเรียงด้วยเวลาที่บันทึกล่าสุด
      renderSavedItems();
    }));

  }
  // เมื่อเกิดเหตุการณ์ unigo-profile-state-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-profile-state-change', (event) => {
    // เรียก store.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = store.getVerifiedCurrentProfile();
    // ถ้า verifiedProfile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!verifiedProfile) {
      // เรียก hideOwnProfileUntilVerified() เพื่อซ่อนข้อมูลส่วนตัวจนกว่าจะยืนยันบัญชีสำเร็จ
      hideOwnProfileUntilVerified();
      // เรียก syncProfileBookmarkButtons() เพื่อซิงก์ปุ่มบันทึกพอร์ต ส่วนโพสต์ใช้ปุ่มบันทึกกลางของหน้าฟีด
      syncProfileBookmarkButtons();
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ JSON.stringify(currentUser) !== JSON.stringify(verifiedProfile) ไว้ใน profileChanged
    const profileChanged = JSON.stringify(currentUser) !== JSON.stringify(verifiedProfile);
    // เก็บค่าจาก verifiedProfile ไว้ใน currentUser
    currentUser = verifiedProfile;
    // ถ้า isOwnProfile เป็นจริงหรือมีค่า และ profileChanged เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (isOwnProfile && profileChanged) {
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน currentPosts
      currentPosts = [];
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
      portfolios = [];
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน savedSnapshots
      savedSnapshots = [];
      // เรียก postInteractions.clear()
      postInteractions.clear();
      // เรียก publicProfiles.getById() โดยส่ง verifiedProfile.userId แล้วเก็บผลไว้ใน viewedUser
      viewedUser = publicProfiles.getById(verifiedProfile.userId);
      // ถ้า viewedUser เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!viewedUser) {
        // เรียก hideOwnProfileUntilVerified() เพื่อซ่อนข้อมูลส่วนตัวจนกว่าจะยืนยันบัญชีสำเร็จ
        hideOwnProfileUntilVerified();
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // ตั้ง profileLayout.hidden เป็น false เพื่อแสดงส่วนนี้
      profileLayout.hidden = false;
      // ตั้ง notFoundPanel.hidden เป็น true เพื่อซ่อนส่วนนี้
      notFoundPanel.hidden = true;
      // เรียก updateProfileHeader() เพื่อแสดง currentUser หรือ viewedUser และเคารพ preferences ของเจ้าของหน้า
      updateProfileHeader(event.detail);
      // เรียก loadFollowSummary() เพื่อโหลดจำนวนผู้ติดตามและคนที่เราติดตาม
      loadFollowSummary();
      // เรียก loadProfileContent() เพื่ออ่านโพสต์และพอร์ตจาก API โดยไม่ให้ response จากบัญชีก่อนเขียนทับหน้าปัจจุบัน
      loadProfileContent();
    }
    // เรียก syncProfileBookmarkButtons() เพื่อซิงก์ปุ่มบันทึกพอร์ต ส่วนโพสต์ใช้ปุ่มบันทึกกลางของหน้าฟีด
    syncProfileBookmarkButtons();
  });
  // เมื่อเกิดเหตุการณ์ unigo-identity-status-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-identity-status-change', (event) => {
    // เรียก store.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = store.getVerifiedCurrentProfile();
    // ถ้า event.detail?.status ไม่เท่ากับ “authenticated” หรือ verifiedProfile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.detail?.status !== 'authenticated' || !verifiedProfile) {
      // เรียก hideOwnProfileUntilVerified() เพื่อซ่อนข้อมูลส่วนตัวจนกว่าจะยืนยันบัญชีสำเร็จ
      hideOwnProfileUntilVerified();
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก showVerifiedOwnProfile() เพื่อแสดงโปรไฟล์ของเราจากข้อมูลที่ยืนยันแล้ว
    showVerifiedOwnProfile(verifiedProfile);
  });
  // เมื่อเกิดเหตุการณ์ unigo-saved-items-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-saved-items-change', () => {
    // เรียก syncProfileBookmarkButtons() เพื่อซิงก์ปุ่มบันทึกพอร์ต ส่วนโพสต์ใช้ปุ่มบันทึกกลางของหน้าฟีด
    syncProfileBookmarkButtons();
    // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-tab-saved” จาก document แล้วเก็บไว้ใน savedTab
    const savedTab = document.querySelector('#profile-tab-saved');
    // ถ้า isOwnProfile และ !updatingSavedItems และ savedTab เป็นจริงหรือมีค่า และ savedTab.getAttribute('aria-selected') เท่ากับ “true” ให้ทำคำสั่งในเงื่อนไขนี้
    if (isOwnProfile && !updatingSavedItems && savedTab && savedTab.getAttribute('aria-selected') === 'true') renderSavedItems();
  });
  // เมื่อเกิดเหตุการณ์ storageที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('storage', (event) => {
    // ถ้า event.key ไม่เท่ากับ “unigo-profile-v1” ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'unigo-profile-v1') return;
    // Ignore storage contents; only react if the verified session is no longer available.
    // เรียก store.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = store.getVerifiedCurrentProfile();
    // ถ้า verifiedProfile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!verifiedProfile) hideOwnProfileUntilVerified();
    else if (isOwnProfile && currentUser?.userId !== verifiedProfile.userId) showVerifiedOwnProfile(verifiedProfile);
  });
  // เมื่อเกิดเหตุการณ์ portfolio:removedที่ document ให้เรียก loadProfileContent() ต่อ
  document.addEventListener('portfolio:removed', loadProfileContent);
  // เมื่อเกิดเหตุการณ์ portfolio:changedที่ document ให้เรียก loadProfileContent() ต่อ
  document.addEventListener('portfolio:changed', loadProfileContent);
  // เมื่อเกิดเหตุการณ์ pagehideที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('pagehide', () => {
    // เรียก cleanUpProfileUrls() เพื่อคืน Object URL ที่ใช้ในรายการสื่อและโพสต์เมื่อออกจากหน้า
    cleanUpProfileUrls();
    // ถ้า profileCoverUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (profileCoverUrl) URL.revokeObjectURL(profileCoverUrl);
  });
  // แก้ข้อความของโพสต์เดิม โดยคงรูปแนบไว้และตรวจเจ้าของก่อนบันทึก
  const editor = document.querySelector('#profile-post-editor');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-post-edit-form” จาก document แล้วเก็บไว้ใน editForm
  const editForm = document.querySelector('#profile-post-edit-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-post-edit-text” จาก document แล้วเก็บไว้ใน editText
  const editText = document.querySelector('#profile-post-edit-text');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#profile-post-edit-error” จาก document แล้วเก็บไว้ใน editError
  const editError = document.querySelector('#profile-post-edit-error');
  // เก็บ null ไว้ใน editingPost
  let editingPost = null;
  // เตรียมเนื้อหาโพสต์เดิมไว้ในฟอร์มแก้ไข
  window.UniGoPostEditor = function (post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ถ้า window.UniGoPortfolio.isOwnPost(post) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!window.UniGoPortfolio.isOwnPost(post)) return;
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('post:close-detail'));
    // หาตัวแรกใน currentPosts ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าใน post แล้วเก็บไว้ใน editingPost
    editingPost = currentPosts.find(item => item.id === post.id) || post;
    // เติมค่าของช่อง editText ด้วย ค่า editingPost.text
    editText.value = editingPost.text;
    // ตั้ง editError.hidden เป็น true เพื่อซ่อนส่วนนี้
    editError.hidden = true;
    // เปิด editor เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
    editor.showModal();
    // ย้ายจุดกรอกหรือจุดกดไปที่ editText เพื่อให้ใช้งานต่อได้ทันที
    editText.focus();
  };
  // เมื่อส่งฟอร์มที่ editForm ให้ทำคำสั่งในฟังก์ชันด้านใน
  editForm.addEventListener('submit', async event => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ถ้า editingPost เป็นค่าว่างหรือ false หรือ window.UniGoPortfolio.isOwnPost(editingPost) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!editingPost || !window.UniGoPortfolio.isOwnPost(editingPost)) return;
    // ตัดช่องว่างหน้าและหลังข้อความใน editText.value แล้วเก็บไว้ใน text
    const text = editText.value.trim();
    // ถ้า !text และ !editingPost.images?.length และ editingPost.image เป็นค่าว่างหรือ false และ editingPost.imageBlob เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!text && !editingPost.images?.length && !editingPost.image && !editingPost.imageBlob) {
      // ใส่ เรียก uiText() โดยส่ง “กรุณาเขียนข้อความหรือแนบรูปภาพในโพสต์” เป็นข้อความที่แสดงใน editError
      editError.textContent = uiText('กรุณาเขียนข้อความหรือแนบรูปภาพในโพสต์');
      // ตั้ง editError.hidden เป็น false เพื่อแสดงส่วนนี้
      editError.hidden = false;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก editForm แล้วเก็บไว้ใน submit
    const submit = editForm.querySelector('[type="submit"]');
    // ตั้ง submit.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    submit.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tags
      const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map(tag => tag.slice(1)))];
      // เรียก window.UniGoPostStorage.save() โดยส่ง { ...editingPost, text, tags, updatedAt: new Date().toISOString() } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoPostStorage.save({ ...editingPost, text, tags, updatedAt: new Date().toISOString() });
    } catch (error) {
      // ถ้า error?.partialSave เป็นจริงหรือมีค่า และ error.persistedPost เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (error?.partialSave && error.persistedPost) {
        // เก็บ ค่า error.persistedPost ไว้ใน savedPost
        const savedPost = error.persistedPost;
        // แปลงแต่ละรายการใน currentPosts แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน currentPosts
        currentPosts = currentPosts.map(post => post.id === savedPost.id ? savedPost : post);
        // เก็บ null ไว้ใน editingPost
        editingPost = null;
        // ปิดหน้าต่างหรือการเชื่อมต่อ editor
        editor.close();
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { renderProfilePosts(); renderProfileMedia(); } catch { /* Keep the confirmed save even if rendering fails. */ }
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try { await loadProfileContent(); } catch { /* The persistence result is reported separately below. */ }
        // ใส่ เรียก uiText() โดยส่ง “บันทึกข้อความโพสต์แล้ว แต่ยืนยันข้อมูลหรืออัปเดตรูปไม่ครบ กร” เป็นข้อความที่แสดงใน profileStatus
        profileStatus.textContent = uiText('บันทึกข้อความโพสต์แล้ว แต่ยืนยันข้อมูลหรืออัปเดตรูปไม่ครบ กรุณาตรวจรายการอีกครั้ง');
        // ตั้ง editError.hidden เป็น true เพื่อซ่อนส่วนนี้
        editError.hidden = true;
        // ตั้ง submit.disabled เป็น false เพื่อให้กลับมาใช้งานได้
        submit.disabled = false;
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // ใส่ เรียก window.UniGoSocialApi.formatMutationError() โดยส่ง error, uiText('บันทึกโพสต์ไม่สำเร็จ กรุณาลองอีกครั้ง') เป็นข้อความที่แสดงใน editError
      editError.textContent = window.UniGoSocialApi.formatMutationError(error, uiText('บันทึกโพสต์ไม่สำเร็จ กรุณาลองอีกครั้ง'));
      // ตั้ง editError.hidden เป็น false เพื่อแสดงส่วนนี้
      editError.hidden = false;
      // ตั้ง submit.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      submit.disabled = false;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ปิดหน้าต่างหรือการเชื่อมต่อ editor
    editor.close();
    // เก็บ null ไว้ใน editingPost
    editingPost = null;
    // ตั้ง editError.hidden เป็น true เพื่อซ่อนส่วนนี้
    editError.hidden = true;
    // ล้างข้อความที่แสดงใน profileStatus
    profileStatus.textContent = '';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก loadProfileContent() เพื่ออ่านโพสต์และพอร์ตจาก API โดยไม่ให้ response จากบัญชีก่อนเขียนทับหน้าปัจจุบัน ก่อนทำคำสั่งถัดไป
      await loadProfileContent();
      // ถ้า postsReadFailed เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (postsReadFailed) profileStatus.textContent = uiText('บันทึกโพสต์แล้ว แต่โหลดรายการโพสต์ล่าสุดไม่สำเร็จ');
    } catch {
      // ใส่ เรียก uiText() โดยส่ง “บันทึกโพสต์แล้ว แต่แสดงรายการล่าสุดไม่สำเร็จ” เป็นข้อความที่แสดงใน profileStatus
      profileStatus.textContent = uiText('บันทึกโพสต์แล้ว แต่แสดงรายการล่าสุดไม่สำเร็จ');
    } finally { submit.disabled = false; }
  });
  // เมื่อกดที่ document.querySelector('#close-profile-post-editor') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#close-profile-post-editor').addEventListener('click', () => editor.close());
  // เมื่อกดที่ editor ให้ทำคำสั่งในฟังก์ชันด้านใน
  editor.addEventListener('click', event => { if (event.target === editor) editor.close(); });
  // เมื่อเกิดเหตุการณ์ social:post-createdที่ document ให้เรียก loadProfileContent() ต่อ
  document.addEventListener('social:post-created', loadProfileContent);

  // เรียก Object.defineProperties() โดยส่ง profileApi, { isOwnProfile: { value: isOwnProfile, enumerable: true }, currentUser: { get() { return store.
  Object.defineProperties(profileApi, {
    isOwnProfile: { value: isOwnProfile, enumerable: true },
    currentUser: { get() { return store.getVerifiedCurrentProfile(); }, enumerable: true },
    viewedUser: { get() { return viewedUser; }, enumerable: true },
  });
  // เรียก Object.assign() โดยส่ง profileApi, { activateTab: activateProfileTab, updateHeader: updateProfileHeader, // แสดงข้อความแจ้งผลให้ผู
  Object.assign(profileApi, {
    activateTab: activateProfileTab,
    updateHeader: updateProfileHeader,
    // แสดงข้อความแจ้งผลให้ผู้ใช้เห็น
    showStatus(message) { document.querySelector('#profile-status').textContent = message; },
  });
  // เรียก resolveProfileReady()
  resolveProfileReady();
  // เรียก loadProfileContent() เพื่ออ่านโพสต์และพอร์ตจาก API โดยไม่ให้ response จากบัญชีก่อนเขียนทับหน้าปัจจุบัน
  loadProfileContent();
  // เรียก loadFollowSummary() เพื่อโหลดจำนวนผู้ติดตามและคนที่เราติดตาม
  loadFollowSummary();
}());
