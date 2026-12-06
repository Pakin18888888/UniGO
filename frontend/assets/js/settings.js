// จัดการ draft ของ Settings และบันทึกทุกหมวดพร้อมกันเป็น snapshot เดียว
(function () {
  const store = window.UniGoProfileStore;
  const dialog = document.querySelector('#settings-dialog');
  const form = document.querySelector('#settings-form');
  const tabs = [...document.querySelectorAll('[data-settings-tab]')];
  const panels = [...document.querySelectorAll('[data-settings-panel]')];
  const settingsNavigation = document.querySelector('.settings-navigation');
  const username = document.querySelector('#settings-username');
  const email = document.querySelector('#settings-email');
  const emailStatus = document.querySelector('#settings-email-status');
  const emailVerificationState = document.querySelector('#settings-email-verification-state');
  const verifyEmailButton = document.querySelector('#verify-new-email');
  const currentPassword = document.querySelector('#settings-current-password');
  const newPassword = document.querySelector('#settings-new-password');
  const confirmPassword = document.querySelector('#settings-confirm-password');
  const passwordFields = [currentPassword, newPassword, confirmPassword];
  let committedState = store.getState();
  let draft = null;
  let returnFocus = null;
  let draftDirty = false;
  let lastEmailInput = '';

  // คืนเดือนปัจจุบันจากเขตเวลา Asia/Bangkok สำหรับนับโควตาชื่อผู้ใช้
  function getBangkokMonthKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year').value;
    const month = parts.find((part) => part.type === 'month').value;
    return `${year}-${month}`;
  }

  // คำนวณจำนวนครั้งที่เหลือโดยไม่เปลี่ยน committed state ระหว่างพิมพ์
  function getUsernameUsage(state = committedState) {
    const monthKey = getBangkokMonthKey();
    const used = state.usernameUsage.monthKey === monthKey ? state.usernameUsage.used : 0;
    return { monthKey, used, remaining: Math.max(0, 3 - used) };
  }

  // สร้าง draft จากข้อมูลที่บันทึกแล้วและแยกช่องรหัสผ่านไว้ในหน่วยความจำ
  function createDraft(state) {
    return {
      profile: { ...state.profile },
      preferences: { ...state.preferences },
      pendingEmail: '',
      emailVerifiedFor: '',
      passwordChange: { current: '', next: '', confirm: '' },
    };
  }

  // เติมข้อมูล committed ลงฟอร์มและล้างข้อมูลลับเก่าก่อนเปิด modal
  function fillFormFromDraft() {
    username.value = draft.profile.username;
    email.value = draft.profile.email;
    document.querySelector('#settings-show-connections').checked = draft.preferences.showConnections;
    clearPasswordFields();
    lastEmailInput = email.value.trim();
    emailStatus.textContent = '';
    emailVerificationState.textContent = draft.profile.emailVerified === false ? 'ยังไม่ยืนยันอีเมล (เดโม)' : 'ยืนยันอีเมลแล้ว (สถานะเดโม)';
    updateUsernameRemaining();
    updateEmailControls();
    clearAllErrors();
    document.querySelector('#settings-form-status').textContent = '';
  }

  // แสดงโควตาชื่อผู้ใช้ที่เหลือในเดือนปัจจุบัน
  function updateUsernameRemaining() {
    document.querySelector('#settings-username-remaining').textContent = String(getUsernameUsage().remaining);
  }

  // ปุ่มตาเป็นส่วนของเว็บเอง จึงยังอยู่เมื่อปิดและเปิดหน้าตั้งค่าใหม่
  function setPasswordVisibility(input, visible) {
    input.type = visible ? 'text' : 'password';
    const button = document.querySelector('[data-settings-password="' + input.id + '"]');
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
  }

  function initializePasswordVisibility() {
    document.querySelectorAll('[data-settings-password]').forEach(button => {
      const input = passwordFields.find(field => field.id === button.dataset.settingsPassword);
      button.addEventListener('click', () => setPasswordVisibility(input, input.type === 'password'));
    });
  }

  // ล้างทุกช่องรหัสผ่านและกลับเป็นสถานะซ่อนทุกครั้งที่เปิดหรือปิด

  function clearPasswordFields() {
    passwordFields.forEach((input) => {
      input.value = '';
      input.removeAttribute('aria-invalid');
      setPasswordVisibility(input, false);
    });
    draft && (draft.passwordChange = { current: '', next: '', confirm: '' });
  }

  // แสดงปุ่มยืนยันเฉพาะเมื่อมีอีเมลใหม่ใน draft
  function updateEmailControls() {
    const hasPending = Boolean(draft && draft.pendingEmail);
    verifyEmailButton.hidden = !hasPending;
    if (hasPending) {
      const verified = draft.emailVerifiedFor === draft.pendingEmail;
      emailVerificationState.textContent = verified ? 'อีเมลใหม่ผ่านการยืนยันจำลองแล้ว' : 'ยังไม่ยืนยันอีเมลใหม่ (เดโม)';
      if (verified) emailStatus.textContent = 'ยืนยันอีเมลใหม่นี้ในสถานะจำลองแล้ว · ไม่มีการส่งอีเมลจริง';
      else if (!emailStatus.textContent) emailStatus.textContent = 'ยังไม่ได้ยืนยันอีเมลใหม่';
    } else if (draft) {
      emailVerificationState.textContent = draft.profile.emailVerified === false ? 'ยังไม่ยืนยันอีเมล (เดโม)' : 'ยืนยันอีเมลแล้ว (สถานะเดโม)';
    }
  }

  // คัดลอกค่าฟอร์มลง draft โดยไม่เขียน storage
  function syncDraftFromForm() {
    if (!draft) return;
    draft.profile.username = username.value;
    const nextEmail = email.value.trim();
    if (nextEmail !== lastEmailInput) {
      draft.emailVerifiedFor = '';
      emailStatus.textContent = nextEmail && nextEmail !== committedState.profile.email
        ? 'อีเมลนี้ต้องยืนยันใหม่ก่อนบันทึก · ไม่มีการส่งอีเมลจริง'
        : '';
      lastEmailInput = nextEmail;
    }
    draft.pendingEmail = nextEmail === committedState.profile.email ? '' : nextEmail;
    draft.preferences.showConnections = document.querySelector('#settings-show-connections').checked;
    draft.passwordChange = {
      current: currentPassword.value,
      next: newPassword.value,
      confirm: confirmPassword.value,
    };
    updateEmailControls();
  }

  // แสดง error และผูกสถานะ invalid กับช่องที่ไม่ผ่าน
  function setFieldError(inputId, errorId, message) {
    const input = document.querySelector(`#${inputId}`);
    const error = document.querySelector(`#${errorId}`);
    error.textContent = message;
    error.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // ล้าง error ทุกหมวดก่อนการตรวจรอบใหม่
  function clearAllErrors() {
    [
      ['settings-username', 'settings-username-error'], ['settings-email', 'settings-email-error'],
      ['settings-current-password', 'settings-current-password-error'], ['settings-new-password', 'settings-new-password-error'],
      ['settings-confirm-password', 'settings-confirm-password-error'],
    ].forEach(([inputId, errorId]) => setFieldError(inputId, errorId, ''));
  }

  // ตรวจข้อมูลบัญชีและความปลอดภัยก่อน commit
  function validateAllCategories() {
    syncDraftFromForm();
    clearAllErrors();
    const errors = [];
    const account = [];
    if (!draft.profile.username.trim()) account.push(['account', 'settings-username', 'settings-username-error', 'กรุณากรอกชื่อผู้ใช้']);
    else if (draft.profile.username.trim() !== committedState.profile.username && getUsernameUsage().remaining === 0) {
      account.push(['account', 'settings-username', 'settings-username-error', 'เปลี่ยนชื่อผู้ใช้ครบ 3 ครั้งในเดือนนี้แล้ว']);
    }
    if (!draft.pendingEmail && !email.value.trim()) account.push(['account', 'settings-email', 'settings-email-error', 'กรุณากรอกอีเมล']);
    else if (!email.checkValidity()) account.push(['account', 'settings-email', 'settings-email-error', 'กรุณากรอกอีเมลให้ถูกต้อง']);
    else if (draft.pendingEmail && draft.emailVerifiedFor !== draft.pendingEmail) {
      account.push(['account', 'settings-email', 'settings-email-error', 'กรุณาจำลองยืนยันอีเมลใหม่นี้ก่อนบันทึก']);
    }
    errors.push(...account);

    const security = [];
    const passwordValues = [currentPassword.value, newPassword.value, confirmPassword.value];
    const startedPasswordChange = passwordValues.some((value) => value.length > 0);
    if (startedPasswordChange) {
      if (!currentPassword.value.length) security.push(['security', 'settings-current-password', 'settings-current-password-error', 'กรุณากรอกรหัสผ่านปัจจุบัน']);
      if (!newPassword.value.length) security.push(['security', 'settings-new-password', 'settings-new-password-error', 'กรุณากรอกรหัสผ่านใหม่']);
      if (!confirmPassword.value.length) security.push(['security', 'settings-confirm-password', 'settings-confirm-password-error', 'กรุณายืนยันรหัสผ่านใหม่']);
      else if (newPassword.value !== confirmPassword.value) security.push(['security', 'settings-confirm-password', 'settings-confirm-password-error', 'รหัสผ่านใหม่ไม่ตรงกัน']);
    }
    errors.push(...security);
    return errors;
  }

  // เปลี่ยนหมวดโดยเก็บ draft และ error เดิมไว้
  function activateSettingsTab(category, moveFocus = false) {
    tabs.forEach((button) => {
      const active = button.dataset.settingsTab === category;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.settingsPanel !== category; });
    if (moveFocus) tabs.find((button) => button.dataset.settingsTab === category)?.focus();
  }

  // ปรับทิศทางแท็บให้ตรงกับเลย์เอาต์บนมือถือและเดสก์ท็อป
  function updateSettingsTabOrientation() {
    const isMobileLayout = window.matchMedia('(max-width: 760px)').matches;
    settingsNavigation.setAttribute('aria-orientation', isMobileLayout ? 'horizontal' : 'vertical');
  }

  // รองรับลูกศร/Home/End สำหรับเมนูหมวด Settings
  function handleSettingsTabKeydown(event) {
    const index = tabs.indexOf(event.currentTarget);
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    activateSettingsTab(tabs[next].dataset.settingsTab, true);
  }

  // คืน draft เป็น committed และปิดหน้าต่างเมื่อยกเลิก
  function cancelSettings() {
    if (!dialog.open) return;
    draft = createDraft(store.getState());
    committedState = store.getState();
    fillFormFromDraft();
    draftDirty = false;
    dialog.close();
  }

  // โฟกัสคืนไปยังปุ่มเปิด modal หลังหน้าต่างปิด
  function handleSettingsDialogClose() {
    clearPasswordFields();
    document.body.classList.remove('settings-modal-open');
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  // เปิด modal ด้วยสำเนา committed state และโฟกัสช่องแรก
  function openSettings(opener = null) {
    if (dialog.open) return;
    committedState = store.getState();
    draft = createDraft(committedState);
    draftDirty = false;
    returnFocus = opener && document.contains(opener) ? opener : document.querySelector('#menu-toggle');
    fillFormFromDraft();
    updateAccountDeletionStatus();
    activateSettingsTab('account');
    dialog.showModal();
    document.body.classList.add('settings-modal-open');
    username.focus();
  }

  // แสดงสถานะคำขอลบบัญชีเดิมโดยไม่แก้ข้อมูลระหว่างเปิด Settings
  function updateAccountDeletionStatus() {
    const status = document.querySelector('#settings-deletion-status');
    const request = committedState.accountDeletionRequest;
    if (!request) {
      status.textContent = 'ยังไม่มีคำขอลบบัญชี';
      return;
    }
    if (!Number.isFinite(Date.parse(request.scheduledDeletionAt))) {
      status.textContent = 'มีคำขอลบบัญชีจำลอง แต่ไม่พบวันที่กำหนดที่ถูกต้อง';
      return;
    }
    const date = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'long' })
      .format(new Date(request.scheduledDeletionAt));
    status.textContent = `มีคำขอลบบัญชีจำลอง · กำหนดหลังครบ 30 วัน: ${date}`;
  }

  // รับสถานะยืนยันอีเมลจากระบบก่อนอนุญาตให้บันทึก
  async function handleDemoEmailVerification() {
    syncDraftFromForm();
    if (!draft.pendingEmail) return;
    if (!email.checkValidity()) {
      setFieldError('settings-email', 'settings-email-error', 'กรุณากรอกอีเมลให้ถูกต้องก่อนยืนยัน');
      email.focus();
      return;
    }
    const pendingEmail = draft.pendingEmail;
    verifyEmailButton.disabled = true;
    try {
      const response = await window.UniGoAccount.request('verifyEmail', { email: pendingEmail });
      if (!draft || draft.pendingEmail !== pendingEmail) return;
      if (response?.verified !== true) throw new Error('กรุณายืนยันอีเมลตามขั้นตอนของระบบก่อน');
      draft.emailVerifiedFor = pendingEmail;
      updateEmailControls();
    } catch (error) {
      emailStatus.textContent = error.message;
    } finally {
      verifyEmailButton.disabled = false;
    }
  }

  // สลับไปหมวดที่มี error แล้วโฟกัสช่องแรกที่ต้องแก้
  function focusFirstError(errors) {
    const [category, inputId] = errors[0];
    activateSettingsTab(category);
    requestAnimationFrame(() => document.querySelector(`#${inputId}`).focus());
  }

  // บันทึกทุกหมวดใน transaction เดียวของ localStorage หลังผ่าน validation ทั้งหมด
  async function handleSettingsSubmit(event) {
    event.preventDefault();
    const errors = validateAllCategories();
    if (errors.length) {
      errors.forEach(([, inputId, errorId, message]) => setFieldError(inputId, errorId, message));
      focusFirstError(errors);
      document.querySelector('#settings-form-status').textContent = 'ยังบันทึกไม่ได้ กรุณาแก้ไขข้อมูลที่ระบุ';
      return;
    }
    const current = store.getState();
    const usage = getUsernameUsage(current);
    const next = {
      ...current,
      profile: {
        ...current.profile,
        username: draft.profile.username.trim(),
        email: draft.pendingEmail || current.profile.email,
        emailVerified: draft.pendingEmail ? true : current.profile.emailVerified !== false,
      },
      preferences: { ...current.preferences, ...draft.preferences },
      usernameUsage: { monthKey: usage.monthKey, used: usage.used },
      securityDemo: { ...current.securityDemo },
    };
    const usernameChanged = next.profile.username !== current.profile.username;
    if (usernameChanged) {
      if (usage.remaining === 0) {
        setFieldError('settings-username', 'settings-username-error', 'เปลี่ยนชื่อผู้ใช้ครบ 3 ครั้งในเดือนนี้แล้ว');
        focusFirstError([['account', 'settings-username']]);
        return;
      }
      next.usernameUsage.used += 1;
    }
    const changedPassword = passwordFields.some((input) => input.value.length > 0);
    const security = changedPassword ? { currentPassword: currentPassword.value, newPassword: newPassword.value } : undefined;
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      await window.UniGoAccount.saveProfile(next, undefined, security);
      const notice = changedPassword
        ? 'บันทึกการตั้งค่าและเปลี่ยนรหัสผ่านแล้ว'
        : 'บันทึกการเปลี่ยนแปลงแล้ว';
      clearPasswordFields();
      draft = null;
      draftDirty = false;
      dialog.close();
      window.UniGoProfile?.showStatus(notice);
    } catch (error) {
      document.querySelector('#settings-form-status').textContent = error.message || 'บันทึกไม่สำเร็จ ข้อมูลร่างยังอยู่ กรุณาลองอีกครั้ง';
    } finally {
      submit.disabled = false;
    }
  }

  // ติดตามการพิมพ์และเก็บค่าทุกหมวดไว้ใน draft ปัจจุบัน
  function handleDraftChange() {
    syncDraftFromForm();
    draftDirty = true;
    document.querySelector('#settings-form-status').textContent = '';
  }

  // ยกเลิกการปิดแบบ native เพื่อทิ้ง draft และคืนโฟกัสอย่างชัดเจน
  function handleSettingsCancel(event) {
    event.preventDefault();
    cancelSettings();
  }

  // ทิ้งข้อมูลร่างก่อนออกจากระบบหรือยืนยันคำขอลบบัญชี
  function discardAndClose() {
    if (dialog.open) cancelSettings();
    else clearPasswordFields();
  }

  initializePasswordVisibility();
  document.querySelector('#close-settings').addEventListener('click', cancelSettings);
  document.querySelector('#cancel-settings').addEventListener('click', cancelSettings);
  dialog.addEventListener('cancel', handleSettingsCancel);
  dialog.addEventListener('close', handleSettingsDialogClose);
  form.addEventListener('input', handleDraftChange);
  form.addEventListener('change', handleDraftChange);
  form.addEventListener('submit', handleSettingsSubmit);
  verifyEmailButton.addEventListener('click', handleDemoEmailVerification);
  tabs.forEach((button) => button.addEventListener('click', () => activateSettingsTab(button.dataset.settingsTab)));
  tabs.forEach((button) => button.addEventListener('keydown', handleSettingsTabKeydown));
  updateSettingsTabOrientation();
  window.addEventListener('resize', updateSettingsTabOrientation);

  // เปิด Settings หลัง Sidebar พามายัง Profile
  const initialUrl = new URL(window.location.href);
  const initialAction = initialUrl.searchParams.get('action');
  const returnTo = initialUrl.searchParams.get('return');
  if (initialAction === 'settings') {
    initialUrl.searchParams.delete('action');
    initialUrl.searchParams.delete('return');
    window.history.replaceState(null, '', `${initialUrl.pathname}${initialUrl.search}${initialUrl.hash}`);
    openSettings(document.querySelector('#menu-toggle'));
  }
  if (initialAction === 'logout') {
    initialUrl.searchParams.delete('action');
    initialUrl.searchParams.delete('return');
    window.history.replaceState(null, '', `${initialUrl.pathname}${initialUrl.search}${initialUrl.hash}`);
    window.UniGoAccountActions?.openLogout(document.querySelector('#menu-toggle'));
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
    hasUnsavedChanges() { return draftDirty || passwordFields.some((input) => input.value.length > 0); },
    discardAndClose,
  };
}());
