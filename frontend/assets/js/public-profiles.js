var uiText = window.UniGoPreferences?.t || (text => text);
// รวมโปรไฟล์สาธารณะและชื่อผู้ใช้ปัจจุบันไว้ที่เดียว
(function () {
  const store = window.UniGoProfileStore;
  const remoteProfiles = new Map();
  // A persisted cache is never treated as the signed-in account before /auth/me and /profiles/me succeed.
  const currentUserId = () => store.getVerifiedCurrentProfile?.()?.userId || '';
  // Backend เติมเฉพาะโปรไฟล์สาธารณะในรายการนี้ก่อนโหลด scripts
  function publicUsers() {
    return (window.UniGoPublicUsers || []).filter((user) => user && !user.demo && !user.isDemo
      && !String(user.id || user.userId).startsWith('demo-') && user.visibility !== 'private' && user.status !== 'draft')
      .map((user) => ({ ...user, userId: user.userId || user.id }));
  }
  const avatarLoads = new WeakMap();

  // คืนชื่อสาธารณะเดียวกันทั้ง Feed, Profile และ Portfolio
  function getDisplayName(profile) {
    const cachedUserId = store.getState().profile.userId;
    if (profile?.userId && profile.userId === cachedUserId && !store.isCurrentAccountVerified?.(cachedUserId)) {
      return uiText('ผู้ใช้ UniGO');
    }
    if (profile && profile.userId === currentUserId()) return store.getDisplayName(profile);
    return [profile && profile.nickname, profile && profile.displayName,
      `${profile && profile.firstName || ''} ${profile && profile.lastName || ''}`]
      .find((name) => typeof name === 'string' && name.trim())?.trim() || uiText('ผู้ใช้ UniGO');
  }

  // อ่านโปรไฟล์ตาม userId โดยไม่สร้างผู้ใช้ตัวอย่าง
  function getById(userId) {
    if (userId === currentUserId()) {
      const profile = store.getVerifiedCurrentProfile();
      if (!profile) return null;
      return { ...profile, preferences: { ...store.getState().preferences } };
    }
    const profile = remoteProfiles.get(userId) || publicUsers().find((user) => user.userId === userId);
    return profile ? { ...profile, preferences: { ...profile.preferences } } : null;
  }

  function setRemoteProfile(profile) {
    if (!profile || typeof profile.userId !== 'string' || !/^\d+$/.test(profile.userId)) {
      throw new TypeError('Invalid public profile response.');
    }
    const educationLabels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
    remoteProfiles.set(profile.userId, {
      userId: profile.userId,
      username: profile.username,
      displayName: profile.displayName || '',
      nickname: '',
      avatarUrl: profile.avatarUrl || '',
      bio: profile.bio || '',
      statusText: profile.statusText || '',
      educationType: profile.educationType || '',
      education: educationLabels[profile.educationType] || '',
      role: educationLabels[profile.educationType] || '',
      followingCount: 0,
      followerCount: 0,
      preferences: {},
    });
    return remoteProfiles.get(profile.userId);
  }

  // คืนรายชื่อแนะนำจากข้อมูลสาธารณะของระบบ
  function getSuggestions() { return []; }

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
      time.textContent = Date.now() - date.getTime() < 60000 ? uiText('เมื่อสักครู่') : date.toLocaleString((window.UniGoPreferences?.locale || 'th-TH'));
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
    if (element.dataset) delete element.dataset.identityState;
    const token = (avatarLoads.get(element) || 0) + 1;
    avatarLoads.set(element, token);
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
  }

  // อัปเดต Avatar และชื่อปัจจุบันใน Sidebar/จุดเขียนโพสต์
  function renderCurrentAvatarSlots() {
    const userId = currentUserId();
    const profile = userId ? getById(userId) : null;
    document.querySelectorAll('[data-current-user-avatar]').forEach((element) => {
      if (profile) renderAvatar(element, profile);
      else {
        element.replaceChildren();
        element.textContent = 'U';
        element.dataset.identityState = store.identityStatus || 'pending';
      }
    });
    document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      element.textContent = profile ? getDisplayName(profile) : '';
    });
    document.querySelectorAll('[data-current-user-username]').forEach((element) => {
      element.textContent = profile?.username ? `@${profile.username}` : '';
    });
    document.querySelectorAll('[data-current-user-education]').forEach((element) => {
      element.textContent = profile?.education || '';
    });
  }

  // สะท้อน profile text/รูปที่บันทึกบนหน้าอื่นโดยไม่ต้อง reload
  function handleCurrentProfileChange(event) {
    // Local storage changes are not authoritative. The auth service publishes a verified snapshot
    // after /auth/me and /profiles/me have both succeeded.
    renderCurrentAvatarSlots();
  }

  // สร้างรายการแนะนำที่มีลิงก์และปุ่มติดตามแยกคำสั่งกัน
  function renderSuggestions(container, limit = 4) {
    if (!container) return;
    const note = document.createElement('p');
    note.className = 'panel-subtitle';
    note.textContent = uiText('การแนะนำสมาชิกยังไม่มี API รองรับ — ใช้ช่องค้นหาเพื่อค้นหาสมาชิกจริง');
    container.replaceChildren(note);
  }

  // เปลี่ยนสถานะติดตามโดยไม่เปิดโปรไฟล์
  function handleSuggestionClick(event) {
    const button = event.target.closest('.follow-button');
    if (!button) return;
    window.UniGoFollowing?.set(button.dataset.followUser, button.getAttribute('aria-pressed') !== 'true')
      .catch((error) => { button.title = error.message || uiText('เปลี่ยนสถานะติดตามไม่ได้'); });
  }

  document.querySelectorAll('[data-current-user-avatar]').forEach((element) => {
    element.setAttribute('aria-hidden', 'true');
  });
  document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      element.textContent = getDisplayName(getById(currentUserId()));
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
  window.addEventListener('unigo-identity-status-change', renderCurrentAvatarSlots);
  window.addEventListener('storage', (event) => {
    if (event.key === 'unigo-profile-v1') renderCurrentAvatarSlots();
  });

  window.UniGoPublicProfiles = {
    get currentUserId() { return currentUserId(); },
    getById,
    setRemoteProfile,
    getDisplayName,
    getSuggestions,
    getProfileUrl,
    renderAvatar,
    createComment,
    renderSuggestions,
  };
}());
