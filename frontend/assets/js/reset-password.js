const resetLinkState = document.querySelector('#reset-link-state');
const resetFormState = document.querySelector('#reset-form-state');
const resetSuccess = document.querySelector('#reset-success');
const resetForm = document.querySelector('#reset-form');
const resetPassword = document.querySelector('#reset-new-password');
const resetConfirmation = document.querySelector('#reset-confirm-password');
const resetInputs = [resetPassword, resetConfirmation];
const resetToggleButtons = [...document.querySelectorAll('[data-toggle-password]')];
const hasDemoFlag = new URLSearchParams(window.location.search).get('demo') === '1';
let resetSubmitAttempted = false;

// แสดง error ของช่องรหัสผ่านพร้อม aria-invalid
function setResetFieldError(input, message) {
  const error = document.querySelector(`#${input.id}-error`);
  error.textContent = message;
  error.hidden = message.length === 0;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

// คืนข้อความ error โดยเปรียบเทียบรหัสผ่านตรงตามตัวอักษรทุกตัว
function getResetFieldError(input) {
  if (input.value.length === 0) {
    return input === resetPassword ? 'กรุณากรอกรหัสผ่านใหม่' : 'กรุณายืนยันรหัสผ่านใหม่';
  }
  if (input === resetConfirmation && input.value !== resetPassword.value) {
    return 'รหัสผ่านใหม่ไม่ตรงกัน';
  }
  return '';
}

// ตรวจทั้งสองช่องและคืนช่องแรกที่ผิด
function validateResetFields() {
  let firstInvalidInput = null;
  resetInputs.forEach((input) => {
    const message = getResetFieldError(input);
    setResetFieldError(input, message);
    if (message && firstInvalidInput === null) firstInvalidInput = input;
  });
  return firstInvalidInput;
}

// อัปเดตการยืนยันเมื่อมีการแก้รหัสผ่านใหม่หรือรหัสยืนยัน
function handleResetInput(event) {
  if (resetSubmitAttempted) {
    validateResetFields();
    return;
  }
  const input = event.currentTarget;
  if (input.getAttribute('aria-invalid') === 'true') {
    setResetFieldError(input, getResetFieldError(input));
  }
  if (input === resetPassword && resetConfirmation.value.length > 0) {
    setResetFieldError(resetConfirmation, getResetFieldError(resetConfirmation));
  }
  if (input === resetConfirmation && input.value.length > 0) {
    setResetFieldError(resetConfirmation, getResetFieldError(resetConfirmation));
  }
}

// แสดงหรือซ่อนรหัสผ่านเฉพาะช่องที่ปุ่มนั้นควบคุม
function toggleResetPasswordVisibility(event) {
  const button = event.currentTarget;
  const input = document.getElementById(button.dataset.togglePassword);
  const visible = button.getAttribute('aria-pressed') !== 'true';
  input.type = visible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(visible));
  button.textContent = visible ? 'ซ่อน' : 'แสดง';
}

// ผ่าน validation แล้วแสดงผลเดโมและล้างค่าลับออกจากช่องทันที
function handleResetSubmit(event) {
  event.preventDefault();
  resetSubmitAttempted = true;
  const firstInvalidInput = validateResetFields();
  if (firstInvalidInput) {
    firstInvalidInput.focus();
    return;
  }

  resetForm.reset();
  resetInputs.forEach((input) => {
    input.value = '';
    input.type = 'password';
    input.removeAttribute('aria-invalid');
  });
  resetToggleButtons.forEach((button) => {
    button.setAttribute('aria-pressed', 'false');
    button.textContent = 'แสดง';
  });
  resetFormState.hidden = true;
  resetSuccess.hidden = false;
  document.querySelector('#reset-success-title').focus();
}

// เลือกหน้าเดโมจาก flag คงที่ โดยไม่ตรวจหรือเชื่อถือ token จริง
function initializeResetPage() {
  resetFormState.hidden = !hasDemoFlag;
  resetLinkState.hidden = hasDemoFlag;
  document.querySelector('#reset-link-invalid').hidden = hasDemoFlag;
}

resetInputs.forEach((input) => input.addEventListener('input', handleResetInput));
resetToggleButtons.forEach((button) => button.addEventListener('click', toggleResetPasswordVisibility));
resetForm.addEventListener('submit', handleResetSubmit);
initializeResetPage();
