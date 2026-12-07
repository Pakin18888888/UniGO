var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// เมนูซ้ายและเมนูบัญชีใช้รายการและไอคอนชุดเดียวกันทุกหน้า
(function () {
  const navigation = document.querySelector('.navigation');
  const menuToggle = document.querySelector('.menu-area .menu-toggle');
  const settingsMenu = document.querySelector('.menu-area .settings-menu');
  const routeConfig = window.UniGoRoutes;
  if (!navigation || !menuToggle || !settingsMenu || !routeConfig) return;
  const currentPath = decodeURIComponent(window.location.pathname.split('/').pop() || '');
  const topbarActions = document.querySelector('.topbar-actions');
  if (topbarActions) {
    const chatShortcut = document.createElement('a');
    chatShortcut.className = 'mobile-chat-shortcut';
    chatShortcut.href = routeConfig.chat;
    chatShortcut.setAttribute('aria-label', uiText('แชท'));
    const chatActive = decodeURIComponent(routeConfig.chat.split('?')[0]) === currentPath;
    if (chatActive) chatShortcut.setAttribute('aria-current', 'page');
    const chatIcon = document.createElement('img');
    chatIcon.src = `assets/icons/${chatActive ? 'chat2-active.svg' : 'chat2.svg'}`;
    chatIcon.alt = '';
    chatShortcut.append(chatIcon);
    topbarActions.append(chatShortcut);
  }
  const profileModalAvailable = Boolean(document.querySelector('#profile-layout'));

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
    link.setAttribute('aria-label', uiText(label));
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
      avatar.dataset.currentAccountAvatar = 'true';
    } else {
      const image = document.createElement('img');
      image.src = 'assets/icons/' + (active ? filled : outline);
      image.alt = '';
      icon.append(image);
    }
    const text = document.createElement('span');
    text.className = 'nav-label';
    text.textContent = uiText(label);
    link.append(icon, text);
    navigation.append(link);
  });

  // Start one server-verified identity/profile load before feed and page feature scripts run.
  function renderAccountFields(account, status = account?.user ? 'authenticated' : 'guest') {
    const profile = account?.profile || null;
    document.body.dataset.identityState = status;
    document.body.dataset.accountRole = account?.user?.role || '';
    document.body.dataset.onboardingComplete = profile ? String(Boolean(profile.onboardingCompletedAt)) : '';
    if (menuToggle) {
      const label = profile?.displayName || account?.user?.username;
      menuToggle.setAttribute('aria-label', label ? uiFormat`เมนูบัญชี ${label}` : uiText('เมนูบัญชี'));
    }
    const statusNode = document.querySelector('[data-account-load-status]');
    if (statusNode) {
      statusNode.textContent = status === 'pending'
        ? uiText('กำลังตรวจสอบบัญชี')
        : status === 'authenticated'
          ? uiText('ยืนยันบัญชีแล้ว')
          : status === 'unavailable'
            ? uiText('ตรวจสอบบัญชีไม่ได้ กรุณาลองใหม่')
            : uiText('กำลังใช้งานในฐานะผู้เยี่ยมชม');
    }
    document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      element.textContent = profile?.displayName || (account?.user ? account.user.username : '');
    });
    document.querySelectorAll('[data-current-user-username]').forEach((element) => {
      element.textContent = account?.user?.username ? `@${account.user.username}` : '';
    });
    document.querySelectorAll('[data-current-user-education]').forEach((element) => {
      const labels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
      element.textContent = uiText(labels[profile?.educationType] || '');
    });
    document.querySelectorAll('[data-current-user-bio]').forEach((element) => {
      element.textContent = profile?.bio || '';
    });
  }

  document.body.dataset.identityState = 'pending';
  const identityStatus = document.createElement('span');
  identityStatus.className = 'visually-hidden';
  identityStatus.dataset.accountLoadStatus = 'true';
  identityStatus.setAttribute('role', 'status');
  identityStatus.setAttribute('aria-live', 'polite');
  document.querySelector('.menu-area')?.append(identityStatus);
  window.UniGoAccountReady = window.UniGoAuth
    ? window.UniGoAuth.getCurrentAccount({ allowGuest: true })
    : Promise.resolve(null);
  window.UniGoAccountReady.then(renderAccountFields).catch(() => {
    renderAccountFields(null, 'unavailable');
  });
  window.addEventListener('unigo-account-state-change', (event) => {
    if (event.detail?.status === 'authenticated' && event.detail.user && event.detail.profile) {
      renderAccountFields({ user: event.detail.user, profile: event.detail.profile });
    } else if (event.detail?.status === 'guest') {
      renderAccountFields(null);
    } else {
      renderAccountFields(null, event.detail?.status || 'pending');
    }
  });

  // เมนูบัญชีมีเพียงสองคำสั่ง ไม่มีเส้นคั่น และใช้ชนิดปุ่มเดียวกันทุกหน้า
  settingsMenu.replaceChildren();
  [['settings', 'ตั้งค่า'], ['logout', 'ออกจากระบบ']].forEach(([action, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.dataset.menuAction = action;
    button.textContent = uiText(label);
    settingsMenu.append(button);
  });
  const menuItems = [...settingsMenu.querySelectorAll('[data-menu-action]')];
  const menuIcon = document.createElement('img');
  menuIcon.src = 'assets/icons/menu.svg';
  menuIcon.alt = '';
  menuToggle.replaceChildren(menuIcon);

  // เปิดป๊อปอัปบนหน้าปัจจุบัน โดยไม่เปลี่ยนเส้นทางไปหน้าโปรไฟล์
  async function openAccountSettings(opener) {
    try {
      await window.UniGoSettingsShell.load();
      window.UniGoProfileSettings.open(opener);
    } catch (error) {
      window.alert(error.message || uiText('เปิดการตั้งค่าไม่สำเร็จ กรุณาลองอีกครั้ง'));
    }
  }

  // ออกจากระบบและกลับไปยังหน้าเข้าสู่ระบบ (index.html)
  async function openAccountLogout() {
    try {
      if (!window.UniGoAuth?.logout) throw new Error(uiText('บัญชียังไม่พร้อมใช้งาน'));
      await window.UniGoAuth.logout();
      window.location.assign(routeConfig.login || 'index.html');
    } catch {
      if (window.UniGoProfile?.showStatus) {
        window.UniGoProfile.showStatus(uiText('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง'));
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

// ให้ไอคอนตอบสนองเบา ๆ เมื่อกด ใช้ร่วมกับปุ่มที่สร้างเพิ่มภายหลังได้
(function () {
  const animations = new WeakMap();
  document.addEventListener('click', (event) => {
    const button = event.target.closest('.save-button, .post-actions button, .portfolio-card-like, .post-more, .menu-toggle');
    if (!button || button.disabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const icon = button.querySelector('img, svg');
    if (!icon || typeof icon.animate !== 'function') return;
    animations.get(icon)?.cancel();
    animations.set(icon, icon.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(.82)', offset: .2 },
      { transform: 'scale(1.18)', offset: .6 },
      { transform: 'scale(1)' }
    ], { duration: 260, easing: 'ease-out' }));
  }, true);
}());
