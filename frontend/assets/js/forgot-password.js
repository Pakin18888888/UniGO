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
  forgotEmailError.textContent = message;
  forgotEmailError.hidden = message.length === 0;
  if (message) forgotEmail.setAttribute('aria-invalid', 'true');
  else forgotEmail.removeAttribute('aria-invalid');
}

// คำนวณเวลาคูลดาวน์จากเวลาสิ้นสุด แทนการนับจำนวนรอบของตัวจับเวลา
function updateResendCountdown() {
  const secondsRemaining = Math.max(0, Math.ceil((resendDeadline - Date.now()) / 1000));
  if (secondsRemaining === 0) {
    if (resendTimerId !== null) window.clearInterval(resendTimerId);
    resendTimerId = null;
    resendDeadline = 0;
    forgotResendButton.disabled = false;
    forgotCountdown.textContent = uiText('ส่งได้อีกครั้ง');
    return;
  }
  forgotResendButton.disabled = true;
  forgotCountdown.textContent = uiFormat`ส่งได้อีกครั้งใน ${secondsRemaining} วินาที`;
}

// เริ่มคูลดาวน์เดโม 60 วินาทีโดยไม่สร้าง timer ซ้อน
function startResendCooldown() {
  clearResendCooldown();
  resendDeadline = Date.now() + 60_000;
  updateResendCountdown();
  resendTimerId = window.setInterval(updateResendCountdown, 1000);
}

// หยุด timer แต่คงเวลาสิ้นสุดไว้เมื่อเบราว์เซอร์เก็บหน้าไว้สำหรับปุ่ม Back
function pauseResendCountdown() {
  if (resendTimerId !== null) window.clearInterval(resendTimerId);
  resendTimerId = null;
}

// ล้างคูลดาวน์เมื่อกลับไปแก้ฟอร์มอีเมล
function clearResendCooldown() {
  pauseResendCountdown();
  resendDeadline = 0;
  forgotResendButton.disabled = false;
  forgotCountdown.textContent = '';
}

// เริ่มนับต่อจากเวลาจริงเมื่อกลับมาหน้าเดิม โดยไม่สร้าง timer ซ้อน
function resumeResendCountdown() {
  if (forgotResult.hidden || resendDeadline === 0) return;
  pauseResendCountdown();
  updateResendCountdown();
  if (resendDeadline > 0) {
    resendTimerId = window.setInterval(updateResendCountdown, 1000);
  }
}

// เปิดสถานะกลางที่ไม่เปิดเผยว่าอีเมลมีบัญชีหรือไม่
function showForgotResult() {
  forgotForm.hidden = true;
  forgotResult.hidden = false;
  forgotResultStatus.textContent = uiText('หากมีบัญชีที่ใช้อีเมลนี้ ระบบจะส่งขั้นตอนตั้งรหัสผ่านให้');
  forgotResultTitle.focus();
  startResendCooldown();
}

// ตรวจอีเมลและรอ Backend รับคำขอก่อนแสดงผล
async function handleForgotSubmit(event) {
  event.preventDefault();
  if (forgotEmail.value.trim().length === 0) {
    setForgotEmailError(uiText('กรุณากรอกอีเมล'));
    forgotEmail.focus();
    return;
  }
  if (!forgotEmail.validity.valid) {
    setForgotEmailError(uiText('กรุณากรอกอีเมลให้ถูกต้อง'));
    forgotEmail.focus();
    return;
  }
  setForgotEmailError('');
  const button = forgotForm.querySelector('[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    await window.UniGoAccount.request('requestPasswordReset', { email: forgotEmail.value.trim() });
    showForgotResult();
  } catch (error) {
    setForgotEmailError(error.message || uiText('ส่งคำขอไม่สำเร็จ กรุณาลองใหม่'));
  } finally {
    button.disabled = false;
  }
}

// ส่งคำขอซ้ำและเริ่มคูลดาวน์เมื่อ Backend รับคำขอแล้ว
async function handleResendClick() {
  if (forgotResendButton.disabled || resendTimerId !== null) return;
  forgotResendButton.disabled = true;
  try {
    await window.UniGoAccount.request('requestPasswordReset', { email: forgotEmail.value.trim() });
    forgotResultStatus.textContent = uiText('ส่งคำขออีกครั้งแล้ว');
    startResendCooldown();
  } catch (error) {
    forgotResultStatus.textContent = error.message || uiText('ส่งคำขอไม่สำเร็จ');
    forgotResendButton.disabled = false;
  }
}

// กลับไปแก้ฟอร์มและหยุดคูลดาวน์ที่ไม่จำเป็นแล้ว
function handleUseAnotherEmail() {
  clearResendCooldown();
  setForgotEmailError('');
  forgotResultStatus.textContent = '';
  forgotResult.hidden = true;
  forgotForm.hidden = false;
  forgotEmail.focus();
}

forgotForm.addEventListener('submit', handleForgotSubmit);
forgotResendButton.addEventListener('click', handleResendClick);
document.querySelector('#forgot-other-email').addEventListener('click', handleUseAnotherEmail);
forgotEmail.addEventListener('input', () => {
  if (forgotEmail.getAttribute('aria-invalid') === 'true') setForgotEmailError('');
});
window.addEventListener('pagehide', pauseResendCountdown);
window.addEventListener('pageshow', resumeResendCountdown);
