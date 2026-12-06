const loginForm = document.querySelector("#login-form");
const identifierInput = document.querySelector("#login-identifier");
const passwordInput = document.querySelector("#login-password");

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

// ตรวจฟอร์มแล้วใช้บริการบัญชีกลางก่อนเปลี่ยนหน้า
async function handleLoginSubmit(event) {
  event.preventDefault();
  const firstInvalidField = validateLoginFields();

  if (firstInvalidField) {
    firstInvalidField.focus();
    return;
  }

  const button = loginForm.querySelector('[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const state = await window.UniGoAccount.login(identifierInput.value, passwordInput.value);
    const route = state.onboardingComplete ? window.UniGoRoutes.home : window.UniGoRoutes.onboarding;
    window.location.assign(route.replace(/ /g, "%20"));
  } catch (error) {
    setFieldError(identifierInput, error.message || 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่');
  } finally {
    passwordInput.value = '';
    button.disabled = false;
  }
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
identifierInput.addEventListener("input", () => clearResolvedFieldError(identifierInput));
passwordInput.addEventListener("input", () => clearResolvedFieldError(passwordInput));
