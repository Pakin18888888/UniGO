// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   updatePasswordRequirement, setRegisterPasswordVisibility, setFieldError
// อ่านข้อมูลและเรียก API
//   getFieldErrorMessage
// ตรวจข้อมูลและสิทธิ์
//   validateRegisterFields
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   handleRegisterInput, handleRegisterSubmit

// ตรวจข้อมูลสมัครสมาชิกและแสดงข้อผิดพลาดรายช่อง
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
  // เก็บ จำนวนสมาชิกหรือความยาวของ passwordInput.value ไว้ใน length
  const length = passwordInput.value.length;
  // ตั้ง passwordRequirement.hidden เป็น false เพื่อแสดงส่วนนี้
  passwordRequirement.hidden = false;
  // เก็บ ค่าที่เลือกตามเงื่อนไข length เท่ากับ 0 ไว้ใน passwordRequirement.dataset.status
  passwordRequirement.dataset.status = length === 0 ? 'neutral'
    : length >= 8 && length <= 22 ? 'valid' : 'invalid';
}
passwordInput.addEventListener('focus', () => {
  // เรียก updatePasswordRequirement() เพื่อเริ่มต้นเป็นสีปกติ และเปลี่ยนสีตามความยาวเมื่อมีข้อความ
  updatePasswordRequirement();
  // ถ้า hasAttemptedSubmit เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (hasAttemptedSubmit) setFieldError(passwordInput, getFieldErrorMessage(passwordInput));
});

// ใช้ปุ่มตาของเว็บเอง จึงกดได้ซ้ำหลังออกจากช่องแล้วกลับเข้ามา
function setRegisterPasswordVisibility(input, visible) {
  // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / visible = ระบุว่าต้องแสดงหรือซ่อน

  // เปลี่ยนชนิดของ input เป็น ค่าที่เลือกตามเงื่อนไข visible เป็นจริงหรือมีค่า
  input.type = visible ? 'text' : 'password';
  // หาส่วนของหน้าเว็บที่ตรงกับ `[data-register-password="${input.id}"]` จาก document แล้วเก็บไว้ใน button
  const button = document.querySelector(`[data-register-password="${input.id}"]`);
  // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(visible)
  button.setAttribute('aria-pressed', String(visible));
  // กำหนดคุณสมบัติ “aria-label” ของ button เป็น visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'
  button.setAttribute('aria-label', visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
}
[passwordInput, confirmationInput].forEach(input => {
  // หาส่วนของหน้าเว็บที่ตรงกับ `[data-register-password="${input.id}"]` จาก document แล้วเก็บไว้ใน button
  const button = document.querySelector(`[data-register-password="${input.id}"]`);
  // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
  button.addEventListener('click', () => setRegisterPasswordVisibility(input, input.type === 'password'));
  // เรียก setRegisterPasswordVisibility() เพื่อใช้ปุ่มตาของเว็บเอง จึงกดได้ซ้ำหลังออกจากช่องแล้วกลับเข้ามา
  setRegisterPasswordVisibility(input, false);
});

// คืนข้อความผิดพลาดของช่องที่กำลังตรวจ
function getFieldErrorMessage(input) {
  // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ

  // ถ้า input เท่ากับ nicknameInput และ input.value.trim().length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === nicknameInput && input.value.trim().length === 0) {
    // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกชื่อเล่นที่ต้องการแสดง” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("กรุณากรอกชื่อเล่นที่ต้องการแสดง");
  }
  // ถ้า input เท่ากับ givenNameInput และ input.value.trim().length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === givenNameInput && input.value.trim().length === 0) {
    // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกชื่อ” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("กรุณากรอกชื่อ");
  }

  // ถ้า input เท่ากับ familyNameInput และ input.value.trim().length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === familyNameInput && input.value.trim().length === 0) {
    // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกนามสกุล” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("กรุณากรอกนามสกุล");
  }

  // ถ้า input เท่ากับ usernameInput และ input.value.trim().length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === usernameInput && input.value.trim().length === 0) {
    // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกชื่อผู้ใช้” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("กรุณากรอกชื่อผู้ใช้");
  }

  // ถ้า input เท่ากับ emailInput ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === emailInput) {
    // ถ้า input.value.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (input.value.length === 0) {
      // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกอีเมล” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return uiText("กรุณากรอกอีเมล");
    }
    // ถ้า input.validity.valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!input.validity.valid) {
      // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกอีเมลให้ถูกต้อง” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return uiText("กรุณากรอกอีเมลให้ถูกต้อง");
    }
  }

  // ถ้า input เท่ากับ passwordInput และ input.value.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === passwordInput && input.value.length === 0) {
    // ส่ง เรียก uiText() โดยส่ง “กรุณากรอกรหัสผ่าน” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("กรุณากรอกรหัสผ่าน");
  }
  // ถ้า input เท่ากับ passwordInput และ input.value.length น้อยกว่า 8 หรือ input.value.length มากกว่า 22 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === passwordInput && (input.value.length < 8 || input.value.length > 22)) {
    // ส่ง เรียก uiText() โดยส่ง “รหัสผ่านต้องมีความยาว 8–22 ตัวอักษร” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("รหัสผ่านต้องมีความยาว 8–22 ตัวอักษร");
  }

  // ถ้า input เท่ากับ confirmationInput ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === confirmationInput) {
    // ถ้า input.value.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (input.value.length === 0) {
      // ส่ง เรียก uiText() โดยส่ง “กรุณายืนยันรหัสผ่าน” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return uiText("กรุณายืนยันรหัสผ่าน");
    }
    // ถ้า input.value ไม่เท่ากับ passwordInput.value ให้ทำคำสั่งในเงื่อนไขนี้
    if (input.value !== passwordInput.value) {
      // ส่ง เรียก uiText() โดยส่ง “รหัสผ่านไม่ตรงกัน” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return uiText("รหัสผ่านไม่ตรงกัน");
    }
  }

  // ถ้า input เท่ากับ consentInput และ input.checked เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === consentInput && !input.checked) {
    // ส่ง เรียก uiText() โดยส่ง “กรุณายอมรับข้อกำหนดการใช้งานและรับทราบนโยบายความเป็นส่วนตัว” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText("กรุณายอมรับข้อกำหนดการใช้งานและรับทราบนโยบายความเป็นส่วนตัว");
  }

  // ส่ง “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return "";
}

// แสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
function setFieldError(input, message) {
  // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / message = ข้อความที่จะใช้แจ้งผล

  // หาส่วนของหน้าเว็บที่ตรงกับ `#${input.id}-error` จาก document แล้วเก็บไว้ใน errorMessage
  const errorMessage = document.querySelector(`#${input.id}-error`);
  // ข้อกำหนดใต้ช่องรหัสผ่านแสดงข้อความนี้อยู่แล้ว จึงไม่ต้องพิมพ์ซ้ำใน error
  const shownByRequirement = input === passwordInput && passwordRequirement.hidden === false
    && message === uiText("รหัสผ่านต้องมีความยาว 8–22 ตัวอักษร");
  // ใส่ ค่าที่เลือกตามเงื่อนไข shownByRequirement เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน errorMessage
  errorMessage.textContent = shownByRequirement ? '' : message;
  // ถ้า errorMessage.textContent มีค่าให้แสดง errorMessage ถ้าค่าว่างหรือ false ให้ซ่อน
  errorMessage.hidden = !errorMessage.textContent;

  // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (message) {
    // กำหนดคุณสมบัติ “aria-invalid” ของ input เป็น “true”
    input.setAttribute("aria-invalid", "true");
  } else {
    // เอาคุณสมบัติ “aria-invalid” ออกจาก input
    input.removeAttribute("aria-invalid");
  }
}

// ตรวจทุกช่องตามลำดับและคืนช่องแรกที่ไม่ผ่าน
function validateRegisterFields() {
  // เก็บ null ไว้ใน firstInvalidInput
  let firstInvalidInput = null;

  // ทำคำสั่งด้านในทีละรายการของ registerInputs
  registerInputs.forEach((input) => {
    // เรียก getFieldErrorMessage() เพื่อคืนข้อความผิดพลาดของช่องที่กำลังตรวจ แล้วเก็บผลไว้ใน message
    const message = getFieldErrorMessage(input);
    // เรียก setFieldError() เพื่อแสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
    setFieldError(input, message);
    // ถ้า message เป็นจริงหรือมีค่า และ firstInvalidInput เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (message && firstInvalidInput === null) {
      // เก็บค่าจาก input ไว้ใน firstInvalidInput
      firstInvalidInput = input;
    }
  });

  // ส่งค่าใน firstInvalidInput กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return firstInvalidInput;
}

// อัปเดต error ระหว่างแก้ข้อมูล โดยตรวจยืนยันรหัสผ่านซ้ำเมื่อรหัสผ่านเปลี่ยน
function handleRegisterInput(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // เก็บ ค่า event.currentTarget ไว้ใน input
  const input = event.currentTarget;
  // ถ้า input เท่ากับ passwordInput ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === passwordInput) updatePasswordRequirement();

  // ถ้า hasAttemptedSubmit เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (hasAttemptedSubmit) {
    // เรียก validateRegisterFields() เพื่อตรวจทุกช่องตามลำดับและคืนช่องแรกที่ไม่ผ่าน
    validateRegisterFields();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }

  // ถ้า input.getAttribute("aria-invalid") เท่ากับ “true” ให้ทำคำสั่งในเงื่อนไขนี้
  if (input.getAttribute("aria-invalid") === "true") {
    // เรียก setFieldError() เพื่อแสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
    setFieldError(input, getFieldErrorMessage(input));
  }

  // ถ้า input เท่ากับ passwordInput และ confirmationInput.value.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === passwordInput && confirmationInput.value.length > 0) {
    // เรียก setFieldError() เพื่อแสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
    setFieldError(confirmationInput, getFieldErrorMessage(confirmationInput));
  }

  // ถ้า input เท่ากับ confirmationInput และ input.value.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === confirmationInput && input.value.length > 0) {
    // เรียก setFieldError() เพื่อแสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
    setFieldError(input, getFieldErrorMessage(input));
  }
}

// ตรวจฟอร์มและบันทึกข้อมูลบัญชีก่อนเปิดขั้นตั้งค่าโปรไฟล์
async function handleRegisterSubmit(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
  event.preventDefault();
  // เก็บ true ไว้ใน hasAttemptedSubmit
  hasAttemptedSubmit = true;
  // ถ้า submitError เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (submitError) { submitError.textContent = ''; submitError.hidden = true; }

  // เรียก validateRegisterFields() เพื่อตรวจทุกช่องตามลำดับและคืนช่องแรกที่ไม่ผ่าน แล้วเก็บผลไว้ใน firstInvalidInput
  const firstInvalidInput = validateRegisterFields();
  // ถ้า firstInvalidInput เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (firstInvalidInput) {
    // ย้ายจุดกรอกหรือจุดกดไปที่ firstInvalidInput เพื่อให้ใช้งานต่อได้ทันที
    firstInvalidInput.focus();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }

  // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก registerForm แล้วเก็บไว้ใน button
  const button = registerForm.querySelector('[type="submit"]');
  // ถ้า button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (button.disabled) return;
  // เก็บ ข้อความที่แสดงใน button ไว้ใน restingLabel
  const restingLabel = button.textContent;
  // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  button.disabled = true;
  // ใส่ เรียก uiText() โดยส่ง “กำลังสมัครสมาชิก…” เป็นข้อความที่แสดงใน button
  button.textContent = uiText('กำลังสมัครสมาชิก…');
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // เรียก window.UniGoAccount.register() โดยส่ง { firstName: givenNameInput.value.trim(), lastName: familyNameInput.value.trim(), nickname: nic และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await window.UniGoAccount.register({
      firstName: givenNameInput.value.trim(), lastName: familyNameInput.value.trim(),
      nickname: nicknameInput.value.trim(),
      username: usernameInput.value.trim(), email: emailInput.value.trim(),
      password: passwordInput.value,
      confirmPassword: confirmationInput.value,
      acceptTerms: consentInput.checked,
    });
    // พาผู้ใช้ไปยังหน้าที่ระบุใน “/frontend/onboarding.html”
    window.location.assign('/frontend/onboarding.html');
  } catch (error) {
    // เก็บ error?.payload?.error?.fields ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน fields
    const fields = error?.payload?.error?.fields || [error?.payload?.error?.field];
    // เก็บ error?.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “บันทึกข้อมูลไม่ได้ กรุณาลองใหม่” ไว้ใน message
    const message = error?.message || uiText('บันทึกข้อมูลไม่ได้ กรุณาลองใหม่');
    // ถ้า fields.includes('username') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (fields.includes('username')) setFieldError(usernameInput,
      fields.includes('email') ? uiText('ชื่อผู้ใช้นี้มีการใช้งานแล้ว') : message);
    // ถ้า fields.includes('email') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (fields.includes('email')) setFieldError(emailInput,
      fields.includes('username') ? uiText('อีเมลนี้มีการใช้งานแล้ว') : message);
    // ถ้า fields.includes('username') เป็นค่าว่างหรือ false และ fields.includes('email') เป็นค่าว่างหรือ false และ submitError เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!fields.includes('username') && !fields.includes('email') && submitError) {
      // นำค่า message ไปแสดงเป็นข้อความใน submitError
      submitError.textContent = message;
      // ตั้ง submitError.hidden เป็น false เพื่อแสดงส่วนนี้
      submitError.hidden = false;
    }
  } finally {
    // ล้างค่าที่กรอกในช่อง passwordInput
    passwordInput.value = '';
    // ล้างค่าที่กรอกในช่อง confirmationInput
    confirmationInput.value = '';
    // ตั้ง passwordRequirement.hidden เป็น true เพื่อซ่อนส่วนนี้
    passwordRequirement.hidden = true;
    // เรียก setRegisterPasswordVisibility() เพื่อใช้ปุ่มตาของเว็บเอง จึงกดได้ซ้ำหลังออกจากช่องแล้วกลับเข้ามา
    setRegisterPasswordVisibility(passwordInput, false);
    // เรียก setRegisterPasswordVisibility() เพื่อใช้ปุ่มตาของเว็บเอง จึงกดได้ซ้ำหลังออกจากช่องแล้วกลับเข้ามา
    setRegisterPasswordVisibility(confirmationInput, false);
    // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    button.disabled = false;
    // นำค่า restingLabel ไปแสดงเป็นข้อความใน button
    button.textContent = restingLabel;
  }
}

registerForm.addEventListener("submit", handleRegisterSubmit);
registerInputs.forEach((input) => {
  // เมื่อเกิดเหตุการณ์ input.type === "checkbox" ? "change" : "input"ที่ input ให้เรียก handleRegisterInput() ต่อ
  input.addEventListener(input.type === "checkbox" ? "change" : "input", handleRegisterInput);
});
