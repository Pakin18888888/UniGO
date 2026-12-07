var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// ค้นหาผู้ใช้ที่ใช้งานอยู่ผ่าน Search API และเริ่มห้องผ่าน Server
(function () {
  const namespace = window.UniGoChat;
  const overlay = document.querySelector('#chat-add-overlay');
  const dialog = overlay.querySelector('[role="dialog"]');
  const openButton = document.querySelector('#chat-add-open');
  const closeButton = document.querySelector('#chat-add-close');
  const search = document.querySelector('#chat-friend-search');
  const status = document.querySelector('#chat-friend-status');
  const results = document.querySelector('#chat-friend-results');
  const modeButtons = Array.from(document.querySelectorAll('[data-chat-create-mode]'));
  const groupFields = document.querySelector('#chat-group-create-fields');
  const groupName = document.querySelector('#chat-group-name-input');
  const groupSelectionStatus = document.querySelector('#chat-group-selection-status');
  const selectedList = document.querySelector('#chat-group-selected-users');
  const groupFooter = document.querySelector('#chat-group-create-footer');
  const groupCreateButton = document.querySelector('#chat-group-create-button');
  let returnFocus = null;
  let searchRequestId = 0;
  let openingFriend = false;
  let modalVersion = 0;
  let searchTimer = null;
  let mode = 'direct';
  let lastUsers = [];
  const selectedUsers = new Map();

  function friendRole(friend) {
    return friend.role || { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[friend.educationType] || '';
  }

  function setStatus(message, isError, diagnostic = null) {
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle('is-error', Boolean(isError));
    if (diagnostic) {
      status.dataset.operation = diagnostic.operation;
      status.dataset.method = diagnostic.method;
      status.dataset.path = diagnostic.path;
      status.dataset.status = String(diagnostic.status);
      status.dataset.errorCode = diagnostic.code;
    } else {
      for (const key of ['operation', 'method', 'path', 'status', 'errorCode']) delete status.dataset[key];
    }
  }

  function searchFailure(error) {
    const statusCode = Number(error?.status) || 0;
    const path = ['/api/v1/users/search', '/api/v1/auth/me'].includes(error?.path) ? error.path : '/api/v1/users/search';
    const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
      ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR');
    const diagnostic = { operation: 'user-search', method: 'GET', path, status: statusCode, code };
    window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
    if (error?.code === 'CHAT_SERVICE_NOT_READY' || error?.code === 'CHAT_SEARCH_UNAVAILABLE') return uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อมเชื่อมต่อ');
    if (statusCode === 401) return uiText('กรุณาเข้าสู่ระบบใหม่ก่อนค้นหาผู้ใช้');
    if (statusCode === 403) return uiText('บัญชีนี้ไม่มีสิทธิ์ค้นหาผู้ใช้');
    if (statusCode === 429) return uiText('ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่');
    if (statusCode >= 500) return uiText('ระบบค้นหาผู้ใช้ขัดข้องชั่วคราว กรุณาลองใหม่');
    if (error?.code === 'CHAT_BAD_RESPONSE') return uiText('ระบบส่งข้อมูลผลค้นหาไม่ถูกต้อง');
    if (statusCode === 0) return uiText('เชื่อมต่อระบบค้นหาผู้ใช้ไม่ได้ กรุณาตรวจสอบการเชื่อมต่อ');
    return uiText('ค้นหาผู้ใช้ไม่สำเร็จ กรุณาลองใหม่');
  }

  function updateGroupSelectionStatus() {
    groupSelectionStatus.textContent = selectedUsers.size ? uiFormat`เลือกสมาชิกแล้ว ${selectedUsers.size} คน` : uiText('เลือกสมาชิกอย่างน้อยหนึ่งคน');
    selectedList.replaceChildren();
    selectedUsers.forEach(friend => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chat-selected-chip';
      const name = friend.displayName || friend.name || friend.username || '';
      chip.setAttribute('aria-label', 'นำ ' + name + ' ออกจากสมาชิกที่เลือก');
      const label = document.createElement('span');
      namespace.renderName(label, name, friendRole(friend));
      const remove = document.createElement('span'); remove.textContent = '×'; remove.setAttribute('aria-hidden', 'true');
      chip.append(label, remove);
      chip.addEventListener('click', () => { if (!openingFriend) toggleGroupMember(friend); });
      selectedList.append(chip);
    });
    selectedList.hidden = mode !== 'group' || !selectedUsers.size;
    groupCreateButton.disabled = openingFriend || selectedUsers.size === 0 || !groupName.value.trim();
  }

  function setMode(nextMode) {
    mode = nextMode === 'group' ? 'group' : 'direct';
    modeButtons.forEach((button) => {
      const active = button.dataset.chatCreateMode === mode;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', String(active));
    });
    groupFields.hidden = mode !== 'group';
    search.placeholder = uiText('พิมพ์ชื่อเล่นหรือชื่อผู้ใช้เพื่อค้นหา');
    groupSelectionStatus.hidden = mode !== 'group';
    groupFooter.hidden = mode !== 'group';
    selectedList.hidden = mode !== 'group' || !selectedUsers.size;
    if (mode === 'group') updateGroupSelectionStatus();
    renderFriends(lastUsers);
  }

  function createAvatar(friend) {
    const avatar = document.createElement('span');
    avatar.className = 'chat-avatar chat-friend-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    const name = friend.displayName || friend.name || friend.username || '';
    const initials = document.createElement('span');
    initials.textContent = Array.from(String(name).trim())[0] || '';
    avatar.append(initials);
    if (typeof friend.avatarUrl === 'string' && friend.avatarUrl.trim()) {
      const image = document.createElement('img');
      image.src = friend.avatarUrl;
      image.alt = '';
      image.hidden = true;
      image.addEventListener('load', () => { initials.hidden = true; image.hidden = false; });
      image.addEventListener('error', () => image.remove());
      avatar.append(image);
    }
    return avatar;
  }

  // เปิดห้องบุคคลผ่าน Server ซึ่งต้องคืนห้องเดิมเมื่อเคยเริ่มคุยแล้ว
  async function startChat(friend, button) {
    if (openingFriend) return;
    openingFriend = true;
    const requestVersion = modalVersion;
    button.disabled = true;
    let stage = 'session';
    try {
      setStatus(uiText('กำลังตรวจสอบบัญชี…'), false);
      const user = await namespace.service.getCurrentUser();
      if (!user || !user.id) throw new Error(uiText('ไม่พบข้อมูลบัญชีปัจจุบัน'));
      if (requestVersion !== modalVersion) return;
      stage = 'create-room';
      setStatus(uiText('กำลังเปิดแชท…'), false);
      const chat = await namespace.service.openDirectChat(user.id, friend.id);
      if (!chat || !chat.id) throw new Error(uiText('Server ไม่ได้ยืนยันห้องแชท'));
      if (requestVersion !== modalVersion) return;
      namespace.list.openChat(chat, user);
      closeModal();
    } catch (error) {
      if (requestVersion !== modalVersion) return;
      const statusCode = Number(error?.status) || 0;
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
        ? error.code : (statusCode ? `HTTP_${statusCode}` : (stage === 'session' ? 'AUTH_REQUEST_FAILED' : 'CHAT_CREATE_FAILED'));
      const allowedPaths = ['/api/v1/auth/me', '/api/v1/chat/rooms'];
      const path = allowedPaths.includes(error?.path) ? error.path : (stage === 'session' ? '/api/v1/auth/me' : '/api/v1/chat/rooms');
      const diagnostic = { operation: stage === 'session' ? 'verify-chat-account' : 'create-direct-room', method: stage === 'session' ? 'GET' : 'POST', path, status: statusCode, code };
      window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
      setStatus(statusCode === 401 ? uiText('กรุณาเข้าสู่ระบบใหม่ก่อนเริ่มแชท')
        : statusCode === 403 ? uiText('บัญชีนี้ไม่มีสิทธิ์เริ่มแชท')
          : statusCode === 409 ? uiText('ห้องแชทนี้มีอยู่แล้ว กรุณารีเฟรชรายการ')
            : statusCode === 429 ? uiText('เริ่มแชทบ่อยเกินไป กรุณารอสักครู่')
              : statusCode >= 500 ? uiText('ระบบแชทขัดข้องชั่วคราว')
                : uiText('เริ่มแชทไม่ได้ กรุณาลองอีกครั้ง'), true, diagnostic);
    } finally {
      openingFriend = false;
      button.disabled = false;
    }
  }

  async function createGroup() {
    if (openingFriend) return;
    const name = groupName.value.trim();
    if (!name || name.length > 150 || selectedUsers.size === 0) {
      setStatus(uiText('ระบุชื่อกลุ่มและเลือกสมาชิกอย่างน้อยหนึ่งคน'), true);
      return;
    }
    openingFriend = true; updateGroupSelectionStatus();
    const requestVersion = modalVersion;
    let stage = 'session';
    try {
      setStatus(uiText('กำลังตรวจสอบบัญชี…'), false);
      const user = await namespace.service.getCurrentUser();
      if (!user?.id) throw new Error(uiText('ไม่พบข้อมูลบัญชีปัจจุบัน'));
      if (requestVersion !== modalVersion) return;
      stage = 'create-group';
      setStatus(uiText('กำลังสร้างกลุ่ม…'), false);
      const chat = await namespace.service.createGroupChat(user.id, name, Array.from(selectedUsers.keys()));
      if (!chat?.id || requestVersion !== modalVersion) return;
      namespace.list.openChat(chat, user);
      closeModal();
    } catch (error) {
      if (requestVersion === modalVersion) {
        const statusCode = Number(error?.status) || 0;
        const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
          ? error.code : (statusCode ? `HTTP_${statusCode}` : 'CHAT_CREATE_FAILED');
        const allowedPaths = ['/api/v1/auth/me', '/api/v1/chat/rooms'];
        const path = allowedPaths.includes(error?.path) ? error.path : (stage === 'session' ? '/api/v1/auth/me' : '/api/v1/chat/rooms');
        const diagnostic = { operation: stage === 'session' ? 'verify-chat-account' : 'create-group-room', method: stage === 'session' ? 'GET' : 'POST', path, status: statusCode, code };
        window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
        setStatus(statusCode === 401 ? uiText('กรุณาเข้าสู่ระบบใหม่ก่อนสร้างกลุ่ม')
          : statusCode === 403 ? uiText('บัญชีนี้ไม่มีสิทธิ์สร้างกลุ่ม')
            : statusCode === 409 ? uiText('กลุ่มนี้มีอยู่แล้ว กรุณารีเฟรชรายการ')
              : statusCode === 429 ? uiText('สร้างกลุ่มบ่อยเกินไป กรุณารอสักครู่')
                : statusCode >= 500 ? uiText('ระบบแชทขัดข้องชั่วคราว')
                  : uiText('สร้างกลุ่มไม่ได้ กรุณาลองอีกครั้ง'), true, diagnostic);
      }
    } finally { openingFriend = false; updateGroupSelectionStatus(); }
  }

  function toggleGroupMember(friend) {
    const id = String(friend.id);
    if (selectedUsers.has(id)) selectedUsers.delete(id);
    else selectedUsers.set(id, { ...friend, id });
    updateGroupSelectionStatus();
    renderFriends(lastUsers);
  }

  // วาดเฉพาะรายชื่อที่ service คืนจาก friend list ของบัญชีปัจจุบัน
  function renderFriends(friends) {
    results.replaceChildren();
    friends.forEach((friend) => {
      if (!friend || !friend.id) return;
      const id = String(friend.id);
      const selected = selectedUsers.has(id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chat-friend-row';
      if (mode === 'group') button.setAttribute('aria-pressed', String(selected));
      button.append(createAvatar(friend));
      const copy = document.createElement('span');
      copy.className = 'chat-friend-copy';
      const name = document.createElement('strong');
      namespace.renderName(name, friend.displayName || friend.name || '', friendRole(friend));
      copy.append(name);
      if (typeof friend.username === 'string' && friend.username.trim()) {
        const username = document.createElement('span');
        username.textContent = `@${friend.username}`;
        copy.append(username);
      }
      button.append(copy);
      const action = document.createElement('span');
      action.className = 'chat-friend-action';
      action.textContent = mode === 'group' ? (selected ? uiText('เลือกแล้ว') : uiText('เลือก')) : uiText('แชท');
      button.append(action);
      button.addEventListener('click', () => mode === 'group' ? toggleGroupMember(friend) : startChat(friend, button));
      results.append(button);
    });
  }

  // ค้นหาผู้ใช้ active ผ่าน API จริงโดยไม่รอให้รายการห้องแชทโหลดก่อน
  async function searchFriends() {
    const requestId = ++searchRequestId;
    const query = search.value.trim();
    results.replaceChildren();
    lastUsers = [];
    if (!namespace.service.isReady()) {
      search.disabled = true;
      setStatus(uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อมเชื่อมต่อ'), true);
      return;
    }
    search.disabled = false;
    setStatus(uiText('กำลังค้นหาผู้ใช้…'), false);
    try {
      let friends;
      if (query) friends = await namespace.service.searchCurrentUserFriends(null, query);
      else {
        const payload = await window.UniGoApi.request('/api/v1/users/recommendations?limit=5');
        if (payload?.success !== true || !Array.isArray(payload.data?.users)) throw new Error('Invalid recommendations response');
        friends = payload.data.users;
      }
      if (requestId !== searchRequestId || overlay.hidden) return;
      const items = Array.isArray(friends) ? friends.filter((person) => person && String(person.id) !== String(namespace.list.getCurrentUser()?.id || '')) : [];
      lastUsers = items;
      renderFriends(items);
      if (!items.length) setStatus(query ? uiText('ไม่พบผู้ใช้ที่ตรงกับคำค้น') : uiText('ยังไม่มีสมาชิกแนะนำในขณะนี้'), false);
      else setStatus('', false);
    } catch (error) {
      if (requestId !== searchRequestId) return;
      setStatus(searchFailure(error), true, {
        operation: 'user-search', method: 'GET',
        path: ['/api/v1/users/search', '/api/v1/auth/me'].includes(error?.path) ? error.path : '/api/v1/users/search',
        status: Number(error?.status) || 0,
        code: typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code) ? error.code : (Number(error?.status) ? `HTTP_${Number(error.status)}` : 'NETWORK_OR_RESPONSE_ERROR'),
      });
    }
  }

  function openModal() {
    modalVersion += 1;
    returnFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('chat-dialog-open');
    search.value = '';
    groupName.value = '';
    selectedUsers.clear(); lastUsers = [];
    setMode('direct'); updateGroupSelectionStatus();
    search.disabled = !namespace.service.isReady();
    results.replaceChildren();
    setStatus(uiText('ค้นหาผู้ใช้ที่ใช้งานอยู่จากระบบ…'), false);
    if (namespace.service.isReady()) search.focus();
    else closeButton.focus();
    searchFriends();
  }

  function closeModal() {
    window.clearTimeout(searchTimer);
    overlay.hidden = true;
    document.body.classList.remove('chat-dialog-open');
    modalVersion += 1;
    searchRequestId += 1;
    results.replaceChildren();
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  openButton.addEventListener('click', openModal);
  modeButtons.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.chatCreateMode)));
  groupName.addEventListener('input', updateGroupSelectionStatus);
  groupCreateButton.addEventListener('click', createGroup);
  document.addEventListener('following:changed', () => { if (!overlay.hidden) searchFriends(); });
  closeButton.addEventListener('click', closeModal);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeModal(); });
  search.addEventListener('input', () => {
    // ยกเลิกผลลัพธ์คำค้นก่อนหน้าทันทีที่พิมพ์ และค่อยเรียกบริการเมื่อหยุดพิมพ์
    searchRequestId += 1;
    results.replaceChildren();
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(searchFriends, 220);
  });
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeModal(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus(); }
    else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus(); }
  });
}());
