const loginForm = document.querySelector("#login-form");
const identifierInput = document.querySelector("#login-identifier");
const passwordInput = document.querySelector("#login-password");
const loginStatus = document.querySelector("#login-status");

// แสดงหรือล้างข้อความผิดพลาดของช่องกรอก
function setFieldError(input, message) {
  const errorMessage = document.querySelector(`#${input.id}-error`);
  errorMessage.textContent = message;
  errorMessage.hidden = message.length === 0;

  if (message) {
    input.setAttribute("aria-invalid", "true");
  } else {
    input.removeAttribute("aria-invalid");
  }
}

// ตรวจช่องที่ต้องกรอกโดยไม่เปลี่ยนค่าที่ผู้ใช้พิมพ์
function validateLoginFields() {
  const identifierIsEmpty = identifierInput.value.trim().length === 0;
  const passwordIsEmpty = passwordInput.value.length === 0;

  setFieldError(
    identifierInput,
    identifierIsEmpty ? "กรุณากรอกชื่อผู้ใช้หรืออีเมล" : ""
  );
  setFieldError(passwordInput, passwordIsEmpty ? "กรุณากรอกรหัสผ่าน" : "");

  return identifierIsEmpty ? identifierInput : passwordIsEmpty ? passwordInput : null;
}

// เดโมฝั่งหน้าเว็บ: ตรวจช่องกรอกแล้วเปลี่ยนหน้า โดยไม่มี Backend ตรวจบัญชีหรือสร้าง session
function handleLoginSubmit(event) {
  event.preventDefault();
  const firstInvalidField = validateLoginFields();

  if (firstInvalidField) {
    firstInvalidField.focus();
    return;
  }

  window.location.assign("Social%20Community.html");
}

// แจ้งสถานะฟังก์ชันลืมรหัสผ่านที่ยังไม่พร้อมใช้งาน
function showForgotPasswordStatus() {
  loginStatus.textContent = "ฟังก์ชันลืมรหัสผ่านยังไม่พร้อมใช้งาน";
}

// ล้างข้อความผิดพลาดเมื่อแก้ช่องนั้นจนถูกต้อง
function clearResolvedFieldError(input) {
  const isValid = input === identifierInput
    ? input.value.trim().length > 0
    : input.value.length > 0;

  if (isValid) {
    setFieldError(input, "");
  }
}

loginForm.addEventListener("submit", handleLoginSubmit);
document.querySelector("#login-forgot").addEventListener("click", showForgotPasswordStatus);
identifierInput.addEventListener("input", () => clearResolvedFieldError(identifierInput));
passwordInput.addEventListener("input", () => clearResolvedFieldError(passwordInput));
