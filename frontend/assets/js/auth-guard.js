// ตรวจสถานะบัญชีก่อนให้เข้าใช้งานหน้าที่ต้องเข้าสู่ระบบ
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า document.body ไว้ใน body
  const body = document.body;
  // เก็บ body?.dataset.authRequired ไว้ใน pageType
  const pageType = body?.dataset.authRequired;
  // ถ้า pageType เป็นค่าว่างหรือ false หรือ window.UniGoAuth เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!pageType || !window.UniGoAuth) return;

  // เพิ่มคลาส “session-check-pending” ของ body เพื่ออัปเดตหน้าตาหรือสถานะ
  body.classList.add('session-check-pending');

  // สร้างลิงก์กลับไปเข้าสู่ระบบ
  function loginUrl() {
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน next
    const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `/frontend/index.html?next=${encodeURIComponent(next)}`;
  }

  // แจ้งว่ายังไม่พร้อมใช้งานส่วนนี้
  function showUnavailable() {
    // นำออกคลาส “session-check-pending” ของ body เพื่ออัปเดตหน้าตาหรือสถานะ
    body.classList.remove('session-check-pending');
    // สร้างแท็ก “main” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน panel
    const panel = document.createElement('main');
    // กำหนดคลาสให้ panel เพื่อใช้จัดหน้าตาด้วย CSS
    panel.className = 'session-check-error';
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน message
    const message = document.createElement('p');
    // กำหนดคุณสมบัติ “role” ของ message เป็น “alert”
    message.setAttribute('role', 'alert');
    // ใส่ เรียก uiText() โดยส่ง “ตรวจสอบบัญชีกับ UniGO! ไม่ได้ กรุณาลองใหม่เมื่อเชื่อมต่อเซิร” เป็นข้อความที่แสดงใน message
    message.textContent = uiText('ตรวจสอบบัญชีกับ UniGO! ไม่ได้ กรุณาลองใหม่เมื่อเชื่อมต่อเซิร์ฟเวอร์ได้');
    // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน retry
    const retry = document.createElement('a');
    // กำหนดลิงก์ของ retry เป็น ค่า window.location.href
    retry.href = window.location.href;
    // ใส่ เรียก uiText() โดยส่ง “ลองอีกครั้ง” เป็นข้อความที่แสดงใน retry
    retry.textContent = uiText('ลองอีกครั้ง');
    // เพิ่ม message, retry ลงใน panel
    panel.append(message, retry);
    // แทนเนื้อหาเดิมของ body ด้วย panel
    body.replaceChildren(panel);
  }

  // เรียก async () => { try { const account = await window.UniGoAuth.getCurrentAccount({ allowAdminWithou()
  (async () => {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก window.UniGoAuth.getCurrentAccount() โดยส่ง { allowAdminWithoutProfile: pageType === 'account', } และรอให้เสร็จ แล้วเก็บผลไว้ใน account
      const account = await window.UniGoAuth.getCurrentAccount({
        allowAdminWithoutProfile: pageType === 'account',
      });
      // ถ้า pageType เท่ากับ “account” และ account.user.role เท่ากับ “admin” ให้ทำคำสั่งในเงื่อนไขนี้
      if (pageType === 'account' && account.user.role === 'admin') {
        // เรียก window.location.replace() โดยส่ง “/frontend/admin.html”
        window.location.replace('/frontend/admin.html');
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // เรียก window.location.pathname.endsWith() โดยส่ง “/onboarding.html” แล้วเก็บผลไว้ใน isOnboardingPage
      const isOnboardingPage = window.location.pathname.endsWith('/onboarding.html');
      // ถ้า pageType เท่ากับ “account” และ isOnboardingPage เป็นจริงหรือมีค่า และ account.onboardingComplete เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (pageType === 'account' && isOnboardingPage && account.onboardingComplete) {
        // เรียก window.location.replace() โดยส่ง “/frontend/Social%20Community.html”
        window.location.replace('/frontend/Social%20Community.html');
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // ถ้า pageType เท่ากับ “account” และ isOnboardingPage เป็นค่าว่างหรือ false และ account.onboardingComplete เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (pageType === 'account' && !isOnboardingPage && !account.onboardingComplete) {
        // เรียก window.location.replace() โดยส่ง “/frontend/onboarding.html”
        window.location.replace('/frontend/onboarding.html');
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // เก็บ อ่านค่า “user” จากเงื่อนไขใน URL ไว้ใน requestedUser
      const requestedUser = new URLSearchParams(window.location.search).get('user');
      // ถ้า pageType เท่ากับ “profile” และ requestedUser เป็นจริงหรือมีค่า และ requestedUser ไม่เท่ากับ account.user.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (pageType === 'profile' && requestedUser && requestedUser !== account.user.id) {
        // นำออกคลาส “session-check-pending” ของ body เพื่ออัปเดตหน้าตาหรือสถานะ
        body.classList.remove('session-check-pending');
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // นำออกคลาส “session-check-pending” ของ body เพื่ออัปเดตหน้าตาหรือสถานะ
      body.classList.remove('session-check-pending');
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
      window.dispatchEvent(new CustomEvent('unigo-session-verified', { detail: { user: account.user } }));
    } catch (error) {
      // เก็บ อ่านค่า “user” จากเงื่อนไขใน URL ไว้ใน requestedUser
      const requestedUser = new URLSearchParams(window.location.search).get('user');
      // ถ้า error?.status เท่ากับ 401 ให้ทำคำสั่งในเงื่อนไขนี้
      if (error?.status === 401) {
        // เก็บ error?.cachedUserId ถ้าเป็นค่าว่างหรือ false จึงใช้ window.UniGoProfileStore?.getState().profile.userId ไว้ใน cachedUserId
        const cachedUserId = error?.cachedUserId || window.UniGoProfileStore?.getState().profile.userId;
        // เรียก window.UniGoAuth.clearIdentityCache()
        window.UniGoAuth.clearIdentityCache();
        // ถ้า pageType เท่ากับ “profile” และ requestedUser เป็นจริงหรือมีค่า และ requestedUser ไม่เท่ากับ cachedUserId ให้ทำคำสั่งในเงื่อนไขนี้
        if (pageType === 'profile' && requestedUser && requestedUser !== cachedUserId) {
          // นำออกคลาส “session-check-pending” ของ body เพื่ออัปเดตหน้าตาหรือสถานะ
          body.classList.remove('session-check-pending');
          // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
          return;
        }
        // เรียก window.location.replace() โดยส่ง loginUrl()
        window.location.replace(loginUrl());
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // เรียก showUnavailable() เพื่อแจ้งว่ายังไม่พร้อมใช้งานส่วนนี้
      showUnavailable();
    }
  })();
}());
