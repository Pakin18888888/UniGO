const registerForm = document.querySelector("#register-form");
const givenNameInput = document.querySelector("#register-given-name");
const familyNameInput = document.querySelector("#register-family-name");
const usernameInput = document.querySelector("#register-username");
const emailInput = document.querySelector("#register-email");
const passwordInput = document.querySelector("#register-password");
const confirmationInput = document.querySelector("#register-confirm-password");
const consentInput = document.querySelector("#register-consent");
const registerInputs = [
  givenNameInput,
  familyNameInput,
  usernameInput,
  emailInput,
  passwordInput,
  confirmationInput,
  consentInput,
];
let hasAttemptedSubmit = false;

// คืนข้อความผิดพลาดของช่องที่กำลังตรวจ
function getFieldErrorMessage(input) {
  if (input === givenNameInput && input.value.trim().length === 0) {
    return "กรุณากรอกชื่อ";
  }

  if (input === familyNameInput && input.value.trim().length === 0) {
    return "กรุณากรอกนามสกุล";
  }

  if (input === usernameInput && input.value.trim().length === 0) {
    return "กรุณากรอกชื่อผู้ใช้";
  }

  if (input === emailInput) {
    if (input.value.length === 0) {
      return "กรุณากรอกอีเมล";
    }
    if (!input.validity.valid) {
      return "กรุณากรอกอีเมลให้ถูกต้อง";
    }
  }

  if (input === passwordInput && input.value.length === 0) {
    return "กรุณากรอกรหัสผ่าน";
  }

  if (input === confirmationInput) {
    if (input.value.length === 0) {
      return "กรุณายืนยันรหัสผ่าน";
    }
    if (input.value !== passwordInput.value) {
      return "รหัสผ่านไม่ตรงกัน";
    }
  }

  if (input === consentInput && !input.checked) {
    return "กรุณายอมรับข้อกำหนดการใช้งานและรับทราบนโยบายความเป็นส่วนตัว";
  }

  return "";
}

// แสดงหรือล้าง error พร้อมอัปเดตสถานะสำหรับเทคโนโลยีช่วยเหลือ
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

// เดโม Frontend: ตรวจฟอร์มแล้วไปตั้งค่าบัญชี โดยยังไม่ได้สร้างบัญชีจริง
function handleRegisterSubmit(event) {
  event.preventDefault();
  hasAttemptedSubmit = true;

  const firstInvalidInput = validateRegisterFields();
  if (firstInvalidInput) {
    firstInvalidInput.focus();
    return;
  }

  // เดโม Frontend: ข้อมูลสมัครสมาชิกยังไม่ถูกสร้างบัญชีจริง
  window.location.assign(window.UniGoRoutes.onboarding);
}

registerForm.addEventListener("submit", handleRegisterSubmit);
registerInputs.forEach((input) => {
  input.addEventListener(input.type === "checkbox" ? "change" : "input", handleRegisterInput);
});
