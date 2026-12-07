// โหลดป๊อปอัปตั้งค่าชุดเดียวกันบนหน้าปัจจุบันเมื่อเริ่มใช้งาน
(function () {
  const scriptUrl = document.currentScript.src;
  let loading = null;

  function loadScript(name) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL(name, scriptUrl).href;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error('โหลดการตั้งค่าไม่สำเร็จ')); };
      document.head.append(script);
    });
  }

  function loadStyles() {
    const href = new URL('../css/peak-pages.css', scriptUrl).href;
    if ([...document.styleSheets].some(sheet => sheet.href === href)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      link.onerror = () => { link.remove(); reject(new Error('โหลดหน้าตาการตั้งค่าไม่สำเร็จ')); };
      const theme = document.querySelector('link[href$="user-theme.css"]');
      document.head.insertBefore(link, theme);
    });
  }

  async function load() {
    if (window.UniGoProfileSettings) return;
    if (!loading) {
      loading = (async () => {
        const [response] = await Promise.all([
          fetch(new URL('../templates/account-dialogs.html', scriptUrl)), loadStyles()
        ]);
        if (!response.ok) throw new Error('โหลดการตั้งค่าไม่สำเร็จ');
        const template = document.createElement('template');
        template.innerHTML = await response.text();
        document.body.append(template.content);
        await loadScript('settings.js');
        await loadScript('account-actions.js');
        await loadScript('account-security.js');
      })().catch(error => { loading = null; throw error; });
    }
    await loading;
  }

  window.UniGoSettingsShell = { load };
  if (new URL(window.location.href).searchParams.get('action') === 'settings') {
    document.addEventListener('DOMContentLoaded', () => load().catch(error => window.alert(error.message)), { once: true });
  }
}());
