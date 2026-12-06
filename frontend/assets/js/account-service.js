// จุดเชื่อมบัญชีกลาง: มี Backend ใช้ adapter; ระหว่างพัฒนาใช้โปรไฟล์ในเครื่อง
(function () {
  const store = window.UniGoProfileStore;
  const SESSION_KEY = 'unigo-preview-session';

  function backend() { return window.UniGoAccountBackend || null; }

  // รับเฉพาะข้อมูลโปรไฟล์ ห้ามนำ password หรือ token ลง storage
  function commitProfile(profile, flags = {}) {
    if (!profile || !profile.userId) throw new Error('ไม่ได้รับข้อมูลบัญชีที่ถูกต้อง');
    const current = store.getState();
    const next = { ...current, ...flags, profile: { ...current.profile, ...profile } };
    return store.saveState(next);
  }

  // สมัครแล้วส่งข้อมูลชื่อไปขั้นตั้งค่าโปรไฟล์ โดยไม่บันทึกรหัสผ่านในเครื่อง
  async function register(fields) {
    let profile;
    if (backend()) {
      profile = await backend().register(fields);
    } else {
      profile = {
        userId: crypto.randomUUID(), firstName: fields.firstName, lastName: fields.lastName,
        username: fields.username, email: fields.email, emailVerified: false,
        nickname: fields.nickname?.trim() || '', displayName: '', role: '', education: '', bio: '',
        followingCount: 0, followerCount: 0,
      };
    }
    if (!profile?.userId) throw new Error('ไม่ได้รับข้อมูลบัญชีที่ถูกต้อง');
    profile = { ...profile, nickname: profile.nickname || fields.nickname?.trim() || '' };
    // บัญชีใหม่ไม่รับรายการบันทึกหรือการตั้งค่าของบัญชีก่อนหน้า
    store.saveState({ profile, registered: true, onboardingComplete: false });
    sessionStorage.removeItem(SESSION_KEY);
  }

  // โหมด Frontend เปิดได้เฉพาะโปรไฟล์ที่เคยสมัครในเครื่องนี้ ไม่ได้ตรวจรหัสผ่าน
  async function login(identifier, password) {
    if (backend()) {
      const profile = await backend().login({ identifier, password });
      if (!profile?.userId) throw new Error('ไม่ได้รับข้อมูลบัญชีที่ถูกต้อง');
      if (profile?.userId !== store.currentUserId) store.saveState({ profile });
      commitProfile(profile, { registered: true, onboardingComplete: Boolean(profile.role) });
    } else {
      const state = store.getState();
      const query = identifier.trim().toLowerCase();
      if (!state.registered || ![state.profile.email, state.profile.username].some((value) => value.toLowerCase() === query)) {
        throw new Error('ยังไม่มีโปรไฟล์นี้ในเครื่อง กรุณาลงทะเบียนก่อน');
      }
      sessionStorage.setItem(SESSION_KEY, store.currentUserId);
    }
    return store.getState();
  }

  // บันทึกข้อความและรูปก่อนเปลี่ยนหน้า; รูปเป็น Blob ใน IndexedDB จึงไม่หายเมื่อปิดหน้า
  async function saveProfile(nextState, assets, security) {
    if (security && !backend()) throw new Error('การเปลี่ยนรหัสผ่านต้องเชื่อมระบบบัญชีก่อน');
    let next = nextState;
    if (backend()) {
      const result = await backend().updateProfile({ state: nextState, assets, security });
      if (!result?.profile?.userId) throw new Error('ระบบยังไม่ยืนยันการบันทึกโปรไฟล์');
      if (result.profile.userId !== store.currentUserId) throw new Error('ข้อมูลบัญชีที่ได้รับไม่ตรงกับผู้ใช้ปัจจุบัน');
      next = { ...nextState, profile: result.profile };
    }
    const previousAssets = assets ? await store.getProfileAssets() : null;
    if (assets) await store.saveProfileAssets(store.currentUserId, assets);
    try {
      return store.saveState(next);
    } catch (error) {
      if (previousAssets) await store.saveProfileAssets(store.currentUserId, previousAssets);
      throw error;
    }
  }

  // จบ session โดยเก็บผลงานที่ผู้ใช้สร้างไว้ตามเดิม
  async function logout() {
    if (backend()) await backend().logout();
    sessionStorage.removeItem(SESSION_KEY);
  }

  // งานยืนยันตัวตนต้องรอการตอบรับจาก Backend เสมอ
  async function request(method, data) {
    const adapter = backend();
    if (typeof adapter?.[method] !== 'function') throw new Error('ฟีเจอร์นี้รอเชื่อมระบบบัญชี');
    return adapter[method](data);
  }

  window.UniGoAccount = { register, login, saveProfile, logout, request, isLocal: () => !backend() };

  // แจ้งขอบเขตการทดลองบนฟอร์มบัญชี ไม่ทำให้เข้าใจว่ามีการยืนยันตัวตนแล้ว
  const accountForm = document.querySelector('#login-form, #register-form');
  if (accountForm && !backend()) {
    const note = document.createElement('p');
    note.className = 'account-preview-note';
    note.textContent = 'โหมดทดลองในเครื่อง: ข้อมูลโปรไฟล์เก็บในเบราว์เซอร์ ยังไม่ตรวจรหัสผ่านกับระบบ';
    accountForm.append(note);
  }
}());
