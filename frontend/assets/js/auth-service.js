// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   requireUser, safeFrontendTarget
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   publishAccountState, clearIdentityCache, cacheVerifiedProfile
// อ่านข้อมูลและเรียก API
//   getCurrentUser, getProfileForUser, getMyProfile, getPublicProfile
//   requestPasswordReset, getCurrentAccount
// บันทึกและเปลี่ยนข้อมูล
//   updateMyProfile, changeUsername, changePassword, completeOnboarding
//   uploadAvatar, deleteAvatar, uploadProfileCover, deleteProfileCover
//   resetPassword, login, register, logout

// ติดต่อระบบบัญชีและจำสถานะผู้ใช้ที่ยืนยันแล้ว
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // เก็บ null ไว้ใน currentUser
  let currentUser = null;
  // เก็บ null ไว้ใน currentAccount
  let currentAccount = null;
  // เก็บ null ไว้ใน authRequest
  let authRequest = null;
  // เก็บ null ไว้ใน accountRequest
  let accountRequest = null;
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน profileRequests
  const profileRequests = new Map();
  // เก็บ 0 ไว้ใน identityVersion
  let identityVersion = 0;

  // ถ้า api เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!api) throw new Error('Shared API client is not loaded.');

  // ตรวจว่าผลตอบกลับมีบัญชีผู้ใช้ที่ใช้งานได้
  function requireUser(payload, label) {
    // ค่าที่รับมา: payload = ข้อมูลผลตอบกลับ / label = ข้อความหัวข้อ

    // เก็บ payload?.data?.user ไว้ใน user
    const user = payload?.data?.user;
    // ถ้า user เป็นค่าว่างหรือ false หรือ typeof user.id ไม่เท่ากับ “string” หรือ /^\d+$/.test(user.id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!user || typeof user.id !== 'string' || !/^\d+$/.test(user.id)) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(`${label}: server response did not include a valid account ID.`);
    }
    // ส่งค่าใน user กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return user;
  }

  // แจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
  function publishAccountState(account, status = 'guest') {
    // ค่าที่รับมา: account = ข้อมูลบัญชีที่ระบบยืนยันแล้ว / status

    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent('unigo-account-state-change', {
      detail: account?.user ? {
        status: 'authenticated',
        user: { id: account.user.id, username: account.user.username || '', role: account.user.role || 'user' },
        profile: account.profile ? {
          userId: account.profile.userId,
          username: account.profile.username || account.user.username || '',
          displayName: account.profile.displayName || '',
          avatarUrl: account.profile.avatarUrl || '',
          coverUrl: account.profile.coverUrl || '',
          educationType: account.profile.educationType || '',
          contactVisibility: account.profile.contactVisibility || 'private',
          bio: account.profile.bio || '',
          statusText: account.profile.statusText || '',
          onboardingCompletedAt: account.profile.onboardingCompletedAt || null,
        } : null,
      } : { status, user: null, profile: null },
    }));
  }

  // ล้างข้อมูลบัญชีที่เคยจำไว้
  function clearIdentityCache(status = 'guest') {
    // ค่าที่รับมา: status

    // ปรับค่า identityVersion ด้วย += 1
    identityVersion += 1;
    // เก็บ null ไว้ใน currentUser
    currentUser = null;
    // เก็บ null ไว้ใน currentAccount
    currentAccount = null;
    // เก็บ null ไว้ใน authRequest
    authRequest = null;
    // เก็บ null ไว้ใน accountRequest
    accountRequest = null;
    // เรียก profileRequests.clear()
    profileRequests.clear();
    // ถ้า status เท่ากับ “pending” ให้ทำคำสั่งในเงื่อนไขนี้
    if (status === 'pending') store?.markIdentityPending?.();
    else store?.markIdentityGuest?.();
    // ถ้า typeof store?.clearCurrentAccountCache เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof store?.clearCurrentAccountCache === 'function') {
      // เรียก store.clearCurrentAccountCache()
      store.clearCurrentAccountCache();
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { sessionStorage.removeItem('unigo-preview-session'); } catch { /* storage may be unavailable */ }
    // เรียก publishAccountState() เพื่อแจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
    publishAccountState(null, status);
  }

  // จำข้อมูลโปรไฟล์ที่ยืนยันจากระบบแล้ว
  function cacheVerifiedProfile(user, profile) {
    // ค่าที่รับมา: user = ข้อมูลผู้ใช้ / profile = ข้อมูลโปรไฟล์

    // ถ้า store เป็นค่าว่างหรือ false หรือ typeof store.saveState ไม่เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!store || typeof store.saveState !== 'function') {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('ระบบซิงก์โปรไฟล์ยังโหลดไม่พร้อม กรุณาลองใหม่'));
    }
    // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน persisted
    const persisted = store.getState();
    // ถ้า persisted.profile?.userId ไม่เท่ากับ user.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (persisted.profile?.userId !== user.id) {
      // เรียก store.clearCurrentAccountCache()
      store.clearCurrentAccountCache();
    }
    // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน previous
    const previous = store.getState();
    // เก็บ ค่า previous.profile ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน oldProfile
    const oldProfile = previous.profile || {};
    // เก็บค่าจาก profile ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน serverProfile
    const serverProfile = profile || {};
    // เก็บ ออบเจ็กต์ที่รวม school, university, general ไว้ใน educationLabels
    const educationLabels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
    // เก็บ ค่าที่เลือกตามเงื่อนไข serverProfile.educationType เท่ากับ “school” ไว้ใน educationSummary
    const educationSummary = serverProfile.educationType === 'school'
      ? [serverProfile.schoolName, serverProfile.gradeLevel].filter(Boolean).join(' · ')
      : serverProfile.educationType === 'university'
        ? [serverProfile.universityName, serverProfile.universityYear ? uiFormat`ปี ${serverProfile.universityYear}` : ''].filter(Boolean).join(' · ')
        : serverProfile.educationType === 'general'
          ? serverProfile.schoolName || educationLabels.general
          : '';
    // เรียก store.saveState() โดยส่ง { ...previous, profile: { ...oldProfile, userId: user.id, username: user.username || '', email:
    store.saveState({
      ...previous,
      profile: {
        ...oldProfile,
        userId: user.id,
        username: user.username || '',
        email: user.email || '',
        firstName: serverProfile.firstName || user.profile?.firstName || '',
        lastName: serverProfile.lastName || user.profile?.lastName || '',
        displayName: serverProfile.displayName || user.profile?.displayName || '',
        nickname: '',
        avatarUrl: serverProfile.avatarUrl || '',
        coverUrl: serverProfile.coverUrl || '',
        bio: serverProfile.bio || '',
        statusText: serverProfile.statusText || '',
        educationType: serverProfile.educationType || '',
        contactVisibility: ['private', 'followers', 'public'].includes(serverProfile.contactVisibility)
          ? serverProfile.contactVisibility : 'private',
        education: educationSummary,
        role: educationLabels[serverProfile.educationType] || '',
      },
      registered: false,
      onboardingComplete: Boolean(serverProfile.onboardingCompletedAt),
    });
    store.markCurrentAccountVerified?.(user.id);
    // เก็บ ออบเจ็กต์ที่รวม user, profile, onboardingComplete ไว้ใน currentAccount
    currentAccount = { user, profile: { ...serverProfile, userId: user.id }, onboardingComplete: Boolean(serverProfile.onboardingCompletedAt) };
    // เรียก publishAccountState() เพื่อแจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
    publishAccountState(currentAccount);
    // ส่งค่าใน currentAccount กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return currentAccount;
  }

  // อ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ
  function getCurrentUser() {
    // ถ้า authRequest เป็นจริงหรือมีค่า ให้ส่ง authRequest กลับไปทันที
    if (authRequest) return authRequest;
    // เก็บค่าจาก identityVersion ไว้ใน requestVersion
    const requestVersion = identityVersion;
    // เรียก async () => { try { const payload = await api.request('/api/v1/auth/me'); const user = requireU() แล้วเก็บผลไว้ใน request
    const request = (async () => {
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // รอส่งคำขอไป “/api/v1/auth/me” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
        const payload = await api.request('/api/v1/auth/me');
        // เรียก requireUser() เพื่อตรวจว่าผลตอบกลับมีบัญชีผู้ใช้ที่ใช้งานได้ แล้วเก็บผลไว้ใน user
        const user = requireUser(payload, 'Session verification failed');
        // ถ้า requestVersion ไม่เท่ากับ identityVersion ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (requestVersion !== identityVersion) throw new Error('Account verification was superseded.');
        // เก็บ store?.verifiedUserId ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน verifiedId
        const verifiedId = store?.verifiedUserId || '';
        // ถ้า verifiedId เป็นจริงหรือมีค่า และ verifiedId ไม่เท่ากับ user.id ให้ทำคำสั่งในเงื่อนไขนี้
        if (verifiedId && verifiedId !== user.id) {
          // เก็บ null ไว้ใน currentAccount
          currentAccount = null;
          store.markIdentityPending?.();
          store.clearCurrentAccountCache?.();
          store.markIdentityPending?.();
        }
        // เก็บค่าจาก user ไว้ใน currentUser
        currentUser = user;
        // ส่งค่าใน user กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return user;
      } catch (error) {
        // ถ้า error?.status เท่ากับ 401 และ requestVersion เท่ากับ identityVersion ให้ทำคำสั่งในเงื่อนไขนี้
        if (error?.status === 401 && requestVersion === identityVersion) {
          // เก็บ store?.getState?.().profile?.userId ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน error.cachedUserId
          error.cachedUserId = store?.getState?.().profile?.userId || '';
          // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
          clearIdentityCache('guest');
        }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
      }
    })();
    // เก็บค่าจาก request ไว้ใน authRequest
    authRequest = request;
    // หลังงานก่อนหน้าสำเร็จ ให้ทำฟังก์ชันที่ผูกไว้ต่อ
    request.then(
      () => { if (authRequest === request) authRequest = null; },
      () => { if (authRequest === request) authRequest = null; },
    );
    // ส่งค่าใน request กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return request;
  }

  // อ่านโปรไฟล์ของบัญชีที่ระบุ
  function getProfileForUser(user) {
    // ค่าที่รับมา: user = ข้อมูลผู้ใช้

    // เรียก profileRequests.get() โดยส่ง user.id แล้วเก็บผลไว้ใน existing
    const existing = profileRequests.get(user.id);
    // ถ้า existing เป็นจริงหรือมีค่า ให้ส่ง existing กลับไปทันที
    if (existing) return existing;
    // เก็บค่าจาก identityVersion ไว้ใน requestVersion
    const requestVersion = identityVersion;
    // เรียก async () => { const payload = await api.request('/api/v1/profiles/me'); const profile = payload() แล้วเก็บผลไว้ใน request
    const request = (async () => {
      // รอส่งคำขอไป “/api/v1/profiles/me” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
      const payload = await api.request('/api/v1/profiles/me');
      // เก็บ payload?.data?.profile ไว้ใน profile
      const profile = payload?.data?.profile;
      // ถ้า requestVersion ไม่เท่ากับ identityVersion ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (requestVersion !== identityVersion) throw new Error('Profile verification was superseded.');
      // ถ้า !profile หรือ typeof profile.userId !== 'string' หรือ /^\d+$/.test(profile.userId) เป็นค่าว่างหรือ false หรือ profile.userId ไม่เท่ากับ user.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (!profile || typeof profile.userId !== 'string' || !/^\d+$/.test(profile.userId) || profile.userId !== user.id) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Profile verification failed for the current session.');
      }
      // เรียก cacheVerifiedProfile() เพื่อจำข้อมูลโปรไฟล์ที่ยืนยันจากระบบแล้ว แล้วเก็บผลไว้ใน account
      const account = cacheVerifiedProfile(user, profile);
      // ถ้า account?.user เป็นค่าว่างหรือ false หรือ account.user.id ไม่เท่ากับ user.id หรือ account.profile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!account?.user || account.user.id !== user.id || !account.profile) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(uiText('ยืนยันบัญชีและโปรไฟล์จากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่'));
      }
      // ส่งค่าใน account กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return account;
    })();
    // เรียก profileRequests.set() โดยส่ง user.id, request
    profileRequests.set(user.id, request);
    // หลังงานก่อนหน้าสำเร็จ ให้ทำฟังก์ชันที่ผูกไว้ต่อ
    request.then(
      () => { if (profileRequests.get(user.id) === request) profileRequests.delete(user.id); },
      () => { if (profileRequests.get(user.id) === request) profileRequests.delete(user.id); },
    );
    // ส่งค่าใน request กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return request;
  }

  // โหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ
  async function getMyProfile() {
    // รอเรียก getCurrentUser() เพื่ออ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ แล้วเก็บผลไว้ใน user
    const user = await getCurrentUser();
    // รอเรียก getProfileForUser() เพื่ออ่านโปรไฟล์ของบัญชีที่ระบุ แล้วเก็บผลไว้ใน account
    const account = await getProfileForUser(user);
    // ส่ง ค่า account.profile กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return account.profile;
  }

  // บันทึกข้อมูลโปรไฟล์ของบัญชีปัจจุบัน
  async function updateMyProfile(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // รอเรียก getCurrentUser() เพื่ออ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ แล้วเก็บผลไว้ใน user
    const user = await getCurrentUser();
    // รอส่งคำขอไป “/api/v1/profiles/me” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/profiles/me', {
      method: 'PATCH',
      json: fields,
    });
    // เก็บ payload?.data?.profile ไว้ใน profile
    const profile = payload?.data?.profile;
    // ถ้า profile เป็นค่าว่างหรือ false หรือ profile.userId ไม่เท่ากับ user.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (!profile || profile.userId !== user.id) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('Profile update response did not match the authenticated account.');
    }
    // เรียก cacheVerifiedProfile() เพื่อจำข้อมูลโปรไฟล์ที่ยืนยันจากระบบแล้ว
    cacheVerifiedProfile(user, profile);
    // ส่งค่าใน profile กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return profile;
  }

  // ขอเปลี่ยนชื่อผู้ใช้หลังยืนยันรหัสผ่านปัจจุบัน
  async function changeUsername({ currentPassword, newUsername }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ currentPassword, newUsername

    // รอเรียก getCurrentAccount() เพื่ออ่านบัญชีปัจจุบันและสถานะการเข้าสู่ระบบ แล้วเก็บผลไว้ใน existing
    const existing = await getCurrentAccount();
    // ถ้า existing?.user เป็นค่าว่างหรือ false หรือ typeof existing.user.id ไม่เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!existing?.user || typeof existing.user.id !== 'string') {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('กรุณาเข้าสู่ระบบใหม่ก่อนเปลี่ยน Username'));
    }
    // รอส่งคำขอไป “/api/v1/auth/username” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/auth/username', {
      method: 'PATCH',
      json: { currentPassword, newUsername },
    });
    // เก็บ payload?.data?.user ไว้ใน user
    const user = payload?.data?.user;
    // ถ้า user เป็นค่าว่างหรือ false หรือ user.id ไม่เท่ากับ existing.user.id หรือ user.username ไม่เท่ากับ String(newUsername).trim() ให้ทำคำสั่งในเงื่อนไขนี้
    if (!user || user.id !== existing.user.id || user.username !== String(newUsername).trim()) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('เซิร์ฟเวอร์ยืนยันการเปลี่ยน Username ไม่สำเร็จ'));
    }

    // The mutation response is server-confirmed. Keep the verified role and
    // profile, updating only the account field the endpoint owns.
    // เก็บ ออบเจ็กต์ที่รวม username ไว้ใน currentUser
    currentUser = { ...existing.user, username: user.username };
    // ถ้า existing.profile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (existing.profile) {
      // เรียก cacheVerifiedProfile() เพื่อจำข้อมูลโปรไฟล์ที่ยืนยันจากระบบแล้ว
      cacheVerifiedProfile(currentUser, { ...existing.profile, username: user.username });
    } else {
      // เก็บ ออบเจ็กต์ที่รวม user ไว้ใน currentAccount
      currentAccount = { ...existing, user: currentUser };
      // เรียก publishAccountState() เพื่อแจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
      publishAccountState(currentAccount);
    }
    // ส่งค่าใน currentAccount กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return currentAccount;
  }

  // ขอเปลี่ยนรหัสผ่านและยกเลิก session เดิมตามกติกาของระบบ
  async function changePassword({ currentPassword, newPassword, confirmPassword }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ currentPassword, newPassword, confirmPassword

    // รอส่งคำขอไป “/api/v1/auth/password” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/auth/password', {
      method: 'PATCH',
      json: { currentPassword, newPassword, confirmPassword },
    });
    // ถ้า payload?.success ไม่เท่ากับ true ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (payload?.success !== true) throw new Error(uiText('เซิร์ฟเวอร์ยืนยันการเปลี่ยนรหัสผ่านไม่สำเร็จ'));
    // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
    clearIdentityCache();
    // ส่งค่าใน payload กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return payload;
  }

  // ส่งข้อมูลเพื่อจบขั้นตอนตั้งค่าบัญชี
  async function completeOnboarding(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // รอเรียก getCurrentUser() เพื่ออ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ แล้วเก็บผลไว้ใน user
    const user = await getCurrentUser();
    // รอส่งคำขอไป “/api/v1/profiles/me/onboarding” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/profiles/me/onboarding', {
      method: 'PUT',
      json: fields,
    });
    // เก็บ payload?.data?.profile ไว้ใน savedProfile
    const savedProfile = payload?.data?.profile;
    // ถ้า savedProfile เป็นค่าว่างหรือ false หรือ savedProfile.userId ไม่เท่ากับ user.id หรือ savedProfile.onboardingCompletedAt เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!savedProfile || savedProfile.userId !== user.id || !savedProfile.onboardingCompletedAt) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('The server did not confirm onboarding completion.');
    }
    // ส่ง เรียก getProfileForUser() เพื่ออ่านโปรไฟล์ของบัญชีที่ระบุ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return getProfileForUser(user);
  }

  // อัปโหลดรูปโปรไฟล์ที่เลือก
  async function uploadAvatar(file) {
    // ค่าที่รับมา: file = ไฟล์ที่เลือก

    // ถ้า file instanceof Blob เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!(file instanceof Blob)) throw new TypeError('Choose a valid avatar image first.');
    // เก็บ รวบรวมค่าจากฟอร์มเพื่อเตรียมส่ง ไว้ใน form
    const form = new FormData();
    // เพิ่ม “avatar”, file ลงใน form
    form.append('avatar', file);
    // รอส่งคำขอไป “/api/v1/profiles/me/avatar” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/profiles/me/avatar', {
      method: 'POST',
      body: form,
    });
    // เก็บ payload?.data?.avatarUrl ไว้ใน avatarUrl
    const avatarUrl = payload?.data?.avatarUrl;
    // ถ้า typeof avatarUrl ไม่เท่ากับ “string” หรือ avatarUrl.startsWith('/uploads/avatars/') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof avatarUrl !== 'string' || !avatarUrl.startsWith('/uploads/avatars/')) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('The server did not return a valid avatar URL.');
    }
    // เรียก getMyProfile() เพื่อโหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ ก่อนทำคำสั่งถัดไป
    await getMyProfile();
    // ส่งค่าใน avatarUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return avatarUrl;
  }

  // ลบรูปโปรไฟล์ของบัญชี
  async function deleteAvatar() {
    // รอส่งคำขอไป “/api/v1/profiles/me/avatar” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/profiles/me/avatar', { method: 'DELETE' });
    // ถ้า payload?.data?.avatarUrl ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (payload?.data?.avatarUrl !== null) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('The server did not confirm avatar removal.');
    }
    // เรียก getMyProfile() เพื่อโหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ ก่อนทำคำสั่งถัดไป
    await getMyProfile();
    // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return null;
  }

  // อัปโหลดรูปปกโปรไฟล์
  async function uploadProfileCover(file) {
    // ค่าที่รับมา: file = ไฟล์ที่เลือก

    // ถ้า file instanceof Blob เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!(file instanceof Blob)) throw new TypeError('Choose a valid cover image first.');
    // เก็บ รวบรวมค่าจากฟอร์มเพื่อเตรียมส่ง ไว้ใน form
    const form = new FormData();
    // เพิ่ม “cover”, file ลงใน form
    form.append('cover', file);
    // รอส่งคำขอไป “/api/v1/profiles/me/cover” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/profiles/me/cover', { method: 'POST', body: form });
    // เก็บ payload?.data?.coverUrl ไว้ใน coverUrl
    const coverUrl = payload?.data?.coverUrl;
    // ถ้า typeof coverUrl ไม่เท่ากับ “string” หรือ coverUrl.startsWith('/uploads/profile-covers/') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof coverUrl !== 'string' || !coverUrl.startsWith('/uploads/profile-covers/')) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('The server did not return a valid profile cover URL.');
    }
    // เรียก getMyProfile() เพื่อโหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ ก่อนทำคำสั่งถัดไป
    await getMyProfile();
    // ส่งค่าใน coverUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return coverUrl;
  }

  // ลบรูปปกโปรไฟล์
  async function deleteProfileCover() {
    // รอส่งคำขอไป “/api/v1/profiles/me/cover” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/profiles/me/cover', { method: 'DELETE' });
    // ถ้า payload?.data?.coverUrl ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (payload?.data?.coverUrl !== null) throw new Error('The server did not confirm profile cover removal.');
    // เรียก getMyProfile() เพื่อโหลดโปรไฟล์ของบัญชีปัจจุบันจากระบบ ก่อนทำคำสั่งถัดไป
    await getMyProfile();
    // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return null;
  }

  // โหลดข้อมูลโปรไฟล์ที่เปิดเผยต่อผู้ใช้อื่น
  async function getPublicProfile(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ถ้า typeof userId ไม่เท่ากับ “string” หรือ /^[1-9][0-9]{0,19}$/.test(userId) เป็นค่าว่างหรือ false หรือ BigInt(userId) มากกว่า 18446744073709551615 ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof userId !== 'string' || !/^[1-9][0-9]{0,19}$/.test(userId)
      || BigInt(userId) > 18446744073709551615n) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new TypeError('Invalid profile ID.');
    }
    // รอส่งคำขอไป `/api/v1/profiles/${encodeURIComponent(userId)}` แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(`/api/v1/profiles/${encodeURIComponent(userId)}`);
    // เก็บ payload?.data?.profile ไว้ใน profile
    const profile = payload?.data?.profile;
    // ถ้า profile เป็นค่าว่างหรือ false หรือ profile.userId ไม่เท่ากับ userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!profile || profile.userId !== userId) throw new Error('Public profile response was invalid.');
    window.UniGoPublicProfiles?.setRemoteProfile(profile);
    // ส่งค่าใน profile กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return profile;
  }

  // ขอส่งลิงก์สำหรับตั้งรหัสผ่านใหม่
  async function requestPasswordReset({ email }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ email

    // ส่ง ส่งคำขอไป “/api/v1/auth/forgot-password” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return api.request('/api/v1/auth/forgot-password', {
      method: 'POST',
      json: { email },
    });
  }

  // ตรวจคำขอแล้วตั้งรหัสผ่านใหม่
  async function resetPassword({ token, newPassword, confirmPassword }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ token, newPassword, confirmPassword

    // ส่ง ส่งคำขอไป “/api/v1/auth/reset-password” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return api.request('/api/v1/auth/reset-password', {
      method: 'POST',
      json: { token, newPassword, confirmPassword },
    });
  }

  // อ่านบัญชีปัจจุบันและสถานะการเข้าสู่ระบบ
  function getCurrentAccount(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // ใช้ผลจากระบบเป็นตัวตัดสินสถานะบัญชี ไม่ถือว่าข้อมูลโปรไฟล์ที่เคยจำไว้ยืนยันการเข้าสู่ระบบได้

    if (options.force === true) {
      // เก็บ null ไว้ใน currentUser
      currentUser = null;
      // เก็บ null ไว้ใน currentAccount
      currentAccount = null;
      // ปรับค่า identityVersion ด้วย += 1
      identityVersion += 1;
      // เก็บ null ไว้ใน authRequest
      authRequest = null;
      // เก็บ null ไว้ใน accountRequest
      accountRequest = null;
      // เรียก profileRequests.clear()
      profileRequests.clear();
      store?.markIdentityPending?.();
    }
    // ถ้า currentAccount?.profile เป็นจริงหรือมีค่า และ store?.isCurrentAccountVerified?.(currentAccount.user.id) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (currentAccount?.profile && store?.isCurrentAccountVerified?.(currentAccount.user.id)) {
      // ส่ง เรียก Promise.resolve() โดยส่ง currentAccount กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return Promise.resolve(currentAccount);
    }
    // ถ้า accountRequest เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (accountRequest) {
      // ส่ง เรียก accountRequest.then() โดยส่ง (account) => { if (!account?.user || account.profile || (options.allowAdminWithoutProfile && ac กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return accountRequest.then((account) => {
        // ถ้า account?.user เป็นค่าว่างหรือ false หรือ account.profile เป็นจริงหรือมีค่า หรือ options.allowAdminWithoutProfile เป็นจริงหรือมีค่า และ account.user.role เท่ากับ “admin” ให้ส่ง account กลับไปทันที
        if (!account?.user || account.profile || (options.allowAdminWithoutProfile && account.user.role === 'admin')) return account;
        // ส่ง เรียก getProfileForUser() เพื่ออ่านโปรไฟล์ของบัญชีที่ระบุ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return getProfileForUser(account.user);
      });
    }
    // เก็บค่าจาก identityVersion ไว้ใน requestVersion
    const requestVersion = identityVersion;
    // เรียก async () => { try { const user = await getCurrentUser(); if (options.allowAdminWithoutProfile =() แล้วเก็บผลไว้ใน request
    const request = (async () => {
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // รอเรียก getCurrentUser() เพื่ออ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ แล้วเก็บผลไว้ใน user
        const user = await getCurrentUser();
        // ถ้า options.allowAdminWithoutProfile เท่ากับ true และ user.role เท่ากับ “admin” ให้ทำคำสั่งในเงื่อนไขนี้
        if (options.allowAdminWithoutProfile === true && user.role === 'admin') {
          // เก็บ ออบเจ็กต์ที่รวม user, profile, onboardingComplete ไว้ใน account
          const account = { user, profile: null, onboardingComplete: false };
          // ถ้า store?.verifiedUserId เป็นจริงหรือมีค่า และ store.verifiedUserId ไม่เท่ากับ user.id ให้ทำคำสั่งในเงื่อนไขนี้
          if (store?.verifiedUserId && store.verifiedUserId !== user.id) store.clearCurrentAccountCache?.();
          store?.markCurrentAccountVerified?.(user.id);
          // เก็บค่าจาก account ไว้ใน currentAccount
          currentAccount = account;
          // เรียก publishAccountState() เพื่อแจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
          publishAccountState(account);
          // ส่งค่าใน account กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return account;
        }
        // รอเรียก getProfileForUser() เพื่ออ่านโปรไฟล์ของบัญชีที่ระบุ แล้วเก็บผลไว้ใน account
        const account = await getProfileForUser(user);
        // ถ้า requestVersion ไม่เท่ากับ identityVersion ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (requestVersion !== identityVersion) throw new Error('Account verification was superseded.');
        // เก็บค่าจาก account ไว้ใน currentAccount
        currentAccount = account;
        // ส่งค่าใน account กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return account;
      } catch (error) {
        // ถ้า options.allowGuest เท่ากับ true และ error?.status เท่ากับ 401 ให้ส่ง null กลับไปทันที
        if (options.allowGuest === true && error?.status === 401) return null;
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
      }
    })();
    // เก็บค่าจาก request ไว้ใน accountRequest
    accountRequest = request;
    // หลังงานก่อนหน้าสำเร็จ ให้ทำฟังก์ชันที่ผูกไว้ต่อ
    request.then(
      () => { if (accountRequest === request) accountRequest = null; },
      () => { if (accountRequest === request) accountRequest = null; },
    );
    // ส่งค่าใน request กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return request;
  }

  // ตรวจข้อมูลเข้าสู่ระบบและเปิด session ของบัญชี
  async function login({ identifier, password, rememberMe }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ identifier, password, rememberMe

    // รอส่งคำขอไป “/api/v1/auth/login” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน loginPayload
    const loginPayload = await api.request('/api/v1/auth/login', {
      method: 'POST',
      json: { identifier, password, ...(rememberMe === undefined ? {} : { rememberMe }) },
    });
    // เรียก requireUser() เพื่อตรวจว่าผลตอบกลับมีบัญชีผู้ใช้ที่ใช้งานได้ แล้วเก็บผลไว้ใน loginUser
    const loginUser = requireUser(loginPayload, 'Login failed');
    // The login response may establish a different session; discard the previous account before verification.
    // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
    clearIdentityCache('pending');
    // เตรียมตัวแปร user ไว้รับค่าภายหลัง
    let user;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ผลจาก เรียก getCurrentUser() เพื่ออ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ ไว้ใน user
      user = await getCurrentUser();
    } catch (error) {
      // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน verificationError
      const verificationError = new Error(uiText('เข้าสู่ระบบแล้ว แต่ตรวจสอบ session หรือโปรไฟล์ไม่สำเร็จ กรุณาลองใหม่'));
      // เก็บ “SESSION_VERIFICATION_FAILED” ไว้ใน verificationError.code
      verificationError.code = 'SESSION_VERIFICATION_FAILED';
      // เก็บ error?.status ไว้ใน verificationError.status
      verificationError.status = error?.status;
      // เก็บ error?.cachedUserId ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน verificationError.cachedUserId
      verificationError.cachedUserId = error?.cachedUserId || '';
      // เก็บค่าจาก error ไว้ใน verificationError.cause
      verificationError.cause = error;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw verificationError;
    }
    // ถ้า user.id ไม่เท่ากับ loginUser.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (user.id !== loginUser.id) {
      // เก็บ null ไว้ใน currentUser
      currentUser = null;
      // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
      clearIdentityCache();
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('The authenticated session does not match the login response.');
    }
    // ถ้า user.role เท่ากับ “admin” ให้ทำคำสั่งในเงื่อนไขนี้
    if (user.role === 'admin') {
      // เก็บ ออบเจ็กต์ที่รวม user, profile, onboardingComplete ไว้ใน account
      const account = { user, profile: null, onboardingComplete: false };
      store?.markCurrentAccountVerified?.(user.id);
      // เก็บค่าจาก account ไว้ใน currentAccount
      currentAccount = account;
      // เรียก publishAccountState() เพื่อแจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
      publishAccountState(account);
      // ส่งค่าใน account กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return account;
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก getProfileForUser() เพื่ออ่านโปรไฟล์ของบัญชีที่ระบุ แล้วเก็บผลไว้ใน account
      const account = await getProfileForUser(user);
      // ถ้า account?.user เป็นค่าว่างหรือ false หรือ account.user.id ไม่เท่ากับ user.id หรือ account.profile เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!account?.user || account.user.id !== user.id || !account.profile) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(uiText('ยืนยันบัญชีและโปรไฟล์จากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่'));
      }
      // ส่งค่าใน account กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return account;
    } catch (error) {
      // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน verificationError
      const verificationError = new Error(uiText('เข้าสู่ระบบแล้ว แต่ตรวจสอบ session หรือโปรไฟล์ไม่สำเร็จ กรุณาลองใหม่'));
      // เก็บ “SESSION_VERIFICATION_FAILED” ไว้ใน verificationError.code
      verificationError.code = 'SESSION_VERIFICATION_FAILED';
      // เก็บ error?.status ไว้ใน verificationError.status
      verificationError.status = error?.status;
      // เก็บ error?.cachedUserId ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน verificationError.cachedUserId
      verificationError.cachedUserId = error?.cachedUserId || '';
      // เก็บค่าจาก error ไว้ใน verificationError.cause
      verificationError.cause = error;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw verificationError;
    }
  }

  // ส่งข้อมูลเพื่อสมัครบัญชีใหม่
  async function register(fields) {
    // ค่าที่รับมา: fields = ข้อมูลช่องกรอกที่จะส่ง

    // รอส่งคำขอไป “/api/v1/auth/register” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/auth/register', {
      method: 'POST',
      json: {
        firstName: fields.firstName,
        lastName: fields.lastName,
        nickname: fields.nickname,
        username: fields.username,
        email: fields.email,
        password: fields.password,
        confirmPassword: fields.confirmPassword,
        acceptTerms: fields.acceptTerms === true,
      },
    });

    // เรียก requireUser() เพื่อตรวจว่าผลตอบกลับมีบัญชีผู้ใช้ที่ใช้งานได้ แล้วเก็บผลไว้ใน user
    const user = requireUser(payload, uiText('สมัครสมาชิกไม่สำเร็จ'));
    // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
    clearIdentityCache('pending');
    // เตรียมตัวแปร account ไว้รับค่าภายหลัง
    let account;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ผลจาก เรียก getCurrentAccount() เพื่ออ่านบัญชีปัจจุบันและสถานะการเข้าสู่ระบบ ไว้ใน account
      account = await getCurrentAccount();
    } catch (error) {
      // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน verificationError
      const verificationError = new Error(uiText('สมัครสมาชิกแล้ว แต่ตรวจสอบบัญชีไม่สำเร็จ กรุณาลองเข้าสู่ระบบอีกครั้ง'));
      // เก็บค่าจาก error ไว้ใน verificationError.cause
      verificationError.cause = error;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw verificationError;
    }
    // ถ้า account.user.id ไม่เท่ากับ user.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (account.user.id !== user.id) {
      // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
      clearIdentityCache();
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('บัญชีที่เข้าสู่ระบบไม่ตรงกับบัญชีที่เพิ่งสมัคร กรุณาเข้าสู่ระบบอีกครั้ง'));
    }
    // ส่งค่าใน account กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return account;
  }

  // ออกจากระบบและล้างข้อมูลบัญชีที่หน้าเว็บจำไว้
  async function logout() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // ส่งคำขอไป “/api/v1/auth/logout” แล้วรอผลตอบกลับ ก่อนทำคำสั่งถัดไป
      await api.request('/api/v1/auth/logout', { method: 'POST' });
    } catch (error) {
      // ถ้า error?.status ไม่เท่ากับ 401 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (error?.status !== 401) throw error;
    }
    // เรียก clearIdentityCache() เพื่อล้างข้อมูลบัญชีที่เคยจำไว้
    clearIdentityCache();
  }

  window.addEventListener?.('storage', (event) => {
    // ถ้า event.key ไม่เท่ากับ “unigo-profile-v1” ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'unigo-profile-v1') return;
    // เก็บ “” ไว้ใน nextUserId
    let nextUserId = '';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { nextUserId = JSON.parse(event.newValue || '{}')?.profile?.userId || ''; } catch { /* Treat malformed cache as a switch. */ }
    // ถ้า currentAccount?.user?.id เป็นค่าว่างหรือ false หรือ nextUserId เท่ากับ currentAccount.user.id ให้จบฟังก์ชันตรงนี้
    if (!currentAccount?.user?.id || nextUserId === currentAccount.user.id) return;
    // เก็บ null ไว้ใน currentUser
    currentUser = null;
    // เก็บ null ไว้ใน currentAccount
    currentAccount = null;
    // เก็บ null ไว้ใน accountRequest
    accountRequest = null;
    // เก็บ null ไว้ใน authRequest
    authRequest = null;
    // เรียก profileRequests.clear()
    profileRequests.clear();
    // ปรับค่า identityVersion ด้วย += 1
    identityVersion += 1;
    store?.markIdentityPending?.();
    // เรียก publishAccountState() เพื่อแจ้งส่วนอื่นเมื่อสถานะบัญชีเปลี่ยน
    publishAccountState(null, 'pending');
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    getCurrentAccount({ allowGuest: true, force: true }).catch(() => {});
  });

  // ตรวจหน้าปลายทางก่อนส่งผู้ใช้ไปต่อ
  function safeFrontendTarget(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า typeof value !== 'string' หรือ !value.startsWith('/') หรือ value.startsWith('//') เป็นจริงหรือมีค่า หรือ value.includes('\\') เป็นจริงหรือมีค่า ให้ส่ง null กลับไปทันที
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน target
      const target = new URL(value, window.location.origin);
      // ถ้า target.origin ไม่เท่ากับ window.location.origin ให้ส่ง null กลับไปทันที
      if (target.origin !== window.location.origin) return null;
      // เรียก decodeURIComponent() โดยส่ง target.pathname แล้วเก็บผลไว้ใน pathname
      const pathname = decodeURIComponent(target.pathname);
      // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowed
      const allowed = new Set([
        '/frontend/admin.html',
        '/frontend/Social Community.html',
        '/frontend/Search.html',
        '/frontend/Portfolio.html',
        '/frontend/university.html',
        '/frontend/Exam Library.html',
        '/frontend/Live Chat.html',
        '/frontend/profile.html',
        '/frontend/onboarding.html',
      ]);
      // ถ้า allowed.has(pathname) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
      if (!allowed.has(pathname)) return null;
      // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return null;
    }
  }

  // เรียก Object.freeze() โดยส่ง { getCurrentUser, getCurrentAccount, getMyProfile, updateMyProfile, changeUsername, changePassw แล้วเก็บผลไว้ใน window.UniGoAuth
  window.UniGoAuth = Object.freeze({
    getCurrentUser,
    getCurrentAccount,
    getMyProfile,
    updateMyProfile,
    changeUsername,
    changePassword,
    completeOnboarding,
    uploadAvatar,
    deleteAvatar,
    uploadProfileCover,
    deleteProfileCover,
    getPublicProfile,
    requestPasswordReset,
    resetPassword,
    login,
    register,
    logout,
    safeFrontendTarget,
    clearIdentityCache,
    // อ่านผู้ใช้ที่กำลังใช้งานระบบ
    get currentUser() { return currentUser; },
  });
  // เก็บ ค่า window.UniGoAuth ไว้ใน window.UniGoAccountBackend
  window.UniGoAccountBackend = window.UniGoAuth;
}());
