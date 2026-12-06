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

  function safeRedirectTarget() {
    const fallback = '/frontend/Social%20Community.html';
    const requested = new URLSearchParams(window.location.search).get('next');
    if (!requested) return fallback;

    try {
      const target = new URL(requested, window.location.origin);
      if (target.origin !== window.location.origin || !target.pathname.startsWith('/frontend/')) {
        return fallback;
      }
      return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      return fallback;
    }
  }

  function responseMessage(payload, fallback) {
    return typeof payload?.message === 'string' && payload.message.trim()
      ? payload.message
      : fallback;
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
      const loginResponse = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ identifier: loginIdentifier, password: loginPassword }),
      });
      let loginPayload = null;
      try { loginPayload = await loginResponse.json(); } catch { /* use a generic status message */ }

      if (!loginResponse.ok || loginPayload?.success !== true || !loginPayload?.data?.user) {
        const fallback = loginResponse.status === 429
          ? 'ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง'
          : 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่';
        showStatus(responseMessage(loginPayload, fallback));
        return;
      }

      const sessionResponse = await fetch('/api/v1/auth/me', {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
      });
      let sessionPayload = null;
      try { sessionPayload = await sessionResponse.json(); } catch { /* checked below */ }
      const loginUserId = loginPayload.data.user.id;
      const sessionUserId = sessionPayload?.data?.user?.id;

      if (
        !sessionResponse.ok ||
        sessionPayload?.success !== true ||
        loginUserId == null ||
        sessionUserId == null ||
        String(loginUserId) !== String(sessionUserId)
      ) {
        showStatus('เข้าสู่ระบบแล้วแต่ตรวจสอบ session ไม่สำเร็จ กรุณาลองใหม่');
        return;
      }

      password.value = '';
      window.location.replace(safeRedirectTarget());
    } catch {
      showStatus('เชื่อมต่อ UniGO! ไม่ได้ กรุณาตรวจสอบว่า Backend กำลังทำงาน');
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
