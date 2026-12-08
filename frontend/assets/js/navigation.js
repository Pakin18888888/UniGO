// สารบัญฟังก์ชันในไฟล์นี้
// แสดงผลและสร้างส่วนหน้าจอ
//   renderAccountFields
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openAccountSettings, openAccountLogout, handleMenuAction, handleMenuKeydown
// อ่านข้อมูลและเรียก API
//   getAccountMenuRoute
// บันทึกและเปลี่ยนข้อมูล
//   setMenuOpen

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// เมนูซ้ายและเมนูบัญชีใช้รายการและไอคอนชุดเดียวกันทุกหน้า
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “.navigation” จาก document แล้วเก็บไว้ใน navigation
  const navigation = document.querySelector('.navigation');
  // หาส่วนของหน้าเว็บที่ตรงกับ “.menu-area .menu-toggle” จาก document แล้วเก็บไว้ใน menuToggle
  const menuToggle = document.querySelector('.menu-area .menu-toggle');
  // หาส่วนของหน้าเว็บที่ตรงกับ “.menu-area .settings-menu” จาก document แล้วเก็บไว้ใน settingsMenu
  const settingsMenu = document.querySelector('.menu-area .settings-menu');
  // เก็บ ค่า window.UniGoRoutes ไว้ใน routeConfig
  const routeConfig = window.UniGoRoutes;
  // ถ้า !navigation หรือ !menuToggle หรือ settingsMenu เป็นค่าว่างหรือ false หรือ routeConfig เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!navigation || !menuToggle || !settingsMenu || !routeConfig) return;
  // เรียก decodeURIComponent() โดยส่ง window.location.pathname.split('/').pop() || '' แล้วเก็บผลไว้ใน currentPath
  const currentPath = decodeURIComponent(window.location.pathname.split('/').pop() || '');
  // หาส่วนของหน้าเว็บที่ตรงกับ “.topbar-actions” จาก document แล้วเก็บไว้ใน topbarActions
  const topbarActions = document.querySelector('.topbar-actions');
  // ถ้า topbarActions เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (topbarActions) {
    // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน chatShortcut
    const chatShortcut = document.createElement('a');
    // กำหนดคลาสให้ chatShortcut เพื่อใช้จัดหน้าตาด้วย CSS
    chatShortcut.className = 'mobile-chat-shortcut';
    // กำหนดลิงก์ของ chatShortcut เป็น ค่า routeConfig.chat
    chatShortcut.href = routeConfig.chat;
    // กำหนดคุณสมบัติ “aria-label” ของ chatShortcut เป็น uiText('แชท')
    chatShortcut.setAttribute('aria-label', uiText('แชท'));
    // เก็บ decodeURIComponent(routeConfig.chat.split('?')[0]) === currentPath ไว้ใน chatActive
    const chatActive = decodeURIComponent(routeConfig.chat.split('?')[0]) === currentPath;
    // ถ้า chatActive เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (chatActive) chatShortcut.setAttribute('aria-current', 'page');
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน chatIcon
    const chatIcon = document.createElement('img');
    // กำหนดลิงก์ของ chatIcon เป็น ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...}
    chatIcon.src = `assets/icons/${chatActive ? 'chat2-active.svg' : 'chat2.svg'}`;
    // เก็บ “” ไว้ใน chatIcon.alt
    chatIcon.alt = '';
    // เพิ่ม chatIcon ลงใน chatShortcut
    chatShortcut.append(chatIcon);
    // เพิ่ม chatShortcut ลงใน topbarActions
    topbarActions.append(chatShortcut);
  }
  // เรียก Boolean() โดยส่ง document.querySelector('#profile-layout') แล้วเก็บผลไว้ใน profileModalAvailable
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
  // ทำคำสั่งด้านในทีละรายการของ navItems
  navItems.forEach(([key, label, outline, filled]) => {
    // เก็บ decodeURIComponent(routeConfig[key].split('?')[0]) === currentPath ไว้ใน active
    const active = decodeURIComponent(routeConfig[key].split('?')[0]) === currentPath;
    // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
    const link = document.createElement('a');
    // กำหนดคลาสให้ link เพื่อใช้จัดหน้าตาด้วย CSS
    link.className = 'nav-link';
    // กำหนดลิงก์ของ link เป็น ค่า routeConfig[key]
    link.href = routeConfig[key];
    // เก็บค่าจาก key ไว้ใน link.dataset.routeKey
    link.dataset.routeKey = key;
    // กำหนดคุณสมบัติ “aria-label” ของ link เป็น uiText(label)
    link.setAttribute('aria-label', uiText(label));
    // สลับคลาส “active” ของ link เพื่ออัปเดตหน้าตาหรือสถานะ
    link.classList.toggle('active', active);
    // ถ้า active เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (active) link.setAttribute('aria-current', 'page');
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน icon
    const icon = document.createElement('span');
    // กำหนดคลาสให้ icon เพื่อใช้จัดหน้าตาด้วย CSS
    icon.className = 'nav-icon';
    // ถ้า key เท่ากับ “profile” ให้ทำคำสั่งในเงื่อนไขนี้
    if (key === 'profile') {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
      const avatar = document.createElement('span');
      // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
      avatar.className = 'avatar avatar-user avatar-small';
      // กำหนดคุณสมบัติ “data-current-user-avatar” ของ avatar เป็น “”
      avatar.setAttribute('data-current-user-avatar', '');
      // กำหนดคุณสมบัติ “aria-hidden” ของ avatar เป็น “true”
      avatar.setAttribute('aria-hidden', 'true');
      // ใส่ “U” เป็นข้อความที่แสดงใน avatar
      avatar.textContent = 'U';
      // เพิ่ม avatar ลงใน icon
      icon.append(avatar);
      // เก็บ “true” ไว้ใน avatar.dataset.currentAccountAvatar
      avatar.dataset.currentAccountAvatar = 'true';
    } else {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น 'assets/icons/' + (active ? filled : outline)
      image.src = 'assets/icons/' + (active ? filled : outline);
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // เพิ่ม image ลงใน icon
      icon.append(image);
    }
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน text
    const text = document.createElement('span');
    // กำหนดคลาสให้ text เพื่อใช้จัดหน้าตาด้วย CSS
    text.className = 'nav-label';
    // ใส่ เรียก uiText() โดยส่ง label เป็นข้อความที่แสดงใน text
    text.textContent = uiText(label);
    // เพิ่ม icon, text ลงใน link
    link.append(icon, text);
    // เพิ่ม link ลงใน navigation
    navigation.append(link);
  });

  // Start one server-verified identity/profile load before feed and page feature scripts run.
  // อัปเดตชื่อและรูปโปรไฟล์จากบัญชีปัจจุบัน
  function renderAccountFields(account, status = account?.user ? 'authenticated' : 'guest') {
    // ค่าที่รับมา: account = ข้อมูลบัญชีที่ระบบยืนยันแล้ว / status

    // เก็บ account?.profile ถ้าเป็นค่าว่างหรือ false จึงใช้ null ไว้ใน profile
    const profile = account?.profile || null;
    // เก็บค่าจาก status ไว้ใน document.body.dataset.identityState
    document.body.dataset.identityState = status;
    // เก็บ account?.user?.role ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน document.body.dataset.accountRole
    document.body.dataset.accountRole = account?.user?.role || '';
    // เก็บ ค่าที่เลือกตามเงื่อนไข profile เป็นจริงหรือมีค่า ไว้ใน document.body.dataset.onboardingComplete
    document.body.dataset.onboardingComplete = profile ? String(Boolean(profile.onboardingCompletedAt)) : '';
    // ถ้า menuToggle เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (menuToggle) {
      // เก็บ profile?.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ account?.user?.username ไว้ใน label
      const label = profile?.displayName || account?.user?.username;
      // กำหนดคุณสมบัติ “aria-label” ของ menuToggle เป็น label ? uiFormat`เมนูบัญชี ${label}` : uiText('เมนูบัญชี')
      menuToggle.setAttribute('aria-label', label ? uiFormat`เมนูบัญชี ${label}` : uiText('เมนูบัญชี'));
    }
    // หาส่วนของหน้าเว็บที่ตรงกับ “[data-account-load-status]” จาก document แล้วเก็บไว้ใน statusNode
    const statusNode = document.querySelector('[data-account-load-status]');
    // ถ้า statusNode เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (statusNode) {
      // ใส่ ค่าที่เลือกตามเงื่อนไข status เท่ากับ “pending” เป็นข้อความที่แสดงใน statusNode
      statusNode.textContent = status === 'pending'
        ? uiText('กำลังตรวจสอบบัญชี')
        : status === 'authenticated'
          ? uiText('ยืนยันบัญชีแล้ว')
          : status === 'unavailable'
            ? uiText('ตรวจสอบบัญชีไม่ได้ กรุณาลองใหม่')
            : uiText('กำลังใช้งานในฐานะผู้เยี่ยมชม');
    }
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-name]')
    document.querySelectorAll('[data-current-user-name]').forEach((element) => {
      // ใส่ profile?.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าที่เลือกตามเงื่อนไข account?.user เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน element
      element.textContent = profile?.displayName || (account?.user ? account.user.username : '');
    });
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-username]')
    document.querySelectorAll('[data-current-user-username]').forEach((element) => {
      // ใส่ ค่าที่เลือกตามเงื่อนไข account?.user?.username เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน element
      element.textContent = account?.user?.username ? `@${account.user.username}` : '';
    });
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-education]')
    document.querySelectorAll('[data-current-user-education]').forEach((element) => {
      // เก็บ ออบเจ็กต์ที่รวม school, university, general ไว้ใน labels
      const labels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
      // ใส่ เรียก uiText() โดยส่ง labels[profile?.educationType] || '' เป็นข้อความที่แสดงใน element
      element.textContent = uiText(labels[profile?.educationType] || '');
    });
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-current-user-bio]')
    document.querySelectorAll('[data-current-user-bio]').forEach((element) => {
      // ใส่ profile?.bio ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน element
      element.textContent = profile?.bio || '';
    });
  }

  // เก็บ “pending” ไว้ใน document.body.dataset.identityState
  document.body.dataset.identityState = 'pending';
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน identityStatus
  const identityStatus = document.createElement('span');
  // กำหนดคลาสให้ identityStatus เพื่อใช้จัดหน้าตาด้วย CSS
  identityStatus.className = 'visually-hidden';
  // เก็บ “true” ไว้ใน identityStatus.dataset.accountLoadStatus
  identityStatus.dataset.accountLoadStatus = 'true';
  // กำหนดคุณสมบัติ “role” ของ identityStatus เป็น “status”
  identityStatus.setAttribute('role', 'status');
  // กำหนดคุณสมบัติ “aria-live” ของ identityStatus เป็น “polite”
  identityStatus.setAttribute('aria-live', 'polite');
  document.querySelector('.menu-area')?.append(identityStatus);
  // เก็บ ค่าที่เลือกตามเงื่อนไข window.UniGoAuth เป็นจริงหรือมีค่า ไว้ใน window.UniGoAccountReady
  window.UniGoAccountReady = window.UniGoAuth
    ? window.UniGoAuth.getCurrentAccount({ allowGuest: true })
    : Promise.resolve(null);
  // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
  window.UniGoAccountReady.then(renderAccountFields).catch(() => {
    // เรียก renderAccountFields() เพื่อStart one server-verified identity/profile load before feed and page feature scripts run. อัปเดตชื่อและรูปโปรไฟล์จากบัญชีปัจจุบัน
    renderAccountFields(null, 'unavailable');
  });
  // เมื่อเกิดเหตุการณ์ unigo-account-state-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-account-state-change', (event) => {
    // ถ้า event.detail?.status เท่ากับ “authenticated” และ event.detail.user เป็นจริงหรือมีค่า และ event.detail.profile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.detail?.status === 'authenticated' && event.detail.user && event.detail.profile) {
      // เรียก renderAccountFields() เพื่อStart one server-verified identity/profile load before feed and page feature scripts run. อัปเดตชื่อและรูปโปรไฟล์จากบัญชีปัจจุบัน
      renderAccountFields({ user: event.detail.user, profile: event.detail.profile });
    } else if (event.detail?.status === 'guest') {
      // เรียก renderAccountFields() เพื่อStart one server-verified identity/profile load before feed and page feature scripts run. อัปเดตชื่อและรูปโปรไฟล์จากบัญชีปัจจุบัน
      renderAccountFields(null);
    } else {
      // เรียก renderAccountFields() เพื่อStart one server-verified identity/profile load before feed and page feature scripts run. อัปเดตชื่อและรูปโปรไฟล์จากบัญชีปัจจุบัน
      renderAccountFields(null, event.detail?.status || 'pending');
    }
  });

  // เมนูบัญชีมีเพียงสองคำสั่ง ไม่มีเส้นคั่น และใช้ชนิดปุ่มเดียวกันทุกหน้า
  settingsMenu.replaceChildren();
  // ทำคำสั่งด้านในทีละรายการของ [['settings', 'ตั้งค่า'], ['logout', 'ออกจากระบบ']]
  [['settings', 'ตั้งค่า'], ['logout', 'ออกจากระบบ']].forEach(([action, label]) => {
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // กำหนดคุณสมบัติ “role” ของ button เป็น “menuitem”
    button.setAttribute('role', 'menuitem');
    // เก็บค่าจาก action ไว้ใน button.dataset.menuAction
    button.dataset.menuAction = action;
    // ใส่ เรียก uiText() โดยส่ง label เป็นข้อความที่แสดงใน button
    button.textContent = uiText(label);
    // เพิ่ม button ลงใน settingsMenu
    settingsMenu.append(button);
  });
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน menuItems
  const menuItems = [...settingsMenu.querySelectorAll('[data-menu-action]')];
  // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน menuIcon
  const menuIcon = document.createElement('img');
  // กำหนดลิงก์ของ menuIcon เป็น “assets/icons/menu.svg”
  menuIcon.src = 'assets/icons/menu.svg';
  // เก็บ “” ไว้ใน menuIcon.alt
  menuIcon.alt = '';
  // แทนเนื้อหาเดิมของ menuToggle ด้วย menuIcon
  menuToggle.replaceChildren(menuIcon);

  // เปิดป๊อปอัปบนหน้าปัจจุบัน โดยไม่เปลี่ยนเส้นทางไปหน้าโปรไฟล์
  async function openAccountSettings(opener) {
    // ค่าที่รับมา: opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เรียก window.UniGoSettingsShell.load() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoSettingsShell.load();
      // เรียก window.UniGoProfileSettings.open() โดยส่ง opener
      window.UniGoProfileSettings.open(opener);
    } catch (error) {
      // เรียก window.alert() โดยส่ง error.message || uiText('เปิดการตั้งค่าไม่สำเร็จ กรุณาลองอีกครั้ง')
      window.alert(error.message || uiText('เปิดการตั้งค่าไม่สำเร็จ กรุณาลองอีกครั้ง'));
    }
  }

  // ออกจากระบบและกลับไปยังหน้าเข้าสู่ระบบ (index.html)
  async function openAccountLogout() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // ถ้า window.UniGoAuth?.logout เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!window.UniGoAuth?.logout) throw new Error(uiText('บัญชียังไม่พร้อมใช้งาน'));
      // เรียก window.UniGoAuth.logout() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAuth.logout();
      // พาผู้ใช้ไปยังหน้าที่ระบุใน routeConfig.login || 'index.html'
      window.location.assign(routeConfig.login || 'index.html');
    } catch {
      // ถ้า window.UniGoProfile?.showStatus เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (window.UniGoProfile?.showStatus) {
        // เรียก window.UniGoProfile.showStatus() โดยส่ง uiText('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง')
        window.UniGoProfile.showStatus(uiText('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง'));
      }
    }
  }

  // สร้างลิงก์เมนูบัญชีพร้อมหน้าที่จะกลับมา
  function getAccountMenuRoute(action) {
    // ค่าที่รับมา: action

    // เก็บ ค่า routeConfig[action] ไว้ใน route
    const route = routeConfig[action];
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `${route}&return=${encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search)}`;
  }

  // เปิดหรือปิดเมนูพร้อมซิงก์ aria-expanded
  function setMenuOpen(open, restoreFocus = false) {
    // ค่าที่รับมา: open / restoreFocus

    // ถ้า open มีค่าให้แสดง settingsMenu ถ้าค่าว่างหรือ false ให้ซ่อน
    settingsMenu.hidden = !open;
    // กำหนดคุณสมบัติ “aria-expanded” ของ menuToggle เป็น String(open)
    menuToggle.setAttribute('aria-expanded', String(open));
    // ถ้า restoreFocus เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (restoreFocus) menuToggle.focus();
    // ถ้า open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (open) menuItems[0]?.focus();
  }

  // เปิด Settings หรือกล่อง Logout ของ currentUser เสมอ
  function handleMenuAction(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // เก็บ ค่า event.currentTarget.dataset.menuAction ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าที่เลือกตามเงื่อนไข (event.currentTarget.href || '').includes('action=settings') เป็นจริงหรือมีค่า ไว้ใน action
    const action = event.currentTarget.dataset.menuAction
      || ((event.currentTarget.href || '').includes('action=settings') ? 'settings' : 'logout');
    // เรียก setMenuOpen() เพื่อเปิดหรือปิดเมนูพร้อมซิงก์ aria-expanded
    setMenuOpen(false);
    // ถ้า action เท่ากับ “settings” ให้ทำคำสั่งในเงื่อนไขนี้
    if (action === 'settings') {
      // เรียก openAccountSettings() เพื่อเปิดป๊อปอัปบนหน้าปัจจุบัน โดยไม่เปลี่ยนเส้นทางไปหน้าโปรไฟล์
      openAccountSettings(menuToggle);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า action เท่ากับ “logout” ให้ทำคำสั่งในเงื่อนไขนี้
    if (action === 'logout') {
      // เรียก openAccountLogout() เพื่อออกจากระบบและกลับไปยังหน้าเข้าสู่ระบบ (index.html)
      openAccountLogout(menuToggle);
    }
  }

  // รองรับการเปิดเมนูและเลื่อนคำสั่งด้วยแป้นพิมพ์
  function handleMenuKeydown(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // ถ้า event.key เท่ากับ “Escape” และ settingsMenu.hidden เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape' && !settingsMenu.hidden) {
      // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
      event.preventDefault();
      // เรียก setMenuOpen() เพื่อเปิดหรือปิดเมนูพร้อมซิงก์ aria-expanded
      setMenuOpen(false, true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า event.key เท่ากับ “ArrowDown” หรือ event.key เท่ากับ “ArrowUp” และ event.target เท่ากับ menuToggle ให้ทำคำสั่งในเงื่อนไขนี้
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && event.target === menuToggle) {
      // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
      event.preventDefault();
      // เรียก setMenuOpen() เพื่อเปิดหรือปิดเมนูพร้อมซิงก์ aria-expanded
      setMenuOpen(true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก menuItems.indexOf() โดยส่ง event.target แล้วเก็บผลไว้ใน currentIndex
    const currentIndex = menuItems.indexOf(event.target);
    // ถ้า currentIndex น้อยกว่า 0 ให้จบฟังก์ชันตรงนี้
    if (currentIndex < 0) return;
    // เก็บค่าจาก currentIndex ไว้ใน nextIndex
    let nextIndex = currentIndex;
    // ถ้า event.key เท่ากับ “ArrowDown” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % menuItems.length;
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + menuItems.length) % menuItems.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = menuItems.length - 1;
    else return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ย้ายจุดกรอกหรือจุดกดไปที่ menuItems[nextIndex] เพื่อให้ใช้งานต่อได้ทันที
    menuItems[nextIndex].focus();
  }

  // เมื่อกดที่ menuToggle ให้ทำคำสั่งในฟังก์ชันด้านใน
  menuToggle.addEventListener('click', () => setMenuOpen(settingsMenu.hidden));
  // ทำคำสั่งด้านในทีละรายการของ menuItems
  menuItems.forEach((item) => item.addEventListener('click', handleMenuAction));
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => {
    // ถ้า event.target.closest('.menu-area') เป็นค่าว่างหรือ false และ settingsMenu.hidden เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!event.target.closest('.menu-area') && !settingsMenu.hidden) setMenuOpen(false);
  });
  // เมื่อกดแป้นพิมพ์ที่ document ให้เรียก handleMenuKeydown() ต่อ
  document.addEventListener('keydown', handleMenuKeydown);
}());

// ให้ไอคอนตอบสนองเบา ๆ เมื่อกด ใช้ร่วมกับปุ่มที่สร้างเพิ่มภายหลังได้
(function () {
  // สร้าง WeakMap ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน animations
  const animations = new WeakMap();
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => {
    // เรียก event.target.closest() โดยส่ง “.save-button, .post-actions button, .portfolio-card-like, .p” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('.save-button, .post-actions button, .portfolio-card-like, .post-more, .menu-toggle');
    // ถ้า button เป็นค่าว่างหรือ false หรือ button.disabled เป็นจริงหรือมีค่า หรือ window.matchMedia('(prefers-reduced-motion: reduce)').matches เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!button || button.disabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // หาส่วนของหน้าเว็บที่ตรงกับ “img, svg” จาก button แล้วเก็บไว้ใน icon
    const icon = button.querySelector('img, svg');
    // ถ้า icon เป็นค่าว่างหรือ false หรือ typeof icon.animate ไม่เท่ากับ “function” ให้จบฟังก์ชันตรงนี้
    if (!icon || typeof icon.animate !== 'function') return;
    animations.get(icon)?.cancel();
    // เรียก animations.set() โดยส่ง icon, icon.animate([ { transform: 'scale(1)' }, { transform: 'scale(.82)', offset: .2 }, { transform:
    animations.set(icon, icon.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(.82)', offset: .2 },
      { transform: 'scale(1.18)', offset: .6 },
      { transform: 'scale(1)' }
    ], { duration: 260, easing: 'ease-out' }));
  }, true);
}());
