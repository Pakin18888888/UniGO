(() => {
  'use strict';

  const form = document.querySelector('#login-form');
  const identifier = document.querySelector('#login-identifier');
  const password = document.querySelector('#login-password');
  const identifierError = document.querySelector('#login-identifier-error');
  const passwordError = document.querySelector('#login-password-error');
  const status = document.querySelector('#login-status');
  const submit = form.querySelector('[type="submit"]');

  function setFieldError(input, errorElement, message) {
    errorElement.textContent = message;
    errorElement.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function getDestination(account) {
    if (!account || typeof account !== 'object' || !account.user
      || typeof account.user.role !== 'string' || !account.user.role.trim()
      || typeof account.onboardingComplete !== 'boolean') {
      throw new Error('ตรวจสอบข้อมูลบัญชีหลังเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่');
    }
    const params = new URLSearchParams(window.location.search);
    const requested = window.UniGoAuth.safeFrontendTarget(params.get('next'));
    if (account.user.role === 'admin') return '/frontend/admin.html';
    if (!account.onboardingComplete) return '/frontend/onboarding.html';
    if (requested === '/frontend/onboarding.html') return '/frontend/Social%20Community.html';
    if (requested === '/frontend/admin.html') {
      return '/frontend/Social%20Community.html';
    }
    return requested || '/frontend/Social%20Community.html';
  }

  if (new URLSearchParams(window.location.search).get('registered') === '1') {
    showStatus('สมัครสมาชิกสำเร็จ กรุณาเข้าสู่ระบบเพื่อดำเนินการต่อ');
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const loginIdentifier = identifier.value.trim();
    const loginPassword = password.value;

    setFieldError(identifier, identifierError, '');
    setFieldError(password, passwordError, '');
    showStatus('');

    if (!loginIdentifier || !loginPassword) {
      if (!loginIdentifier) {
        setFieldError(identifier, identifierError, 'กรุณากรอกชื่อผู้ใช้หรืออีเมล');
        identifier.focus();
      } else {
        setFieldError(password, passwordError, 'กรุณากรอกรหัสผ่าน');
        password.focus();
      }
      return;
    }

    if (submit.disabled) return;
    submit.disabled = true;
    submit.textContent = 'กำลังเข้าสู่ระบบ…';

    try {
      const account = await window.UniGoAuth.login({
        identifier: loginIdentifier,
        password: loginPassword,
      });
      password.value = '';
      window.location.replace(getDestination(account));
    } catch (error) {
      const message = error?.code === 'SESSION_VERIFICATION_FAILED'
        ? error.message
        : error?.status === 429
        ? 'ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง'
        : error?.status === 401
          ? 'ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง'
          : error?.status >= 500
            ? 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่'
            : error?.status
              ? error.message || 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่'
              : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่';
      showStatus(message);
    } finally {
      submit.disabled = false;
      submit.textContent = 'เข้าสู่ระบบ';
    }
  });

  identifier.addEventListener('input', () => {
    if (identifier.value.trim()) setFieldError(identifier, identifierError, '');
  });
  password.addEventListener('input', () => {
    if (password.value) setFieldError(password, passwordError, '');
  });
})();
