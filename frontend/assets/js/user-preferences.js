// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   read
// บันทึกและเปลี่ยนข้อมูล
//   save
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   error
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   initialize

// อ่านและใช้ค่าภาษาและธีมที่จำไว้ในเครื่อง
(() => {
  // เก็บ ค่า document.documentElement ไว้ใน root
  const root = document.documentElement;
  // อ่านค่าที่จำไว้ในเครื่อง ถ้าไม่มีให้ใช้ค่าเริ่มต้น
  function read(key, fallback) { try { return localStorage.getItem('unigo.ui.' + key) || fallback; } catch { return fallback; } }
  // บันทึกข้อมูลที่ส่งมาในที่จัดเก็บของส่วนนี้
  function save(key, value) { try { localStorage.setItem('unigo.ui.' + key, value); } catch {} }
  // เก็บ ค่าที่เลือกตามเงื่อนไข read('theme', 'light') เท่ากับ “dark” ไว้ใน root.dataset.userTheme
  root.dataset.userTheme = read('theme', 'light') === 'dark' ? 'dark' : 'light';
  // เก็บ ค่าที่เลือกตามเงื่อนไข read('language', 'th') เท่ากับ “en” ไว้ใน root.lang
  root.lang = read('language', 'th') === 'en' ? 'en' : 'th';
  // เลือกข้อความตามภาษาที่ใช้อยู่
  const t = text => root.lang === 'en' ? window.UniGoEnglish?.[text] ?? text : text;
  // เลือกข้อความข้อผิดพลาดให้ตรงกับภาษาที่ใช้อยู่
  function error(e) {
    // ค่าที่รับมา: e = ข้อมูลเหตุการณ์หรือข้อผิดพลาด

    // เก็บ ออบเจ็กต์ที่รวม MAIL_UNAVAILABLE, CURRENT_PASSWORD_INVALID, EMAIL_UNAVAILABLE, INVALID_VERIFICATION, INVALID_EMAIL, PASSWORD_REQUIRED และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน messages
    const messages = { MAIL_UNAVAILABLE:'ส่งลิงก์ยืนยันไม่สำเร็จ', CURRENT_PASSWORD_INVALID:'รหัสผ่านปัจจุบันไม่ถูกต้อง', EMAIL_UNAVAILABLE:'ไม่สามารถใช้อีเมลนี้ได้', INVALID_VERIFICATION:'ลิงก์ไม่ถูกต้องหรือหมดอายุ', INVALID_EMAIL:'กรุณากรอกอีเมลให้ถูกต้อง', PASSWORD_REQUIRED:'กรุณากรอกรหัสผ่านปัจจุบัน', CONFIRM_REQUIRED:'ยืนยันการปิดบัญชี', PRIVILEGED_ACCOUNT:'ผู้ดูแลระบบปิดบัญชีที่นี่ไม่ได้', EMAIL_UNCHANGED:'กรุณาใช้อีเมลใหม่' };
    // ส่ง เรียก t() โดยส่ง messages[e?.code] || ({401:'กรุณาเข้าสู่ระบบใหม่',429:'ส่งคำขอบ่อยเกินไป'})[e?.status] || 'ทำรา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return t(messages[e?.code] || ({401:'กรุณาเข้าสู่ระบบใหม่',429:'ส่งคำขอบ่อยเกินไป'})[e?.status] || 'ทำรายการไม่สำเร็จ');
  }
  // เตรียมค่าก่อนเริ่มใช้งานส่วนนี้
  function initialize() {
    // Called by the parser before deferred page scripts render account or catalog content.
    // ถ้า root.lang เท่ากับ “en” ให้ทำคำสั่งในเงื่อนไขนี้
    if (root.lang === 'en') {
      // เรียก document.createTreeWalker() โดยส่ง root, NodeFilter.SHOW_TEXT แล้วเก็บผลไว้ใน walker
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      // ทำขั้นตอนในลูปซ้ำขณะที่ walker.nextNode() เป็นจริงหรือมีค่า
      while (walker.nextNode()) {
        // เก็บ ค่า walker.currentNode ไว้ใน node
        const node = walker.currentNode;
        // ถ้า node.parentElement?.closest('script,style,textarea') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (node.parentElement?.closest('script,style,textarea')) continue;
        // เรียก node.data.trim().replace() โดยส่ง /\s+/g, “ ” แล้วเก็บผลไว้ใน source
        const source = node.data.trim().replace(/\s+/g, ' ');
        // ถ้า Object.hasOwn(window.UniGoEnglish, source) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (Object.hasOwn(window.UniGoEnglish, source)) {
          // เก็บ ค่า node.parentElement ไว้ใน option
          const option = node.parentElement;
          // ถ้า option.tagName เท่ากับ “OPTION” และ option.hasAttribute('value') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
          if (option.tagName === 'OPTION' && !option.hasAttribute('value')) option.value = option.textContent;
          // เรียก node.data.replace() โดยส่ง node.data.trim(), t(source) แล้วเก็บผลไว้ใน node.data
          node.data = node.data.replace(node.data.trim(), t(source));
        }
      }
      // อ่าน ['aria-label','title','placeholder','alt'] ทีละรายการแล้วทำคำสั่งในลูป
      for (const attr of ['aria-label','title','placeholder','alt']) {
        // อ่าน document.querySelectorAll('[' + attr + ']') ทีละรายการแล้วทำคำสั่งในลูป
        for (const el of document.querySelectorAll('[' + attr + ']')) {
          // เรียก el.getAttribute() โดยส่ง attr แล้วเก็บผลไว้ใน value
          const value = el.getAttribute(attr);
          // ถ้า window.UniGoEnglish[value] เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
          if (window.UniGoEnglish[value]) el.setAttribute(attr,t(value));
        }
      }
    }
    // หาส่วนของหน้าเว็บที่ตรงกับ “user-theme” จาก document แล้วเก็บไว้ใน theme / เก็บ หาองค์ประกอบ “user-language” จาก document ไว้ใน language
    const theme = document.getElementById('user-theme'), language = document.getElementById('user-language');
    // ถ้า theme เป็นค่าว่างหรือ false หรือ language เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!theme || !language) return;
    // เติมค่าของช่อง theme ด้วย ค่า root.dataset.userTheme
    theme.value = root.dataset.userTheme;
    // เติมค่าของช่อง language ด้วย ค่า root.lang
    language.value = root.lang;
    // บันทึกค่าที่เลือกแล้วปรับการแสดงผลตาม
    theme.onchange = () => { root.dataset.userTheme = theme.value; save('theme',theme.value); };
    // บันทึกค่าที่เลือกแล้วปรับการแสดงผลตาม
    language.onchange = () => {
      // เรียก save() เพื่อบันทึกข้อมูลที่ส่งมาในที่จัดเก็บของส่วนนี้
      save('language', language.value);
      // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน url
      const url = new URL(location.href);
      // เรียก url.searchParams.set() โดยส่ง “action”, “settings”
      url.searchParams.set('action','settings');
      // พาผู้ใช้ไปยังหน้าที่ระบุใน url.href
      location.assign(url.href);
    };
  }
  // เก็บ ออบเจ็กต์ที่รวม t, error, initialize, locale, format ไว้ใน window.UniGoPreferences
  window.UniGoPreferences = { t, error, initialize, locale: root.lang === 'en' ? 'en-GB' : 'th-TH', format(parts, ...values) { let index = 0; return t(parts.join('{}')).replace(/\{\}/g, () => String(values[index++])); } };
})();
