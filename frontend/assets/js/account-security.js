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
  send.addEventListener('click', async () => {
    if (send.disabled) return;
    if (!email.value.trim() || !email.checkValidity() || !password.value) {
      status.textContent = t('กรอกอีเมลใหม่และรหัสผ่านปัจจุบัน');
      return;
    }
    const current = ++revision;
    send.disabled = true;
    status.textContent = t('กำลังส่ง…');
    try {
      const response = await request('/api/v1/auth/email/change-request', {
        method: 'POST', json: { newEmail: email.value.trim(), currentPassword: password.value },
      });
      if (current === revision) { password.value = ''; pending(response.data.pendingEmail); }
    } catch (error) {
      if (current === revision) status.textContent = window.UniGoPreferences.error(error);
    } finally { send.disabled = false; }
  });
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
  window.UniGoSecurityPanel = { open };
})();
