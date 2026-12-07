(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const request = window.UniGoApi.request;
  const t = text => window.UniGoPreferences.t(text);
  const status = byId('pending-email');
  const email = byId('new-account-email');
  const password = byId('email-password');
  const send = byId('request-email');
  const dialog = byId('deactivate-dialog');
  const form = byId('deactivate-form');
  let revision = 0;

  function pending(value) {
    status.textContent = value ? t('รอยืนยันอีเมลภายใน 15 นาที') + ' · ' + value : '';
  }

  async function open() {
    const current = ++revision;
    email.value = password.value = '';
    fieldError(email, ''); fieldError(password, '');
    status.textContent = t('กำลังโหลด…');
    try {
      const response = await request('/api/v1/auth/email/pending');
      if (current === revision) pending(response.data.pendingEmail);
    } catch (error) {
      if (current === revision) status.textContent = window.UniGoPreferences.error(error);
    }
  }

  byId('settings-dialog').addEventListener('close', () => {
    ++revision;
    email.value = password.value = status.textContent = '';
  });
  function fieldError(input, message) {
    const error = byId(input.id + '-error');
    error.textContent = message;
    error.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  [email, password].forEach(input => input.addEventListener('input', () => fieldError(input, '')));
  async function requestEmail() {
    if (send.disabled) return false;
    fieldError(email, ''); fieldError(password, '');
    status.textContent = '';
    const value = email.value.trim();
    let valid = true;
    if (!value || !email.checkValidity()) {
      fieldError(email, t('กรุณากรอกอีเมลใหม่ให้ถูกต้อง')); valid = false;
    } else if (value.toLowerCase() === byId('settings-email').value.trim().toLowerCase()) {
      fieldError(email, t('อีเมลนี้เป็นอีเมลปัจจุบันอยู่แล้ว')); valid = false;
    }
    if (!password.value) { fieldError(password, t('กรุณากรอกรหัสผ่านปัจจุบัน')); valid = false; }
    if (!valid) return false;
    const current = ++revision;
    send.disabled = true;
    status.textContent = t('กำลังส่ง…');
    try {
      const response = await request('/api/v1/auth/email/change-request', {
        method: 'POST', json: { newEmail: value, currentPassword: password.value },
      });
      if (current !== revision) return false;
      password.value = ''; pending(response.data.pendingEmail);
      return true;
    } catch (error) {
      if (current === revision) {
        status.textContent = '';
        const message = window.UniGoPreferences.error(error);
        if (error.code === 'CURRENT_PASSWORD_INVALID') fieldError(password, message);
        else if (error.status === 409 || error.status === 422) fieldError(email, message);
        else status.textContent = message;
      }
      return false;
    } finally { send.disabled = false; }
  }
  send.addEventListener('click', requestEmail);
  byId('open-deactivate').addEventListener('click', () => {
    form.reset();
    form.querySelector('[role=alert]').textContent = '';
    dialog.showModal();
  });
  byId('cancel-deactivate').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => form.reset());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled || !form.reportValidity()) return;
    const result = form.querySelector('[role=alert]');
    submit.disabled = true;
    result.textContent = t('กำลังบันทึก…');
    try {
      await request('/api/v1/auth/deactivate', { method: 'POST', json: {
        currentPassword: form.elements.currentPassword.value, confirm: form.elements.confirm.checked,
      } });
      window.UniGoAuth.clearIdentityCache();
      location.replace('/frontend/index.html');
    } catch (error) { result.textContent = window.UniGoPreferences.error(error); }
    finally { submit.disabled = false; }
  });
  window.UniGoSecurityPanel = { open, requestEmail };
})();
