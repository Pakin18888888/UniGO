// ตรวจฟอร์มและส่งข้อมูลเข้าสู่ระบบ
(() => {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // หาส่วนของหน้าเว็บที่ตรงกับ “#login-form” จาก document แล้วเก็บไว้ใน form
  const form = document.querySelector('#login-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#login-identifier” จาก document แล้วเก็บไว้ใน identifier
  const identifier = document.querySelector('#login-identifier');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#login-password” จาก document แล้วเก็บไว้ใน password
  const password = document.querySelector('#login-password');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#login-identifier-error” จาก document แล้วเก็บไว้ใน identifierError
  const identifierError = document.querySelector('#login-identifier-error');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#login-password-error” จาก document แล้วเก็บไว้ใน passwordError
  const passwordError = document.querySelector('#login-password-error');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#login-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#login-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก form แล้วเก็บไว้ใน submit
  const submit = form.querySelector('[type="submit"]');

  // แสดงหรือล้างข้อผิดพลาดของช่องกรอก
  function setFieldError(input, errorElement, message) {
    // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / errorElement = ตำแหน่งแสดงคำเตือน / message = ข้อความที่จะใช้แจ้งผล

    // นำค่า message ไปแสดงเป็นข้อความใน errorElement
    errorElement.textContent = message;
    // ถ้า message มีค่าให้แสดง errorElement ถ้าค่าว่างหรือ false ให้ซ่อน
    errorElement.hidden = !message;
    // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // แสดงข้อความแจ้งผลให้ผู้ใช้เห็น
  function showStatus(message) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

    // นำค่า message ไปแสดงเป็นข้อความใน status
    status.textContent = message;
    // ถ้า message มีค่าให้แสดง status ถ้าค่าว่างหรือ false ให้ซ่อน
    status.hidden = !message;
  }

  // เลือกหน้าที่จะไปต่อตามสถานะบัญชี
  function getDestination(account) {
    // ค่าที่รับมา: account = ข้อมูลบัญชีที่ระบบยืนยันแล้ว

    // ถ้า !account || typeof account !== 'object' || !account.user หรือ typeof account.user.role !== 'string' หรือ account.user.role.trim() เป็นค่าว่างหรือ false หรือ typeof account.onboardingComplete ไม่เท่ากับ “boolean” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!account || typeof account !== 'object' || !account.user
      || typeof account.user.role !== 'string' || !account.user.role.trim()
      || typeof account.onboardingComplete !== 'boolean') {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('ตรวจสอบข้อมูลบัญชีหลังเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่'));
    }
    // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน params
    const params = new URLSearchParams(window.location.search);
    // เรียก window.UniGoAuth.safeFrontendTarget() โดยส่ง params.get('next') แล้วเก็บผลไว้ใน requested
    const requested = window.UniGoAuth.safeFrontendTarget(params.get('next'));
    // ถ้า account.user.role เท่ากับ “admin” ให้ส่ง '/frontend/admin.html' กลับไปทันที
    if (account.user.role === 'admin') return '/frontend/admin.html';
    // ถ้า account.onboardingComplete เป็นค่าว่างหรือ false ให้ส่ง '/frontend/onboarding.html' กลับไปทันที
    if (!account.onboardingComplete) return '/frontend/onboarding.html';
    // ถ้า requested เท่ากับ “/frontend/onboarding.html” ให้ส่ง '/frontend/Social%20Community.html' กลับไปทันที
    if (requested === '/frontend/onboarding.html') return '/frontend/Social%20Community.html';
    // ถ้า requested เท่ากับ “/frontend/admin.html” ให้ทำคำสั่งในเงื่อนไขนี้
    if (requested === '/frontend/admin.html') {
      // ส่ง “/frontend/Social%20Community.html” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return '/frontend/Social%20Community.html';
    }
    // ส่งค่าใน requested ถ้าเป็นค่าว่างหรือ false จึงใช้ “/frontend/Social%20Community.html” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return requested || '/frontend/Social%20Community.html';
  }

  // เตรียมตัวแปร changed ไว้รับค่าภายหลัง
  let changed;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // อ่านค่าที่จำไว้ชื่อ “unigo.email-change-notice” จาก sessionStorage แล้วเก็บไว้ใน changed
    changed = sessionStorage.getItem('unigo.email-change-notice');
    // ลบค่าที่จำไว้ชื่อ “unigo.email-change-notice” ออกจาก sessionStorage
    sessionStorage.removeItem('unigo.email-change-notice');
  } catch {}
  // ถ้า changed เท่ากับ “1” หรือ changed เท่ากับ “notice-failed” ให้ทำคำสั่งในเงื่อนไขนี้
  if (changed === '1' || changed === 'notice-failed') showStatus(changed === '1'
    ? uiText('ยืนยันอีเมลแล้ว กรุณาเข้าสู่ระบบใหม่') : uiText('ยืนยันอีเมลแล้ว แต่ส่งแจ้งเตือนไปที่อีเมลเดิมไม่สำเร็จ'));

  // ถ้า new URLSearchParams(window.location.search).get('registered') เท่ากับ “1” ให้ทำคำสั่งในเงื่อนไขนี้
  if (new URLSearchParams(window.location.search).get('registered') === '1') {
    // เรียก showStatus() เพื่อแสดงข้อความแจ้งผลให้ผู้ใช้เห็น
    showStatus(uiText('สมัครสมาชิกสำเร็จ กรุณาเข้าสู่ระบบเพื่อดำเนินการต่อ'));
  }

  // เมื่อส่งฟอร์มที่ form ให้ทำคำสั่งในฟังก์ชันด้านใน
  form.addEventListener('submit', async event => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ตัดช่องว่างหน้าและหลังข้อความใน identifier.value แล้วเก็บไว้ใน loginIdentifier
    const loginIdentifier = identifier.value.trim();
    // เก็บ ค่าที่กรอกจาก password ไว้ใน loginPassword
    const loginPassword = password.value;

    // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
    setFieldError(identifier, identifierError, '');
    // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
    setFieldError(password, passwordError, '');
    // เรียก showStatus() เพื่อแสดงข้อความแจ้งผลให้ผู้ใช้เห็น
    showStatus('');

    // ถ้า loginIdentifier เป็นค่าว่างหรือ false หรือ loginPassword เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!loginIdentifier || !loginPassword) {
      // ถ้า loginIdentifier เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!loginIdentifier) {
        // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
        setFieldError(identifier, identifierError, uiText('กรุณากรอกชื่อผู้ใช้หรืออีเมล'));
        // ย้ายจุดกรอกหรือจุดกดไปที่ identifier เพื่อให้ใช้งานต่อได้ทันที
        identifier.focus();
      } else {
        // เรียก setFieldError() เพื่อแสดงหรือล้างข้อผิดพลาดของช่องกรอก
        setFieldError(password, passwordError, uiText('กรุณากรอกรหัสผ่าน'));
        // ย้ายจุดกรอกหรือจุดกดไปที่ password เพื่อให้ใช้งานต่อได้ทันที
        password.focus();
      }
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }

    // ถ้า submit.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (submit.disabled) return;
    // ตั้ง submit.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    submit.disabled = true;
    // ใส่ เรียก uiText() โดยส่ง “กำลังเข้าสู่ระบบ…” เป็นข้อความที่แสดงใน submit
    submit.textContent = uiText('กำลังเข้าสู่ระบบ…');

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก window.UniGoAuth.login() โดยส่ง { identifier: loginIdentifier, password: loginPassword, rememberMe: Boolean(document.querySelec และรอให้เสร็จ แล้วเก็บผลไว้ใน account
      const account = await window.UniGoAuth.login({
        identifier: loginIdentifier,
        password: loginPassword,
        rememberMe: Boolean(document.querySelector('#login-remember')?.checked),
      });
      // ล้างค่าที่กรอกในช่อง password
      password.value = '';
      // เรียก window.location.replace() โดยส่ง getDestination(account)
      window.location.replace(getDestination(account));
    } catch (error) {
      // เก็บ ค่าที่เลือกตามเงื่อนไข error?.code เท่ากับ “SESSION_VERIFICATION_FAILED” ไว้ใน message
      const message = error?.code === 'SESSION_VERIFICATION_FAILED'
        ? error.message
        : error?.status === 429
        ? uiText('ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง')
        : error?.status === 401
          ? uiText('ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง')
          : error?.status >= 500
            ? uiText('ระบบขัดข้องชั่วคราว กรุณาลองใหม่')
            : error?.status
              ? error.message || uiText('เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่')
              : uiText('เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่');
      // เรียก showStatus() เพื่อแสดงข้อความแจ้งผลให้ผู้ใช้เห็น
      showStatus(message);
    } finally {
      // ตั้ง submit.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      submit.disabled = false;
      // ใส่ เรียก uiText() โดยส่ง “เข้าสู่ระบบ” เป็นข้อความที่แสดงใน submit
      submit.textContent = uiText('เข้าสู่ระบบ');
    }
  });

  // เมื่อพิมพ์แก้ข้อมูลที่ identifier ให้ทำคำสั่งในฟังก์ชันด้านใน
  identifier.addEventListener('input', () => {
    // ถ้า identifier.value.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (identifier.value.trim()) setFieldError(identifier, identifierError, '');
  });
  // เมื่อพิมพ์แก้ข้อมูลที่ password ให้ทำคำสั่งในฟังก์ชันด้านใน
  password.addEventListener('input', () => {
    // ถ้า password.value เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (password.value) setFieldError(password, passwordError, '');
  });
})();
