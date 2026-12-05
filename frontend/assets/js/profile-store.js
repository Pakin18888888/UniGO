// เก็บข้อมูลโปรไฟล์และความชอบแบบเดโม โดยไม่เก็บรหัสผ่านหรือโทเคน
(function () {
  const STORAGE_KEY = 'unigo-profile-demo-v1';
  const CONTENT_DB_NAME = 'unigo-profile-content';
  const CONTENT_DB_VERSION = 2;
  let contentDatabasePromise;

  const defaultState = {
    profile: {
      userId: 'unigo-user-nina-001',
      firstName: 'นีน่า',
      lastName: 'เอส.',
      username: 'nina',
      email: 'nina@example.com',
      nickname: '',
      emailVerified: true,
      role: 'นักเรียน',
      education: 'นักเรียนที่สนใจงานออกแบบและเทคโนโลยี',
      bio: 'นักเรียนที่สนใจงานออกแบบและเทคโนโลยี',
      followingCount: 128,
      followerCount: 86,
    },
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

  const demoPosts = [
    {
      id: 'demo-nina-post-001', authorId: 'unigo-user-nina-001', name: 'นีน่า เอส.', username: 'nina', role: 'นักเรียน',
      time: '2 ชั่วโมงที่แล้ว', createdAt: '2026-12-03T06:00:00.000Z',
      text: 'วันนี้เริ่มรวบรวมผลงานสำหรับพอร์ตแล้ว!', tags: ['พอร์ตโฟลิโอ'], likes: 24, comments: 6, isDemo: true,
    },
    {
      id: 'demo-nina-post-002', authorId: 'unigo-user-nina-001', name: 'นีน่า เอส.', username: 'nina', role: 'นักเรียน',
      time: '1 วันที่แล้ว', createdAt: '2026-12-02T06:00:00.000Z',
      text: 'ขอบคุณทุกคำแนะนำจากเพื่อน ๆ ในชุมชนนะ', tags: ['แบ่งปันประสบการณ์'], likes: 18, comments: 3, isDemo: true,
    },
    {
      id: 'demo-pim-post-001', authorId: 'unigo-user-pim-001', name: 'พิม เค.', username: 'pimlearns', role: 'นักเรียน',
      time: '1 ชั่วโมงที่แล้ว', createdAt: '2026-12-03T07:00:00.000Z',
      text: 'ปีนี้ทุกคนเตรียมพอร์ตโฟลิโอกันอย่างไรบ้าง?\nมาแบ่งปันไอเดียที่ช่วยให้เริ่มต้นกันนะ', tags: ['พอร์ตโฟลิโอ'], likes: 128, comments: 24, isDemo: true,
    },
    {
      id: 'demo-bright-post-001', authorId: 'unigo-user-bright-001', name: 'ไบรท์ เอส.', username: 'bright', role: 'นักศึกษา',
      time: '5 ชั่วโมงที่แล้ว', createdAt: '2026-12-03T03:00:00.000Z',
      text: 'ความก้าวหน้าเล็ก ๆ ในแต่ละวันรวมกันเป็นก้าวใหญ่', tags: ['เทคนิคการเรียน'], likes: 86, comments: 12, isDemo: true,
    },
  ];

  // คืนสำเนาของค่าเริ่มต้นเพื่อไม่ให้หน้าใดแก้ข้อมูลต้นแบบโดยตรง
  function cloneDefaultState() {
    return JSON.parse(JSON.stringify(defaultState));
  }

  // ทำความสะอาดข้อมูลจาก storage ให้เหลือเฉพาะฟิลด์เดโมที่อนุญาต
  function normalizeState(value) {
    const state = cloneDefaultState();
    if (!value || typeof value !== 'object') return state;
    if (value.profile && typeof value.profile === 'object') {
      const { profile } = value;
      ['firstName', 'lastName', 'username', 'email', 'nickname', 'displayName', 'role', 'education', 'bio'].forEach((key) => {
        if (typeof profile[key] === 'string') state.profile[key] = profile[key];
      });
      state.profile.emailVerified = profile.emailVerified !== false;
      ['followingCount', 'followerCount'].forEach((key) => {
        if (Number.isFinite(profile[key]) && profile[key] >= 0) state.profile[key] = profile[key];
      });
    }
    if (value.preferences && typeof value.preferences === 'object') {
      state.preferences.showEducationOnProfile = value.preferences.showEducationOnProfile === true;
      state.preferences.showConnections = value.preferences.showConnections !== false;
      state.preferences.messagePermission = ['everyone', 'following', 'nobody'].includes(value.preferences.messagePermission)
        ? value.preferences.messagePermission : 'everyone';
      state.preferences.newDeviceAlerts = value.preferences.newDeviceAlerts === true;
    }
    if (value.usernameUsage && typeof value.usernameUsage === 'object') {
      const used = Number(value.usernameUsage.used);
      state.usernameUsage = {
        monthKey: typeof value.usernameUsage.monthKey === 'string' ? value.usernameUsage.monthKey : '',
        used: Number.isInteger(used) ? Math.max(0, Math.min(3, used)) : 0,
      };
    }
    if (value.securityDemo && typeof value.securityDemo.lastPasswordChangeAt === 'string') {
      state.securityDemo.lastPasswordChangeAt = value.securityDemo.lastPasswordChangeAt;
    }
    if (Array.isArray(value.likedPortfolioIds)) {
      state.likedPortfolioIds = [...new Set(value.likedPortfolioIds.filter((id) => typeof id === 'string'))];
    }
    if (Array.isArray(value.savedItems)) {
      const savedKeys = new Set();
      state.savedItems = value.savedItems.flatMap((item) => {
        if (!item || !['post', 'portfolio', 'exam'].includes(item.type)
          || typeof item.itemId !== 'string' || !item.itemId.trim()
          || typeof item.userId !== 'string' || !item.userId.trim()
          || typeof item.savedAt !== 'string' || Number.isNaN(Date.parse(item.savedAt))) return [];
        const savedAt = new Date(item.savedAt).toISOString();
        const key = `${item.userId}\u0000${item.type}\u0000${item.itemId}`;
        if (savedKeys.has(key)) return [];
        savedKeys.add(key);
        return [{ type: item.type, itemId: item.itemId, savedAt, userId: item.userId }];
      });
    }
    if (value.accountDeletionRequest && typeof value.accountDeletionRequest === 'object') {
      const request = value.accountDeletionRequest;
      state.accountDeletionRequest = {
        requestedAt: typeof request.requestedAt === 'string' ? request.requestedAt : '',
        scheduledDeletionAt: typeof request.scheduledDeletionAt === 'string' ? request.scheduledDeletionAt : '',
        reasons: Array.isArray(request.reasons) ? request.reasons.filter((reason) => typeof reason === 'string') : [],
        otherReason: typeof request.otherReason === 'string' ? request.otherReason : '',
      };
    }
    return state;
  }

  // อ่านข้อมูลบัญชีเดโม โดยคืนค่าเริ่มต้นหาก storage ใช้งานไม่ได้
  function getState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? normalizeState(JSON.parse(saved)) : cloneDefaultState();
    } catch {
      return cloneDefaultState();
    }
  }

  // บันทึก snapshot ทั้งชุดในคำสั่งเดียวเพื่อไม่ให้ Settings commit ได้บางหมวด
  function saveState(nextState, eventName = 'unigo-profile-state-change') {
    const cleanState = normalizeState(nextState);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanState));
    window.dispatchEvent(new CustomEvent(eventName, { detail: cleanState }));
    return cleanState;
  }

  // อ่านรายการบันทึกโดยแยกข้อผิดพลาด storage ออกจากรายการว่าง
  function getSavedItems() {
    let rawState;
    try {
      rawState = localStorage.getItem(STORAGE_KEY);
    } catch {
      throw new Error('อ่านรายการที่บันทึกไม่สำเร็จ');
    }
    if (!rawState) return [];
    try {
      const state = normalizeState(JSON.parse(rawState));
      return state.savedItems.filter((item) => item.userId === state.profile.userId);
    } catch {
      throw new Error('อ่านรายการที่บันทึกไม่สำเร็จ');
    }
  }

  // ตรวจ bookmark จากชนิดและ ID โดยไม่อ่านข้อมูลจาก DOM
  function hasSavedItem(type, itemId) {
    if (!['post', 'portfolio', 'exam'].includes(type) || typeof itemId !== 'string') return false;
    const state = getState();
    return state.savedItems.some((item) => item.userId === state.profile.userId && item.type === type && item.itemId === itemId);
  }

  // เพิ่มหรือนำ bookmark ออกพร้อมบันทึกแยกจากข้อมูล Like
  function toggleSavedItem(type, itemId) {
    if (!['post', 'portfolio', 'exam'].includes(type) || typeof itemId !== 'string' || !itemId.trim()) {
      throw new Error('ข้อมูลรายการที่บันทึกไม่ถูกต้อง');
    }
    const state = getState();
    const exists = state.savedItems.some((item) => item.userId === state.profile.userId && item.type === type && item.itemId === itemId);
    state.savedItems = exists
      ? state.savedItems.filter((item) => !(item.userId === state.profile.userId && item.type === type && item.itemId === itemId))
      : [...state.savedItems, { type, itemId, savedAt: new Date().toISOString(), userId: state.profile.userId }];
    saveState(state, 'unigo-saved-items-change');
    return !exists;
  }

  // ยกเลิก bookmark แบบทำซ้ำได้โดยไม่แตะข้อมูลต้นฉบับ
  function removeSavedItem(type, itemId) {
    if (!['post', 'portfolio', 'exam'].includes(type) || typeof itemId !== 'string' || !itemId.trim()) {
      throw new Error('ข้อมูลรายการที่บันทึกไม่ถูกต้อง');
    }
    const state = getState();
    const nextItems = state.savedItems.filter((item) => !(item.userId === state.profile.userId && item.type === type && item.itemId === itemId));
    if (nextItems.length === state.savedItems.length) return false;
    state.savedItems = nextItems;
    saveState(state, 'unigo-saved-items-change');
    return true;
  }

  // เปิด IndexedDB แยกสำหรับโพสต์ที่ผู้ใช้สร้างและ Blob ของสื่อแนบ
  function openContentDatabase() {
    if (contentDatabasePromise) return contentDatabasePromise;
    contentDatabasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(CONTENT_DB_NAME, CONTENT_DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('communityPosts')) {
          const store = database.createObjectStore('communityPosts', { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt');
          store.createIndex('authorId', 'authorId');
        }
        if (!database.objectStoreNames.contains('profileAssets')) {
          database.createObjectStore('profileAssets', { keyPath: 'userId' });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => { database.close(); contentDatabasePromise = null; };
        resolve(database);
      };
      request.onerror = () => reject(request.error || new Error('เปิดที่เก็บโพสต์ไม่สำเร็จ'));
      request.onblocked = () => reject(new Error('ที่เก็บโพสต์ถูกเปิดค้างในแท็บอื่น'));
    }).catch((error) => {
      contentDatabasePromise = null;
      throw error;
    });
    return contentDatabasePromise;
  }

  // อ่านโพสต์ที่ผู้ใช้สร้างและ Blob จากอุปกรณ์นี้
  async function getCommunityPosts() {
    const database = await openContentDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('communityPosts', 'readonly').objectStore('communityPosts').getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('อ่านโพสต์ไม่สำเร็จ'));
    });
  }

  // บันทึกโพสต์และไฟล์แนบใน IndexedDB โดยไม่แปลงไฟล์เป็น base64
  async function saveCommunityPost(post) {
    const database = await openContentDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('communityPosts', 'readwrite');
      transaction.objectStore('communityPosts').put(post);
      transaction.oncomplete = () => resolve(post);
      transaction.onerror = () => reject(transaction.error || new Error('บันทึกโพสต์ไม่สำเร็จ'));
      transaction.onabort = () => reject(transaction.error || new Error('บันทึกโพสต์ไม่สำเร็จ'));
    });
  }

  // อ่านรูปหน้าปกและ Avatar ของบัญชีปัจจุบันจาก IndexedDB
  async function getProfileAssets(userId = defaultState.profile.userId) {
    if (userId !== defaultState.profile.userId) throw new Error('ไม่อนุญาตให้อ่านรูปของบัญชีอื่น');
    const database = await openContentDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction('profileAssets', 'readonly').objectStore('profileAssets').get(userId);
      request.onsuccess = () => resolve(request.result || { userId, cover: null, avatar: null });
      request.onerror = () => reject(request.error || new Error('อ่านรูปโปรไฟล์ไม่สำเร็จ'));
    });
  }

  // บันทึกรูปโปรไฟล์ใน store แยกจาก localStorage โดยไม่เก็บ Object URL
  async function saveProfileAssets(userId, assets) {
    if (userId !== defaultState.profile.userId) throw new Error('ไม่อนุญาตให้แก้รูปของบัญชีอื่น');
    const database = await openContentDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('profileAssets', 'readwrite');
      transaction.objectStore('profileAssets').put({
        userId,
        cover: assets.cover || null,
        avatar: assets.avatar || null,
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('บันทึกรูปโปรไฟล์ไม่สำเร็จ'));
      transaction.onabort = () => reject(transaction.error || new Error('บันทึกรูปโปรไฟล์ไม่สำเร็จ'));
    });
  }

  // คืนข้อมูลตัวอย่างสำเนาเดิมให้ทั้ง Feed และหน้า Profile ใช้ชุดเดียวกัน
  function getDemoPosts() {
    return JSON.parse(JSON.stringify(demoPosts));
  }

  // ใช้ชื่อสาธารณะจาก nickname ก่อนชื่อเก่าจาก Register
  function getDisplayName(profile = getState().profile) {
    return [profile.nickname, profile.displayName, `${profile.firstName || ''} ${profile.lastName || ''}`]
      .find((name) => typeof name === 'string' && name.trim())?.trim() || 'ผู้ใช้ UniGO';
  }

  // เพิ่มหรือนำรหัสพอร์ตออกจากรายการที่ถูกใจ
  function toggleLikedPortfolio(portfolioId) {
    const state = getState();
    const liked = state.likedPortfolioIds.includes(portfolioId);
    state.likedPortfolioIds = liked
      ? state.likedPortfolioIds.filter((id) => id !== portfolioId)
      : [...state.likedPortfolioIds, portfolioId];
    saveState(state);
    return !liked;
  }

  window.UniGoProfileStore = {
    getState,
    saveState,
    getDemoPosts,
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
    currentUserId: defaultState.profile.userId,
  };
}());
