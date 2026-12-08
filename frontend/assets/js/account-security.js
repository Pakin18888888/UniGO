// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   pending, fieldError
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   open
// อ่านข้อมูลและเรียก API
//   requestEmail

// ขอเปลี่ยนอีเมลและจัดการการปิดใช้งานบัญชี
(() => {
  'use strict';
  // หาช่องหรือปุ่มจาก id ที่ระบุ
  const byId = id => document.getElementById(id);
  // เก็บ ค่า window.UniGoApi.request ไว้ใน request
  const request = window.UniGoApi.request;
  // เลือกข้อความตามภาษาที่ใช้อยู่
  const t = text => window.UniGoPreferences.t(text);
  // เรียก byId() โดยส่ง “pending-email” แล้วเก็บผลไว้ใน status
  const status = byId('pending-email');
  // เรียก byId() โดยส่ง “new-account-email” แล้วเก็บผลไว้ใน email
  const email = byId('new-account-email');
  // เรียก byId() โดยส่ง “email-password” แล้วเก็บผลไว้ใน password
  const password = byId('email-password');
  // เรียก byId() โดยส่ง “request-email” แล้วเก็บผลไว้ใน send
  const send = byId('request-email');
  // เรียก byId() โดยส่ง “deactivate-dialog” แล้วเก็บผลไว้ใน dialog
  const dialog = byId('deactivate-dialog');
  // เรียก byId() โดยส่ง “deactivate-form” แล้วเก็บผลไว้ใน form
  const form = byId('deactivate-form');
  // เก็บ 0 ไว้ใน revision
  let revision = 0;

  // แสดงอีเมลที่กำลังรอการยืนยัน
  function pending(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ใส่ ค่าที่เลือกตามเงื่อนไข value เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน status
    status.textContent = value ? t('รอยืนยันอีเมลภายใน 15 นาที') + ' · ' + value : '';
  }

  // โหลดสถานะคำขอเปลี่ยนอีเมลเมื่อเปิดการตั้งค่า
  async function open() {
    // เก็บ ++revision ไว้ใน current
    const current = ++revision;
    // เติมค่าของช่อง email ด้วย password.value = ''
    email.value = password.value = '';
    // เรียก fieldError() เพื่อแสดงข้อผิดพลาดใต้ช่องที่ต้องแก้
    fieldError(email, ''); fieldError(password, '');
    // ใส่ เรียก t() โดยส่ง “กำลังโหลด…” เป็นข้อความที่แสดงใน status
    status.textContent = t('กำลังโหลด…');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอส่งคำขอไป “/api/v1/auth/email/pending” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await request('/api/v1/auth/email/pending');
      // ถ้า current เท่ากับ revision ให้ทำคำสั่งในเงื่อนไขนี้
      if (current === revision) pending(response.data.pendingEmail);
    } catch (error) {
      // ถ้า current เท่ากับ revision ให้ทำคำสั่งในเงื่อนไขนี้
      if (current === revision) status.textContent = window.UniGoPreferences.error(error);
    }
  }

  // เมื่อปิดหน้าต่างที่ byId('settings-dialog') ให้ทำคำสั่งในฟังก์ชันด้านใน
  byId('settings-dialog').addEventListener('close', () => {
    // เพิ่มค่า revision ทีละ 1
    ++revision;
    // เติมค่าของช่อง email ด้วย password.value = status.textContent = ''
    email.value = password.value = status.textContent = '';
  });
  // แสดงข้อผิดพลาดใต้ช่องที่ต้องแก้
  function fieldError(input, message) {
    // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / message = ข้อความที่จะใช้แจ้งผล

    // เรียก byId() โดยส่ง input.id + '-error' แล้วเก็บผลไว้ใน error
    const error = byId(input.id + '-error');
    // นำค่า message ไปแสดงเป็นข้อความใน error
    error.textContent = message;
    // ถ้า message มีค่าให้แสดง error ถ้าค่าว่างหรือ false ให้ซ่อน
    error.hidden = !message;
    // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  // ทำคำสั่งด้านในทีละรายการของ [email, password]
  [email, password].forEach(input => input.addEventListener('input', () => fieldError(input, '')));
  // ตรวจอีเมลใหม่และขอส่งลิงก์ยืนยันการเปลี่ยนอีเมล
  async function requestEmail() {
    // ถ้า send.disabled เป็นจริงหรือมีค่า ให้ส่ง false กลับไปทันที
    if (send.disabled) return false;
    // เรียก fieldError() เพื่อแสดงข้อผิดพลาดใต้ช่องที่ต้องแก้
    fieldError(email, ''); fieldError(password, '');
    // ล้างข้อความที่แสดงใน status
    status.textContent = '';
    // ตัดช่องว่างหน้าและหลังข้อความใน email.value แล้วเก็บไว้ใน value
    const value = email.value.trim();
    // เก็บ true ไว้ใน valid
    let valid = true;
    // ถ้า value เป็นค่าว่างหรือ false หรือ email.checkValidity() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!value || !email.checkValidity()) {
      // เรียก fieldError() เพื่อแสดงข้อผิดพลาดใต้ช่องที่ต้องแก้
      fieldError(email, t('กรุณากรอกอีเมลใหม่ให้ถูกต้อง')); valid = false;
    } else if (value.toLowerCase() === byId('settings-email').value.trim().toLowerCase()) {
      // เรียก fieldError() เพื่อแสดงข้อผิดพลาดใต้ช่องที่ต้องแก้
      fieldError(email, t('อีเมลนี้เป็นอีเมลปัจจุบันอยู่แล้ว')); valid = false;
    }
    // ถ้า password.value เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!password.value) { fieldError(password, t('กรุณากรอกรหัสผ่านปัจจุบัน')); valid = false; }
    // ถ้า valid เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (!valid) return false;
    // เก็บ ++revision ไว้ใน current
    const current = ++revision;
    // ตั้ง send.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    send.disabled = true;
    // ใส่ เรียก t() โดยส่ง “กำลังส่ง…” เป็นข้อความที่แสดงใน status
    status.textContent = t('กำลังส่ง…');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอส่งคำขอไป “/api/v1/auth/email/change-request” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน response
      const response = await request('/api/v1/auth/email/change-request', {
        method: 'POST', json: { newEmail: value, currentPassword: password.value },
      });
      // ถ้า current ไม่เท่ากับ revision ให้ส่ง false กลับไปทันที
      if (current !== revision) return false;
      // ล้างค่าที่กรอกในช่อง password
      password.value = ''; pending(response.data.pendingEmail);
      // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return true;
    } catch (error) {
      // ถ้า current เท่ากับ revision ให้ทำคำสั่งในเงื่อนไขนี้
      if (current === revision) {
        // ล้างข้อความที่แสดงใน status
        status.textContent = '';
        // เรียก window.UniGoPreferences.error() โดยส่ง error แล้วเก็บผลไว้ใน message
        const message = window.UniGoPreferences.error(error);
        // ถ้า error.code เท่ากับ “CURRENT_PASSWORD_INVALID” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.code === 'CURRENT_PASSWORD_INVALID') fieldError(password, message);
        else if (error.status === 409 || error.status === 422) fieldError(email, message);
        else status.textContent = message;
      }
      // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return false;
    } finally { send.disabled = false; }
  }
  // เมื่อกดที่ send ให้เรียก requestEmail() ต่อ
  send.addEventListener('click', requestEmail);
  // เมื่อกดที่ byId('open-deactivate') ให้ทำคำสั่งในฟังก์ชันด้านใน
  byId('open-deactivate').addEventListener('click', () => {
    // เรียก form.reset()
    form.reset();
    // ล้างข้อความที่แสดงใน form.querySelector('[role=alert]')
    form.querySelector('[role=alert]').textContent = '';
    // เปิด dialog เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
    dialog.showModal();
  });
  // เมื่อกดที่ byId('cancel-deactivate') ให้ทำคำสั่งในฟังก์ชันด้านใน
  byId('cancel-deactivate').addEventListener('click', () => dialog.close());
  // เมื่อปิดหน้าต่างที่ dialog ให้ทำคำสั่งในฟังก์ชันด้านใน
  dialog.addEventListener('close', () => form.reset());
  // เมื่อส่งฟอร์มที่ form ให้ทำคำสั่งในฟังก์ชันด้านใน
  form.addEventListener('submit', async event => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // หาส่วนของหน้าเว็บที่ตรงกับ “[type=submit]” จาก form แล้วเก็บไว้ใน submit
    const submit = form.querySelector('[type=submit]');
    // ถ้า submit.disabled เป็นจริงหรือมีค่า หรือ form.reportValidity() เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (submit.disabled || !form.reportValidity()) return;
    // หาส่วนของหน้าเว็บที่ตรงกับ “[role=alert]” จาก form แล้วเก็บไว้ใน result
    const result = form.querySelector('[role=alert]');
    // ตั้ง submit.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    submit.disabled = true;
    // ใส่ เรียก t() โดยส่ง “กำลังบันทึก…” เป็นข้อความที่แสดงใน result
    result.textContent = t('กำลังบันทึก…');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // ส่งคำขอไป “/api/v1/auth/deactivate” แล้วรอผลตอบกลับ ก่อนทำคำสั่งถัดไป
      await request('/api/v1/auth/deactivate', { method: 'POST', json: {
        currentPassword: form.elements.currentPassword.value, confirm: form.elements.confirm.checked,
      } });
      // เรียก window.UniGoAuth.clearIdentityCache()
      window.UniGoAuth.clearIdentityCache();
      // เรียก location.replace() โดยส่ง “/frontend/index.html”
      location.replace('/frontend/index.html');
    } catch (error) { result.textContent = window.UniGoPreferences.error(error); }
    finally { submit.disabled = false; }
  });
  // เก็บ ออบเจ็กต์ที่รวม open, requestEmail ไว้ใน window.UniGoSecurityPanel
  window.UniGoSecurityPanel = { open, requestEmail };
})();
