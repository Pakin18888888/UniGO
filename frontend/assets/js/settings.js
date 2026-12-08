// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   createDraft, setPasswordVisibility, setFieldError, setBusy
//   saveUsername, savePassword
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   clearSecretFields, fillFormFromState, clearErrors, apiErrorMessage
//   syncDraft, usernameDirty
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   activateTab, handleTabKeydown, openSettings, closeHandler
// ตรวจข้อมูลและสิทธิ์
//   cancelSettings, hasUnsavedChanges

// แก้ข้อมูลบัญชีและรหัสผ่านพร้อมตรวจช่องที่ต้องแก้
// Account Settings uses server-backed account/profile APIs; secrets stay in memory only.
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // เก็บ ค่า window.UniGoAuth ไว้ใน auth
  const auth = window.UniGoAuth;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-dialog” จาก document แล้วเก็บไว้ใน dialog
  const dialog = document.querySelector('#settings-dialog');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-form” จาก document แล้วเก็บไว้ใน form
  const form = document.querySelector('#settings-form');
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tabs
  const tabs = [...document.querySelectorAll('[data-settings-tab]')];
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน panels
  const panels = [...document.querySelectorAll('[data-settings-panel]')];
  // หาส่วนของหน้าเว็บที่ตรงกับ “.settings-navigation” จาก document แล้วเก็บไว้ใน settingsNavigation
  const settingsNavigation = document.querySelector('.settings-navigation');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-username” จาก document แล้วเก็บไว้ใน username
  const username = document.querySelector('#settings-username');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-username-current-password” จาก document แล้วเก็บไว้ใน usernamePassword
  const usernamePassword = document.querySelector('#settings-username-current-password');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-email” จาก document แล้วเก็บไว้ใน email
  const email = document.querySelector('#settings-email');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-current-password” จาก document แล้วเก็บไว้ใน currentPassword
  const currentPassword = document.querySelector('#settings-current-password');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-new-password” จาก document แล้วเก็บไว้ใน newPassword
  const newPassword = document.querySelector('#settings-new-password');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-confirm-password” จาก document แล้วเก็บไว้ใน confirmPassword
  const confirmPassword = document.querySelector('#settings-confirm-password');
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน passwordFields
  const passwordFields = [currentPassword, newPassword, confirmPassword];
  // หาส่วนของหน้าเว็บที่ตรงกับ “#settings-form-status” จาก document แล้วเก็บไว้ใน formStatus
  const formStatus = document.querySelector('#settings-form-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#save-settings-username” จาก document แล้วเก็บไว้ใน usernameButton
  const usernameButton = document.querySelector('#save-settings-username');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#save-settings-password” จาก document แล้วเก็บไว้ใน passwordButton
  const passwordButton = document.querySelector('#save-settings-password');
  // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน committedState
  let committedState = store.getState();
  // เก็บ null ไว้ใน draft
  let draft = null;
  // เก็บ null ไว้ใน returnFocus
  let returnFocus = null;

  // คัดลอกข้อมูลปัจจุบันไว้แก้ไขโดยยังไม่บันทึก
  function createDraft(state) {
    // ค่าที่รับมา: state = สถานะปัจจุบัน

    // ส่ง ออบเจ็กต์ที่รวม profile, preferences กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { profile: { ...state.profile }, preferences: { ...state.preferences } };
  }

  // ล้างรหัสผ่านที่กรอกและคืนสถานะซ่อนข้อความ
  function clearSecretFields() {
    // ไม่เก็บรหัสผ่านไว้ในข้อมูลร่างหรือที่จัดเก็บของเบราว์เซอร์ และคืนปุ่มตาเป็นสถานะซ่อนทุกครั้ง

    usernamePassword.value = '';
    // เอาคุณสมบัติ “aria-invalid” ออกจาก usernamePassword
    usernamePassword.removeAttribute('aria-invalid');
    // ทำคำสั่งด้านในทีละรายการของ passwordFields
    passwordFields.forEach((input) => {
      // ล้างค่าที่กรอกในช่อง input
      input.value = '';
      // เอาคุณสมบัติ “aria-invalid” ออกจาก input
      input.removeAttribute('aria-invalid');
      // เรียก setPasswordVisibility() เพื่อสลับแสดงรหัสผ่านและอัปเดตปุ่มตา
      setPasswordVisibility(input, false);
    });
  }

  // เติมฟอร์มตั้งค่าจากข้อมูลบัญชีล่าสุด
  function fillFormFromState() {
    // เติมค่าของช่อง username ด้วย ค่า draft.profile.username ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    username.value = draft.profile.username || '';
    // เติมค่าของช่อง email ด้วย ค่า draft.profile.email ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    email.value = draft.profile.email || '';
    // เรียก clearSecretFields() เพื่อล้างรหัสผ่านที่กรอกและคืนสถานะซ่อนข้อความ
    clearSecretFields();
    // เรียก clearErrors() เพื่อล้างข้อความผิดพลาดและกรอบเตือนของช่องกรอก
    clearErrors();
    // ล้างข้อความที่แสดงใน formStatus
    formStatus.textContent = '';
  }

  // สลับแสดงรหัสผ่านและอัปเดตปุ่มตา
  function setPasswordVisibility(input, visible) {
    // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / visible = ระบุว่าต้องแสดงหรือซ่อน

    // เปลี่ยนชนิดของ input เป็น ค่าที่เลือกตามเงื่อนไข visible เป็นจริงหรือมีค่า
    input.type = visible ? 'text' : 'password';
    // หาส่วนของหน้าเว็บที่ตรงกับ `[data-settings-password="${input.id}"]` จาก document แล้วเก็บไว้ใน button
    const button = document.querySelector(`[data-settings-password="${input.id}"]`);
    // ถ้า button เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!button) return;
    // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(visible)
    button.setAttribute('aria-pressed', String(visible));
    // กำหนดคุณสมบัติ “aria-label” ของ button เป็น visible ? uiText('ซ่อนรหัสผ่าน') : uiText('แสดงรหัสผ่าน')
    button.setAttribute('aria-label', visible ? uiText('ซ่อนรหัสผ่าน') : uiText('แสดงรหัสผ่าน'));
  }

  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-settings-password]')
  document.querySelectorAll('[data-settings-password]').forEach((button) => {
    // หาตัวแรกใน passwordFields ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน input
    const input = passwordFields.find((field) => field.id === button.dataset.settingsPassword);
    // ถ้า input เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!input) return;
    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', () => setPasswordVisibility(input, input.type === 'password'));
  });

  // แสดงหรือล้างข้อผิดพลาดของช่องกรอก
  function setFieldError(inputId, errorId, message) {
    // ค่าที่รับมา: inputId / errorId / message = ข้อความที่จะใช้แจ้งผล

    // หาส่วนของหน้าเว็บที่ตรงกับ `#${inputId}` จาก document แล้วเก็บไว้ใน input
    const input = document.querySelector(`#${inputId}`);
    // หาส่วนของหน้าเว็บที่ตรงกับ `#${errorId}` จาก document แล้วเก็บไว้ใน error
    const error = document.querySelector(`#${errorId}`);
    // นำค่า message ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไปแสดงเป็นข้อความใน error
    error.textContent = message || '';
    // ถ้า message มีค่าให้แสดง error ถ้าค่าว่างหรือ false ให้ซ่อน
    error.hidden = !message;
    // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // ล้างข้อความผิดพลาดและกรอบเตือนของช่องกรอก
  function clearErrors() {
    // ทำคำสั่งด้านในทีละรายการของ [ ['settings-username', 'settings-username-error'], ['settings-username-current-password', 'set
    [
      ['settings-username', 'settings-username-error'],
      ['settings-username-current-password', 'settings-username-password-error'],
      ['settings-current-password', 'settings-current-password-error'],
      ['settings-new-password', 'settings-new-password-error'],
      ['settings-confirm-password', 'settings-confirm-password-error'],
    ].forEach(([inputId, errorId]) => setFieldError(inputId, errorId, ''));
  }

  // เลือกข้อความแจ้งเตือนตามข้อผิดพลาดจาก API
  function apiErrorMessage(error, fallback) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น / fallback

    // ถ้า error?.status เท่ากับ 409 ให้ส่ง uiText('ชื่อผู้ใช้นี้ถูกใช้งานแล้ว') กลับไปทันที
    if (error?.status === 409) return uiText('ชื่อผู้ใช้นี้ถูกใช้งานแล้ว');
    // ถ้า error?.status เท่ากับ 403 และ error?.code เท่ากับ “CURRENT_PASSWORD_INVALID” ให้ส่ง uiText('รหัสผ่านปัจจุบันไม่ถูกต้อง') กลับไปทันที
    if (error?.status === 403 && error?.code === 'CURRENT_PASSWORD_INVALID') return uiText('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    // ถ้า error?.status เท่ากับ 403 ให้ส่ง uiText('คำขอถูกปฏิเสธ กรุณาตรวจสอบความปลอดภัยของการเชื่อมต่อแล้วลองอีกครั้ง') กลับไปทันที
    if (error?.status === 403) return uiText('คำขอถูกปฏิเสธ กรุณาตรวจสอบความปลอดภัยของการเชื่อมต่อแล้วลองอีกครั้ง');
    // ถ้า error?.status เท่ากับ 422 และ typeof error.message เท่ากับ “string” ให้ส่ง error.message กลับไปทันที
    if (error?.status === 422 && typeof error.message === 'string') return error.message;
    // ถ้า error?.status เท่ากับ 429 ให้ส่ง uiText('ทำรายการบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่') กลับไปทันที
    if (error?.status === 429) return uiText('ทำรายการบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่');
    // ถ้า error?.status เท่ากับ 401 ให้ส่ง uiText('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่') กลับไปทันที
    if (error?.status === 401) return uiText('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
    // ส่งค่าใน fallback กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return fallback;
  }

  // ปิดปุ่มชั่วคราวและแสดงข้อความระหว่างรอทำรายการ
  function setBusy(button, busy, label) {
    // ค่าที่รับมา: button = ปุ่มที่ต้องอัปเดต / busy = สถานะกำลังทำรายการ / label = ข้อความหัวข้อ

    // เปิดหรือปิด button ตาม ค่าใน busy
    button.disabled = busy;
    // ถ้า button.dataset.idleLabel เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
    // ใส่ ค่าที่เลือกตามเงื่อนไข busy เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน button
    button.textContent = busy ? label : button.dataset.idleLabel;
  }

  // เก็บค่าที่แก้ในฟอร์มไว้ในข้อมูลร่าง
  function syncDraft() {
    // ถ้า draft เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!draft) return;
    // เก็บ ค่าที่กรอกจาก username ไว้ใน draft.profile.username
    draft.profile.username = username.value;
  }

  // ตรวจว่าชื่อผู้ใช้เปลี่ยนจากค่าปัจจุบันหรือไม่
  function usernameDirty() {
    // ส่ง username.value.trim() !== (committedState.profile.username || '') กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return username.value.trim() !== (committedState.profile.username || '');
  }

  // ตรวจชื่อผู้ใช้และรหัสผ่านก่อนขอเปลี่ยนชื่อ
  async function saveUsername() {
    // ตรวจรูปแบบและค่าปัจจุบันก่อนส่ง แล้วแสดงข้อผิดพลาดของรหัสผ่านแยกจากช่องชื่อผู้ใช้

    clearErrors();
    // ล้างข้อความที่แสดงใน formStatus
    formStatus.textContent = '';
    // ตัดช่องว่างหน้าและหลังข้อความใน username.value แล้วเก็บไว้ใน value
    const value = username.value.trim();
    // ถ้า /^[a-zA-Z0-9_]{3,30}$/.test(value) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(value)) {
      // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
      setFieldError('settings-username', 'settings-username-error', uiText('ชื่อผู้ใช้ต้องมี 3–30 ตัว และใช้ภาษาอังกฤษ ตัวเลข หรือ _'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า usernameDirty() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!usernameDirty()) {
      // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
      setFieldError('settings-username', 'settings-username-error', uiText('ชื่อผู้ใช้นี้เป็นค่าปัจจุบันอยู่แล้ว'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า usernamePassword.value เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!usernamePassword.value) {
      // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
      setFieldError('settings-username-current-password', 'settings-username-password-error', uiText('กรุณากรอกรหัสผ่านปัจจุบัน'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก setBusy() เพื่อปิดปุ่มชั่วคราวและแสดงข้อความระหว่างรอทำรายการ
    setBusy(usernameButton, true, uiText('กำลังบันทึก…'));
    // ล้างข้อความที่แสดงใน formStatus
    formStatus.textContent = '';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoAccount.changeUsername() โดยส่ง { currentPassword: usernamePassword.value, newUsername: value } และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAccount.changeUsername({ currentPassword: usernamePassword.value, newUsername: value });
      // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน committedState
      committedState = store.getState();
      // เรียก createDraft() เพื่อคัดลอกข้อมูลปัจจุบันไว้แก้ไขโดยยังไม่บันทึก แล้วเก็บผลไว้ใน draft
      draft = createDraft(committedState);
      // เติมค่าของช่อง username ด้วย ค่า committedState.profile.username
      username.value = committedState.profile.username;
      // ล้างค่าที่กรอกในช่อง usernamePassword
      usernamePassword.value = '';
      // ใส่ เรียก uiText() โดยส่ง “เปลี่ยนชื่อผู้ใช้สำเร็จ” เป็นข้อความที่แสดงใน formStatus
      formStatus.textContent = uiText('เปลี่ยนชื่อผู้ใช้สำเร็จ');
      // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return true;
    } catch (error) {
      // เรียก apiErrorMessage() เพื่อเลือกข้อความแจ้งเตือนตามข้อผิดพลาดจาก API แล้วเก็บผลไว้ใน message
      const message = apiErrorMessage(error, uiText('เปลี่ยนชื่อผู้ใช้ไม่สำเร็จ กรุณาลองใหม่'));
      // ถ้า error?.status เท่ากับ 409 หรือ error?.status เท่ากับ 422 ให้ทำคำสั่งในเงื่อนไขนี้
      if (error?.status === 409 || error?.status === 422) {
        // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
        setFieldError('settings-username', 'settings-username-error', message);
      } else if (error?.status === 403 && error?.code === 'CURRENT_PASSWORD_INVALID') {
        // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
        setFieldError('settings-username-current-password', 'settings-username-password-error', message);
      } else {
        // นำค่า message ไปแสดงเป็นข้อความใน formStatus
        formStatus.textContent = message;
      }
    } finally {
      // เรียก setBusy() เพื่อปิดปุ่มชั่วคราวและแสดงข้อความระหว่างรอทำรายการ
      setBusy(usernameButton, false);
    }
  }

  // ตรวจรหัสผ่านทั้งสามช่องแล้วขอเปลี่ยนรหัสผ่าน
  async function savePassword() {
    // ตรวจรหัสผ่านปัจจุบัน ความยาวรหัสใหม่ และคำยืนยันก่อนส่ง เมื่อสำเร็จจึงกลับไปเข้าสู่ระบบ

    clearErrors();
    // ล้างข้อความที่แสดงใน formStatus
    formStatus.textContent = '';
    // ถ้า currentPassword.value เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!currentPassword.value) {
      // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
      setFieldError('settings-current-password', 'settings-current-password-error', uiText('กรุณากรอกรหัสผ่านปัจจุบัน'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า Array.from(newPassword.value).length น้อยกว่า 8 หรือ Array.from(newPassword.value).length มากกว่า 22 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Array.from(newPassword.value).length < 8 || Array.from(newPassword.value).length > 22) {
      // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
      setFieldError('settings-new-password', 'settings-new-password-error', uiText('รหัสผ่านใหม่ต้องมี 8–22 ตัวอักษร'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า newPassword.value ไม่เท่ากับ confirmPassword.value ให้ทำคำสั่งในเงื่อนไขนี้
    if (newPassword.value !== confirmPassword.value) {
      // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
      setFieldError('settings-confirm-password', 'settings-confirm-password-error', uiText('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก setBusy() เพื่อปิดปุ่มชั่วคราวและแสดงข้อความระหว่างรอทำรายการ
    setBusy(passwordButton, true, uiText('กำลังเปลี่ยน…'));
    // ล้างข้อความที่แสดงใน formStatus
    formStatus.textContent = '';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoAccount.changePassword() โดยส่ง { currentPassword: currentPassword.value, newPassword: newPassword.value, confirmPassword: conf และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAccount.changePassword({
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
        confirmPassword: confirmPassword.value,
      });
      // เรียก clearSecretFields() เพื่อล้างรหัสผ่านที่กรอกและคืนสถานะซ่อนข้อความ
      clearSecretFields();
      // ใส่ เรียก uiText() โดยส่ง “เปลี่ยนรหัสผ่านสำเร็จ กำลังออกจากระบบ…” เป็นข้อความที่แสดงใน formStatus
      formStatus.textContent = uiText('เปลี่ยนรหัสผ่านสำเร็จ กำลังออกจากระบบ…');
      // ปิดหน้าต่างหรือการเชื่อมต่อ dialog
      dialog.close();
      // พาผู้ใช้ไปยังหน้าที่ระบุใน “/frontend/index.html”
      window.location.assign('/frontend/index.html');
    } catch (error) {
      // เรียก apiErrorMessage() เพื่อเลือกข้อความแจ้งเตือนตามข้อผิดพลาดจาก API แล้วเก็บผลไว้ใน message
      const message = apiErrorMessage(error, uiText('เปลี่ยนรหัสผ่านไม่สำเร็จ กรุณาลองใหม่'));
      // ถ้า error?.status เท่ากับ 403 และ error?.code เท่ากับ “CURRENT_PASSWORD_INVALID” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error?.status === 403 && error?.code === 'CURRENT_PASSWORD_INVALID') {
        // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
        setFieldError('settings-current-password', 'settings-current-password-error', message);
      }
      else if (error?.status === 422) setFieldError('settings-new-password', 'settings-new-password-error', message);
      else formStatus.textContent = message;
    } finally {
      // เรียก setBusy() เพื่อปิดปุ่มชั่วคราวและแสดงข้อความระหว่างรอทำรายการ
      setBusy(passwordButton, false);
    }
  }

  // แสดงหมวดตั้งค่าที่เลือกและซ่อนหมวดอื่น
  function activateTab(category, moveFocus = false) {
    // ค่าที่รับมา: category = หมวดที่เลือก / moveFocus

    // ทำคำสั่งด้านในทีละรายการของ tabs
    tabs.forEach((button) => {
      // เก็บ button.dataset.settingsTab === category ไว้ใน active
      const active = button.dataset.settingsTab === category;
      // สลับคลาส “is-active” ของ button เพื่ออัปเดตหน้าตาหรือสถานะ
      button.classList.toggle('is-active', active);
      // กำหนดคุณสมบัติ “aria-selected” ของ button เป็น String(active)
      button.setAttribute('aria-selected', String(active));
      // เก็บ ค่าที่เลือกตามเงื่อนไข active เป็นจริงหรือมีค่า ไว้ใน button.tabIndex
      button.tabIndex = active ? 0 : -1;
    });
    // ทำคำสั่งด้านในทีละรายการของ panels
    panels.forEach((panel) => { panel.hidden = panel.dataset.settingsPanel !== category; });
    // ถ้า moveFocus เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (moveFocus) tabs.find((button) => button.dataset.settingsTab === category)?.focus();
  }

  // เปลี่ยนหมวดตั้งค่าด้วยปุ่มลูกศรบนแป้นพิมพ์
  function handleTabKeydown(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // เรียก tabs.indexOf() โดยส่ง event.currentTarget แล้วเก็บผลไว้ใน index
    const index = tabs.indexOf(event.currentTarget);
    // เก็บค่าจาก index ไว้ใน next
    let next = index;
    // ถ้า event.key เท่ากับ “ArrowDown” หรือ event.key เท่ากับ “ArrowRight” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เรียก activateTab() เพื่อแสดงหมวดตั้งค่าที่เลือกและซ่อนหมวดอื่น
    activateTab(tabs[next].dataset.settingsTab, true);
  }

  // เติมข้อมูลบัญชีแล้วเปิดป๊อปอัปตั้งค่า
  function openSettings(opener = null) {
    // ค่าที่รับมา: opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // ถ้า dialog.open เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (dialog.open) return;
    // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน committedState
    committedState = store.getState();
    // เรียก createDraft() เพื่อคัดลอกข้อมูลปัจจุบันไว้แก้ไขโดยยังไม่บันทึก แล้วเก็บผลไว้ใน draft
    draft = createDraft(committedState);
    // เก็บ ค่าที่เลือกตามเงื่อนไข opener เป็นจริงหรือมีค่า และ document.contains(opener) เป็นจริงหรือมีค่า ไว้ใน returnFocus
    returnFocus = opener && document.contains(opener) ? opener : document.querySelector('#menu-toggle');
    // เรียก fillFormFromState() เพื่อเติมฟอร์มตั้งค่าจากข้อมูลบัญชีล่าสุด
    fillFormFromState();
    window.UniGoSecurityPanel?.open();
    // เรียก activateTab() เพื่อแสดงหมวดตั้งค่าที่เลือกและซ่อนหมวดอื่น
    activateTab('account');
    // เปิด dialog เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
    dialog.showModal();
    // เพิ่มคลาส “settings-modal-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.add('settings-modal-open');
    // ย้ายจุดกรอกหรือจุดกดไปที่ username เพื่อให้ใช้งานต่อได้ทันที
    username.focus();
  }

  // ทิ้งร่างที่ยังไม่บันทึกแล้วปิดการตั้งค่า
  function cancelSettings() {
    // ถ้า dialog.open เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!dialog.open) return;
    // เรียก createDraft() เพื่อคัดลอกข้อมูลปัจจุบันไว้แก้ไขโดยยังไม่บันทึก แล้วเก็บผลไว้ใน draft
    draft = createDraft(store.getState());
    // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน committedState
    committedState = store.getState();
    // เรียก fillFormFromState() เพื่อเติมฟอร์มตั้งค่าจากข้อมูลบัญชีล่าสุด
    fillFormFromState();
    // ปิดหน้าต่างหรือการเชื่อมต่อ dialog
    dialog.close();
  }

  // ล้างรหัสผ่านและคืนโฟกัสหลังปิดการตั้งค่า
  function closeHandler() {
    // เรียก clearSecretFields() เพื่อล้างรหัสผ่านที่กรอกและคืนสถานะซ่อนข้อความ
    clearSecretFields();
    // นำออกคลาส “settings-modal-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.remove('settings-modal-open');
    // ถ้า returnFocus เป็นจริงหรือมีค่า และ document.contains(returnFocus) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    // เก็บ null ไว้ใน returnFocus
    returnFocus = null;
  }

  // ตรวจว่ามีข้อมูลร่างที่ยังไม่ได้บันทึกหรือไม่
  function hasUnsavedChanges() {
    // ส่ง เรียก usernameDirty() เพื่อตรวจว่าชื่อผู้ใช้เปลี่ยนจากค่าปัจจุบันหรือไม่ ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Boolean() โดยส่ง usernamePassword.value ถ้าเป็นค่าว่างหรือ false จึงใช้ ตรวจว่าใน passwordFields มีอย่างน้อยหนึ่งรายการที่ผ่านเงื่อนไขหรือไม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return usernameDirty()
      || Boolean(usernamePassword.value) || passwordFields.some((input) => Boolean(input.value));
  }

  // เมื่อกดที่ document.querySelector('#save-settings') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#save-settings').addEventListener('click', async () => {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#save-settings” จาก document แล้วเก็บไว้ใน button
    const button = document.querySelector('#save-settings');
    // เก็บ tabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.dataset.settingsTab ไว้ใน active
    const active = tabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.dataset.settingsTab;
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // ถ้า active เท่ากับ “security” และ passwordFields.some(input => input.value) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (active === 'security' && passwordFields.some(input => input.value)) {
        // เรียก savePassword() เพื่อตรวจรหัสผ่านทั้งสามช่องแล้วขอเปลี่ยนรหัสผ่าน ก่อนทำคำสั่งถัดไป
        await savePassword();
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // ถ้า active เท่ากับ “account” ให้ทำคำสั่งในเงื่อนไขนี้
      if (active === 'account') {
        // ถ้า usernameDirty() เป็นจริงหรือมีค่า หรือ usernamePassword.value เป็นจริงหรือมีค่า และ await saveUsername() เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
        if ((usernameDirty() || usernamePassword.value) && !await saveUsername()) return;
        // หาส่วนของหน้าเว็บที่ตรงกับ “#new-account-email” จาก document แล้วเก็บไว้ใน newEmail
        const newEmail = document.querySelector('#new-account-email');
        // หาส่วนของหน้าเว็บที่ตรงกับ “#email-password” จาก document แล้วเก็บไว้ใน emailPassword
        const emailPassword = document.querySelector('#email-password');
        // ถ้า newEmail.value เป็นจริงหรือมีค่า หรือ emailPassword.value เป็นจริงหรือมีค่า และ await window.UniGoSecurityPanel.requestEmail() เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
        if ((newEmail.value || emailPassword.value) && !await window.UniGoSecurityPanel.requestEmail()) return;
      }
      // เรียก cancelSettings() เพื่อทิ้งร่างที่ยังไม่บันทึกแล้วปิดการตั้งค่า
      cancelSettings();
    } finally { button.disabled = false; }
  });
  // เมื่อกดที่ usernameButton ให้เรียก saveUsername() ต่อ
  usernameButton.addEventListener('click', saveUsername);
  // เมื่อกดที่ passwordButton ให้เรียก savePassword() ต่อ
  passwordButton.addEventListener('click', savePassword);
  // เมื่อพิมพ์แก้ข้อมูลที่ username ให้เรียก syncDraft() ต่อ
  username.addEventListener('input', syncDraft);
  // เมื่อส่งฟอร์มที่ form ให้ทำคำสั่งในฟังก์ชันด้านใน
  form.addEventListener('submit', event => event.preventDefault());
  // เมื่อกดที่ document.querySelector('#cancel-settings') ให้เรียก cancelSettings() ต่อ
  document.querySelector('#cancel-settings').addEventListener('click', cancelSettings);
  // เมื่อขอยกเลิกหน้าต่างที่ dialog ให้ทำคำสั่งในฟังก์ชันด้านใน
  dialog.addEventListener('cancel', event => event.preventDefault());
  // เมื่อปิดหน้าต่างที่ dialog ให้เรียก closeHandler() ต่อ
  dialog.addEventListener('close', closeHandler);
  // ทำคำสั่งด้านในทีละรายการของ tabs
  tabs.forEach((button) => button.addEventListener('click', () => activateTab(button.dataset.settingsTab)));
  // ทำคำสั่งด้านในทีละรายการของ tabs
  tabs.forEach((button) => button.addEventListener('keydown', handleTabKeydown));
  // เมื่อเปลี่ยนขนาดจอที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('resize', () => {
    // กำหนดคุณสมบัติ “aria-orientation” ของ settingsNavigation เป็น window.matchMedia('(max-width: 760px)').matches ? 'horizontal' : 'vertical'
    settingsNavigation.setAttribute('aria-orientation', window.matchMedia('(max-width: 760px)').matches ? 'horizontal' : 'vertical');
  });
  // กำหนดคุณสมบัติ “aria-orientation” ของ settingsNavigation เป็น window.matchMedia('(max-width: 760px)').matches ? 'horizontal' : 'vertical'
  settingsNavigation.setAttribute('aria-orientation', window.matchMedia('(max-width: 760px)').matches ? 'horizontal' : 'vertical');
  // เมื่อกดที่ document.querySelector('#settings-logout') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#settings-logout').addEventListener('click', event => {
    // ถ้า window.UniGoAccountActions?.openLogout เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (window.UniGoAccountActions?.openLogout) window.UniGoAccountActions.openLogout(event);
    else formStatus.textContent = uiText('ออกจากระบบไม่พร้อมใช้งาน กรุณาใช้เมนูบัญชี');
  });

  // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน initialUrl
  const initialUrl = new URL(window.location.href);
  // เก็บ อ่านค่า “action” จากเงื่อนไขใน URL ไว้ใน initialAction
  const initialAction = initialUrl.searchParams.get('action');
  // เก็บ อ่านค่า “return” จากเงื่อนไขใน URL ไว้ใน returnTo
  const returnTo = initialUrl.searchParams.get('return');
  // ถ้า initialAction เท่ากับ “settings” ให้ทำคำสั่งในเงื่อนไขนี้
  if (initialAction === 'settings') {
    // เรียก initialUrl.searchParams.delete() โดยส่ง “action”
    initialUrl.searchParams.delete('action');
    // เรียก initialUrl.searchParams.delete() โดยส่ง “return”
    initialUrl.searchParams.delete('return');
    // เรียก window.history.replaceState() โดยส่ง null, “”, `${initialUrl.pathname}${initialUrl.search}${initialUrl.hash}`
    window.history.replaceState(null, '', `${initialUrl.pathname}${initialUrl.search}${initialUrl.hash}`);
    // เรียก openSettings() เพื่อเติมข้อมูลบัญชีแล้วเปิดป๊อปอัปตั้งค่า
    openSettings(document.querySelector('#menu-toggle'));
  }
  // ถ้า returnTo และ !returnTo.startsWith('/') และ returnTo.includes('..') เป็นค่าว่างหรือ false และ /^[A-Za-z0-9%._ -]+\.html(?:\?.*)?$/.test(returnTo) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (returnTo && !returnTo.startsWith('/') && !returnTo.includes('..') && /^[A-Za-z0-9%._ -]+\.html(?:\?.*)?$/.test(returnTo)) {
    // เก็บ ค่า returnTo.split('?')[0] ไว้ใน returnPath
    const returnPath = returnTo.split('?')[0];
    // เก็บ ค่าที่เลือกตามเงื่อนไข returnTo.includes('?') เป็นจริงหรือมีค่า ไว้ใน returnQuery
    const returnQuery = returnTo.includes('?') ? `?${returnTo.split('?').slice(1).join('?')}` : '';
    // หาส่วนของหน้าเว็บที่ตรงกับ `.navigation .nav-link[href="${CSS.escape(returnPath)}"]` จาก document ถ้าเป็นค่าว่างหรือ false จึงใช้ หาองค์ประกอบ “.logo” จาก document แล้วเก็บไว้ใน returnLink
    const returnLink = document.querySelector(`.navigation .nav-link[href="${CSS.escape(returnPath)}"]`)
      || document.querySelector('.logo');
    // ถ้า returnLink เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (returnLink) returnLink.href = `${returnPath}${returnQuery}`;
  }

  // เก็บ ออบเจ็กต์ที่รวม open, hasUnsavedChanges, discardAndClose ไว้ใน window.UniGoProfileSettings
  window.UniGoProfileSettings = {
    open: openSettings,
    hasUnsavedChanges,
    discardAndClose: cancelSettings,
  };
}());
