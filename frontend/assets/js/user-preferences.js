(() => {
  const root = document.documentElement;
  function read(key, fallback) { try { return localStorage.getItem('unigo.ui.' + key) || fallback; } catch { return fallback; } }
  function save(key, value) { try { localStorage.setItem('unigo.ui.' + key, value); } catch {} }
  root.dataset.userTheme = read('theme', 'light') === 'dark' ? 'dark' : 'light';
  root.lang = read('language', 'th') === 'en' ? 'en' : 'th';
  const t = text => root.lang === 'en' ? window.UniGoEnglish?.[text] ?? text : text;
  function error(e) {
    const messages = { MAIL_UNAVAILABLE:'ส่งลิงก์ยืนยันไม่สำเร็จ', CURRENT_PASSWORD_INVALID:'รหัสผ่านปัจจุบันไม่ถูกต้อง', EMAIL_UNAVAILABLE:'ไม่สามารถใช้อีเมลนี้ได้', INVALID_VERIFICATION:'ลิงก์ไม่ถูกต้องหรือหมดอายุ', INVALID_EMAIL:'กรุณากรอกอีเมลให้ถูกต้อง', PASSWORD_REQUIRED:'กรุณากรอกรหัสผ่านปัจจุบัน', CONFIRM_REQUIRED:'ยืนยันการปิดบัญชี', PRIVILEGED_ACCOUNT:'ผู้ดูแลระบบปิดบัญชีที่นี่ไม่ได้', EMAIL_UNCHANGED:'กรุณาใช้อีเมลใหม่' };
    return t(messages[e?.code] || ({401:'กรุณาเข้าสู่ระบบใหม่',429:'ส่งคำขอบ่อยเกินไป'})[e?.status] || 'ทำรายการไม่สำเร็จ');
  }
  function initialize() {
    // Called by the parser before deferred page scripts render account or catalog content.
    if (root.lang === 'en') {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement?.closest('script,style,textarea')) continue;
        const source = node.data.trim().replace(/\s+/g, ' ');
        if (Object.hasOwn(window.UniGoEnglish, source)) {
          const option = node.parentElement;
          if (option.tagName === 'OPTION' && !option.hasAttribute('value')) option.value = option.textContent;
          node.data = node.data.replace(node.data.trim(), t(source));
        }
      }
      for (const attr of ['aria-label','title','placeholder','alt']) {
        for (const el of document.querySelectorAll('[' + attr + ']')) {
          const value = el.getAttribute(attr);
          if (window.UniGoEnglish[value]) el.setAttribute(attr,t(value));
        }
      }
    }
    const theme = document.getElementById('user-theme'), language = document.getElementById('user-language');
    if (!theme || !language) return;
    theme.value = root.dataset.userTheme;
    language.value = root.lang;
    theme.onchange = () => { root.dataset.userTheme = theme.value; save('theme',theme.value); };
    language.onchange = () => {
      save('language', language.value);
      const url = new URL(location.href);
      url.searchParams.set('action','settings');
      location.assign(url.href);
    };
  }
  window.UniGoPreferences = { t, error, initialize, locale: root.lang === 'en' ? 'en-GB' : 'th-TH', format(parts, ...values) { let index = 0; return t(parts.join('{}')).replace(/\{\}/g, () => String(values[index++])); } };
})();
