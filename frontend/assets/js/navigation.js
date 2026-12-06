// เมนูซ้ายและเมนูบัญชีใช้รายการและไอคอนชุดเดียวกันทุกหน้า
(function () {
  const navigation = document.querySelector('.navigation');
  const menuToggle = document.querySelector('.menu-area .menu-toggle');
  const settingsMenu = document.querySelector('.menu-area .settings-menu');
  const routeConfig = window.UniGoRoutes;
  if (!navigation || !menuToggle || !settingsMenu || !routeConfig) return;
  const profileModalAvailable = Boolean(document.querySelector('#profile-layout'));
  const currentPath = decodeURIComponent(window.location.pathname.split('/').pop() || '');

  // ไฟล์แรกเป็นไอคอนเส้น ไฟล์ที่สองเป็นไอคอนทึบเมื่อเปิดหน้านั้น
  const navItems = [
    ['home', 'หน้าหลัก', 'home-outline.svg', 'home.svg'],
    ['portfolio', 'ศูนย์รวมพอร์ตโฟลิโอ', 'portfolio.svg', 'portfolio-active.svg'],
    ['university', 'สำรวจมหาวิทยาลัย', 'university.svg', 'university-active.svg'],
    ['exams', 'คลังข้อสอบ', 'exam.svg', 'exam-active.svg'],
    ['chat', 'แชท', 'chat-outline-figma.svg', 'chat-figma.png'],
    ['profile', 'โปรไฟล์'],
  ];

  // วาดโครงเมนูเหมือนกัน และเลือกสถานะจาก URL แทนการกำหนดแยกในแต่ละหน้า
  navigation.replaceChildren();
  navItems.forEach(([key, label, outline, filled]) => {
    const active = decodeURIComponent(routeConfig[key].split('?')[0]) === currentPath;
    const link = document.createElement('a');
    link.className = 'nav-link';
    link.href = routeConfig[key];
    link.dataset.routeKey = key;
    link.setAttribute('aria-label', label);
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    const icon = document.createElement('span');
    icon.className = 'nav-icon';
    if (key === 'profile') {
      const avatar = document.createElement('span');
      avatar.className = 'avatar avatar-user avatar-small';
      avatar.setAttribute('data-current-user-avatar', '');
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = 'U';
      icon.append(avatar);
      const profile = window.UniGoProfileStore?.getState().profile;
      if (profile) window.UniGoPublicProfiles?.renderAvatar(avatar, profile);
    } else {
      const image = document.createElement('img');
      image.src = 'assets/icons/' + (active ? filled : outline);
      image.alt = '';
      icon.append(image);
    }
    const text = document.createElement('span');
    text.className = 'nav-label';
    text.textContent = label;
    link.append(icon, text);
    navigation.append(link);
  });

  // เมนูบัญชีมีเพียงสองคำสั่ง ไม่มีเส้นคั่น และใช้ชนิดปุ่มเดียวกันทุกหน้า
  settingsMenu.replaceChildren();
  [['settings', 'ตั้งค่า'], ['logout', 'ออกจากระบบ']].forEach(([action, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.dataset.menuAction = action;
    button.textContent = label;
    settingsMenu.append(button);
  });
  const menuItems = [...settingsMenu.querySelectorAll('[data-menu-action]')];
  const menuIcon = document.createElement('img');
  menuIcon.src = 'assets/icons/menu.svg';
  menuIcon.alt = '';
  menuToggle.replaceChildren(menuIcon);

  // เปิดเมนูบัญชีจากหน้า Jan แล้วส่งต่อ Settings ไปยัง modal ของ Profile
  function openAccountSettings(opener) {
    if (profileModalAvailable && window.UniGoProfileSettings) {
      window.UniGoProfileSettings.open(opener);
      return;
    }
    window.location.assign(getAccountMenuRoute('settings'));
  }

  // ออกจากระบบและกลับไปยังหน้าเข้าสู่ระบบ (index.html)
  async function openAccountLogout() {
    try {
      await window.UniGoAccount?.logout();
      window.location.assign(routeConfig.login || 'index.html');
    } catch {
      if (window.UniGoProfile?.showStatus) {
        window.UniGoProfile.showStatus('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    }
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
