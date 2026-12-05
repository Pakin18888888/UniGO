// รวมข้อมูลสาธารณะของตัวอย่างและชื่อผู้ใช้ปัจจุบันไว้ที่เดียว
(function () {
  const store = window.UniGoProfileStore;
  const currentUserId = store.currentUserId;
  const demoUsers = [
    {
      userId: 'unigo-user-pim-001', nickname: 'พิม เค.', username: 'pimlearns', role: 'นักเรียน',
      education: 'นักเรียนที่สนใจการเตรียมพอร์ตและชีวิตมหาวิทยาลัย',
      bio: 'กำลังเตรียมพอร์ตและแบ่งปันไอเดียการเรียนรู้', followingCount: 42, followerCount: 91,
      preferences: { showEducationOnProfile: true, showConnections: true },
    },
    {
      userId: 'unigo-user-bright-001', nickname: 'ไบรท์ เอส.', username: 'bright', role: 'นักศึกษา',
      education: 'นักศึกษาที่สนใจการเรียนรู้ตลอดชีวิต',
      bio: 'ความก้าวหน้าเล็ก ๆ ในแต่ละวันรวมกันเป็นก้าวใหญ่', followingCount: 78, followerCount: 123,
      preferences: { showEducationOnProfile: false, showConnections: true },
    },
    {
      userId: 'unigo-user-pim-a-001', nickname: 'พิม อาร์.', username: 'pimlRearns', role: 'นักศึกษา',
      education: '', bio: 'ยินดีแบ่งปันประสบการณ์ในรั้วมหาวิทยาลัย', followingCount: 55, followerCount: 67,
      preferences: { showEducationOnProfile: false, showConnections: true },
    },
    {
      userId: 'unigo-user-mint-001', nickname: 'มินท์', username: 'mintstudy', role: 'นักเรียน',
      education: '', bio: 'กำลังค้นหาเส้นทางการเรียนที่ใช่', followingCount: 33, followerCount: 58,
      preferences: { showEducationOnProfile: false, showConnections: false },
    },
  ];
  const avatarUrls = new Map();
  const avatarLoads = new WeakMap();

  // คืนชื่อสาธารณะเดียวกันทั้ง Feed, Profile และ Portfolio
  function getDisplayName(profile) {
    if (profile && profile.userId === currentUserId) return store.getDisplayName(profile);
    return [profile && profile.nickname, profile && profile.displayName,
      `${profile && profile.firstName || ''} ${profile && profile.lastName || ''}`]
      .find((name) => typeof name === 'string' && name.trim())?.trim() || 'ผู้ใช้ UniGO';
  }

  // คืน currentUser หรือข้อมูล demo ตาม stable userId
  function getById(userId) {
    if (userId === currentUserId) {
      const state = store.getState();
      return { ...state.profile, preferences: { ...state.preferences } };
    }
    const profile = demoUsers.find((user) => user.userId === userId);
    return profile ? { ...profile, preferences: { ...profile.preferences } } : null;
  }

  // คืนรายชื่อแนะนำจากข้อมูลสาธารณะชุดเดียวกับโพสต์ตัวอย่าง
  function getSuggestions(limit = 4) {
    return [getById(currentUserId), ...demoUsers]
      .filter((profile) => profile && profile.userId !== currentUserId)
      .slice(0, limit);
  }

  // สร้างลิงก์โดยใช้ stable userId เป็น routing key
  function getProfileUrl(userId) {
    return `profile.html?user=${encodeURIComponent(userId)}`;
  }

  // แสดง Avatar จาก Blob ของเจ้าของโดยคืน Object URL เก่าก่อน
  async function renderAvatar(element, profile) {
    if (!element || !profile) return;
    const token = (avatarLoads.get(element) || 0) + 1;
    avatarLoads.set(element, token);
    const oldUrl = avatarUrls.get(element);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    avatarUrls.delete(element);
    element.replaceChildren();
    element.textContent = getDisplayName(profile).trim().charAt(0) || 'U';
    if (profile.userId !== currentUserId || typeof store.getProfileAssets !== 'function') return;
    try {
      const assets = await store.getProfileAssets(currentUserId);
      if (!assets.avatar || avatarLoads.get(element) !== token || !element.isConnected) return;
      const url = URL.createObjectURL(assets.avatar);
      avatarUrls.set(element, url);
      const image = document.createElement('img');
      image.className = 'user-avatar-image';
      image.src = url;
      image.alt = '';
      image.setAttribute('aria-hidden', 'true');
      element.replaceChildren(image);
    } catch {
      // ใช้ตัวอักษรแทนเมื่ออ่านรูปในเครื่องไม่สำเร็จ
    }
  }

  // อัปเดต Avatar และชื่อปัจจุบันใน Sidebar/จุดเขียนโพสต์
  function renderCurrentAvatarSlots() {
    const profile = getById(currentUserId);
    document.querySelectorAll('[data-current-user-avatar]').forEach((element) => renderAvatar(element, profile));
    document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      element.textContent = getDisplayName(profile);
    });
  }

  // สะท้อน profile text/รูปที่บันทึกบนหน้าอื่นโดยไม่ต้อง reload
  function handleCurrentProfileChange(event) {
    const state = event.detail;
    if (!state || !state.profile) return;
    const profile = { ...state.profile, preferences: { ...state.preferences } };
    document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      element.textContent = getDisplayName(profile);
    });
    document.querySelectorAll('[data-current-user-avatar]').forEach((element) => renderAvatar(element, profile));
  }

  // สร้างรายการแนะนำที่มีลิงก์และปุ่มติดตามแยกคำสั่งกัน
  function renderSuggestions(container, limit = 4) {
    if (!container) return;
    container.replaceChildren(...getSuggestions(limit).map((profile) => {
      const row = document.createElement('div');
      row.className = 'suggestion';
      const link = document.createElement('a');
      link.className = 'suggestion-profile-link';
      link.href = getProfileUrl(profile.userId);
      const avatar = document.createElement('span');
      avatar.className = 'avatar';
      avatar.setAttribute('aria-hidden', 'true');
      renderAvatar(avatar, profile);
      const identity = document.createElement('span');
      const name = document.createElement('strong');
      name.textContent = getDisplayName(profile);
      const username = document.createElement('small');
      username.textContent = `@${profile.username}`;
      identity.append(name, username);
      link.append(avatar, identity);
      const follow = document.createElement('button');
      follow.type = 'button';
      follow.className = 'follow-button';
      follow.setAttribute('aria-pressed', 'false');
      follow.textContent = 'ติดตาม';
      row.append(link, follow);
      return row;
    }));
  }

  // เปลี่ยนสถานะติดตามโดยไม่เปิดโปรไฟล์
  function handleSuggestionClick(event) {
    const button = event.target.closest('.follow-button');
    if (!button) return;
    const following = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(following));
    button.textContent = following ? 'กำลังติดตาม' : 'ติดตาม';
  }

  function cleanUpAvatarUrls() {
    avatarUrls.forEach((url) => URL.revokeObjectURL(url));
    avatarUrls.clear();
  }

  document.querySelectorAll('[data-current-user-avatar]').forEach((element) => {
    element.setAttribute('aria-hidden', 'true');
  });
  document.querySelectorAll('[data-current-user-name]').forEach((element) => {
    element.textContent = getDisplayName(getById(currentUserId));
  });
  document.querySelectorAll('#suggested-users, #profile-suggested-users').forEach((container) => {
    renderSuggestions(container, container.id === 'profile-suggested-users' ? 3 : 4);
    container.addEventListener('click', handleSuggestionClick);
  });
  renderCurrentAvatarSlots();
  window.addEventListener('unigo-profile-state-change', handleCurrentProfileChange);
  window.addEventListener('storage', (event) => {
    if (event.key === 'unigo-profile-demo-v1') renderCurrentAvatarSlots();
  });
  window.addEventListener('pagehide', cleanUpAvatarUrls);

  window.UniGoPublicProfiles = {
    currentUserId,
    getById,
    getDisplayName,
    getSuggestions,
    getProfileUrl,
    renderAvatar,
    renderSuggestions,
  };
}());
