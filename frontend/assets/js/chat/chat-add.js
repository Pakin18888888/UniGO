// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   friendRole
// บันทึกและเปลี่ยนข้อมูล
//   setStatus, setMode, createGroup
// อ่านข้อมูลและเรียก API
//   searchFailure, searchFriends
// แสดงผลและสร้างส่วนหน้าจอ
//   updateGroupSelectionStatus, createAvatar, renderFriends
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   startChat, toggleGroupMember, openModal, closeModal

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// ค้นหาผู้ใช้ที่ใช้งานอยู่ผ่าน Search API และเริ่มห้องผ่าน Server
(function () {
  // เก็บ ค่า window.UniGoChat ไว้ใน namespace
  const namespace = window.UniGoChat;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-add-overlay” จาก document แล้วเก็บไว้ใน overlay
  const overlay = document.querySelector('#chat-add-overlay');
  // หาส่วนของหน้าเว็บที่ตรงกับ “[role="dialog"]” จาก overlay แล้วเก็บไว้ใน dialog
  const dialog = overlay.querySelector('[role="dialog"]');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-add-open” จาก document แล้วเก็บไว้ใน openButton
  const openButton = document.querySelector('#chat-add-open');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-add-close” จาก document แล้วเก็บไว้ใน closeButton
  const closeButton = document.querySelector('#chat-add-close');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-friend-search” จาก document แล้วเก็บไว้ใน search
  const search = document.querySelector('#chat-friend-search');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-friend-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#chat-friend-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-friend-results” จาก document แล้วเก็บไว้ใน results
  const results = document.querySelector('#chat-friend-results');
  // เรียก Array.from() โดยส่ง document.querySelectorAll('[data-chat-create-mode]') แล้วเก็บผลไว้ใน modeButtons
  const modeButtons = Array.from(document.querySelectorAll('[data-chat-create-mode]'));
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-group-create-fields” จาก document แล้วเก็บไว้ใน groupFields
  const groupFields = document.querySelector('#chat-group-create-fields');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-group-name-input” จาก document แล้วเก็บไว้ใน groupName
  const groupName = document.querySelector('#chat-group-name-input');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-group-selection-status” จาก document แล้วเก็บไว้ใน groupSelectionStatus
  const groupSelectionStatus = document.querySelector('#chat-group-selection-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-group-selected-users” จาก document แล้วเก็บไว้ใน selectedList
  const selectedList = document.querySelector('#chat-group-selected-users');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-group-create-footer” จาก document แล้วเก็บไว้ใน groupFooter
  const groupFooter = document.querySelector('#chat-group-create-footer');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-group-create-button” จาก document แล้วเก็บไว้ใน groupCreateButton
  const groupCreateButton = document.querySelector('#chat-group-create-button');
  // เก็บ null ไว้ใน returnFocus
  let returnFocus = null;
  // เก็บ 0 ไว้ใน searchRequestId
  let searchRequestId = 0;
  // เก็บ false ไว้ใน openingFriend
  let openingFriend = false;
  // เก็บ 0 ไว้ใน modalVersion
  let modalVersion = 0;
  // เก็บ null ไว้ใน searchTimer
  let searchTimer = null;
  // เก็บ “direct” ไว้ใน mode
  let mode = 'direct';
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน lastUsers
  let lastUsers = [];
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน selectedUsers
  const selectedUsers = new Map();

  // เลือกข้อความบทบาทของผู้ใช้ในรายการแชท
  function friendRole(friend) {
    // ค่าที่รับมา: friend = ผู้ใช้ที่เลือก

    // ส่ง ค่า friend.role ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[friend.educationType] ถ้าเป็นค่าว่างหรือ false จึงใช้ “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return friend.role || { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[friend.educationType] || '';
  }

  // แสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
  function setStatus(message, isError, diagnostic = null) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / isError = ระบุว่าเป็นข้อผิดพลาดหรือข้อความทั่วไป / diagnostic

    // นำค่า message ไปแสดงเป็นข้อความใน status
    status.textContent = message;
    // ถ้า message มีค่าให้แสดง status ถ้าค่าว่างหรือ false ให้ซ่อน
    status.hidden = !message;
    // สลับคลาส “is-error” ของ status เพื่ออัปเดตหน้าตาหรือสถานะ
    status.classList.toggle('is-error', Boolean(isError));
    // ถ้า diagnostic เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (diagnostic) {
      // เก็บ ค่า diagnostic.operation ไว้ใน status.dataset.operation
      status.dataset.operation = diagnostic.operation;
      // เก็บ ค่า diagnostic.method ไว้ใน status.dataset.method
      status.dataset.method = diagnostic.method;
      // เก็บ ค่า diagnostic.path ไว้ใน status.dataset.path
      status.dataset.path = diagnostic.path;
      // เรียก String() โดยส่ง diagnostic.status แล้วเก็บผลไว้ใน status.dataset.status
      status.dataset.status = String(diagnostic.status);
      // เก็บ ค่า diagnostic.code ไว้ใน status.dataset.errorCode
      status.dataset.errorCode = diagnostic.code;
    } else {
      // อ่าน ['operation', 'method', 'path', 'status', 'errorCode'] ทีละรายการแล้วทำคำสั่งในลูป
      for (const key of ['operation', 'method', 'path', 'status', 'errorCode']) delete status.dataset[key];
    }
  }

  // แสดงสาเหตุที่ค้นหาผู้ใช้ไม่สำเร็จ
  function searchFailure(error) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น

    // เรียก Number() โดยส่ง error?.status ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน statusCode
    const statusCode = Number(error?.status) || 0;
    // เก็บ ค่าที่เลือกตามเงื่อนไข ['/api/v1/users/search', '/api/v1/auth/me'].includes(error?.path) เป็นจริงหรือมีค่า ไว้ใน path
    const path = ['/api/v1/users/search', '/api/v1/auth/me'].includes(error?.path) ? error.path : '/api/v1/users/search';
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof error?.code เท่ากับ “string” และ /^[A-Z0-9_]{1,50}$/.test(error.code) เป็นจริงหรือมีค่า ไว้ใน code
    const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
      ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR');
    // เก็บ ออบเจ็กต์ที่รวม operation, method, path, status, code ไว้ใน diagnostic
    const diagnostic = { operation: 'user-search', method: 'GET', path, status: statusCode, code };
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
    // ถ้า error?.code เท่ากับ “CHAT_SERVICE_NOT_READY” หรือ error?.code เท่ากับ “CHAT_SEARCH_UNAVAILABLE” ให้ส่ง uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อมเชื่อมต่อ') กลับไปทันที
    if (error?.code === 'CHAT_SERVICE_NOT_READY' || error?.code === 'CHAT_SEARCH_UNAVAILABLE') return uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อมเชื่อมต่อ');
    // ถ้า statusCode เท่ากับ 401 ให้ส่ง uiText('กรุณาเข้าสู่ระบบใหม่ก่อนค้นหาผู้ใช้') กลับไปทันที
    if (statusCode === 401) return uiText('กรุณาเข้าสู่ระบบใหม่ก่อนค้นหาผู้ใช้');
    // ถ้า statusCode เท่ากับ 403 ให้ส่ง uiText('บัญชีนี้ไม่มีสิทธิ์ค้นหาผู้ใช้') กลับไปทันที
    if (statusCode === 403) return uiText('บัญชีนี้ไม่มีสิทธิ์ค้นหาผู้ใช้');
    // ถ้า statusCode เท่ากับ 429 ให้ส่ง uiText('ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่') กลับไปทันที
    if (statusCode === 429) return uiText('ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่');
    // ถ้า statusCode ไม่น้อยกว่า 500 ให้ส่ง uiText('ระบบค้นหาผู้ใช้ขัดข้องชั่วคราว กรุณาลองใหม่') กลับไปทันที
    if (statusCode >= 500) return uiText('ระบบค้นหาผู้ใช้ขัดข้องชั่วคราว กรุณาลองใหม่');
    // ถ้า error?.code เท่ากับ “CHAT_BAD_RESPONSE” ให้ส่ง uiText('ระบบส่งข้อมูลผลค้นหาไม่ถูกต้อง') กลับไปทันที
    if (error?.code === 'CHAT_BAD_RESPONSE') return uiText('ระบบส่งข้อมูลผลค้นหาไม่ถูกต้อง');
    // ถ้า statusCode เท่ากับ 0 ให้ส่ง uiText('เชื่อมต่อระบบค้นหาผู้ใช้ไม่ได้ กรุณาตรวจสอบการเชื่อมต่อ') กลับไปทันที
    if (statusCode === 0) return uiText('เชื่อมต่อระบบค้นหาผู้ใช้ไม่ได้ กรุณาตรวจสอบการเชื่อมต่อ');
    // ส่ง เรียก uiText() โดยส่ง “ค้นหาผู้ใช้ไม่สำเร็จ กรุณาลองใหม่” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return uiText('ค้นหาผู้ใช้ไม่สำเร็จ กรุณาลองใหม่');
  }

  // อัปเดตชื่อสมาชิกที่เลือกและสถานะปุ่มสร้างกลุ่ม
  function updateGroupSelectionStatus() {
    // ใส่ ค่าที่เลือกตามเงื่อนไข selectedUsers.size เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน groupSelectionStatus
    groupSelectionStatus.textContent = selectedUsers.size ? uiFormat`เลือกสมาชิกแล้ว ${selectedUsers.size} คน` : uiText('เลือกสมาชิกอย่างน้อยหนึ่งคน');
    // ล้างเนื้อหาที่อยู่ภายใน selectedList
    selectedList.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ selectedUsers
    selectedUsers.forEach(friend => {
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน chip
      const chip = document.createElement('button');
      // เปลี่ยนชนิดของ chip เป็น “button”
      chip.type = 'button';
      // กำหนดคลาสให้ chip เพื่อใช้จัดหน้าตาด้วย CSS
      chip.className = 'chat-selected-chip';
      // เก็บ ค่า friend.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า friend.name ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า friend.username ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน name
      const name = friend.displayName || friend.name || friend.username || '';
      // กำหนดคุณสมบัติ “aria-label” ของ chip เป็น 'นำ ' + name + ' ออกจากสมาชิกที่เลือก'
      chip.setAttribute('aria-label', 'นำ ' + name + ' ออกจากสมาชิกที่เลือก');
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน label
      const label = document.createElement('span');
      // เรียก namespace.renderName() โดยส่ง label, name, friendRole(friend)
      namespace.renderName(label, name, friendRole(friend));
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน remove
      const remove = document.createElement('span'); remove.textContent = '×'; remove.setAttribute('aria-hidden', 'true');
      // เพิ่ม label, remove ลงใน chip
      chip.append(label, remove);
      // เมื่อกดที่ chip ให้ทำคำสั่งในฟังก์ชันด้านใน
      chip.addEventListener('click', () => { if (!openingFriend) toggleGroupMember(friend); });
      // เพิ่ม chip ลงใน selectedList
      selectedList.append(chip);
    });
    // กำหนดว่าจะแสดงหรือซ่อน selectedList ตาม mode !== 'group' ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ selectedUsers.size
    selectedList.hidden = mode !== 'group' || !selectedUsers.size;
    // เปิดหรือปิด groupCreateButton ตาม ค่าใน openingFriend ถ้าเป็นค่าว่างหรือ false จึงใช้ selectedUsers.size === 0 ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ groupName.value.trim()
    groupCreateButton.disabled = openingFriend || selectedUsers.size === 0 || !groupName.value.trim();
  }

  // สลับระหว่างเริ่มแชทส่วนตัวกับสร้างกลุ่ม
  function setMode(nextMode) {
    // ค่าที่รับมา: nextMode

    // เก็บ ค่าที่เลือกตามเงื่อนไข nextMode เท่ากับ “group” ไว้ใน mode
    mode = nextMode === 'group' ? 'group' : 'direct';
    // ทำคำสั่งด้านในทีละรายการของ modeButtons
    modeButtons.forEach((button) => {
      // เก็บ button.dataset.chatCreateMode === mode ไว้ใน active
      const active = button.dataset.chatCreateMode === mode;
      // สลับคลาส “is-selected” ของ button เพื่ออัปเดตหน้าตาหรือสถานะ
      button.classList.toggle('is-selected', active);
      // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(active)
      button.setAttribute('aria-pressed', String(active));
    });
    // กำหนดว่าจะแสดงหรือซ่อน groupFields ตาม mode !== 'group'
    groupFields.hidden = mode !== 'group';
    // เรียก uiText() โดยส่ง “พิมพ์ชื่อเล่นหรือชื่อผู้ใช้เพื่อค้นหา” แล้วเก็บผลไว้ใน search.placeholder
    search.placeholder = uiText('พิมพ์ชื่อเล่นหรือชื่อผู้ใช้เพื่อค้นหา');
    // กำหนดว่าจะแสดงหรือซ่อน groupSelectionStatus ตาม mode !== 'group'
    groupSelectionStatus.hidden = mode !== 'group';
    // กำหนดว่าจะแสดงหรือซ่อน groupFooter ตาม mode !== 'group'
    groupFooter.hidden = mode !== 'group';
    // กำหนดว่าจะแสดงหรือซ่อน selectedList ตาม mode !== 'group' ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ selectedUsers.size
    selectedList.hidden = mode !== 'group' || !selectedUsers.size;
    // ถ้า mode เท่ากับ “group” ให้ทำคำสั่งในเงื่อนไขนี้
    if (mode === 'group') updateGroupSelectionStatus();
    // เรียก renderFriends() เพื่อวาดเฉพาะรายชื่อที่ service คืนจาก friend list ของบัญชีปัจจุบัน
    renderFriends(lastUsers);
  }

  // สร้างรูปโปรไฟล์หรือใช้ตัวอักษรแทนเมื่อไม่มีรูป
  function createAvatar(friend) {
    // ค่าที่รับมา: friend = ผู้ใช้ที่เลือก

    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
    const avatar = document.createElement('span');
    // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
    avatar.className = 'chat-avatar chat-friend-avatar';
    // กำหนดคุณสมบัติ “aria-hidden” ของ avatar เป็น “true”
    avatar.setAttribute('aria-hidden', 'true');
    // เก็บ ค่า friend.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า friend.name ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า friend.username ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน name
    const name = friend.displayName || friend.name || friend.username || '';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน initials
    const initials = document.createElement('span');
    // ใส่ ค่า Array.from(String(name).trim())[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน initials
    initials.textContent = Array.from(String(name).trim())[0] || '';
    // เพิ่ม initials ลงใน avatar
    avatar.append(initials);
    // ถ้า typeof friend.avatarUrl เท่ากับ “string” และ friend.avatarUrl.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof friend.avatarUrl === 'string' && friend.avatarUrl.trim()) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น ค่า friend.avatarUrl
      image.src = friend.avatarUrl;
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // ตั้ง image.hidden เป็น true เพื่อซ่อนส่วนนี้
      image.hidden = true;
      // เมื่อเกิดเหตุการณ์ loadที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('load', () => { initials.hidden = true; image.hidden = false; });
      // เมื่อเกิดเหตุการณ์ errorที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('error', () => image.remove());
      // เพิ่ม image ลงใน avatar
      avatar.append(image);
    }
    // ส่งค่าใน avatar กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return avatar;
  }

  // เปิดห้องบุคคลผ่าน Server ซึ่งต้องคืนห้องเดิมเมื่อเคยเริ่มคุยแล้ว
  async function startChat(friend, button) {
    // ค่าที่รับมา: friend = ผู้ใช้ที่เลือก / button = ปุ่มที่ต้องอัปเดต

    // ถ้า openingFriend เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (openingFriend) return;
    // เก็บ true ไว้ใน openingFriend
    openingFriend = true;
    // เก็บค่าจาก modalVersion ไว้ใน requestVersion
    const requestVersion = modalVersion;
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // เก็บ “session” ไว้ใน stage
    let stage = 'session';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('กำลังตรวจสอบบัญชี…'), false);
      // รอเรียก namespace.service.getCurrentUser() และรอให้เสร็จ แล้วเก็บผลไว้ใน user
      const user = await namespace.service.getCurrentUser();
      // ถ้า user เป็นค่าว่างหรือ false หรือ user.id เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!user || !user.id) throw new Error(uiText('ไม่พบข้อมูลบัญชีปัจจุบัน'));
      // ถ้า requestVersion ไม่เท่ากับ modalVersion ให้จบฟังก์ชันตรงนี้
      if (requestVersion !== modalVersion) return;
      // เก็บ “create-room” ไว้ใน stage
      stage = 'create-room';
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('กำลังเปิดแชท…'), false);
      // รอเรียก namespace.service.openDirectChat() โดยส่ง user.id, friend.id และรอให้เสร็จ แล้วเก็บผลไว้ใน chat
      const chat = await namespace.service.openDirectChat(user.id, friend.id);
      // ถ้า chat เป็นค่าว่างหรือ false หรือ chat.id เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!chat || !chat.id) throw new Error(uiText('Server ไม่ได้ยืนยันห้องแชท'));
      // ถ้า requestVersion ไม่เท่ากับ modalVersion ให้จบฟังก์ชันตรงนี้
      if (requestVersion !== modalVersion) return;
      // เรียก namespace.list.openChat() โดยส่ง chat, user
      namespace.list.openChat(chat, user);
      // เรียก closeModal() เพื่อปิดหน้าต่างเริ่มแชทและคืนโฟกัส
      closeModal();
    } catch (error) {
      // ถ้า requestVersion ไม่เท่ากับ modalVersion ให้จบฟังก์ชันตรงนี้
      if (requestVersion !== modalVersion) return;
      // เรียก Number() โดยส่ง error?.status ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน statusCode
      const statusCode = Number(error?.status) || 0;
      // เก็บ ค่าที่เลือกตามเงื่อนไข typeof error?.code เท่ากับ “string” และ /^[A-Z0-9_]{1,50}$/.test(error.code) เป็นจริงหรือมีค่า ไว้ใน code
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
        ? error.code : (statusCode ? `HTTP_${statusCode}` : (stage === 'session' ? 'AUTH_REQUEST_FAILED' : 'CHAT_CREATE_FAILED'));
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedPaths
      const allowedPaths = ['/api/v1/auth/me', '/api/v1/chat/rooms'];
      // เก็บ ค่าที่เลือกตามเงื่อนไข allowedPaths.includes(error?.path) เป็นจริงหรือมีค่า ไว้ใน path
      const path = allowedPaths.includes(error?.path) ? error.path : (stage === 'session' ? '/api/v1/auth/me' : '/api/v1/chat/rooms');
      // เก็บ ออบเจ็กต์ที่รวม operation, method, path, status, code ไว้ใน diagnostic
      const diagnostic = { operation: stage === 'session' ? 'verify-chat-account' : 'create-direct-room', method: stage === 'session' ? 'GET' : 'POST', path, status: statusCode, code };
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
      window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(statusCode === 401 ? uiText('กรุณาเข้าสู่ระบบใหม่ก่อนเริ่มแชท')
        : statusCode === 403 ? uiText('บัญชีนี้ไม่มีสิทธิ์เริ่มแชท')
          : statusCode === 409 ? uiText('ห้องแชทนี้มีอยู่แล้ว กรุณารีเฟรชรายการ')
            : statusCode === 429 ? uiText('เริ่มแชทบ่อยเกินไป กรุณารอสักครู่')
              : statusCode >= 500 ? uiText('ระบบแชทขัดข้องชั่วคราว')
                : uiText('เริ่มแชทไม่ได้ กรุณาลองอีกครั้ง'), true, diagnostic);
    } finally {
      // เก็บ false ไว้ใน openingFriend
      openingFriend = false;
      // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      button.disabled = false;
    }
  }

  // สร้างกลุ่มจากชื่อและสมาชิกที่เลือก
  async function createGroup() {
    // ส่งสมาชิกจากรายชื่อที่เลือกไว้ แม้ผู้ใช้จะเปลี่ยนคำค้นระหว่างเลือกก็ตาม

    if (openingFriend) return;
    // ตัดช่องว่างหน้าและหลังข้อความใน groupName.value แล้วเก็บไว้ใน name
    const name = groupName.value.trim();
    // ถ้า name เป็นค่าว่างหรือ false หรือ name.length มากกว่า 150 หรือ selectedUsers.size เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!name || name.length > 150 || selectedUsers.size === 0) {
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('ระบุชื่อกลุ่มและเลือกสมาชิกอย่างน้อยหนึ่งคน'), true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ true ไว้ใน openingFriend
    openingFriend = true; updateGroupSelectionStatus();
    // เก็บค่าจาก modalVersion ไว้ใน requestVersion
    const requestVersion = modalVersion;
    // เก็บ “session” ไว้ใน stage
    let stage = 'session';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('กำลังตรวจสอบบัญชี…'), false);
      // รอเรียก namespace.service.getCurrentUser() และรอให้เสร็จ แล้วเก็บผลไว้ใน user
      const user = await namespace.service.getCurrentUser();
      // ถ้า user?.id เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!user?.id) throw new Error(uiText('ไม่พบข้อมูลบัญชีปัจจุบัน'));
      // ถ้า requestVersion ไม่เท่ากับ modalVersion ให้จบฟังก์ชันตรงนี้
      if (requestVersion !== modalVersion) return;
      // เก็บ “create-group” ไว้ใน stage
      stage = 'create-group';
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('กำลังสร้างกลุ่ม…'), false);
      // รอเรียก namespace.service.createGroupChat() โดยส่ง user.id, name, Array.from(selectedUsers.keys()) และรอให้เสร็จ แล้วเก็บผลไว้ใน chat
      const chat = await namespace.service.createGroupChat(user.id, name, Array.from(selectedUsers.keys()));
      // ถ้า chat?.id เป็นค่าว่างหรือ false หรือ requestVersion ไม่เท่ากับ modalVersion ให้จบฟังก์ชันตรงนี้
      if (!chat?.id || requestVersion !== modalVersion) return;
      // เรียก namespace.list.openChat() โดยส่ง chat, user
      namespace.list.openChat(chat, user);
      // เรียก closeModal() เพื่อปิดหน้าต่างเริ่มแชทและคืนโฟกัส
      closeModal();
    } catch (error) {
      // ถ้า requestVersion เท่ากับ modalVersion ให้ทำคำสั่งในเงื่อนไขนี้
      if (requestVersion === modalVersion) {
        // เรียก Number() โดยส่ง error?.status ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน statusCode
        const statusCode = Number(error?.status) || 0;
        // เก็บ ค่าที่เลือกตามเงื่อนไข typeof error?.code เท่ากับ “string” และ /^[A-Z0-9_]{1,50}$/.test(error.code) เป็นจริงหรือมีค่า ไว้ใน code
        const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
          ? error.code : (statusCode ? `HTTP_${statusCode}` : 'CHAT_CREATE_FAILED');
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowedPaths
        const allowedPaths = ['/api/v1/auth/me', '/api/v1/chat/rooms'];
        // เก็บ ค่าที่เลือกตามเงื่อนไข allowedPaths.includes(error?.path) เป็นจริงหรือมีค่า ไว้ใน path
        const path = allowedPaths.includes(error?.path) ? error.path : (stage === 'session' ? '/api/v1/auth/me' : '/api/v1/chat/rooms');
        // เก็บ ออบเจ็กต์ที่รวม operation, method, path, status, code ไว้ใน diagnostic
        const diagnostic = { operation: stage === 'session' ? 'verify-chat-account' : 'create-group-room', method: stage === 'session' ? 'GET' : 'POST', path, status: statusCode, code };
        // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
        window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
        // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
        setStatus(statusCode === 401 ? uiText('กรุณาเข้าสู่ระบบใหม่ก่อนสร้างกลุ่ม')
          : statusCode === 403 ? uiText('บัญชีนี้ไม่มีสิทธิ์สร้างกลุ่ม')
            : statusCode === 409 ? uiText('กลุ่มนี้มีอยู่แล้ว กรุณารีเฟรชรายการ')
              : statusCode === 429 ? uiText('สร้างกลุ่มบ่อยเกินไป กรุณารอสักครู่')
                : statusCode >= 500 ? uiText('ระบบแชทขัดข้องชั่วคราว')
                  : uiText('สร้างกลุ่มไม่ได้ กรุณาลองอีกครั้ง'), true, diagnostic);
      }
    } finally { openingFriend = false; updateGroupSelectionStatus(); }
  }

  // เพิ่มหรือนำสมาชิกออกจากรายชื่อที่จะสร้างกลุ่ม
  function toggleGroupMember(friend) {
    // ค่าที่รับมา: friend = ผู้ใช้ที่เลือก

    // เรียก String() โดยส่ง friend.id แล้วเก็บผลไว้ใน id
    const id = String(friend.id);
    // ถ้า selectedUsers.has(id) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (selectedUsers.has(id)) selectedUsers.delete(id);
    else selectedUsers.set(id, { ...friend, id });
    // เรียก updateGroupSelectionStatus() เพื่ออัปเดตชื่อสมาชิกที่เลือกและสถานะปุ่มสร้างกลุ่ม
    updateGroupSelectionStatus();
    // เรียก renderFriends() เพื่อวาดเฉพาะรายชื่อที่ service คืนจาก friend list ของบัญชีปัจจุบัน
    renderFriends(lastUsers);
  }

  // วาดเฉพาะรายชื่อที่ service คืนจาก friend list ของบัญชีปัจจุบัน
  function renderFriends(friends) {
    // ค่าที่รับมา: friends

    // ล้างเนื้อหาที่อยู่ภายใน results
    results.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ friends
    friends.forEach((friend) => {
      // ถ้า friend เป็นค่าว่างหรือ false หรือ friend.id เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!friend || !friend.id) return;
      // เรียก String() โดยส่ง friend.id แล้วเก็บผลไว้ใน id
      const id = String(friend.id);
      // เรียก selectedUsers.has() โดยส่ง id แล้วเก็บผลไว้ใน selected
      const selected = selectedUsers.has(id);
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button';
      // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
      button.className = 'chat-friend-row';
      // ถ้า mode เท่ากับ “group” ให้ทำคำสั่งในเงื่อนไขนี้
      if (mode === 'group') button.setAttribute('aria-pressed', String(selected));
      // เพิ่ม createAvatar(friend) ลงใน button
      button.append(createAvatar(friend));
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน copy
      const copy = document.createElement('span');
      // กำหนดคลาสให้ copy เพื่อใช้จัดหน้าตาด้วย CSS
      copy.className = 'chat-friend-copy';
      // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน name
      const name = document.createElement('strong');
      // เรียก namespace.renderName() โดยส่ง name, friend.displayName || friend.name || '', friendRole(friend)
      namespace.renderName(name, friend.displayName || friend.name || '', friendRole(friend));
      // เพิ่ม name ลงใน copy
      copy.append(name);
      // ถ้า typeof friend.username เท่ากับ “string” และ friend.username.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (typeof friend.username === 'string' && friend.username.trim()) {
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
        const username = document.createElement('span');
        // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน username
        username.textContent = `@${friend.username}`;
        // เพิ่ม username ลงใน copy
        copy.append(username);
      }
      // เพิ่ม copy ลงใน button
      button.append(copy);
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน action
      const action = document.createElement('span');
      // กำหนดคลาสให้ action เพื่อใช้จัดหน้าตาด้วย CSS
      action.className = 'chat-friend-action';
      // ใส่ ค่าที่เลือกตามเงื่อนไข mode เท่ากับ “group” เป็นข้อความที่แสดงใน action
      action.textContent = mode === 'group' ? (selected ? uiText('เลือกแล้ว') : uiText('เลือก')) : uiText('แชท');
      // เพิ่ม action ลงใน button
      button.append(action);
      // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
      button.addEventListener('click', () => mode === 'group' ? toggleGroupMember(friend) : startChat(friend, button));
      // เพิ่ม button ลงใน results
      results.append(button);
    });
  }

  // ค้นหาผู้ใช้ active ผ่าน API จริงโดยไม่รอให้รายการห้องแชทโหลดก่อน
  async function searchFriends() {
    // เก็บ ++searchRequestId ไว้ใน requestId
    const requestId = ++searchRequestId;
    // ตัดช่องว่างหน้าและหลังข้อความใน search.value แล้วเก็บไว้ใน query
    const query = search.value.trim();
    // ล้างเนื้อหาที่อยู่ภายใน results
    results.replaceChildren();
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน lastUsers
    lastUsers = [];
    // ถ้า namespace.service.isReady() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!namespace.service.isReady()) {
      // ตั้ง search.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      search.disabled = true;
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อมเชื่อมต่อ'), true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ตั้ง search.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    search.disabled = false;
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('กำลังค้นหาผู้ใช้…'), false);
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เตรียมตัวแปร friends ไว้รับค่าภายหลัง
      let friends;
      // ถ้า query เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (query) friends = await namespace.service.searchCurrentUserFriends(null, query);
      else {
        // รอส่งคำขอไป “/api/v1/users/recommendations?limit=5” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
        const payload = await window.UniGoApi.request('/api/v1/users/recommendations?limit=5');
        // ถ้า payload?.success ไม่เท่ากับ true หรือ Array.isArray(payload.data?.users) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (payload?.success !== true || !Array.isArray(payload.data?.users)) throw new Error('Invalid recommendations response');
        // เก็บ ค่า payload.data.users ไว้ใน friends
        friends = payload.data.users;
      }
      // ถ้า requestId ไม่เท่ากับ searchRequestId หรือ overlay.hidden เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
      if (requestId !== searchRequestId || overlay.hidden) return;
      // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(friends) เป็นจริงหรือมีค่า ไว้ใน items
      const items = Array.isArray(friends) ? friends.filter((person) => person && String(person.id) !== String(namespace.list.getCurrentUser()?.id || '')) : [];
      // เก็บค่าจาก items ไว้ใน lastUsers
      lastUsers = items;
      // เรียก renderFriends() เพื่อวาดเฉพาะรายชื่อที่ service คืนจาก friend list ของบัญชีปัจจุบัน
      renderFriends(items);
      // ถ้า items.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!items.length) setStatus(query ? uiText('ไม่พบผู้ใช้ที่ตรงกับคำค้น') : uiText('ยังไม่มีสมาชิกแนะนำในขณะนี้'), false);
      else setStatus('', false);
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ searchRequestId ให้จบฟังก์ชันตรงนี้
      if (requestId !== searchRequestId) return;
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(searchFailure(error), true, {
        operation: 'user-search', method: 'GET',
        path: ['/api/v1/users/search', '/api/v1/auth/me'].includes(error?.path) ? error.path : '/api/v1/users/search',
        status: Number(error?.status) || 0,
        code: typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code) ? error.code : (Number(error?.status) ? `HTTP_${Number(error.status)}` : 'NETWORK_OR_RESPONSE_ERROR'),
      });
    }
  }

  // เตรียมข้อมูลแล้วเปิดหน้าต่างเริ่มแชท
  function openModal() {
    // ปรับค่า modalVersion ด้วย += 1
    modalVersion += 1;
    // เก็บ ค่า document.activeElement ไว้ใน returnFocus
    returnFocus = document.activeElement;
    // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.hidden = false;
    // เพิ่มคลาส “chat-dialog-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.add('chat-dialog-open');
    // ล้างค่าที่กรอกในช่อง search
    search.value = '';
    // ล้างค่าที่กรอกในช่อง groupName
    groupName.value = '';
    // เรียก selectedUsers.clear()
    selectedUsers.clear(); lastUsers = [];
    // เรียก setMode() เพื่อสลับระหว่างเริ่มแชทส่วนตัวกับสร้างกลุ่ม
    setMode('direct'); updateGroupSelectionStatus();
    // เปิดหรือปิด search ตาม ค่าตรงข้ามของ namespace.service.isReady()
    search.disabled = !namespace.service.isReady();
    // ล้างเนื้อหาที่อยู่ภายใน results
    results.replaceChildren();
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('ค้นหาผู้ใช้ที่ใช้งานอยู่จากระบบ…'), false);
    // ถ้า namespace.service.isReady() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (namespace.service.isReady()) search.focus();
    else closeButton.focus();
    // เรียก searchFriends() เพื่อค้นหาผู้ใช้ active ผ่าน API จริงโดยไม่รอให้รายการห้องแชทโหลดก่อน
    searchFriends();
  }

  // ปิดหน้าต่างเริ่มแชทและคืนโฟกัส
  function closeModal() {
    // ยกเลิกงานที่ตั้งเวลาไว้ เพื่อไม่ให้ทำรายการเก่าซ้ำ
    window.clearTimeout(searchTimer);
    // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
    overlay.hidden = true;
    // นำออกคลาส “chat-dialog-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.remove('chat-dialog-open');
    // ปรับค่า modalVersion ด้วย += 1
    modalVersion += 1;
    // ปรับค่า searchRequestId ด้วย += 1
    searchRequestId += 1;
    // ล้างเนื้อหาที่อยู่ภายใน results
    results.replaceChildren();
    // ถ้า returnFocus เป็นจริงหรือมีค่า และ document.contains(returnFocus) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    // เก็บ null ไว้ใน returnFocus
    returnFocus = null;
  }

  // เมื่อกดที่ openButton ให้เรียก openModal() ต่อ
  openButton.addEventListener('click', openModal);
  // ทำคำสั่งด้านในทีละรายการของ modeButtons
  modeButtons.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.chatCreateMode)));
  // เมื่อพิมพ์แก้ข้อมูลที่ groupName ให้เรียก updateGroupSelectionStatus() ต่อ
  groupName.addEventListener('input', updateGroupSelectionStatus);
  // เมื่อกดที่ groupCreateButton ให้เรียก createGroup() ต่อ
  groupCreateButton.addEventListener('click', createGroup);
  // เมื่อเกิดเหตุการณ์ following:changedที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('following:changed', () => { if (!overlay.hidden) searchFriends(); });
  // เมื่อกดที่ closeButton ให้เรียก closeModal() ต่อ
  closeButton.addEventListener('click', closeModal);
  // เมื่อกดที่ overlay ให้ทำคำสั่งในฟังก์ชันด้านใน
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeModal(); });
  // เมื่อพิมพ์แก้ข้อมูลที่ search ให้ทำคำสั่งในฟังก์ชันด้านใน
  search.addEventListener('input', () => {
    // ยกเลิกผลลัพธ์คำค้นก่อนหน้าทันทีที่พิมพ์ และค่อยเรียกบริการเมื่อหยุดพิมพ์
    searchRequestId += 1;
    // ล้างเนื้อหาที่อยู่ภายใน results
    results.replaceChildren();
    // ยกเลิกงานที่ตั้งเวลาไว้ เพื่อไม่ให้ทำรายการเก่าซ้ำ
    window.clearTimeout(searchTimer);
    // เรียก window.setTimeout() โดยส่ง searchFriends, 220 แล้วเก็บผลไว้ใน searchTimer
    searchTimer = window.setTimeout(searchFriends, 220);
  });
  // เมื่อกดแป้นพิมพ์ที่ overlay ให้ทำคำสั่งในฟังก์ชันด้านใน
  overlay.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { event.preventDefault(); closeModal(); return; }
    // ถ้า event.key ไม่เท่ากับ “Tab” ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'Tab') return;
    // เรียก Array.from() โดยส่ง dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabinde แล้วเก็บผลไว้ใน focusable
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    // ถ้า focusable.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
    // ถ้า event.shiftKey เป็นจริงหรือมีค่า และ document.activeElement เท่ากับ focusable[0] ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus(); }
    else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus(); }
  });
}());
