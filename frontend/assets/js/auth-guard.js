(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);

  const body = document.body;
  const pageType = body?.dataset.authRequired;
  if (!pageType || !window.UniGoAuth) return;

  body.classList.add('session-check-pending');

  function loginUrl() {
    const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    return `/frontend/index.html?next=${encodeURIComponent(next)}`;
  }

  function showUnavailable() {
    body.classList.remove('session-check-pending');
    const panel = document.createElement('main');
    panel.className = 'session-check-error';
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = uiText('ตรวจสอบบัญชีกับ UniGO! ไม่ได้ กรุณาลองใหม่เมื่อเชื่อมต่อเซิร์ฟเวอร์ได้');
    const retry = document.createElement('a');
    retry.href = window.location.href;
    retry.textContent = uiText('ลองอีกครั้ง');
    panel.append(message, retry);
    body.replaceChildren(panel);
  }

  (async () => {
    try {
      const account = await window.UniGoAuth.getCurrentAccount({
        allowAdminWithoutProfile: pageType === 'account',
      });
      if (pageType === 'account' && account.user.role === 'admin') {
        window.location.replace('/frontend/admin.html');
        return;
      }
      const isOnboardingPage = window.location.pathname.endsWith('/onboarding.html');
      if (pageType === 'account' && isOnboardingPage && account.onboardingComplete) {
        window.location.replace('/frontend/Social%20Community.html');
        return;
      }
      if (pageType === 'account' && !isOnboardingPage && !account.onboardingComplete) {
        window.location.replace('/frontend/onboarding.html');
        return;
      }
      const requestedUser = new URLSearchParams(window.location.search).get('user');
      if (pageType === 'profile' && requestedUser && requestedUser !== account.user.id) {
        body.classList.remove('session-check-pending');
        return;
      }
      body.classList.remove('session-check-pending');
      window.dispatchEvent(new CustomEvent('unigo-session-verified', { detail: { user: account.user } }));
    } catch (error) {
      const requestedUser = new URLSearchParams(window.location.search).get('user');
      if (error?.status === 401) {
        const cachedUserId = error?.cachedUserId || window.UniGoProfileStore?.getState().profile.userId;
        window.UniGoAuth.clearIdentityCache();
        if (pageType === 'profile' && requestedUser && requestedUser !== cachedUserId) {
          body.classList.remove('session-check-pending');
          return;
        }
        window.location.replace(loginUrl());
        return;
      }
      showUnavailable();
    }
  })();
}());
