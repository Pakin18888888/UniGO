// จัดการเมนูบัญชีร่วมกันในทุกหน้าที่มี Sidebar
(function () {
  const menuToggle = document.querySelector('.menu-area .menu-toggle');
  const settingsMenu = document.querySelector('.menu-area .settings-menu');
  if (!menuToggle || !settingsMenu) return;
  const navigation = document.querySelector('.navigation');
  if (!navigation) return;
  const routeConfig = window.UniGoRoutes;
  if (!routeConfig) return;
  const menuHasActions = settingsMenu.querySelector('[data-menu-action], [role="menuitem"]');
  if (!menuHasActions) return;
  const menuItems = [...settingsMenu.querySelectorAll('[data-menu-action], [role="menuitem"]')];
  const menuActionItems = [...settingsMenu.querySelectorAll('[data-menu-action]')];
  const profileModalAvailable = Boolean(document.querySelector('#profile-layout'));

  // กำหนด active menu จาก URL ให้ตรงกันทุกหน้าหลัก
  const currentPath = decodeURIComponent(window.location.pathname.split('/').pop() || '');
  const currentRouteKey = Object.entries(routeConfig).find(([key, route]) => {
    if (key === 'settings' || key === 'logout') return false;
    const routePath = decodeURIComponent(route.split('?')[0]);
    return routePath === currentPath;
  })?.[0];
  const queryAction = new URLSearchParams(window.location.search).get('action');
  const activeKey = queryAction === 'settings' || queryAction === 'logout' ? 'profile' : currentRouteKey;
  const currentLink = [...document.querySelectorAll('.navigation .nav-link[href]')].find((link) => {
    const href = decodeURIComponent(link.getAttribute('href').split('?')[0]);
    return href === currentPath;
  });
  if (currentLink) {
    document.querySelectorAll('.navigation .nav-link.active, .navigation .nav-link[aria-current="page"]').forEach((link) => {
      if (link !== currentLink) {
        link.classList.remove('active');
        link.removeAttribute('aria-current');
      }
    });
    currentLink.classList.add('active');
    currentLink.setAttribute('aria-current', 'page');
  }
  if (queryAction === 'settings' || queryAction === 'logout') {
    const profileLink = [...document.querySelectorAll('.navigation .nav-link[href]')]
      .find((link) => decodeURIComponent(link.getAttribute('href').split('?')[0]) === routeConfig.profile);
    profileLink?.classList.add('active');
    profileLink?.setAttribute('aria-current', 'page');
  }

  // เติม fallback labels/icons เฉพาะเมื่อ HTML ยังไม่มีรายการปลายทาง
  const navItems = [
    ['home', 'หน้าหลัก', '<img src="assets/icons/home-outline.svg" alt="">'],
    ['portfolio', 'ศูนย์รวมพอร์ตโฟลิโอ', '<img src="assets/icons/portfolio.svg" alt="">'],
    ['university', 'สำรวจมหาวิทยาลัย', '<img src="assets/icons/university.svg" alt="">'],
    ['exams', 'คลังข้อสอบ', '<img src="assets/icons/exam.svg" alt="">'],
    ['chat', 'แชท', '<img src="assets/icons/chat-outline-figma.svg" alt="">'],
    ['profile', 'โปรไฟล์', '<span class="avatar avatar-user avatar-small" data-current-user-avatar aria-hidden="true">U</span>'],
  ];
  navItems.forEach(([key, label, icon]) => {
    const path = decodeURIComponent(routeConfig[key].split('?')[0]);
    const exists = [...navigation.querySelectorAll('.nav-link[href]')].some((link) => decodeURIComponent(link.getAttribute('href').split('?')[0]) === path);
    if (exists) return;
    const link = document.createElement('a');
    link.className = 'nav-link';
    link.href = routeConfig[key];
    link.setAttribute('data-route-key', key);
    if (key === activeKey) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
    const iconWrap = document.createElement('span');
    iconWrap.className = 'nav-icon';
    iconWrap.innerHTML = icon;
    const labelWrap = document.createElement('span');
    labelWrap.className = 'nav-label';
    labelWrap.textContent = label;
    link.append(iconWrap, labelWrap);
    navigation.append(link);
  });

  // เปิดเมนูบัญชีจากหน้า Jan แล้วส่งต่อ Settings ไปยัง modal ของ Profile
  function openAccountSettings(opener) {
    if (profileModalAvailable && window.UniGoProfileSettings) {
      window.UniGoProfileSettings.open(opener);
      return;
    }
    window.location.assign(getAccountMenuRoute('settings'));
  }

  // เปิดคำยืนยันออกจากระบบจาก Profile หรือส่งไปหน้า Profile เพื่อจัดการ
  function openAccountLogout(opener) {
    if (profileModalAvailable && window.UniGoAccountActions) {
      window.UniGoAccountActions.openLogout(opener);
      return;
    }
    window.location.assign(getAccountMenuRoute('logout'));
  }

  function getAccountMenuRoute(action) {
    const route = routeConfig[action];
    return `${route}&return=${encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search)}`;
  }

  // เปิดหรือปิดเมนูพร้อมซิงก์ aria-expanded
  function setMenuOpen(open, restoreFocus = false) {
    settingsMenu.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    if (restoreFocus) menuToggle.focus();
    if (open) menuItems[0]?.focus();
  }

  // เปิด Settings หรือกล่อง Logout ของ currentUser เสมอ
  function handleMenuAction(event) {
    const action = event.currentTarget.dataset.menuAction
      || ((event.currentTarget.href || '').includes('action=settings') ? 'settings' : 'logout');
    setMenuOpen(false);
    if (action === 'settings') {
      openAccountSettings(menuToggle);
      return;
    }
    if (action === 'logout') {
      openAccountLogout(menuToggle);
    }
  }

  // ให้ลิงก์ menu item ใช้ route config กลางและเติม return path จากหน้า
  menuItems.forEach((item) => {
    if (item.tagName !== 'A') return;
    if (profileModalAvailable) return;
    const action = item.dataset.menuAction || (item.href.includes('action=settings') ? 'settings' : 'logout');
    item.href = getAccountMenuRoute(action);
  });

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
  menuActionItems.forEach((item) => item.addEventListener('click', handleMenuAction));
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.menu-area') && !settingsMenu.hidden) setMenuOpen(false);
  });
  document.addEventListener('keydown', handleMenuKeydown);
}());
