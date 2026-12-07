// Shared account facade. Authentication is always verified by the server.
(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);

  const store = window.UniGoProfileStore;

  function auth() {
    if (!window.UniGoAuth) throw new Error(uiText('ระบบบัญชียังเชื่อมต่อไม่พร้อม'));
    return window.UniGoAuth;
  }

  async function register(fields) {
    return auth().register(fields);
  }

  async function login(identifier, password) {
    return auth().login({ identifier, password });
  }

  async function saveProfile(fields) {
    return auth().updateMyProfile(fields);
  }

  async function changeUsername(fields) {
    return auth().changeUsername(fields);
  }

  async function changePassword(fields) {
    return auth().changePassword(fields);
  }

  async function logout() {
    await auth().logout();
    try { sessionStorage.removeItem('unigo-preview-session'); } catch { /* storage may be unavailable */ }
  }

  async function request(method, data) {
    const adapter = auth();
    if (typeof adapter[method] !== 'function') {
      throw new Error(uiText('ฟีเจอร์นี้ยังไม่รองรับโดย Backend'));
    }
    return adapter[method](data);
  }

  window.UniGoAccount = Object.freeze({
    register,
    login,
    saveProfile,
    changeUsername,
    changePassword,
    logout,
    request,
    clearIdentityCache: () => auth().clearIdentityCache(),
    isLocal: () => false,
    get profileStore() { return store; },
  });
}());
