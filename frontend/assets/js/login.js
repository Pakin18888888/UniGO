(() => {
  'use strict';

  const form = document.querySelector('#login-form');
  const identifier = document.querySelector('#login-identifier');
  const password = document.querySelector('#login-password');
  const status = document.querySelector('#login-status');
  const submit = document.querySelector('#login-submit');

  function redirectTarget() {
    const fallback = '/frontend/Social%20Community.html';
    const requested = new URLSearchParams(window.location.search).get('next');
    if (!requested) return fallback;
    try {
      const target = new URL(requested, window.location.origin);
      if (target.origin !== window.location.origin || !target.pathname.startsWith('/frontend/')) return fallback;
      return `${target.pathname}${target.search}${target.hash}`;
    } catch {
      return fallback;
    }
  }

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const login = identifier.value.trim();
    const secret = password.value;
    if (!login || !secret) {
      showStatus('กรุณากรอกชื่อผู้ใช้หรืออีเมลและรหัสผ่าน');
      (!login ? identifier : password).focus();
      return;
    }

    submit.disabled = true;
    submit.textContent = 'กำลังเข้าสู่ระบบ…';
    showStatus('');
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        // Current Auth controller accepts `identifier`; do not send role or user ID.
        body: JSON.stringify({ identifier: login, password: secret }),
      });
      let payload = null;
      try { payload = await response.json(); } catch { /* keep a generic failure message */ }
      if (!response.ok) {
        showStatus(payload?.message || (response.status === 429 ? 'ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง' : 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่'));
        return;
      }

      password.value = '';
      const sessionCheck = await fetch('/api/v1/auth/me', {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!sessionCheck.ok) {
        showStatus('เข้าสู่ระบบแล้วแต่ตรวจสอบ session ไม่สำเร็จ กรุณาลองใหม่');
        return;
      }
      window.location.replace(redirectTarget());
    } catch {
      showStatus('เชื่อมต่อ UniGO! ไม่ได้ กรุณาตรวจสอบว่า Backend กำลังทำงาน');
    } finally {
      submit.disabled = false;
      submit.textContent = 'เข้าสู่ระบบ';
    }
  });
})();
