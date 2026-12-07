var uiText = window.UniGoPreferences?.t || (text => text);
const registerForm = document.querySelector("#register-form");
const givenNameInput = document.querySelector("#register-given-name");
const familyNameInput = document.querySelector("#register-family-name");
const nicknameInput = document.querySelector("#register-nickname");
const usernameInput = document.querySelector("#register-username");
const emailInput = document.querySelector("#register-email");
const passwordInput = document.querySelector("#register-password");
const passwordRequirement = document.querySelector("#register-password-requirement");
const confirmationInput = document.querySelector("#register-confirm-password");
const consentInput = document.querySelector("#register-consent");
const submitError = document.querySelector("#register-submit-error");
const registerInputs = [
  givenNameInput,
  familyNameInput,
  usernameInput,
  nicknameInput,
  emailInput,
  passwordInput,
  confirmationInput,
  consentInput,
];
let hasAttemptedSubmit = false;

// เริ่มต้นเป็นสีปกติ และเปลี่ยนสีตามความยาวเมื่อมีข้อความ
function updatePasswordRequirement() {
  const length = passwordInput.value.length;
  passwordRequirement.hidden = false;
  passwordRequirement.dataset.status = length === 0 ? 'neutral'
    : length >= 8 && length <= 22 ? 'valid' : 'invalid';
}
passwordInput.addEventListener('focus', () => {
  updatePasswordRequirement();
  if (hasAttemptedSubmit) setFieldError(passwordInput, getFieldErrorMessage(passwordInput));
});

// ใช้ปุ่มตาของเว็บเอง จึงกดได้ซ้ำหลังออกจากช่องแล้วกลับเข้ามา
function setRegisterPasswordVisibility(input, visible) {
  input.type = visible ? 'text' : 'password';
  const button = document.querySelector(`[data-register-password="${input.id}"]`);
  button.setAttribute('aria-pressed', String(visible));
  button.setAttribute('aria-label', visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
}
[passwordInput, confirmationInput].forEach(input => {
  const button = document.querySelector(`[data-register-password="${input.id}"]`);
  button.addEventListener('click', () => setRegisterPasswordVisibility(input, input.type === 'password'));
  setRegisterPasswordVisibility(input, false);
});

// คืนข้อความผิดพลาดของช่องที่กำลังตรวจ
function getFieldErrorMessage(input) {
  if (input === nicknameInput && input.value.trim().length === 0) {
    return uiText("กรุณากรอกชื่อเล่นที่ต้องการแสดง");
  }
  if (input === givenNameInput && input.value.trim().length === 0) {
    return uiText("กรุณากรอกชื่อ");
  }

  if (input === familyNameInput && input.value.trim().length === 0) {
    return uiText("กรุณากรอกนามสกุล");
  }

  if (input === usernameInput && input.value.trim().length === 0) {
    return uiText("กรุณากรอกชื่อผู้ใช้");
  }

  if (input === emailInput) {
    if (input.value.length === 0) {
      return uiText("กรุณากรอกอีเมล");
    }
    if (!input.validity.valid) {
      return uiText("กรุณากรอกอีเมลให้ถูกต้อง");
    }
  }

  if (input === passwordInput && input.value.length === 0) {
    return uiText("กรุณากรอกรหัสผ่าน");
  }
  if (input === passwordInput && (input.value.length < 8 || input.value.length > 22)) {
    return uiText("รหัสผ่านต้องมีความยาว 8–22 ตัวอักษร");
  }

  if (input === confirmationInput) {
    if (input.value.length === 0) {
      return uiText("กรุณายืนยันรหัสผ่าน");
    }
    if (input.value !== passwordInput.value) {
      return uiText("รหัสผ่านไม่ตรงกัน");
    }
  }

  if (input === consentInput && !input.checked) {
    return uiText("กรุณายอมรับข้อกำหนดการใช้งานและรับทราบนโยบายความเป็นส่วนตัว");
  }

  return "";
}

// แสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
function setFieldError(input, message) {
  const errorMessage = document.querySelector(`#${input.id}-error`);
  // ข้อกำหนดใต้ช่องรหัสผ่านแสดงข้อความนี้อยู่แล้ว จึงไม่ต้องพิมพ์ซ้ำใน error
  const shownByRequirement = input === passwordInput && passwordRequirement.hidden === false
    && message === uiText("รหัสผ่านต้องมีความยาว 8–22 ตัวอักษร");
  errorMessage.textContent = shownByRequirement ? '' : message;
  errorMessage.hidden = !errorMessage.textContent;

  if (message) {
    input.setAttribute("aria-invalid", "true");
  } else {
    input.removeAttribute("aria-invalid");
  }
}

// ตรวจทุกช่องตามลำดับและคืนช่องแรกที่ไม่ผ่าน
function validateRegisterFields() {
  let firstInvalidInput = null;

  registerInputs.forEach((input) => {
    const message = getFieldErrorMessage(input);
    setFieldError(input, message);
    if (message && firstInvalidInput === null) {
      firstInvalidInput = input;
    }
  });

  return firstInvalidInput;
}

// อัปเดต error ระหว่างแก้ข้อมูล โดยตรวจยืนยันรหัสผ่านซ้ำเมื่อรหัสผ่านเปลี่ยน
function handleRegisterInput(event) {
  const input = event.currentTarget;
  if (input === passwordInput) updatePasswordRequirement();

  if (hasAttemptedSubmit) {
    validateRegisterFields();
    return;
  }

  if (input.getAttribute("aria-invalid") === "true") {
    setFieldError(input, getFieldErrorMessage(input));
  }

  if (input === passwordInput && confirmationInput.value.length > 0) {
    setFieldError(confirmationInput, getFieldErrorMessage(confirmationInput));
  }

  if (input === confirmationInput && input.value.length > 0) {
    setFieldError(input, getFieldErrorMessage(input));
  }
}

// ตรวจฟอร์มและบันทึกข้อมูลบัญชีก่อนเปิดขั้นตั้งค่าโปรไฟล์
async function handleRegisterSubmit(event) {
  event.preventDefault();
  hasAttemptedSubmit = true;
  if (submitError) { submitError.textContent = ''; submitError.hidden = true; }

  const firstInvalidInput = validateRegisterFields();
  if (firstInvalidInput) {
    firstInvalidInput.focus();
    return;
  }

  const button = registerForm.querySelector('[type="submit"]');
  if (button.disabled) return;
  const restingLabel = button.textContent;
  button.disabled = true;
  button.textContent = uiText('กำลังสมัครสมาชิก…');
  try {
    await window.UniGoAccount.register({
      firstName: givenNameInput.value.trim(), lastName: familyNameInput.value.trim(),
      nickname: nicknameInput.value.trim(),
      username: usernameInput.value.trim(), email: emailInput.value.trim(),
      password: passwordInput.value,
      confirmPassword: confirmationInput.value,
      acceptTerms: consentInput.checked,
    });
    window.location.assign('/frontend/onboarding.html');
  } catch (error) {
    const fields = error?.payload?.error?.fields || [error?.payload?.error?.field];
    const message = error?.message || uiText('บันทึกข้อมูลไม่ได้ กรุณาลองใหม่');
    if (fields.includes('username')) setFieldError(usernameInput,
      fields.includes('email') ? uiText('ชื่อผู้ใช้นี้มีการใช้งานแล้ว') : message);
    if (fields.includes('email')) setFieldError(emailInput,
      fields.includes('username') ? uiText('อีเมลนี้มีการใช้งานแล้ว') : message);
    if (!fields.includes('username') && !fields.includes('email') && submitError) {
      submitError.textContent = message;
      submitError.hidden = false;
    }
  } finally {
    passwordInput.value = '';
    confirmationInput.value = '';
    passwordRequirement.hidden = true;
    setRegisterPasswordVisibility(passwordInput, false);
    setRegisterPasswordVisibility(confirmationInput, false);
    button.disabled = false;
    button.textContent = restingLabel;
  }
}

registerForm.addEventListener("submit", handleRegisterSubmit);
registerInputs.forEach((input) => {
  input.addEventListener(input.type === "checkbox" ? "change" : "input", handleRegisterInput);
});
