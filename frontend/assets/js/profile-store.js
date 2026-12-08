// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   cloneDefaultState, normalizeState, clearCurrentAccountCache, markIdentityPending
//   markIdentityGuest, markCurrentAccountVerified
// อ่านข้อมูลและเรียก API
//   getState, getVerifiedCurrentUserId, getVerifiedCurrentProfile, getSavedItems
//   getCommunityPosts, getProfileAssets, getDisplayName
// บันทึกและเปลี่ยนข้อมูล
//   saveState, setIdentityStatus, removeSavedItem, saveCommunityPost
//   saveProfileAssets
// ตรวจข้อมูลและสิทธิ์
//   isCurrentAccountVerified, hasSavedItem
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   toggleSavedItem, openContentDatabase, toggleLikedPortfolio

// ข้อมูลโปรไฟล์กลางของ Frontend ไม่เก็บรหัสผ่านหรือโทเคน
(function () {
  // เก็บ “unigo-profile-v1” ไว้ใน STORAGE_KEY
  const STORAGE_KEY = 'unigo-profile-v1';
  // เก็บ “unigo-profile-content” ไว้ใน CONTENT_DB_NAME
  const CONTENT_DB_NAME = 'unigo-profile-content';
  // เก็บ 2 ไว้ใน CONTENT_DB_VERSION
  const CONTENT_DB_VERSION = 2;
  // เตรียมตัวแปร contentDatabasePromise ไว้รับค่าภายหลัง
  let contentDatabasePromise;
  // Persisted profile data is display cache only until the server verifies this page's session.
  // เก็บ “pending” ไว้ใน identityStatus
  let identityStatus = 'pending';
  // เก็บ “” ไว้ใน verifiedUserId
  let verifiedUserId = '';
  // เก็บ null ไว้ใน verifiedProfile
  let verifiedProfile = null;

  // เก็บ ออบเจ็กต์ที่รวม profile, registered, onboardingComplete, interests, preferences, usernameUsage และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน defaultState
  const defaultState = {
    profile: {
      userId: '',
      firstName: '',
      lastName: '',
      username: '',
      email: '',
      nickname: '',
      emailVerified: false,
      role: '',
      education: '',
      educationType: '',
      contactVisibility: 'private',
      statusText: '',
      bio: '',
      followingCount: 0,
      followerCount: 0,
    },
    registered: false,
    onboardingComplete: false,
    interests: [],
    preferences: {
      showEducationOnProfile: false,
      showConnections: true,
      messagePermission: 'everyone',
      newDeviceAlerts: false,
    },
    usernameUsage: { monthKey: '', used: 0 },
    securityDemo: { lastPasswordChangeAt: '' },
    likedPortfolioIds: [],
    savedItems: [],
    accountDeletionRequest: null,
  };

  // คืนสำเนาของค่าเริ่มต้นเพื่อไม่ให้หน้าใดแก้ข้อมูลต้นแบบโดยตรง
  function cloneDefaultState() {
    // ส่ง แปลงข้อความ JSON กลับเป็นข้อมูลที่ JavaScript ใช้ได้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return JSON.parse(JSON.stringify(defaultState));
  }

  // ทำความสะอาดข้อมูลจาก storage ให้เหลือเฉพาะฟิลด์โปรไฟล์ที่อนุญาต
  function normalizeState(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // เรียก cloneDefaultState() เพื่อคืนสำเนาของค่าเริ่มต้นเพื่อไม่ให้หน้าใดแก้ข้อมูลต้นแบบโดยตรง แล้วเก็บผลไว้ใน state
    const state = cloneDefaultState();
    // ถ้า value เป็นค่าว่างหรือ false หรือ typeof value ไม่เท่ากับ “object” ให้ส่ง state กลับไปทันที
    if (!value || typeof value !== 'object') return state;
    // ถ้า value.profile เป็นจริงหรือมีค่า และ typeof value.profile เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
    if (value.profile && typeof value.profile === 'object') {
      // เก็บค่าจาก value ไว้ใน { profile }
      const { profile } = value;
      // ทำคำสั่งด้านในทีละรายการของ ['userId', 'firstName', 'lastName', 'username', 'email', 'nickname', 'displayName', 'role', 'ed
      ['userId', 'firstName', 'lastName', 'username', 'email', 'nickname', 'displayName', 'role', 'education', 'educationType', 'statusText', 'bio', 'avatarUrl', 'coverUrl'].forEach((key) => {
        // ถ้า typeof profile[key] เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof profile[key] === 'string') state.profile[key] = profile[key];
      });
      // เก็บ ค่าที่เลือกตามเงื่อนไข ['private', 'followers', 'public'].includes(profile.contactVisibility) เป็นจริงหรือมีค่า ไว้ใน state.profile.contactVisibility
      state.profile.contactVisibility = ['private', 'followers', 'public'].includes(profile.contactVisibility)
        ? profile.contactVisibility : 'private';
      // เก็บ profile.emailVerified === true ไว้ใน state.profile.emailVerified
      state.profile.emailVerified = profile.emailVerified === true;
      // ทำคำสั่งด้านในทีละรายการของ ['followingCount', 'followerCount']
      ['followingCount', 'followerCount'].forEach((key) => {
        // ถ้า Number.isFinite(profile[key]) เป็นจริงหรือมีค่า และ profile[key] ไม่น้อยกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (Number.isFinite(profile[key]) && profile[key] >= 0) state.profile[key] = profile[key];
      });
    }
    // เก็บ value.registered === true ไว้ใน state.registered
    state.registered = value.registered === true;
    // เก็บ value.onboardingComplete === true ไว้ใน state.onboardingComplete
    state.onboardingComplete = value.onboardingComplete === true;
    // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(value.interests) เป็นจริงหรือมีค่า ไว้ใน state.interests
    state.interests = Array.isArray(value.interests) ? value.interests.filter((item) => typeof item === 'string') : [];
    // ถ้า value.preferences เป็นจริงหรือมีค่า และ typeof value.preferences เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
    if (value.preferences && typeof value.preferences === 'object') {
      // เก็บ value.preferences.showEducationOnProfile === true ไว้ใน state.preferences.showEducationOnProfile
      state.preferences.showEducationOnProfile = value.preferences.showEducationOnProfile === true;
      // เก็บ value.preferences.showConnections !== false ไว้ใน state.preferences.showConnections
      state.preferences.showConnections = value.preferences.showConnections !== false;
      // เก็บ ค่าที่เลือกตามเงื่อนไข ['everyone', 'following', 'nobody'].includes(value.preferences.messagePermission) เป็นจริงหรือมีค่า ไว้ใน state.preferences.messagePermission
      state.preferences.messagePermission = ['everyone', 'following', 'nobody'].includes(value.preferences.messagePermission)
        ? value.preferences.messagePermission : 'everyone';
      // เก็บ value.preferences.newDeviceAlerts === true ไว้ใน state.preferences.newDeviceAlerts
      state.preferences.newDeviceAlerts = value.preferences.newDeviceAlerts === true;
    }
    // ถ้า value.usernameUsage เป็นจริงหรือมีค่า และ typeof value.usernameUsage เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
    if (value.usernameUsage && typeof value.usernameUsage === 'object') {
      // เรียก Number() โดยส่ง value.usernameUsage.used แล้วเก็บผลไว้ใน used
      const used = Number(value.usernameUsage.used);
      // เก็บ ออบเจ็กต์ที่รวม monthKey, used ไว้ใน state.usernameUsage
      state.usernameUsage = {
        monthKey: typeof value.usernameUsage.monthKey === 'string' ? value.usernameUsage.monthKey : '',
        used: Number.isInteger(used) ? Math.max(0, Math.min(3, used)) : 0,
      };
    }
    // ถ้า value.securityDemo เป็นจริงหรือมีค่า และ typeof value.securityDemo.lastPasswordChangeAt เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (value.securityDemo && typeof value.securityDemo.lastPasswordChangeAt === 'string') {
      // เก็บ ค่า value.securityDemo.lastPasswordChangeAt ไว้ใน state.securityDemo.lastPasswordChangeAt
      state.securityDemo.lastPasswordChangeAt = value.securityDemo.lastPasswordChangeAt;
    }
    // ถ้า Array.isArray(value.likedPortfolioIds) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Array.isArray(value.likedPortfolioIds)) {
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน state.likedPortfolioIds
      state.likedPortfolioIds = [...new Set(value.likedPortfolioIds.filter((id) => typeof id === 'string'))];
    }
    // ถ้า Array.isArray(value.savedItems) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (Array.isArray(value.savedItems)) {
      // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน savedKeys
      const savedKeys = new Set();
      // เรียก value.savedItems.flatMap() โดยส่ง (item) => { if (!item || !['post', 'portfolio', 'exam'].includes(item.type) || typeof item.item แล้วเก็บผลไว้ใน state.savedItems
      state.savedItems = value.savedItems.flatMap((item) => {
        // ถ้า !item || !['post', 'portfolio', 'exam'].includes(item.type) || typeof item.itemId !== 'string' หรือ !item.userId.trim() หรือ typeof item.savedAt ไม่เท่ากับ “string” หรือ Number.isNaN(Date.parse(item.savedAt)) เป็นจริงหรือมีค่า ให้ส่ง [] กลับไปทันที
        if (!item || !['post', 'portfolio', 'exam'].includes(item.type)
          || typeof item.itemId !== 'string' || !item.itemId.trim()
          || typeof item.userId !== 'string' || !item.userId.trim()
          || typeof item.savedAt !== 'string' || Number.isNaN(Date.parse(item.savedAt))) return [];
        // เรียก new Date(item.savedAt).toISOString() แล้วเก็บผลไว้ใน savedAt
        const savedAt = new Date(item.savedAt).toISOString();
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
        const key = `${item.userId}\u0000${item.type}\u0000${item.itemId}`;
        // ถ้า savedKeys.has(key) เป็นจริงหรือมีค่า ให้ส่ง [] กลับไปทันที
        if (savedKeys.has(key)) return [];
        // เรียก savedKeys.add() โดยส่ง key
        savedKeys.add(key);
        // ส่ง รายการค่าที่กำหนดในวงเล็บเหลี่ยม กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return [{ type: item.type, itemId: item.itemId, savedAt, userId: item.userId }];
      });
    }
    // ถ้า value.accountDeletionRequest เป็นจริงหรือมีค่า และ typeof value.accountDeletionRequest เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
    if (value.accountDeletionRequest && typeof value.accountDeletionRequest === 'object') {
      // เก็บ ค่า value.accountDeletionRequest ไว้ใน request
      const request = value.accountDeletionRequest;
      // เก็บ ออบเจ็กต์ที่รวม requestedAt, scheduledDeletionAt, reasons, otherReason ไว้ใน state.accountDeletionRequest
      state.accountDeletionRequest = {
        requestedAt: typeof request.requestedAt === 'string' ? request.requestedAt : '',
        scheduledDeletionAt: typeof request.scheduledDeletionAt === 'string' ? request.scheduledDeletionAt : '',
        reasons: Array.isArray(request.reasons) ? request.reasons.filter((reason) => typeof reason === 'string') : [],
        otherReason: typeof request.otherReason === 'string' ? request.otherReason : '',
      };
    }
    // ส่งค่าใน state กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return state;
  }

  // อ่านข้อมูลบัญชีในเครื่อง โดยคืนค่าเริ่มต้นหาก storage ใช้งานไม่ได้
  function getState() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // อ่านค่าที่จำไว้ชื่อ STORAGE_KEY จาก localStorage แล้วเก็บไว้ใน saved
      const saved = localStorage.getItem(STORAGE_KEY);
      // ส่ง ค่าที่เลือกตามเงื่อนไข saved เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return saved ? normalizeState(JSON.parse(saved)) : cloneDefaultState();
    } catch {
      // ส่ง เรียก cloneDefaultState() เพื่อคืนสำเนาของค่าเริ่มต้นเพื่อไม่ให้หน้าใดแก้ข้อมูลต้นแบบโดยตรง กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return cloneDefaultState();
    }
  }

  // บันทึก snapshot ทั้งชุดในคำสั่งเดียวเพื่อไม่ให้ Settings commit ได้บางหมวด
  function saveState(nextState, eventName = 'unigo-profile-state-change') {
    // ค่าที่รับมา: nextState = สถานะใหม่ / eventName

    // เรียก normalizeState() เพื่อทำความสะอาดข้อมูลจาก storage ให้เหลือเฉพาะฟิลด์โปรไฟล์ที่อนุญาต แล้วเก็บผลไว้ใน cleanState
    const cleanState = normalizeState(nextState);
    // จำค่า JSON.stringify(cleanState) ไว้ใน localStorage ภายใต้ชื่อ STORAGE_KEY
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanState));
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent(eventName, { detail: cleanState }));
    // ส่งค่าใน cleanState กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return cleanState;
  }

  // ล้างเฉพาะข้อมูลตัวตนที่เคย cache ไว้ โดยคง preference และ content ของผู้ใช้ไว้
  function clearCurrentAccountCache() {
    // เรียก getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน state
    const state = getState();
    // เก็บ ค่า cloneDefaultState().profile ไว้ใน state.profile
    state.profile = cloneDefaultState().profile;
    // เก็บ false ไว้ใน state.registered
    state.registered = false;
    // เก็บ false ไว้ใน state.onboardingComplete
    state.onboardingComplete = false;
    // ส่ง เรียก saveState() เพื่อบันทึก snapshot ทั้งชุดในคำสั่งเดียวเพื่อไม่ให้ Settings commit ได้บางหมวด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return saveState(state);
  }

  // ตั้งสถานะการยืนยันบัญชีและรหัสผู้ใช้
  function setIdentityStatus(status, userId = '') {
    // ค่าที่รับมา: status / userId = รหัสผู้ใช้

    // เก็บค่าจาก status ไว้ใน identityStatus
    identityStatus = status;
    // เก็บ ค่าที่เลือกตามเงื่อนไข status เท่ากับ “authenticated” และ typeof userId เท่ากับ “string” ไว้ใน verifiedUserId
    verifiedUserId = status === 'authenticated' && typeof userId === 'string' ? userId : '';
    // ถ้า identityStatus ไม่เท่ากับ “authenticated” ให้ทำคำสั่งในเงื่อนไขนี้
    if (identityStatus !== 'authenticated') verifiedProfile = null;
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent('unigo-identity-status-change', {
      detail: { status: identityStatus, userId: verifiedUserId },
    }));
  }

  // ตั้งสถานะว่ากำลังตรวจสอบบัญชี
  function markIdentityPending() { setIdentityStatus('pending'); }
  // ตั้งสถานะว่ายังไม่ได้เข้าสู่ระบบ
  function markIdentityGuest() { setIdentityStatus('guest'); }
  // ยืนยันว่าข้อมูลบัญชีปัจจุบันโหลดสำเร็จแล้ว
  function markCurrentAccountVerified(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ถ้า typeof userId ไม่เท่ากับ “string” หรือ /^\d+$/.test(userId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (typeof userId !== 'string' || !/^\d+$/.test(userId)) throw new TypeError('Invalid verified account ID.');
    // เก็บ ค่า getState().profile ไว้ใน profile
    const profile = getState().profile;
    // เก็บ ค่าที่เลือกตามเงื่อนไข profile.userId เท่ากับ userId ไว้ใน verifiedProfile
    verifiedProfile = profile.userId === userId ? { ...profile } : null;
    // เรียก setIdentityStatus() เพื่อตั้งสถานะการยืนยันบัญชีและรหัสผู้ใช้
    setIdentityStatus('authenticated', userId);
  }

  // ตรวจว่าข้อมูลบัญชีนี้ยืนยันกับระบบแล้วหรือยัง
  function isCurrentAccountVerified(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ส่ง ผลตรวจเงื่อนไข identityStatus เท่ากับ “authenticated” และ userId เป็นค่าว่างหรือ false หรือ verifiedUserId เท่ากับ userId กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return identityStatus === 'authenticated' && (!userId || verifiedUserId === userId);
  }

  // อ่านรหัสผู้ใช้เฉพาะเมื่อยืนยันบัญชีแล้ว
  function getVerifiedCurrentUserId() {
    // ส่ง ค่าที่เลือกตามเงื่อนไข identityStatus เท่ากับ “authenticated” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return identityStatus === 'authenticated' ? verifiedUserId : '';
  }

  // อ่านโปรไฟล์ที่ยืนยันแล้วของบัญชีปัจจุบัน
  function getVerifiedCurrentProfile() {
    // ถ้า isCurrentAccountVerified() เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!isCurrentAccountVerified()) return null;
    // ส่ง ค่าที่เลือกตามเงื่อนไข verifiedProfile?.userId เท่ากับ verifiedUserId กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return verifiedProfile?.userId === verifiedUserId ? { ...verifiedProfile } : null;
  }

  // อ่านรายการบันทึกโดยแยกข้อผิดพลาด storage ออกจากรายการว่าง
  function getSavedItems() {
    // เรียก getVerifiedCurrentUserId() เพื่ออ่านรหัสผู้ใช้เฉพาะเมื่อยืนยันบัญชีแล้ว แล้วเก็บผลไว้ใน ownerId
    const ownerId = getVerifiedCurrentUserId();
    // ถ้า ownerId เป็นค่าว่างหรือ false ให้ส่ง [] กลับไปทันที
    if (!ownerId) return [];
    // เตรียมตัวแปร rawState ไว้รับค่าภายหลัง
    let rawState;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // อ่านค่าที่จำไว้ชื่อ STORAGE_KEY จาก localStorage แล้วเก็บไว้ใน rawState
      rawState = localStorage.getItem(STORAGE_KEY);
    } catch {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('อ่านรายการที่บันทึกไม่สำเร็จ');
    }
    // ถ้า rawState เป็นค่าว่างหรือ false ให้ส่ง [] กลับไปทันที
    if (!rawState) return [];
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก normalizeState() เพื่อทำความสะอาดข้อมูลจาก storage ให้เหลือเฉพาะฟิลด์โปรไฟล์ที่อนุญาต แล้วเก็บผลไว้ใน state
      const state = normalizeState(JSON.parse(rawState));
      // ส่ง คัดรายการใน state.savedItems ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return state.savedItems.filter((item) => item.userId === ownerId);
    } catch {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('อ่านรายการที่บันทึกไม่สำเร็จ');
    }
  }

  // ตรวจ bookmark จากชนิดและ ID โดยไม่อ่านข้อมูลจาก DOM
  function hasSavedItem(type, itemId) {
    // ค่าที่รับมา: type = ชนิดของรายการ / itemId = รหัสผลงาน

    // ถ้า ['post', 'portfolio', 'exam'].includes(type) เป็นค่าว่างหรือ false หรือ typeof itemId ไม่เท่ากับ “string” ให้ส่ง false กลับไปทันที
    if (!['post', 'portfolio', 'exam'].includes(type) || typeof itemId !== 'string') return false;
    // เรียก getVerifiedCurrentUserId() เพื่ออ่านรหัสผู้ใช้เฉพาะเมื่อยืนยันบัญชีแล้ว แล้วเก็บผลไว้ใน ownerId
    const ownerId = getVerifiedCurrentUserId();
    // ถ้า ownerId เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (!ownerId) return false;
    // เรียก getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน state
    const state = getState();
    // ส่ง ตรวจว่าใน state.savedItems มีอย่างน้อยหนึ่งรายการที่ผ่านเงื่อนไขหรือไม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return state.savedItems.some((item) => item.userId === ownerId && item.type === type && item.itemId === itemId);
  }

  // เพิ่มหรือนำ bookmark ออกพร้อมบันทึกแยกจากข้อมูล Like
  function toggleSavedItem(type, itemId) {
    // ค่าที่รับมา: type = ชนิดของรายการ / itemId = รหัสผลงาน

    // ถ้า ['post', 'portfolio', 'exam'].includes(type) เป็นค่าว่างหรือ false หรือ typeof itemId ไม่เท่ากับ “string” หรือ itemId.trim() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!['post', 'portfolio', 'exam'].includes(type) || typeof itemId !== 'string' || !itemId.trim()) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('ข้อมูลรายการที่บันทึกไม่ถูกต้อง');
    }
    // เรียก getVerifiedCurrentUserId() เพื่ออ่านรหัสผู้ใช้เฉพาะเมื่อยืนยันบัญชีแล้ว แล้วเก็บผลไว้ใน ownerId
    const ownerId = getVerifiedCurrentUserId();
    // ถ้า ownerId เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!ownerId) throw new Error('กรุณายืนยันบัญชีก่อนบันทึกรายการ');
    // เรียก getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน state
    const state = getState();
    // เก็บ ตรวจว่าใน state.savedItems มีอย่างน้อยหนึ่งรายการที่ผ่านเงื่อนไขหรือไม่ ไว้ใน exists
    const exists = state.savedItems.some((item) => item.userId === ownerId && item.type === type && item.itemId === itemId);
    // เก็บ ค่าที่เลือกตามเงื่อนไข exists เป็นจริงหรือมีค่า ไว้ใน state.savedItems
    state.savedItems = exists
      ? state.savedItems.filter((item) => !(item.userId === ownerId && item.type === type && item.itemId === itemId))
      : [...state.savedItems, { type, itemId, savedAt: new Date().toISOString(), userId: ownerId }];
    // เรียก saveState() เพื่อบันทึก snapshot ทั้งชุดในคำสั่งเดียวเพื่อไม่ให้ Settings commit ได้บางหมวด
    saveState(state, 'unigo-saved-items-change');
    // ส่ง ค่าตรงข้ามของ exists กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return !exists;
  }

  // ยกเลิก bookmark แบบทำซ้ำได้โดยไม่แตะข้อมูลต้นฉบับ
  function removeSavedItem(type, itemId) {
    // ค่าที่รับมา: type = ชนิดของรายการ / itemId = รหัสผลงาน

    // ถ้า ['post', 'portfolio', 'exam'].includes(type) เป็นค่าว่างหรือ false หรือ typeof itemId ไม่เท่ากับ “string” หรือ itemId.trim() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!['post', 'portfolio', 'exam'].includes(type) || typeof itemId !== 'string' || !itemId.trim()) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('ข้อมูลรายการที่บันทึกไม่ถูกต้อง');
    }
    // เรียก getVerifiedCurrentUserId() เพื่ออ่านรหัสผู้ใช้เฉพาะเมื่อยืนยันบัญชีแล้ว แล้วเก็บผลไว้ใน ownerId
    const ownerId = getVerifiedCurrentUserId();
    // ถ้า ownerId เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!ownerId) throw new Error('กรุณายืนยันบัญชีก่อนแก้ไขรายการที่บันทึก');
    // เรียก getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน state
    const state = getState();
    // คัดรายการใน state.savedItems ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน nextItems
    const nextItems = state.savedItems.filter((item) => !(item.userId === ownerId && item.type === type && item.itemId === itemId));
    // ถ้า nextItems.length เท่ากับ state.savedItems.length ให้ส่ง false กลับไปทันที
    if (nextItems.length === state.savedItems.length) return false;
    // เก็บค่าจาก nextItems ไว้ใน state.savedItems
    state.savedItems = nextItems;
    // เรียก saveState() เพื่อบันทึก snapshot ทั้งชุดในคำสั่งเดียวเพื่อไม่ให้ Settings commit ได้บางหมวด
    saveState(state, 'unigo-saved-items-change');
    // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return true;
  }

  // เปิด IndexedDB แยกสำหรับโพสต์ที่ผู้ใช้สร้างและ Blob ของสื่อแนบ
  function openContentDatabase() {
    // ถ้า contentDatabasePromise เป็นจริงหรือมีค่า ให้ส่ง contentDatabasePromise กลับไปทันที
    if (contentDatabasePromise) return contentDatabasePromise;
    // เรียก new Promise((resolve, reject) => { const request = indexedDB.open(CONTENT_DB_NAME, CONTENT_DB_V.catch() โดยส่ง (error) => { contentDatabasePromise = null; throw error; } แล้วเก็บผลไว้ใน contentDatabasePromise
    contentDatabasePromise = new Promise((resolve, reject) => {
      // เรียก indexedDB.open() โดยส่ง CONTENT_DB_NAME, CONTENT_DB_VERSION แล้วเก็บผลไว้ใน request
      const request = indexedDB.open(CONTENT_DB_NAME, CONTENT_DB_VERSION);
      // สร้างตารางในเบราว์เซอร์เมื่อเปิดใช้หรืออัปเกรดฐานข้อมูล
      request.onupgradeneeded = () => {
        // เก็บ ค่า request.result ไว้ใน database
        const database = request.result;
        // ถ้า database.objectStoreNames.contains('communityPosts') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!database.objectStoreNames.contains('communityPosts')) {
          // เรียก database.createObjectStore() โดยส่ง “communityPosts”, { keyPath: 'id' } แล้วเก็บผลไว้ใน store
          const store = database.createObjectStore('communityPosts', { keyPath: 'id' });
          // เรียก store.createIndex() โดยส่ง “createdAt”, “createdAt”
          store.createIndex('createdAt', 'createdAt');
          // เรียก store.createIndex() โดยส่ง “authorId”, “authorId”
          store.createIndex('authorId', 'authorId');
        }
        // ถ้า database.objectStoreNames.contains('profileAssets') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!database.objectStoreNames.contains('profileAssets')) {
          // เรียก database.createObjectStore() โดยส่ง “profileAssets”, { keyPath: 'userId' }
          database.createObjectStore('profileAssets', { keyPath: 'userId' });
        }
      };
      // ส่งผลลัพธ์ต่อเมื่ออ่านหรือเปิดฐานข้อมูลสำเร็จ
      request.onsuccess = () => {
        // เก็บ ค่า request.result ไว้ใน database
        const database = request.result;
        // ปิดการเชื่อมต่อเดิมเมื่อโครงสร้างฐานข้อมูลเปลี่ยน
        database.onversionchange = () => { database.close(); contentDatabasePromise = null; };
        // เรียก resolve() โดยส่ง database
        resolve(database);
      };
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      request.onerror = () => reject(request.error || new Error('เปิดที่เก็บโพสต์ไม่สำเร็จ'));
      // แจ้งเมื่อมีการเชื่อมต่อเดิมขวางการเปิดฐานข้อมูล
      request.onblocked = () => reject(new Error('ที่เก็บโพสต์ถูกเปิดค้างในแท็บอื่น'));
    }).catch((error) => {
      // เก็บ null ไว้ใน contentDatabasePromise
      contentDatabasePromise = null;
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    });
    // ส่งค่าใน contentDatabasePromise กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return contentDatabasePromise;
  }

  // อ่านโพสต์ที่ผู้ใช้สร้างและ Blob จากอุปกรณ์นี้
  async function getCommunityPosts() {
    // เรียก getVerifiedCurrentUserId() เพื่ออ่านรหัสผู้ใช้เฉพาะเมื่อยืนยันบัญชีแล้ว แล้วเก็บผลไว้ใน userId
    const userId = getVerifiedCurrentUserId();
    // ถ้า userId เป็นค่าว่างหรือ false หรือ isCurrentAccountVerified(userId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!userId || !isCurrentAccountVerified(userId)) throw new Error('กรุณายืนยันบัญชีก่อนโหลดโพสต์');
    // ส่ง เรียก window.UniGoPostStorage.getByAuthor() โดยส่ง userId กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return window.UniGoPostStorage.getByAuthor(userId);
  }

  // บันทึกโพสต์ผ่าน API โดยรับผลลัพธ์ที่ยืนยันจากเซิร์ฟเวอร์
  async function saveCommunityPost(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ส่ง เรียก window.UniGoPostStorage.save() โดยส่ง post กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return window.UniGoPostStorage.save(post);
  }

  // อ่านรูปหน้าปกและ Avatar ของบัญชีปัจจุบันจาก IndexedDB
  async function getProfileAssets(userId = getVerifiedCurrentUserId()) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ถ้า userId เป็นค่าว่างหรือ false หรือ isCurrentAccountVerified(userId) เป็นค่าว่างหรือ false หรือ userId ไม่เท่ากับ getState().profile.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!userId || !isCurrentAccountVerified(userId) || userId !== getState().profile.userId) throw new Error('ไม่อนุญาตให้อ่านรูปของบัญชีอื่น');
    // รอเรียก openContentDatabase() เพื่อเปิด IndexedDB แยกสำหรับโพสต์ที่ผู้ใช้สร้างและ Blob ของสื่อแนบ แล้วเก็บผลไว้ใน database
    const database = await openContentDatabase();
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // เรียก database.transaction('profileAssets', 'readonly').objectStore('profileAssets').get() โดยส่ง userId แล้วเก็บผลไว้ใน request
      const request = database.transaction('profileAssets', 'readonly').objectStore('profileAssets').get(userId);
      // ส่งผลลัพธ์ต่อเมื่ออ่านหรือเปิดฐานข้อมูลสำเร็จ
      request.onsuccess = () => resolve(request.result || { userId, cover: null, avatar: null });
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      request.onerror = () => reject(request.error || new Error('อ่านรูปโปรไฟล์ไม่สำเร็จ'));
    });
  }

  // บันทึกรูปโปรไฟล์ใน store แยกจาก localStorage โดยไม่เก็บ Object URL
  async function saveProfileAssets(userId, assets) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้ / assets

    // ถ้า userId เป็นค่าว่างหรือ false หรือ isCurrentAccountVerified(userId) เป็นค่าว่างหรือ false หรือ userId ไม่เท่ากับ getState().profile.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!userId || !isCurrentAccountVerified(userId) || userId !== getState().profile.userId) throw new Error('ไม่อนุญาตให้แก้รูปของบัญชีอื่น');
    // รอเรียก openContentDatabase() เพื่อเปิด IndexedDB แยกสำหรับโพสต์ที่ผู้ใช้สร้างและ Blob ของสื่อแนบ แล้วเก็บผลไว้ใน database
    const database = await openContentDatabase();
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // เรียก database.transaction() โดยส่ง “profileAssets”, “readwrite” แล้วเก็บผลไว้ใน transaction
      const transaction = database.transaction('profileAssets', 'readwrite');
      // เรียก transaction.objectStore('profileAssets').put() โดยส่ง { userId, cover: assets.cover || null, avatar: assets.avatar || null, }
      transaction.objectStore('profileAssets').put({
        userId,
        cover: assets.cover || null,
        avatar: assets.avatar || null,
      });
      // ส่งผลสำเร็จเมื่อบันทึกข้อมูลครบแล้ว
      transaction.oncomplete = () => resolve();
      // ส่งข้อผิดพลาดกลับเมื่อทำรายการไม่สำเร็จ
      transaction.onerror = () => reject(transaction.error || new Error('บันทึกรูปโปรไฟล์ไม่สำเร็จ'));
      // แจ้งว่ารายการถูกยกเลิกก่อนบันทึกเสร็จ
      transaction.onabort = () => reject(transaction.error || new Error('บันทึกรูปโปรไฟล์ไม่สำเร็จ'));
    });
  }

  // ใช้ชื่อสาธารณะจาก nickname ก่อนชื่อเก่าจาก Register
  function getDisplayName(profile = getState().profile) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์

    // ส่ง [profile.nickname, profile.displayName, `${profile.firstName || ''} ${profile.lastName || ''}`] ถ้าเป็นค่าว่างหรือ false จึงใช้ “ผู้ใช้ UniGO” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return [profile.nickname, profile.displayName, `${profile.firstName || ''} ${profile.lastName || ''}`]
      .find((name) => typeof name === 'string' && name.trim())?.trim() || 'ผู้ใช้ UniGO';
  }

  // เพิ่มหรือนำรหัสพอร์ตออกจากรายการที่ถูกใจ
  function toggleLikedPortfolio(portfolioId) {
    // ค่าที่รับมา: portfolioId = รหัสพอร์ต

    // เรียก getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน state
    const state = getState();
    // เรียก state.likedPortfolioIds.includes() โดยส่ง portfolioId แล้วเก็บผลไว้ใน liked
    const liked = state.likedPortfolioIds.includes(portfolioId);
    // เก็บ ค่าที่เลือกตามเงื่อนไข liked เป็นจริงหรือมีค่า ไว้ใน state.likedPortfolioIds
    state.likedPortfolioIds = liked
      ? state.likedPortfolioIds.filter((id) => id !== portfolioId)
      : [...state.likedPortfolioIds, portfolioId];
    // เรียก saveState() เพื่อบันทึก snapshot ทั้งชุดในคำสั่งเดียวเพื่อไม่ให้ Settings commit ได้บางหมวด
    saveState(state);
    // ส่ง ค่าตรงข้ามของ liked กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return !liked;
  }

  // เก็บ ออบเจ็กต์ที่รวม getState, saveState, clearCurrentAccountCache, markIdentityPending, markIdentityGuest, markCurrentAccountVerified และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน window.UniGoProfileStore
  window.UniGoProfileStore = {
    getState,
    saveState,
    clearCurrentAccountCache,
    markIdentityPending,
    markIdentityGuest,
    markCurrentAccountVerified,
    isCurrentAccountVerified,
    getVerifiedCurrentUserId,
    getVerifiedCurrentProfile,
    // อ่านสถานะการยืนยันบัญชีปัจจุบัน
    get identityStatus() { return identityStatus; },
    // อ่านรหัสบัญชีที่ตรวจสอบกับระบบแล้ว
    get verifiedUserId() { return verifiedUserId; },
    getCommunityPosts,
    saveCommunityPost,
    getProfileAssets,
    saveProfileAssets,
    getDisplayName,
    toggleLikedPortfolio,
    getSavedItems,
    hasSavedItem,
    toggleSavedItem,
    removeSavedItem,
    // อ่านรหัสบัญชีที่กำลังใช้งาน
    get currentUserId() { return getVerifiedCurrentUserId(); },
  };
}());
