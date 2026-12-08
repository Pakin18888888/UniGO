// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   setForgotEmailError
// แสดงผลและสร้างส่วนหน้าจอ
//   updateResendCountdown, showForgotResult
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   startResendCooldown, handleForgotSubmit, handleResendClick, handleUseAnotherEmail
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   pauseResendCountdown, clearResendCooldown, resumeResendCountdown

// ขอลิงก์ตั้งรหัสผ่านใหม่และจำกัดการกดส่งซ้ำ
var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
const forgotForm = document.querySelector('#forgot-form');
const forgotEmail = document.querySelector('#forgot-email');
const forgotEmailError = document.querySelector('#forgot-email-error');
const forgotResult = document.querySelector('#forgot-result');
const forgotResultTitle = document.querySelector('#forgot-result-title');
const forgotResendButton = document.querySelector('#forgot-resend');
const forgotCountdown = document.querySelector('#forgot-countdown');
const forgotResultStatus = document.querySelector('#forgot-result-status');
let resendTimerId = null;
let resendDeadline = 0;

// แสดงหรือล้างข้อความผิดพลาดของอีเมล
function setForgotEmailError(message) {
  // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

  // นำค่า message ไปแสดงเป็นข้อความใน forgotEmailError
  forgotEmailError.textContent = message;
  // กำหนดว่าจะแสดงหรือซ่อน forgotEmailError ตาม message.length === 0
  forgotEmailError.hidden = message.length === 0;
  // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (message) forgotEmail.setAttribute('aria-invalid', 'true');
  else forgotEmail.removeAttribute('aria-invalid');
}

// คำนวณเวลาคูลดาวน์จากเวลาสิ้นสุด แทนการนับจำนวนรอบของตัวจับเวลา
function updateResendCountdown() {
  // เรียก Math.max() โดยส่ง 0, Math.ceil((resendDeadline - Date.now()) / 1000) แล้วเก็บผลไว้ใน secondsRemaining
  const secondsRemaining = Math.max(0, Math.ceil((resendDeadline - Date.now()) / 1000));
  // ถ้า secondsRemaining เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (secondsRemaining === 0) {
    // ถ้า resendTimerId ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (resendTimerId !== null) window.clearInterval(resendTimerId);
    // เก็บ null ไว้ใน resendTimerId
    resendTimerId = null;
    // เก็บ 0 ไว้ใน resendDeadline
    resendDeadline = 0;
    // ตั้ง forgotResendButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    forgotResendButton.disabled = false;
    // ใส่ เรียก uiText() โดยส่ง “ส่งได้อีกครั้ง” เป็นข้อความที่แสดงใน forgotCountdown
    forgotCountdown.textContent = uiText('ส่งได้อีกครั้ง');
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ตั้ง forgotResendButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  forgotResendButton.disabled = true;
  // ใส่ uiFormat`ส่งได้อีกครั้งใน ${secondsRemaining} วินาที` เป็นข้อความที่แสดงใน forgotCountdown
  forgotCountdown.textContent = uiFormat`ส่งได้อีกครั้งใน ${secondsRemaining} วินาที`;
}

// เริ่มคูลดาวน์เดโม 60 วินาทีโดยไม่สร้าง timer ซ้อน
function startResendCooldown() {
  // เรียก clearResendCooldown() เพื่อล้างคูลดาวน์เมื่อกลับไปแก้ฟอร์มอีเมล
  clearResendCooldown();
  // เก็บ Date.now() + 60_000 ไว้ใน resendDeadline
  resendDeadline = Date.now() + 60_000;
  // เรียก updateResendCountdown() เพื่อคำนวณเวลาคูลดาวน์จากเวลาสิ้นสุด แทนการนับจำนวนรอบของตัวจับเวลา
  updateResendCountdown();
  // เรียก window.setInterval() โดยส่ง updateResendCountdown, 1000 แล้วเก็บผลไว้ใน resendTimerId
  resendTimerId = window.setInterval(updateResendCountdown, 1000);
}

// หยุด timer แต่คงเวลาสิ้นสุดไว้เมื่อเบราว์เซอร์เก็บหน้าไว้สำหรับปุ่ม Back
function pauseResendCountdown() {
  // ถ้า resendTimerId ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
  if (resendTimerId !== null) window.clearInterval(resendTimerId);
  // เก็บ null ไว้ใน resendTimerId
  resendTimerId = null;
}

// ล้างคูลดาวน์เมื่อกลับไปแก้ฟอร์มอีเมล
function clearResendCooldown() {
  // เรียก pauseResendCountdown() เพื่อหยุด timer แต่คงเวลาสิ้นสุดไว้เมื่อเบราว์เซอร์เก็บหน้าไว้สำหรับปุ่ม Back
  pauseResendCountdown();
  // เก็บ 0 ไว้ใน resendDeadline
  resendDeadline = 0;
  // ตั้ง forgotResendButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
  forgotResendButton.disabled = false;
  // ล้างข้อความที่แสดงใน forgotCountdown
  forgotCountdown.textContent = '';
}

// เริ่มนับต่อจากเวลาจริงเมื่อกลับมาหน้าเดิม โดยไม่สร้าง timer ซ้อน
function resumeResendCountdown() {
  // ถ้า forgotResult.hidden เป็นจริงหรือมีค่า หรือ resendDeadline เท่ากับ 0 ให้จบฟังก์ชันตรงนี้
  if (forgotResult.hidden || resendDeadline === 0) return;
  // เรียก pauseResendCountdown() เพื่อหยุด timer แต่คงเวลาสิ้นสุดไว้เมื่อเบราว์เซอร์เก็บหน้าไว้สำหรับปุ่ม Back
  pauseResendCountdown();
  // เรียก updateResendCountdown() เพื่อคำนวณเวลาคูลดาวน์จากเวลาสิ้นสุด แทนการนับจำนวนรอบของตัวจับเวลา
  updateResendCountdown();
  // ถ้า resendDeadline มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (resendDeadline > 0) {
    // เรียก window.setInterval() โดยส่ง updateResendCountdown, 1000 แล้วเก็บผลไว้ใน resendTimerId
    resendTimerId = window.setInterval(updateResendCountdown, 1000);
  }
}

// เปิดสถานะกลางที่ไม่เปิดเผยว่าอีเมลมีบัญชีหรือไม่
function showForgotResult() {
  // ตั้ง forgotForm.hidden เป็น true เพื่อซ่อนส่วนนี้
  forgotForm.hidden = true;
  // ตั้ง forgotResult.hidden เป็น false เพื่อแสดงส่วนนี้
  forgotResult.hidden = false;
  // ใส่ เรียก uiText() โดยส่ง “หากมีบัญชีที่ใช้อีเมลนี้ ระบบจะส่งขั้นตอนตั้งรหัสผ่านให้” เป็นข้อความที่แสดงใน forgotResultStatus
  forgotResultStatus.textContent = uiText('หากมีบัญชีที่ใช้อีเมลนี้ ระบบจะส่งขั้นตอนตั้งรหัสผ่านให้');
  // ย้ายจุดกรอกหรือจุดกดไปที่ forgotResultTitle เพื่อให้ใช้งานต่อได้ทันที
  forgotResultTitle.focus();
  // เรียก startResendCooldown() เพื่อเริ่มคูลดาวน์เดโม 60 วินาทีโดยไม่สร้าง timer ซ้อน
  startResendCooldown();
}

// ตรวจอีเมลและรอ Backend รับคำขอก่อนแสดงผล
async function handleForgotSubmit(event) {
  // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

  // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
  event.preventDefault();
  // ถ้า forgotEmail.value.trim().length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (forgotEmail.value.trim().length === 0) {
    // เรียก setForgotEmailError() เพื่อแสดงหรือล้างข้อความผิดพลาดของอีเมล
    setForgotEmailError(uiText('กรุณากรอกอีเมล'));
    // ย้ายจุดกรอกหรือจุดกดไปที่ forgotEmail เพื่อให้ใช้งานต่อได้ทันที
    forgotEmail.focus();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ถ้า forgotEmail.validity.valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!forgotEmail.validity.valid) {
    // เรียก setForgotEmailError() เพื่อแสดงหรือล้างข้อความผิดพลาดของอีเมล
    setForgotEmailError(uiText('กรุณากรอกอีเมลให้ถูกต้อง'));
    // ย้ายจุดกรอกหรือจุดกดไปที่ forgotEmail เพื่อให้ใช้งานต่อได้ทันที
    forgotEmail.focus();
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // เรียก setForgotEmailError() เพื่อแสดงหรือล้างข้อความผิดพลาดของอีเมล
  setForgotEmailError('');
  // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก forgotForm แล้วเก็บไว้ใน button
  const button = forgotForm.querySelector('[type="submit"]');
  // ถ้า button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (button.disabled) return;
  // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  button.disabled = true;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // ส่งคำขอไป “requestPasswordReset” แล้วรอผลตอบกลับ ก่อนทำคำสั่งถัดไป
    await window.UniGoAccount.request('requestPasswordReset', { email: forgotEmail.value.trim() });
    // เรียก showForgotResult() เพื่อเปิดสถานะกลางที่ไม่เปิดเผยว่าอีเมลมีบัญชีหรือไม่
    showForgotResult();
  } catch (error) {
    // เรียก setForgotEmailError() เพื่อแสดงหรือล้างข้อความผิดพลาดของอีเมล
    setForgotEmailError(error.message || uiText('ส่งคำขอไม่สำเร็จ กรุณาลองใหม่'));
  } finally {
    // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    button.disabled = false;
  }
}

// ส่งคำขอซ้ำและเริ่มคูลดาวน์เมื่อ Backend รับคำขอแล้ว
async function handleResendClick() {
  // ถ้า forgotResendButton.disabled เป็นจริงหรือมีค่า หรือ resendTimerId ไม่เท่ากับ null ให้จบฟังก์ชันตรงนี้
  if (forgotResendButton.disabled || resendTimerId !== null) return;
  // ตั้ง forgotResendButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  forgotResendButton.disabled = true;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // ส่งคำขอไป “requestPasswordReset” แล้วรอผลตอบกลับ ก่อนทำคำสั่งถัดไป
    await window.UniGoAccount.request('requestPasswordReset', { email: forgotEmail.value.trim() });
    // ใส่ เรียก uiText() โดยส่ง “ส่งคำขออีกครั้งแล้ว” เป็นข้อความที่แสดงใน forgotResultStatus
    forgotResultStatus.textContent = uiText('ส่งคำขออีกครั้งแล้ว');
    // เรียก startResendCooldown() เพื่อเริ่มคูลดาวน์เดโม 60 วินาทีโดยไม่สร้าง timer ซ้อน
    startResendCooldown();
  } catch (error) {
    // ใส่ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “ส่งคำขอไม่สำเร็จ” เป็นข้อความที่แสดงใน forgotResultStatus
    forgotResultStatus.textContent = error.message || uiText('ส่งคำขอไม่สำเร็จ');
    // ตั้ง forgotResendButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    forgotResendButton.disabled = false;
  }
}

// กลับไปแก้ฟอร์มและหยุดคูลดาวน์ที่ไม่จำเป็นแล้ว
function handleUseAnotherEmail() {
  // เรียก clearResendCooldown() เพื่อล้างคูลดาวน์เมื่อกลับไปแก้ฟอร์มอีเมล
  clearResendCooldown();
  // เรียก setForgotEmailError() เพื่อแสดงหรือล้างข้อความผิดพลาดของอีเมล
  setForgotEmailError('');
  // ล้างข้อความที่แสดงใน forgotResultStatus
  forgotResultStatus.textContent = '';
  // ตั้ง forgotResult.hidden เป็น true เพื่อซ่อนส่วนนี้
  forgotResult.hidden = true;
  // ตั้ง forgotForm.hidden เป็น false เพื่อแสดงส่วนนี้
  forgotForm.hidden = false;
  // ย้ายจุดกรอกหรือจุดกดไปที่ forgotEmail เพื่อให้ใช้งานต่อได้ทันที
  forgotEmail.focus();
}

forgotForm.addEventListener('submit', handleForgotSubmit);
forgotResendButton.addEventListener('click', handleResendClick);
document.querySelector('#forgot-other-email').addEventListener('click', handleUseAnotherEmail);
forgotEmail.addEventListener('input', () => {
  // ถ้า forgotEmail.getAttribute('aria-invalid') เท่ากับ “true” ให้ทำคำสั่งในเงื่อนไขนี้
  if (forgotEmail.getAttribute('aria-invalid') === 'true') setForgotEmailError('');
});
window.addEventListener('pagehide', pauseResendCountdown);
window.addEventListener('pageshow', resumeResendCountdown);
