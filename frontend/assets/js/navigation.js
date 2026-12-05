// จัดการเมนูบัญชีร่วมกันในทุกหน้าที่มี Sidebar
(function () {
  const menuToggle = document.querySelector('#menu-toggle');
  const settingsMenu = document.querySelector('#settings-menu');
  if (!menuToggle || !settingsMenu) return;
  const menuItems = [...settingsMenu.querySelectorAll('[data-menu-action]')];

  // เปิดหรือปิดเมนูพร้อมซิงก์ aria-expanded
  function setMenuOpen(open, restoreFocus = false) {
    settingsMenu.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    if (restoreFocus) menuToggle.focus();
    if (open) menuItems[0]?.focus();
  }

  // เปิด Settings หรือกล่อง Logout ของ currentUser เสมอ
  function handleMenuAction(event) {
    const action = event.currentTarget.dataset.menuAction;
    setMenuOpen(false);
    if (action === 'settings') {
      if (window.UniGoProfileSettings) window.UniGoProfileSettings.open(menuToggle);
      else window.location.assign('profile.html?action=settings');
      return;
    }
    if (action === 'logout') {
      if (window.UniGoAccountActions) window.UniGoAccountActions.openLogout(menuToggle);
      else window.location.assign('profile.html?action=logout');
    }
  }

  // รองรับการเปิดเมนูและเลื่อนคำสั่งด้วยแป้นพิมพ์
  function handleMenuKeydown(event) {
    if (event.key === 'Escape' && !settingsMenu.hidden) {
      event.preventDefault();
      setMenuOpen(false, true);
      return;
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && event.target === menuToggle) {
      event.preventDefault();
      setMenuOpen(true);
      return;
    }
    const currentIndex = menuItems.indexOf(event.target);
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % menuItems.length;
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + menuItems.length) % menuItems.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = menuItems.length - 1;
    else return;
    event.preventDefault();
    menuItems[nextIndex].focus();
  }

  menuToggle.addEventListener('click', () => setMenuOpen(settingsMenu.hidden));
  menuItems.forEach((item) => item.addEventListener('click', handleMenuAction));
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.menu-area') && !settingsMenu.hidden) setMenuOpen(false);
  });
  document.addEventListener('keydown', handleMenuKeydown);
}());
