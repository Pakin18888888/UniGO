// Account Settings uses server-backed account/profile APIs; secrets stay in memory only.
(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);

  const store = window.UniGoProfileStore;
  const auth = window.UniGoAuth;
  const dialog = document.querySelector('#settings-dialog');
  const form = document.querySelector('#settings-form');
  const tabs = [...document.querySelectorAll('[data-settings-tab]')];
  const panels = [...document.querySelectorAll('[data-settings-panel]')];
  const settingsNavigation = document.querySelector('.settings-navigation');
  const username = document.querySelector('#settings-username');
  const usernamePassword = document.querySelector('#settings-username-current-password');
  const email = document.querySelector('#settings-email');
  const currentPassword = document.querySelector('#settings-current-password');
  const newPassword = document.querySelector('#settings-new-password');
  const confirmPassword = document.querySelector('#settings-confirm-password');
  const contactVisibility = document.querySelector('#settings-contact-visibility');
  const passwordFields = [currentPassword, newPassword, confirmPassword];
  const formStatus = document.querySelector('#settings-form-status');
  const usernameButton = document.querySelector('#save-settings-username');
  const passwordButton = document.querySelector('#save-settings-password');
  const privacyButton = document.querySelector('#save-settings-privacy');
  let committedState = store.getState();
  let draft = null;
  let returnFocus = null;

  function createDraft(state) {
    return { profile: { ...state.profile }, preferences: { ...state.preferences } };
  }

  function clearSecretFields() {
    usernamePassword.value = '';
    usernamePassword.removeAttribute('aria-invalid');
    passwordFields.forEach((input) => {
      input.value = '';
      input.removeAttribute('aria-invalid');
      setPasswordVisibility(input, false);
    });
  }

  function fillFormFromState() {
    username.value = draft.profile.username || '';
    email.value = draft.profile.email || '';
    contactVisibility.value = ['private', 'followers', 'public'].includes(draft.profile.contactVisibility)
      ? draft.profile.contactVisibility : 'private';
    clearSecretFields();
    clearErrors();
    formStatus.textContent = '';
  }

  function setPasswordVisibility(input, visible) {
    input.type = visible ? 'text' : 'password';
    const button = document.querySelector(`[data-settings-password="${input.id}"]`);
    if (!button) return;
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', visible ? uiText('ซ่อนรหัสผ่าน') : uiText('แสดงรหัสผ่าน'));
  }

  document.querySelectorAll('[data-settings-password]').forEach((button) => {
    const input = passwordFields.find((field) => field.id === button.dataset.settingsPassword);
    if (!input) return;
    button.addEventListener('click', () => setPasswordVisibility(input, input.type === 'password'));
  });

  function setFieldError(inputId, errorId, message) {
    const input = document.querySelector(`#${inputId}`);
    const error = document.querySelector(`#${errorId}`);
    error.textContent = message || '';
    error.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function clearErrors() {
    [
      ['settings-username', 'settings-username-error'],
      ['settings-username-current-password', 'settings-username-password-error'],
      ['settings-current-password', 'settings-current-password-error'],
      ['settings-new-password', 'settings-new-password-error'],
      ['settings-confirm-password', 'settings-confirm-password-error'],
    ].forEach(([inputId, errorId]) => setFieldError(inputId, errorId, ''));
  }

  function apiErrorMessage(error, fallback) {
    if (error?.status === 409) return uiText('Username นี้ถูกใช้งานแล้ว');
    if (error?.status === 403 && error?.code === 'CURRENT_PASSWORD_INVALID') return uiText('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    if (error?.status === 403) return uiText('คำขอถูกปฏิเสธ กรุณาตรวจสอบความปลอดภัยของการเชื่อมต่อแล้วลองอีกครั้ง');
    if (error?.status === 422 && typeof error.message === 'string') return error.message;
    if (error?.status === 429) return uiText('ทำรายการบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่');
    if (error?.status === 401) return uiText('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
    return fallback;
  }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
    button.textContent = busy ? label : button.dataset.idleLabel;
  }

  function syncDraft() {
    if (!draft) return;
    draft.profile.username = username.value;
    draft.profile.contactVisibility = contactVisibility.value;
  }

  function usernameDirty() {
    return username.value.trim() !== (committedState.profile.username || '');
  }

  async function saveUsername() {
    clearErrors();
    const value = username.value.trim();
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(value)) {
      setFieldError('settings-username', 'settings-username-error', uiText('Username ต้องมี 3–30 ตัว และใช้ภาษาอังกฤษ ตัวเลข หรือ _'));
      return;
    }
    if (!usernameDirty()) {
      formStatus.textContent = uiText('Username นี้เป็นค่าปัจจุบันอยู่แล้ว');
      return;
    }
    if (!usernamePassword.value) {
      setFieldError('settings-username-current-password', 'settings-username-password-error', uiText('กรุณากรอกรหัสผ่านปัจจุบัน'));
      return;
    }
    setBusy(usernameButton, true, uiText('กำลังบันทึก…'));
    formStatus.textContent = '';
    try {
      await window.UniGoAccount.changeUsername({ currentPassword: usernamePassword.value, newUsername: value });
      committedState = store.getState();
      draft = createDraft(committedState);
      username.value = committedState.profile.username;
      usernamePassword.value = '';
      formStatus.textContent = uiText('เปลี่ยน Username สำเร็จ');
    } catch (error) {
      const message = apiErrorMessage(error, uiText('เปลี่ยน Username ไม่สำเร็จ กรุณาลองใหม่'));
      if (error?.status === 409 || error?.status === 422) {
        setFieldError('settings-username', 'settings-username-error', message);
      } else if (error?.status === 403 && error?.code === 'CURRENT_PASSWORD_INVALID') {
        setFieldError('settings-username-current-password', 'settings-username-password-error', message);
      } else {
        formStatus.textContent = message;
      }
    } finally {
      setBusy(usernameButton, false);
    }
  }

  async function savePassword() {
    clearErrors();
    if (!currentPassword.value) {
      setFieldError('settings-current-password', 'settings-current-password-error', uiText('กรุณากรอกรหัสผ่านปัจจุบัน'));
      return;
    }
    if (newPassword.value.length < 8 || new TextEncoder().encode(newPassword.value).length > 72) {
      setFieldError('settings-new-password', 'settings-new-password-error', uiText('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 72 ไบต์'));
      return;
    }
    if (newPassword.value !== confirmPassword.value) {
      setFieldError('settings-confirm-password', 'settings-confirm-password-error', uiText('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน'));
      return;
    }
    setBusy(passwordButton, true, uiText('กำลังเปลี่ยน…'));
    formStatus.textContent = '';
    try {
      await window.UniGoAccount.changePassword({
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
        confirmPassword: confirmPassword.value,
      });
      clearSecretFields();
      formStatus.textContent = uiText('เปลี่ยนรหัสผ่านสำเร็จ กำลังออกจากระบบ…');
      dialog.close();
      window.location.assign('/frontend/index.html');
    } catch (error) {
      const message = apiErrorMessage(error, uiText('เปลี่ยนรหัสผ่านไม่สำเร็จ กรุณาลองใหม่'));
      if (error?.status === 403 && error?.code === 'CURRENT_PASSWORD_INVALID') {
        setFieldError('settings-current-password', 'settings-current-password-error', message);
      }
      else if (error?.status === 422) setFieldError('settings-new-password', 'settings-new-password-error', message);
      else formStatus.textContent = message;
    } finally {
      setBusy(passwordButton, false);
    }
  }

  async function savePrivacy() {
    if (!['private', 'followers', 'public'].includes(contactVisibility.value)) {
      formStatus.textContent = uiText('เลือกค่าความเป็นส่วนตัวที่ถูกต้อง');
      return;
    }
    setBusy(privacyButton, true, uiText('กำลังบันทึก…'));
    formStatus.textContent = '';
    try {
      await window.UniGoAuth.updateMyProfile({ contactVisibility: contactVisibility.value });
      committedState = store.getState();
      draft = createDraft(committedState);
      formStatus.textContent = uiText('บันทึกความเป็นส่วนตัวแล้ว');
    } catch (error) {
      formStatus.textContent = apiErrorMessage(error, uiText('บันทึกความเป็นส่วนตัวไม่สำเร็จ กรุณาลองใหม่'));
    } finally {
      setBusy(privacyButton, false);
    }
  }

  function activateTab(category, moveFocus = false) {
    tabs.forEach((button) => {
      const active = button.dataset.settingsTab === category;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.settingsPanel !== category; });
    if (moveFocus) tabs.find((button) => button.dataset.settingsTab === category)?.focus();
  }

  function handleTabKeydown(event) {
    const index = tabs.indexOf(event.currentTarget);
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    activateTab(tabs[next].dataset.settingsTab, true);
  }

  function openSettings(opener = null) {
    if (dialog.open) return;
    committedState = store.getState();
    draft = createDraft(committedState);
    returnFocus = opener && document.contains(opener) ? opener : document.querySelector('#menu-toggle');
    fillFormFromState();
    window.UniGoSecurityPanel?.open();
    activateTab('account');
    dialog.showModal();
    document.body.classList.add('settings-modal-open');
    username.focus();
  }

  function cancelSettings() {
    if (!dialog.open) return;
    draft = createDraft(store.getState());
    committedState = store.getState();
    fillFormFromState();
    dialog.close();
  }

  function closeHandler() {
    clearSecretFields();
    document.body.classList.remove('settings-modal-open');
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  function hasUnsavedChanges() {
    return usernameDirty() || contactVisibility.value !== (committedState.profile.contactVisibility || 'private')
      || Boolean(usernamePassword.value) || passwordFields.some((input) => Boolean(input.value));
  }

  usernameButton.addEventListener('click', saveUsername);
  passwordButton.addEventListener('click', savePassword);
  privacyButton.addEventListener('click', savePrivacy);
  contactVisibility.addEventListener('change', syncDraft);
  username.addEventListener('input', syncDraft);
  form.addEventListener('submit', event => event.preventDefault());
  document.querySelector('#close-settings').addEventListener('click', cancelSettings);
  document.querySelector('#cancel-settings').addEventListener('click', cancelSettings);
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancelSettings(); });
  dialog.addEventListener('close', closeHandler);
  tabs.forEach((button) => button.addEventListener('click', () => activateTab(button.dataset.settingsTab)));
  tabs.forEach((button) => button.addEventListener('keydown', handleTabKeydown));
  window.addEventListener('resize', () => {
    settingsNavigation.setAttribute('aria-orientation', window.matchMedia('(max-width: 760px)').matches ? 'horizontal' : 'vertical');
  });
  settingsNavigation.setAttribute('aria-orientation', window.matchMedia('(max-width: 760px)').matches ? 'horizontal' : 'vertical');
  document.querySelector('#settings-logout').addEventListener('click', event => {
    if (window.UniGoAccountActions?.openLogout) window.UniGoAccountActions.openLogout(event);
    else formStatus.textContent = uiText('ออกจากระบบไม่พร้อมใช้งาน กรุณาใช้เมนูบัญชี');
  });

  const initialUrl = new URL(window.location.href);
  const initialAction = initialUrl.searchParams.get('action');
  const returnTo = initialUrl.searchParams.get('return');
  if (initialAction === 'settings') {
    initialUrl.searchParams.delete('action');
    initialUrl.searchParams.delete('return');
    window.history.replaceState(null, '', `${initialUrl.pathname}${initialUrl.search}${initialUrl.hash}`);
    openSettings(document.querySelector('#menu-toggle'));
  }
  if (returnTo && !returnTo.startsWith('/') && !returnTo.includes('..') && /^[A-Za-z0-9%._ -]+\.html(?:\?.*)?$/.test(returnTo)) {
    const returnPath = returnTo.split('?')[0];
    const returnQuery = returnTo.includes('?') ? `?${returnTo.split('?').slice(1).join('?')}` : '';
    const returnLink = document.querySelector(`.navigation .nav-link[href="${CSS.escape(returnPath)}"]`)
      || document.querySelector('.logo');
    if (returnLink) returnLink.href = `${returnPath}${returnQuery}`;
  }

  window.UniGoProfileSettings = {
    open: openSettings,
    hasUnsavedChanges,
    discardAndClose: cancelSettings,
  };
}());
