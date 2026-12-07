(() => {
  const token = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
  const form = document.getElementById('verify-login');
  const status = document.getElementById('verification-status');
  const confirm = document.getElementById('confirm-email');
  const t = text => window.UniGoPreferences.t(text);
  const api = window.UniGoApi;
  async function identify() {
    try {
      const { data } = await api.request('/api/v1/auth/me');
      document.getElementById('identity').textContent = data.user.username;
      form.hidden = true;
      confirm.disabled = false;
      status.textContent = '';
    } catch (error) {
      if (error.status === 401) form.hidden = false;
      else status.textContent = window.UniGoPreferences.error(error);
    }
  }
  if (!/^[a-f0-9]{64}$/.test(token)) { status.textContent = t('ลิงก์ไม่ถูกต้องหรือหมดอายุ'); return; }
  identify();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await api.request('/api/v1/auth/login', { method: 'POST', json: {
        identifier: form.elements.identifier.value.trim(), password: form.elements.password.value,
      } });
      form.reset();
      await identify();
    } catch (error) { status.textContent = window.UniGoPreferences.error(error); }
    finally { button.disabled = false; }
  });
  confirm.addEventListener('click', async () => {
    if (confirm.disabled) return;
    confirm.disabled = true;
    status.textContent = t('กำลังบันทึก…');
    try {
      const response = await api.request('/api/v1/auth/email/change-confirm', { method: 'POST', json: { token } });
      try { sessionStorage.setItem('unigo.email-change-notice', response.data.notificationAccepted ? '1' : 'notice-failed'); } catch {}
      location.replace('index.html');
    } catch (error) {
      status.textContent = window.UniGoPreferences.error(error);
      confirm.disabled = false;
      if (error.status === 401 || error.code === 'INVALID_VERIFICATION') form.hidden = false;
    }
  });
})();
