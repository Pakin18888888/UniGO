(function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);

  const api = window.UniGoApi;
  const store = window.UniGoProfileStore;
  let currentUser = null;
  let currentAccount = null;
  let authRequest = null;
  let accountRequest = null;
  const profileRequests = new Map();
  let identityVersion = 0;

  if (!api) throw new Error('Shared API client is not loaded.');

  function requireUser(payload, label) {
    const user = payload?.data?.user;
    if (!user || typeof user.id !== 'string' || !/^\d+$/.test(user.id)) {
      throw new Error(`${label}: server response did not include a valid account ID.`);
    }
    return user;
  }

  function publishAccountState(account, status = 'guest') {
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

  function clearIdentityCache(status = 'guest') {
    identityVersion += 1;
    currentUser = null;
    currentAccount = null;
    authRequest = null;
    accountRequest = null;
    profileRequests.clear();
    if (status === 'pending') store?.markIdentityPending?.();
    else store?.markIdentityGuest?.();
    if (typeof store?.clearCurrentAccountCache === 'function') {
      store.clearCurrentAccountCache();
    }
    try { sessionStorage.removeItem('unigo-preview-session'); } catch { /* storage may be unavailable */ }
    publishAccountState(null, status);
  }

  function cacheVerifiedProfile(user, profile) {
    if (!store || typeof store.saveState !== 'function') {
      throw new Error(uiText('ระบบซิงก์โปรไฟล์ยังโหลดไม่พร้อม กรุณาลองใหม่'));
    }
    const persisted = store.getState();
    if (persisted.profile?.userId !== user.id) {
      store.clearCurrentAccountCache();
    }
    const previous = store.getState();
    const oldProfile = previous.profile || {};
    const serverProfile = profile || {};
    const educationLabels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
    const educationSummary = serverProfile.educationType === 'school'
      ? [serverProfile.schoolName, serverProfile.gradeLevel].filter(Boolean).join(' · ')
      : serverProfile.educationType === 'university'
        ? [serverProfile.universityName, serverProfile.universityYear ? uiFormat`ปี ${serverProfile.universityYear}` : ''].filter(Boolean).join(' · ')
        : serverProfile.educationType === 'general'
          ? serverProfile.schoolName || educationLabels.general
          : '';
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
    currentAccount = { user, profile: { ...serverProfile, userId: user.id }, onboardingComplete: Boolean(serverProfile.onboardingCompletedAt) };
    publishAccountState(currentAccount);
    return currentAccount;
  }

  function getCurrentUser() {
    if (authRequest) return authRequest;
    const requestVersion = identityVersion;
    const request = (async () => {
      try {
        const payload = await api.request('/api/v1/auth/me');
        const user = requireUser(payload, 'Session verification failed');
        if (requestVersion !== identityVersion) throw new Error('Account verification was superseded.');
        const verifiedId = store?.verifiedUserId || '';
        if (verifiedId && verifiedId !== user.id) {
          currentAccount = null;
          store.markIdentityPending?.();
          store.clearCurrentAccountCache?.();
          store.markIdentityPending?.();
        }
        currentUser = user;
        return user;
      } catch (error) {
        if (error?.status === 401 && requestVersion === identityVersion) {
          error.cachedUserId = store?.getState?.().profile?.userId || '';
          clearIdentityCache('guest');
        }
        throw error;
      }
    })();
    authRequest = request;
    request.then(
      () => { if (authRequest === request) authRequest = null; },
      () => { if (authRequest === request) authRequest = null; },
    );
    return request;
  }

  function getProfileForUser(user) {
    const existing = profileRequests.get(user.id);
    if (existing) return existing;
    const requestVersion = identityVersion;
    const request = (async () => {
      const payload = await api.request('/api/v1/profiles/me');
      const profile = payload?.data?.profile;
      if (requestVersion !== identityVersion) throw new Error('Profile verification was superseded.');
      if (!profile || typeof profile.userId !== 'string' || !/^\d+$/.test(profile.userId) || profile.userId !== user.id) {
        throw new Error('Profile verification failed for the current session.');
      }
      const account = cacheVerifiedProfile(user, profile);
      if (!account?.user || account.user.id !== user.id || !account.profile) {
        throw new Error(uiText('ยืนยันบัญชีและโปรไฟล์จากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่'));
      }
      return account;
    })();
    profileRequests.set(user.id, request);
    request.then(
      () => { if (profileRequests.get(user.id) === request) profileRequests.delete(user.id); },
      () => { if (profileRequests.get(user.id) === request) profileRequests.delete(user.id); },
    );
    return request;
  }

  async function getMyProfile() {
    const user = await getCurrentUser();
    const account = await getProfileForUser(user);
    return account.profile;
  }

  async function updateMyProfile(fields) {
    const user = await getCurrentUser();
    const payload = await api.request('/api/v1/profiles/me', {
      method: 'PATCH',
      json: fields,
    });
    const profile = payload?.data?.profile;
    if (!profile || profile.userId !== user.id) {
      throw new Error('Profile update response did not match the authenticated account.');
    }
    cacheVerifiedProfile(user, profile);
    return profile;
  }

  async function changeUsername({ currentPassword, newUsername }) {
    const existing = await getCurrentAccount();
    if (!existing?.user || typeof existing.user.id !== 'string') {
      throw new Error(uiText('กรุณาเข้าสู่ระบบใหม่ก่อนเปลี่ยน Username'));
    }
    const payload = await api.request('/api/v1/auth/username', {
      method: 'PATCH',
      json: { currentPassword, newUsername },
    });
    const user = payload?.data?.user;
    if (!user || user.id !== existing.user.id || user.username !== String(newUsername).trim()) {
      throw new Error(uiText('เซิร์ฟเวอร์ยืนยันการเปลี่ยน Username ไม่สำเร็จ'));
    }

    // The mutation response is server-confirmed. Keep the verified role and
    // profile, updating only the account field the endpoint owns.
    currentUser = { ...existing.user, username: user.username };
    if (existing.profile) {
      cacheVerifiedProfile(currentUser, { ...existing.profile, username: user.username });
    } else {
      currentAccount = { ...existing, user: currentUser };
      publishAccountState(currentAccount);
    }
    return currentAccount;
  }

  async function changePassword({ currentPassword, newPassword, confirmPassword }) {
    const payload = await api.request('/api/v1/auth/password', {
      method: 'PATCH',
      json: { currentPassword, newPassword, confirmPassword },
    });
    if (payload?.success !== true) throw new Error(uiText('เซิร์ฟเวอร์ยืนยันการเปลี่ยนรหัสผ่านไม่สำเร็จ'));
    clearIdentityCache();
    return payload;
  }

  async function completeOnboarding(fields) {
    const user = await getCurrentUser();
    const payload = await api.request('/api/v1/profiles/me/onboarding', {
      method: 'PUT',
      json: fields,
    });
    const savedProfile = payload?.data?.profile;
    if (!savedProfile || savedProfile.userId !== user.id || !savedProfile.onboardingCompletedAt) {
      throw new Error('The server did not confirm onboarding completion.');
    }
    return getProfileForUser(user);
  }

  async function uploadAvatar(file) {
    if (!(file instanceof Blob)) throw new TypeError('Choose a valid avatar image first.');
    const form = new FormData();
    form.append('avatar', file);
    const payload = await api.request('/api/v1/profiles/me/avatar', {
      method: 'POST',
      body: form,
    });
    const avatarUrl = payload?.data?.avatarUrl;
    if (typeof avatarUrl !== 'string' || !avatarUrl.startsWith('/uploads/avatars/')) {
      throw new Error('The server did not return a valid avatar URL.');
    }
    await getMyProfile();
    return avatarUrl;
  }

  async function deleteAvatar() {
    const payload = await api.request('/api/v1/profiles/me/avatar', { method: 'DELETE' });
    if (payload?.data?.avatarUrl !== null) {
      throw new Error('The server did not confirm avatar removal.');
    }
    await getMyProfile();
    return null;
  }

  async function uploadProfileCover(file) {
    if (!(file instanceof Blob)) throw new TypeError('Choose a valid cover image first.');
    const form = new FormData();
    form.append('cover', file);
    const payload = await api.request('/api/v1/profiles/me/cover', { method: 'POST', body: form });
    const coverUrl = payload?.data?.coverUrl;
    if (typeof coverUrl !== 'string' || !coverUrl.startsWith('/uploads/profile-covers/')) {
      throw new Error('The server did not return a valid profile cover URL.');
    }
    await getMyProfile();
    return coverUrl;
  }

  async function deleteProfileCover() {
    const payload = await api.request('/api/v1/profiles/me/cover', { method: 'DELETE' });
    if (payload?.data?.coverUrl !== null) throw new Error('The server did not confirm profile cover removal.');
    await getMyProfile();
    return null;
  }

  async function getPublicProfile(userId) {
    if (typeof userId !== 'string' || !/^[1-9][0-9]{0,19}$/.test(userId)
      || BigInt(userId) > 18446744073709551615n) {
      throw new TypeError('Invalid profile ID.');
    }
    const payload = await api.request(`/api/v1/profiles/${encodeURIComponent(userId)}`);
    const profile = payload?.data?.profile;
    if (!profile || profile.userId !== userId) throw new Error('Public profile response was invalid.');
    window.UniGoPublicProfiles?.setRemoteProfile(profile);
    return profile;
  }

  async function requestPasswordReset({ email }) {
    return api.request('/api/v1/auth/forgot-password', {
      method: 'POST',
      json: { email },
    });
  }

  async function resetPassword({ token, newPassword, confirmPassword }) {
    return api.request('/api/v1/auth/reset-password', {
      method: 'POST',
      json: { token, newPassword, confirmPassword },
    });
  }

  function getCurrentAccount(options = {}) {
    if (options.force === true) {
      currentUser = null;
      currentAccount = null;
      identityVersion += 1;
      authRequest = null;
      accountRequest = null;
      profileRequests.clear();
      store?.markIdentityPending?.();
    }
    if (currentAccount?.profile && store?.isCurrentAccountVerified?.(currentAccount.user.id)) {
      return Promise.resolve(currentAccount);
    }
    if (accountRequest) {
      return accountRequest.then((account) => {
        if (!account?.user || account.profile || (options.allowAdminWithoutProfile && account.user.role === 'admin')) return account;
        return getProfileForUser(account.user);
      });
    }
    const requestVersion = identityVersion;
    const request = (async () => {
      try {
        const user = await getCurrentUser();
        if (options.allowAdminWithoutProfile === true && user.role === 'admin') {
          const account = { user, profile: null, onboardingComplete: false };
          if (store?.verifiedUserId && store.verifiedUserId !== user.id) store.clearCurrentAccountCache?.();
          store?.markCurrentAccountVerified?.(user.id);
          currentAccount = account;
          publishAccountState(account);
          return account;
        }
        const account = await getProfileForUser(user);
        if (requestVersion !== identityVersion) throw new Error('Account verification was superseded.');
        currentAccount = account;
        return account;
      } catch (error) {
        if (options.allowGuest === true && error?.status === 401) return null;
        throw error;
      }
    })();
    accountRequest = request;
    request.then(
      () => { if (accountRequest === request) accountRequest = null; },
      () => { if (accountRequest === request) accountRequest = null; },
    );
    return request;
  }

  async function login({ identifier, password, rememberMe }) {
    const loginPayload = await api.request('/api/v1/auth/login', {
      method: 'POST',
      json: { identifier, password, ...(rememberMe === undefined ? {} : { rememberMe }) },
    });
    const loginUser = requireUser(loginPayload, 'Login failed');
    // The login response may establish a different session; discard the previous account before verification.
    clearIdentityCache('pending');
    let user;
    try {
      user = await getCurrentUser();
    } catch (error) {
      const verificationError = new Error(uiText('เข้าสู่ระบบแล้ว แต่ตรวจสอบ session หรือโปรไฟล์ไม่สำเร็จ กรุณาลองใหม่'));
      verificationError.code = 'SESSION_VERIFICATION_FAILED';
      verificationError.status = error?.status;
      verificationError.cachedUserId = error?.cachedUserId || '';
      verificationError.cause = error;
      throw verificationError;
    }
    if (user.id !== loginUser.id) {
      currentUser = null;
      clearIdentityCache();
      throw new Error('The authenticated session does not match the login response.');
    }
    if (user.role === 'admin') {
      const account = { user, profile: null, onboardingComplete: false };
      store?.markCurrentAccountVerified?.(user.id);
      currentAccount = account;
      publishAccountState(account);
      return account;
    }
    try {
      const account = await getProfileForUser(user);
      if (!account?.user || account.user.id !== user.id || !account.profile) {
        throw new Error(uiText('ยืนยันบัญชีและโปรไฟล์จากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่'));
      }
      return account;
    } catch (error) {
      const verificationError = new Error(uiText('เข้าสู่ระบบแล้ว แต่ตรวจสอบ session หรือโปรไฟล์ไม่สำเร็จ กรุณาลองใหม่'));
      verificationError.code = 'SESSION_VERIFICATION_FAILED';
      verificationError.status = error?.status;
      verificationError.cachedUserId = error?.cachedUserId || '';
      verificationError.cause = error;
      throw verificationError;
    }
  }

  async function register(fields) {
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

    const user = requireUser(payload, uiText('สมัครสมาชิกไม่สำเร็จ'));
    clearIdentityCache('pending');
    let account;
    try {
      account = await getCurrentAccount();
    } catch (error) {
      const verificationError = new Error(uiText('สมัครสมาชิกแล้ว แต่ตรวจสอบบัญชีไม่สำเร็จ กรุณาลองเข้าสู่ระบบอีกครั้ง'));
      verificationError.cause = error;
      throw verificationError;
    }
    if (account.user.id !== user.id) {
      clearIdentityCache();
      throw new Error(uiText('บัญชีที่เข้าสู่ระบบไม่ตรงกับบัญชีที่เพิ่งสมัคร กรุณาเข้าสู่ระบบอีกครั้ง'));
    }
    return account;
  }

  async function logout() {
    try {
      await api.request('/api/v1/auth/logout', { method: 'POST' });
    } catch (error) {
      if (error?.status !== 401) throw error;
    }
    clearIdentityCache();
  }

  window.addEventListener?.('storage', (event) => {
    if (event.key !== 'unigo-profile-v1') return;
    let nextUserId = '';
    try { nextUserId = JSON.parse(event.newValue || '{}')?.profile?.userId || ''; } catch { /* Treat malformed cache as a switch. */ }
    if (!currentAccount?.user?.id || nextUserId === currentAccount.user.id) return;
    currentUser = null;
    currentAccount = null;
    accountRequest = null;
    authRequest = null;
    profileRequests.clear();
    identityVersion += 1;
    store?.markIdentityPending?.();
    publishAccountState(null, 'pending');
    getCurrentAccount({ allowGuest: true, force: true }).catch(() => {});
  });

  function safeFrontendTarget(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
    try {
      const target = new URL(value, window.location.origin);
      if (target.origin !== window.location.origin) return null;
      const pathname = decodeURIComponent(target.pathname);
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
      if (!allowed.has(pathname)) return null;
      return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      return null;
    }
  }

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
    get currentUser() { return currentUser; },
  });
  window.UniGoAccountBackend = window.UniGoAuth;
}());
