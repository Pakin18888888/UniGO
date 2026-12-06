// รวมโปรไฟล์สาธารณะและชื่อผู้ใช้ปัจจุบันไว้ที่เดียว
(function () {
  const store = window.UniGoProfileStore;
  const currentUserId = store.currentUserId;
  // Backend เติมเฉพาะโปรไฟล์สาธารณะในรายการนี้ก่อนโหลด scripts
  function publicUsers() {
    return (window.UniGoPublicUsers || []).filter((user) => user && !user.demo && !user.isDemo
      && !String(user.id || user.userId).startsWith('demo-') && user.visibility !== 'private' && user.status !== 'draft')
      .map((user) => ({ ...user, userId: user.userId || user.id }));
  }
  const avatarUrls = new Map();
  const avatarLoads = new WeakMap();

  // คืนชื่อสาธารณะเดียวกันทั้ง Feed, Profile และ Portfolio
  function getDisplayName(profile) {
    if (profile && profile.userId === currentUserId) return store.getDisplayName(profile);
    return [profile && profile.nickname, profile && profile.displayName,
      `${profile && profile.firstName || ''} ${profile && profile.lastName || ''}`]
      .find((name) => typeof name === 'string' && name.trim())?.trim() || 'ผู้ใช้ UniGO';
  }

  // อ่านโปรไฟล์ตาม userId โดยไม่สร้างผู้ใช้ตัวอย่าง
  function getById(userId) {
    if (userId === currentUserId) {
      const state = store.getState();
      return { ...state.profile, preferences: { ...state.preferences } };
    }
    const profile = publicUsers().find((user) => user.userId === userId);
    return profile ? { ...profile, preferences: { ...profile.preferences } } : null;
  }

  // คืนรายชื่อแนะนำจากข้อมูลสาธารณะของระบบ
  function getSuggestions(limit = 4) {
    return publicUsers()
      .filter((profile) => profile && profile.userId !== currentUserId)
      .slice(0, limit);
  }

  // สร้างลิงก์โดยใช้ stable userId เป็น routing key
  function getProfileUrl(userId) {
    return `profile.html?user=${encodeURIComponent(userId)}`;
  }

  // สร้างความคิดเห็นที่มีรูป ชื่อ โรล และเวลาในรูปแบบเดียวกัน
  function createComment(profile, text, createdAt = new Date().toISOString()) {
    const row = document.createElement('div');
    row.className = 'comment-item';
    const avatar = document.createElement('span');
    avatar.className = 'avatar avatar-user comment-avatar';
    renderAvatar(avatar, profile);
    const body = document.createElement('div');
    body.className = 'comment-body';
    const heading = document.createElement('div');
    heading.className = 'comment-heading';
    const name = document.createElement('strong');
    name.textContent = getDisplayName(profile);
    heading.append(name);
    if (profile.role) {
      const role = document.createElement('span');
      role.className = 'post-role';
      role.dataset.role = profile.role;
      role.textContent = `· ${profile.role}`;
      heading.append(role);
    }
    const time = document.createElement('time');
    const date = new Date(createdAt);
    if (!Number.isNaN(date.getTime())) {
      time.dateTime = date.toISOString();
      time.textContent = Date.now() - date.getTime() < 60000 ? 'เมื่อสักครู่' : date.toLocaleString('th-TH');
      heading.append(time);
    }
    const message = document.createElement('p');
    message.textContent = text;
    body.append(heading, message);
    row.append(avatar, body);
    return row;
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
    if (profile.avatarUrl) {
      const image = document.createElement('img');
      image.className = 'user-avatar-image';
      image.src = profile.avatarUrl;
      image.alt = '';
      element.replaceChildren(image);
      return;
    }
    if (profile.userId !== currentUserId) return;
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
      if (profile.role) {
        const role = document.createElement('span');
        role.className = 'post-role';
        role.dataset.role = profile.role;
        role.textContent = profile.role;
        name.append(' · ', role);
      }
      const username = document.createElement('small');
      username.textContent = `@${profile.username}`;
      identity.append(name, username);
      link.append(avatar, identity);
      const follow = document.createElement('button');
      follow.type = 'button';
      follow.className = 'follow-button';
      follow.dataset.followUser = profile.userId;
      follow.dataset.followName = getDisplayName(profile);
      follow.setAttribute('aria-pressed', String(window.UniGoFollowing?.has(profile.userId) || false));
      follow.textContent = window.UniGoFollowing?.has(profile.userId) ? 'กำลังติดตาม' : 'ติดตาม';
      row.append(link, follow);
      return row;
    }));
  }

  // เปลี่ยนสถานะติดตามโดยไม่เปิดโปรไฟล์
  function handleSuggestionClick(event) {
    const button = event.target.closest('.follow-button');
    if (!button) return;
    const following = button.getAttribute('aria-pressed') !== 'true';
    try { window.UniGoFollowing?.set(button.dataset.followUser, following); }
    catch { button.textContent = 'ลองใหม่'; return; }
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
  document.addEventListener('DOMContentLoaded', () => {
    renderCurrentAvatarSlots();
    document.querySelectorAll('#suggested-users, #profile-suggested-users').forEach((container) => renderSuggestions(container, 5));
  });
  window.addEventListener('unigo-profile-state-change', handleCurrentProfileChange);
  window.addEventListener('storage', (event) => {
    if (event.key === 'unigo-profile-v1') renderCurrentAvatarSlots();
  });
  window.addEventListener('pagehide', cleanUpAvatarUrls);

  window.UniGoPublicProfiles = {
    currentUserId,
    getById,
    getDisplayName,
    getSuggestions,
    getProfileUrl,
    renderAvatar,
    createComment,
    renderSuggestions,
  };
}());
