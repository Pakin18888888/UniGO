// ตรวจลิงก์ยืนยันอีเมลและแจ้งผลให้ผู้ใช้
(() => {
  // เก็บ คัดลอกข้อมูลบางช่วงจาก location.hash โดยไม่ลบต้นฉบับ ไว้ใน token
  const token = location.hash.slice(1);
  // เรียก history.replaceState() โดยส่ง null, “”, location.pathname
  history.replaceState(null, '', location.pathname);
  // หาส่วนของหน้าเว็บที่ตรงกับ “verify-login” จาก document แล้วเก็บไว้ใน form
  const form = document.getElementById('verify-login');
  // หาส่วนของหน้าเว็บที่ตรงกับ “verification-status” จาก document แล้วเก็บไว้ใน status
  const status = document.getElementById('verification-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “confirm-email” จาก document แล้วเก็บไว้ใน confirm
  const confirm = document.getElementById('confirm-email');
  // เลือกข้อความตามภาษาที่ใช้อยู่
  const t = text => window.UniGoPreferences.t(text);
  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // ตรวจบัญชีที่เข้าสู่ระบบก่อนเริ่มใช้งานหน้า
  async function identify() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอส่งคำขอไป “/api/v1/auth/me” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน { data }
      const { data } = await api.request('/api/v1/auth/me');
      // ใส่ ค่า data.user.username เป็นข้อความที่แสดงใน document.getElementById('identity')
      document.getElementById('identity').textContent = data.user.username;
      // ตั้ง form.hidden เป็น true เพื่อซ่อนส่วนนี้
      form.hidden = true;
      // ตั้ง confirm.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      confirm.disabled = false;
      // ล้างข้อความที่แสดงใน status
      status.textContent = '';
    } catch (error) {
      // ถ้า error.status เท่ากับ 401 ให้ทำคำสั่งในเงื่อนไขนี้
      if (error.status === 401) form.hidden = false;
      else status.textContent = window.UniGoPreferences.error(error);
    }
  }
  // ถ้า /^[a-f0-9]{64}$/.test(token) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!/^[a-f0-9]{64}$/.test(token)) { status.textContent = t('ลิงก์ไม่ถูกต้องหรือหมดอายุ'); return; }
  // เรียก identify() เพื่อตรวจบัญชีที่เข้าสู่ระบบก่อนเริ่มใช้งานหน้า
  identify();
  // เมื่อส่งฟอร์มที่ form ให้ทำคำสั่งในฟังก์ชันด้านใน
  form.addEventListener('submit', async event => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // หาส่วนของหน้าเว็บที่ตรงกับ “button” จาก form แล้วเก็บไว้ใน button
    const button = form.querySelector('button');
    // ถ้า button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (button.disabled) return;
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // ส่งคำขอไป “/api/v1/auth/login” แล้วรอผลตอบกลับ ก่อนทำคำสั่งถัดไป
      await api.request('/api/v1/auth/login', { method: 'POST', json: {
        identifier: form.elements.identifier.value.trim(), password: form.elements.password.value,
      } });
      // เรียก form.reset()
      form.reset();
      // เรียก identify() เพื่อตรวจบัญชีที่เข้าสู่ระบบก่อนเริ่มใช้งานหน้า ก่อนทำคำสั่งถัดไป
      await identify();
    } catch (error) { status.textContent = window.UniGoPreferences.error(error); }
    finally { button.disabled = false; }
  });
  // เมื่อกดที่ confirm ให้ทำคำสั่งในฟังก์ชันด้านใน
  confirm.addEventListener('click', async () => {
    // ถ้า confirm.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (confirm.disabled) return;
    // ตั้ง confirm.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    confirm.disabled = true;
    // ใส่ เรียก t() โดยส่ง “กำลังบันทึก…” เป็นข้อความที่แสดงใน status
    status.textContent = t('กำลังบันทึก…');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอส่งคำขอไป “/api/v1/auth/email/change-confirm” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await api.request('/api/v1/auth/email/change-confirm', { method: 'POST', json: { token } });
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { sessionStorage.setItem('unigo.email-change-notice', response.data.notificationAccepted ? '1' : 'notice-failed'); } catch {}
      // เรียก location.replace() โดยส่ง “index.html”
      location.replace('index.html');
    } catch (error) {
      // ใส่ เรียก window.UniGoPreferences.error() โดยส่ง error เป็นข้อความที่แสดงใน status
      status.textContent = window.UniGoPreferences.error(error);
      // ตั้ง confirm.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      confirm.disabled = false;
      // ถ้า error.status เท่ากับ 401 หรือ error.code เท่ากับ “INVALID_VERIFICATION” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error.status === 401 || error.code === 'INVALID_VERIFICATION') form.hidden = false;
    }
  });
})();
