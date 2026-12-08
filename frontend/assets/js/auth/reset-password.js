// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   setResetFieldError
// อ่านข้อมูลและเรียก API
//   getResetFieldError
// ตรวจข้อมูลและสิทธิ์
//   validateResetFields
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   handleResetInput, toggleResetPasswordVisibility, handleResetSubmit, initializeResetPage

// ตรวจรหัสผ่านใหม่และส่งคำขอตามลิงก์กู้บัญชี
var uiText = window.UniGoPreferences?.t || (text => text);
const resetLinkState = document.querySelector('#reset-link-state');
const resetFormState = document.querySelector('#reset-form-state');
const resetSuccess = document.querySelector('#reset-success');
const resetForm = document.querySelector('#reset-form');
const resetPassword = document.querySelector('#reset-new-password');
const resetConfirmation = document.querySelector('#reset-confirm-password');
const resetInputs = [resetPassword, resetConfirmation];
const resetToggleButtons = [...document.querySelectorAll('[data-toggle-password]')];
const resetToken = new URLSearchParams(window.location.search).get('token');
let resetSubmitAttempted = false;

// แสดง error ของช่องรหัสผ่านพร้อม aria-invalid
function setResetFieldError(input, message) {
  // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / message = ข้อความที่จะใช้แจ้งผล

  // หาส่วนของหน้าเว็บที่ตรงกับ `#${input.id}-error` จาก document แล้วเก็บไว้ใน error
  const error = document.querySelector(`#${input.id}-error`);
  // นำค่า message ไปแสดงเป็นข้อความใน error
  error.textContent = message;
  // กำหนดว่าจะแสดงหรือซ่อน error ตาม message.length === 0
  error.hidden = message.length === 0;
  // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

// คืนข้อความ error โดยเปรียบเทียบรหัสผ่านตรงตามตัวอักษรทุกตัว
function getResetFieldError(input) {
  // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ

  // ถ้า input.value.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input.value.length === 0) {
    // ส่ง ค่าที่เลือกตามเงื่อนไข input เท่ากับ resetPassword กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return input === resetPassword ? uiText('กรุณากรอกรหัสผ่านใหม่') : uiText('กรุณายืนยันรหัสผ่านใหม่');
  }
  // ถ้า input เท่ากับ resetConfirmation และ input.value ไม่เท่ากับ resetPassword.value ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === resetConfirmation && input.value !== resetPassword.value) {
    // ส่ง เรียก uiText() โดยส่ง “รหัสผ่านใหม่ไม่ตรงกัน” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText('รหัสผ่านใหม่ไม่ตรงกัน');
  }
  // ส่ง “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return '';
}

// ตรวจทั้งสองช่องและคืนช่องแรกที่ผิด
function validateResetFields() {
  // เก็บ null ไว้ใน firstInvalidInput
  let firstInvalidInput = null;
  // ทำคำสั่งด้านในทีละรายการของ resetInputs
  resetInputs.forEach((input) => {
    // เรียก getResetFieldError() เพื่อคืนข้อความ error โดยเปรียบเทียบรหัสผ่านตรงตามตัวอักษรทุกตัว แล้วเก็บผลไว้ใน message
    const message = getResetFieldError(input);
    // เรียก setResetFieldError() เพื่อแสดง error ของช่องรหัสผ่านพร้อม aria-invalid
    setResetFieldError(input, message);
    // ถ้า message เป็นจริงหรือมีค่า และ firstInvalidInput เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (message && firstInvalidInput === null) firstInvalidInput = input;
  });
  // ส่งค่าใน firstInvalidInput กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return firstInvalidInput;
}

// อัปเดตการยืนยันเมื่อมีการแก้รหัสผ่านใหม่หรือรหัสยืนยัน
function handleResetInput(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // ถ้า resetSubmitAttempted เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (resetSubmitAttempted) {
    // เรียก validateResetFields() เพื่อตรวจทั้งสองช่องและคืนช่องแรกที่ผิด
    validateResetFields();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // เก็บ ค่า event.currentTarget ไว้ใน input
  const input = event.currentTarget;
  // ถ้า input.getAttribute('aria-invalid') เท่ากับ “true” ให้ทำคำสั่งในเงื่อนไขนี้
  if (input.getAttribute('aria-invalid') === 'true') {
    // เรียก setResetFieldError() เพื่อแสดง error ของช่องรหัสผ่านพร้อม aria-invalid
    setResetFieldError(input, getResetFieldError(input));
  }
  // ถ้า input เท่ากับ resetPassword และ resetConfirmation.value.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === resetPassword && resetConfirmation.value.length > 0) {
    // เรียก setResetFieldError() เพื่อแสดง error ของช่องรหัสผ่านพร้อม aria-invalid
    setResetFieldError(resetConfirmation, getResetFieldError(resetConfirmation));
  }
  // ถ้า input เท่ากับ resetConfirmation และ input.value.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (input === resetConfirmation && input.value.length > 0) {
    // เรียก setResetFieldError() เพื่อแสดง error ของช่องรหัสผ่านพร้อม aria-invalid
    setResetFieldError(resetConfirmation, getResetFieldError(resetConfirmation));
  }
}

// แสดงหรือซ่อนรหัสผ่านเฉพาะช่องที่ปุ่มนั้นควบคุม
function toggleResetPasswordVisibility(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // เก็บ ค่า event.currentTarget ไว้ใน button
  const button = event.currentTarget;
  // หาส่วนของหน้าเว็บที่ตรงกับ button.dataset.togglePassword จาก document แล้วเก็บไว้ใน input
  const input = document.getElementById(button.dataset.togglePassword);
  // เก็บ button.getAttribute('aria-pressed') !== 'true' ไว้ใน visible
  const visible = button.getAttribute('aria-pressed') !== 'true';
  // เปลี่ยนชนิดของ input เป็น ค่าที่เลือกตามเงื่อนไข visible เป็นจริงหรือมีค่า
  input.type = visible ? 'text' : 'password';
  // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(visible)
  button.setAttribute('aria-pressed', String(visible));
  // ใส่ ค่าที่เลือกตามเงื่อนไข visible เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน button
  button.textContent = visible ? uiText('ซ่อน') : uiText('แสดง');
}

// ส่งรหัสผ่านใหม่และล้างค่าลับเมื่อ Backend ยืนยันแล้ว
async function handleResetSubmit(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
  event.preventDefault();
  // เก็บ true ไว้ใน resetSubmitAttempted
  resetSubmitAttempted = true;
  // เรียก validateResetFields() เพื่อตรวจทั้งสองช่องและคืนช่องแรกที่ผิด แล้วเก็บผลไว้ใน firstInvalidInput
  const firstInvalidInput = validateResetFields();
  // ถ้า firstInvalidInput เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (firstInvalidInput) {
    // ย้ายจุดกรอกหรือจุดกดไปที่ firstInvalidInput เพื่อให้ใช้งานต่อได้ทันที
    firstInvalidInput.focus();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }

  // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก resetForm แล้วเก็บไว้ใน button
  const button = resetForm.querySelector('[type="submit"]');
  // ถ้า button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (button.disabled) return;
  // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  button.disabled = true;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#reset-form-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#reset-form-status');
  // ล้างข้อความที่แสดงใน status
  status.textContent = '';
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // ส่งคำขอไป “resetPassword” แล้วรอผลตอบกลับ ก่อนทำคำสั่งถัดไป
    await window.UniGoAccount.request('resetPassword', {
      token: resetToken,
      newPassword: resetPassword.value,
      confirmPassword: resetConfirmation.value,
    });
  } catch (error) {
    // ใส่ ค่า error.message เป็นข้อความที่แสดงใน status
    status.textContent = error.message;
    // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    button.disabled = false;
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
  button.disabled = false;
  // เรียก resetForm.reset()
  resetForm.reset();
  // ทำคำสั่งด้านในทีละรายการของ resetInputs
  resetInputs.forEach((input) => {
    // ล้างค่าที่กรอกในช่อง input
    input.value = '';
    // เปลี่ยนชนิดของ input เป็น “password”
    input.type = 'password';
    // เอาคุณสมบัติ “aria-invalid” ออกจาก input
    input.removeAttribute('aria-invalid');
  });
  // ทำคำสั่งด้านในทีละรายการของ resetToggleButtons
  resetToggleButtons.forEach((button) => {
    // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น “false”
    button.setAttribute('aria-pressed', 'false');
    // ใส่ เรียก uiText() โดยส่ง “แสดง” เป็นข้อความที่แสดงใน button
    button.textContent = uiText('แสดง');
  });
  // ตั้ง resetFormState.hidden เป็น true เพื่อซ่อนส่วนนี้
  resetFormState.hidden = true;
  // ตั้ง resetSuccess.hidden เป็น false เพื่อแสดงส่วนนี้
  resetSuccess.hidden = false;
  // ย้ายจุดกรอกหรือจุดกดไปที่ document.querySelector('#reset-success-title') เพื่อให้ใช้งานต่อได้ทันที
  document.querySelector('#reset-success-title').focus();
}

// แสดงฟอร์มเฉพาะเมื่อมี token; Backend ตรวจความถูกต้องและอายุเมื่อ submit
function initializeResetPage() {
  // ตั้ง resetFormState.hidden เป็น true เพื่อซ่อนส่วนนี้
  resetFormState.hidden = true;
  // ตั้ง resetLinkState.hidden เป็น false เพื่อแสดงส่วนนี้
  resetLinkState.hidden = false;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#reset-link-invalid” จาก document แล้วเก็บไว้ใน invalid
  const invalid = document.querySelector('#reset-link-invalid');
  // ถ้า typeof resetToken เท่ากับ “string” และ /^[a-f0-9]{64}$/i.test(resetToken) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (typeof resetToken === 'string' && /^[a-f0-9]{64}$/i.test(resetToken)) {
    // ตั้ง resetLinkState.hidden เป็น true เพื่อซ่อนส่วนนี้
    resetLinkState.hidden = true;
    // ตั้ง resetFormState.hidden เป็น false เพื่อแสดงส่วนนี้
    resetFormState.hidden = false;
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ใส่ เรียก uiText() โดยส่ง “ลิงก์ตั้งรหัสผ่านไม่ถูกต้องหรือไม่มี token” เป็นข้อความที่แสดงใน invalid
  invalid.textContent = uiText('ลิงก์ตั้งรหัสผ่านไม่ถูกต้องหรือไม่มี token');
  // ตั้ง invalid.hidden เป็น false เพื่อแสดงส่วนนี้
  invalid.hidden = false;
}

resetInputs.forEach((input) => input.addEventListener('input', handleResetInput));
resetToggleButtons.forEach((button) => button.addEventListener('click', toggleResetPasswordVisibility));
resetForm.addEventListener('submit', handleResetSubmit);
initializeResetPage();
