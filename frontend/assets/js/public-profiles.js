// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   publicUsers
// อ่านข้อมูลและเรียก API
//   getDisplayName, getById, getSuggestions, getProfileUrl
// บันทึกและเปลี่ยนข้อมูล
//   setRemoteProfile, createComment
// แสดงผลและสร้างส่วนหน้าจอ
//   renderAvatar, renderCurrentAvatarSlots
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   handleCurrentProfileChange

var uiText = window.UniGoPreferences?.t || (text => text);
// รวมโปรไฟล์สาธารณะและชื่อผู้ใช้ปัจจุบันไว้ที่เดียว
(function () {
  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน remoteProfiles
  const remoteProfiles = new Map();
  // A persisted cache is never treated as the signed-in account before /auth/me and /profiles/me succeed.
  // อ่านรหัสบัญชีที่กำลังใช้งาน
  const currentUserId = () => store.getVerifiedCurrentProfile?.()?.userId || '';
  // Backend เติมเฉพาะโปรไฟล์สาธารณะในรายการนี้ก่อนโหลด scripts
  function publicUsers() {
    // ส่ง แปลงแต่ละรายการใน (window.UniGoPublicUsers || []).filter((user) => user && !user.demo && !user.isDemo && !String( แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return (window.UniGoPublicUsers || []).filter((user) => user && !user.demo && !user.isDemo
      && !String(user.id || user.userId).startsWith('demo-') && user.visibility !== 'private' && user.status !== 'draft')
      .map((user) => ({ ...user, userId: user.userId || user.id }));
  }
  // สร้าง WeakMap ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน avatarLoads
  const avatarLoads = new WeakMap();

  // คืนชื่อสาธารณะเดียวกันทั้ง Feed, Profile และ Portfolio
  function getDisplayName(profile) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์

    // เก็บ ค่า store.getState().profile.userId ไว้ใน cachedUserId
    const cachedUserId = store.getState().profile.userId;
    // ถ้า profile?.userId เป็นจริงหรือมีค่า และ profile.userId เท่ากับ cachedUserId และ store.isCurrentAccountVerified?.(cachedUserId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (profile?.userId && profile.userId === cachedUserId && !store.isCurrentAccountVerified?.(cachedUserId)) {
      // ส่ง เรียก uiText() โดยส่ง “ผู้ใช้ UniGO” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return uiText('ผู้ใช้ UniGO');
    }
    // ถ้า profile เป็นจริงหรือมีค่า และ profile.userId เท่ากับ currentUserId() ให้ส่ง store.getDisplayName(profile) กลับไปทันที
    if (profile && profile.userId === currentUserId()) return store.getDisplayName(profile);
    // ส่ง [profile && profile.nickname, profile && profile.displayName, `${profile && profile.firstName | ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “ผู้ใช้ UniGO” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return [profile && profile.nickname, profile && profile.displayName,
      `${profile && profile.firstName || ''} ${profile && profile.lastName || ''}`]
      .find((name) => typeof name === 'string' && name.trim())?.trim() || uiText('ผู้ใช้ UniGO');
  }

  // อ่านโปรไฟล์ตาม userId โดยไม่สร้างผู้ใช้ตัวอย่าง
  function getById(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ถ้า userId เท่ากับ currentUserId() ให้ทำคำสั่งในเงื่อนไขนี้
    if (userId === currentUserId()) {
      // เรียก store.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน profile
      const profile = store.getVerifiedCurrentProfile();
      // ถ้า profile เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
      if (!profile) return null;
      // ส่ง ออบเจ็กต์ที่รวม preferences กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return { ...profile, preferences: { ...store.getState().preferences } };
    }
    // เรียก remoteProfiles.get() โดยส่ง userId ถ้าเป็นค่าว่างหรือ false จึงใช้ หาตัวแรกใน publicUsers() ที่ตรงกับเงื่อนไข แล้วเก็บผลไว้ใน profile
    const profile = remoteProfiles.get(userId) || publicUsers().find((user) => user.userId === userId);
    // ส่ง ค่าที่เลือกตามเงื่อนไข profile เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return profile ? { ...profile, preferences: { ...profile.preferences } } : null;
  }

  // จำโปรไฟล์ที่โหลดจากระบบไว้ใช้ร่วมกัน
  function setRemoteProfile(profile) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์

    // ถ้า profile เป็นค่าว่างหรือ false หรือ typeof profile.userId ไม่เท่ากับ “string” หรือ /^\d+$/.test(profile.userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!profile || typeof profile.userId !== 'string' || !/^\d+$/.test(profile.userId)) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new TypeError('Invalid public profile response.');
    }
    // เก็บ ออบเจ็กต์ที่รวม school, university, general ไว้ใน educationLabels
    const educationLabels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
    // เรียก remoteProfiles.set() โดยส่ง profile.userId, { userId: profile.userId, username: profile.username, displayName: profile.displayName || '', n
    remoteProfiles.set(profile.userId, {
      userId: profile.userId,
      username: profile.username,
      displayName: profile.displayName || '',
      nickname: '',
      avatarUrl: profile.avatarUrl || '',
      coverUrl: profile.coverUrl || '',
      bio: profile.bio || '',
      statusText: profile.statusText || '',
      educationType: profile.educationType || '',
      education: educationLabels[profile.educationType] || '',
      role: educationLabels[profile.educationType] || '',
      followingCount: 0,
      followerCount: 0,
      preferences: {},
    });
    // ส่ง เรียก remoteProfiles.get() โดยส่ง profile.userId กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return remoteProfiles.get(profile.userId);
  }

  // คืนรายชื่อแนะนำจากข้อมูลสาธารณะของระบบ
  function getSuggestions() { return []; }

  // สร้างลิงก์โดยใช้ stable userId เป็น routing key
  function getProfileUrl(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `profile.html?user=${encodeURIComponent(userId)}`;
  }

  // สร้างความคิดเห็นที่มีรูป ชื่อ โรล และเวลาในรูปแบบเดียวกัน
  function createComment(profile, text, createdAt = new Date().toISOString()) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์ / text = ข้อความที่ต้องแสดงหรือบันทึก / createdAt

    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement('div');
    // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
    row.className = 'comment-item';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
    const avatar = document.createElement('span');
    // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
    avatar.className = 'avatar avatar-user comment-avatar';
    // เรียก renderAvatar() เพื่อแสดง Avatar จาก Blob ของเจ้าของโดยคืน Object URL เก่าก่อน
    renderAvatar(avatar, profile);
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน body
    const body = document.createElement('div');
    // กำหนดคลาสให้ body เพื่อใช้จัดหน้าตาด้วย CSS
    body.className = 'comment-body';
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน heading
    const heading = document.createElement('div');
    // กำหนดคลาสให้ heading เพื่อใช้จัดหน้าตาด้วย CSS
    heading.className = 'comment-heading';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน identity
    const identity = document.createElement('span');
    // กำหนดคลาสให้ identity เพื่อใช้จัดหน้าตาด้วย CSS
    identity.className = 'comment-identity';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน line
    const line = document.createElement('span');
    // กำหนดคลาสให้ line เพื่อใช้จัดหน้าตาด้วย CSS
    line.className = 'post-author-line';
    // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน name
    const name = document.createElement('strong');
    // ใส่ เรียก getDisplayName() เพื่อคืนชื่อสาธารณะเดียวกันทั้ง Feed, Profile และ Portfolio เป็นข้อความที่แสดงใน name
    name.textContent = getDisplayName(profile);
    // เพิ่ม name ลงใน line
    line.append(name);
    // เก็บ ค่า profile.role ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[profile.educationType] ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน roleName
    const roleName = profile.role || { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[profile.educationType] || '';
    // ถ้า roleName เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (roleName) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน role
      const role = document.createElement('span');
      // กำหนดคลาสให้ role เพื่อใช้จัดหน้าตาด้วย CSS
      role.className = 'post-role';
      // เก็บค่าจาก roleName ไว้ใน role.dataset.role
      role.dataset.role = roleName;
      // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน role
      role.textContent = ` - ${roleName}`;
      // เพิ่ม role ลงใน line
      line.append(role);
    }
    // สร้างแท็ก “time” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน time
    const time = document.createElement('time');
    // กำหนดคลาสให้ time เพื่อใช้จัดหน้าตาด้วย CSS
    time.className = 'comment-time';
    // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
    const date = new Date(createdAt);
    // ถ้า Number.isNaN(date.getTime()) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Number.isNaN(date.getTime())) {
      // เรียก date.toISOString() แล้วเก็บผลไว้ใน time.dateTime
      time.dateTime = date.toISOString();
      // เรียก date.toISOString() แล้วเก็บผลไว้ใน time.dataset.createdAt
      time.dataset.createdAt = date.toISOString();
      // เรียก date.toLocaleString() โดยส่ง window.UniGoPreferences?.locale || 'th-TH', { dateStyle: 'long', timeStyle: 'medium' } แล้วเก็บผลไว้ใน time.title
      time.title = date.toLocaleString(window.UniGoPreferences?.locale || 'th-TH', { dateStyle: 'long', timeStyle: 'medium' });
      // ใส่ window.UniGoFormatPostAge?.(date.toISOString()) ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “เมื่อสักครู่” เป็นข้อความที่แสดงใน time
      time.textContent = window.UniGoFormatPostAge?.(date.toISOString()) || uiText('เมื่อสักครู่');
      // เพิ่ม time ลงใน line
      line.append(time);
    }
    // เพิ่ม line ลงใน identity
    identity.append(line);
    // ถ้า profile.username เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (profile.username) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
      const username = document.createElement('span');
      // กำหนดคลาสให้ username เพื่อใช้จัดหน้าตาด้วย CSS
      username.className = 'post-username';
      // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน username
      username.textContent = `@${profile.username}`;
      // เพิ่ม username ลงใน identity
      identity.append(username);
    }
    // เพิ่ม identity ลงใน heading
    heading.append(identity);
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน message
    const message = document.createElement('p');
    // นำค่า text ไปแสดงเป็นข้อความใน message
    message.textContent = text;
    // เพิ่ม heading, message ลงใน body
    body.append(heading, message);
    // เพิ่ม avatar, body ลงใน row
    row.append(avatar, body);
    // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return row;
  }

  // แสดง Avatar จาก Blob ของเจ้าของโดยคืน Object URL เก่าก่อน
  async function renderAvatar(element, profile) {
    // ค่าที่รับมา: element = องค์ประกอบบนหน้าที่จะใช้ / profile = ข้อมูลโปรไฟล์

    // ถ้า element เป็นค่าว่างหรือ false หรือ profile เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!element || !profile) return;
    // ถ้า element.dataset เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (element.dataset) delete element.dataset.identityState;
    // เก็บ (avatarLoads.get(element) || 0) + 1 ไว้ใน token
    const token = (avatarLoads.get(element) || 0) + 1;
    // เรียก avatarLoads.set() โดยส่ง element, token
    avatarLoads.set(element, token);
    // ล้างเนื้อหาที่อยู่ภายใน element
    element.replaceChildren();
    // ใส่ เรียก getDisplayName(profile).trim().charAt() โดยส่ง 0 ถ้าเป็นค่าว่างหรือ false จึงใช้ “U” เป็นข้อความที่แสดงใน element
    element.textContent = getDisplayName(profile).trim().charAt(0) || 'U';
    // ถ้า profile.avatarUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (profile.avatarUrl) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดคลาสให้ image เพื่อใช้จัดหน้าตาด้วย CSS
      image.className = 'user-avatar-image';
      // กำหนดลิงก์ของ image เป็น ค่า profile.avatarUrl
      image.src = profile.avatarUrl;
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // แทนเนื้อหาเดิมของ element ด้วย image
      element.replaceChildren(image);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
  }

  // อัปเดต Avatar และชื่อปัจจุบันใน Sidebar/จุดเขียนโพสต์
  function renderCurrentAvatarSlots() {
    // เรียก currentUserId() แล้วเก็บผลไว้ใน userId
    const userId = currentUserId();
    // เก็บ ค่าที่เลือกตามเงื่อนไข userId เป็นจริงหรือมีค่า ไว้ใน profile
    const profile = userId ? getById(userId) : null;
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-avatar]')
    document.querySelectorAll('[data-current-user-avatar]').forEach((element) => {
      // ถ้า profile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (profile) renderAvatar(element, profile);
      else {
        // ล้างเนื้อหาที่อยู่ภายใน element
        element.replaceChildren();
        // ใส่ “U” เป็นข้อความที่แสดงใน element
        element.textContent = 'U';
        // เก็บ ค่า store.identityStatus ถ้าเป็นค่าว่างหรือ false จึงใช้ “pending” ไว้ใน element.dataset.identityState
        element.dataset.identityState = store.identityStatus || 'pending';
      }
    });
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-name]')
    document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      // ใส่ ค่าที่เลือกตามเงื่อนไข profile เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน element
      element.textContent = profile ? getDisplayName(profile) : '';
    });
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-username]')
    document.querySelectorAll('[data-current-user-username]').forEach((element) => {
      // ใส่ ค่าที่เลือกตามเงื่อนไข profile?.username เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน element
      element.textContent = profile?.username ? `@${profile.username}` : '';
    });
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-education]')
    document.querySelectorAll('[data-current-user-education]').forEach((element) => {
      // ใส่ profile?.education ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน element
      element.textContent = profile?.education || '';
    });
  }

  // สะท้อน profile text/รูปที่บันทึกบนหน้าอื่นโดยไม่ต้อง reload
  function handleCurrentProfileChange(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // Local storage changes are not authoritative. The auth service publishes a verified snapshot
    // after /auth/me and /profiles/me have both succeeded.
    // เรียก renderCurrentAvatarSlots() เพื่ออัปเดต Avatar และชื่อปัจจุบันใน Sidebar/จุดเขียนโพสต์
    renderCurrentAvatarSlots();
  }


  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-avatar]')
  document.querySelectorAll('[data-current-user-avatar]').forEach((element) => {
    // กำหนดคุณสมบัติ “aria-hidden” ของ element เป็น “true”
    element.setAttribute('aria-hidden', 'true');
  });
  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-name]')
  document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      // ใส่ เรียก getDisplayName() เพื่อคืนชื่อสาธารณะเดียวกันทั้ง Feed, Profile และ Portfolio เป็นข้อความที่แสดงใน element
      element.textContent = getDisplayName(getById(currentUserId()));
  });
  // เรียก renderCurrentAvatarSlots() เพื่ออัปเดต Avatar และชื่อปัจจุบันใน Sidebar/จุดเขียนโพสต์
  renderCurrentAvatarSlots();
  // เมื่อหน้าเว็บโหลดโครงสร้างเสร็จที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('DOMContentLoaded', () => {
    // เรียก renderCurrentAvatarSlots() เพื่ออัปเดต Avatar และชื่อปัจจุบันใน Sidebar/จุดเขียนโพสต์
    renderCurrentAvatarSlots();
  });
  // เมื่อเกิดเหตุการณ์ unigo-profile-state-changeที่ window ให้เรียก handleCurrentProfileChange() ต่อ
  window.addEventListener('unigo-profile-state-change', handleCurrentProfileChange);
  // เมื่อเกิดเหตุการณ์ unigo-identity-status-changeที่ window ให้เรียก renderCurrentAvatarSlots() ต่อ
  window.addEventListener('unigo-identity-status-change', renderCurrentAvatarSlots);
  // เมื่อเกิดเหตุการณ์ storageที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('storage', (event) => {
    // ถ้า event.key เท่ากับ “unigo-profile-v1” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'unigo-profile-v1') renderCurrentAvatarSlots();
  });

  // เก็บ ออบเจ็กต์ที่รวม currentUserId, getById, setRemoteProfile, getDisplayName, getSuggestions, getProfileUrl และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน window.UniGoPublicProfiles
  window.UniGoPublicProfiles = {
    // อ่านรหัสบัญชีที่กำลังใช้งาน
    get currentUserId() { return currentUserId(); },
    getById,
    setRemoteProfile,
    getDisplayName,
    getSuggestions,
    getProfileUrl,
    renderAvatar,
    createComment,
  };
}());
