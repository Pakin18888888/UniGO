// ค้นหาเฉพาะเพื่อนของบัญชีปัจจุบันและเริ่มห้องผ่านการยืนยันจาก Server
(function () {
  const namespace = window.UniGoChat;
  const overlay = document.querySelector('#chat-add-overlay');
  const dialog = overlay.querySelector('[role="dialog"]');
  const openButton = document.querySelector('#chat-add-open');
  const closeButton = document.querySelector('#chat-add-close');
  const search = document.querySelector('#chat-friend-search');
  const status = document.querySelector('#chat-friend-status');
  const results = document.querySelector('#chat-friend-results');
  let returnFocus = null;
  let searchRequestId = 0;
  let openingFriend = false;
  let modalVersion = 0;
  let searchTimer = null;

  function setStatus(message, isError) {
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle('is-error', Boolean(isError));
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
    const user = namespace.list.getCurrentUser();
    if (!user || !user.id) {
      setStatus('ไม่พบข้อมูลบัญชีปัจจุบัน จึงเริ่มแชทไม่ได้', true);
      return;
    }
    openingFriend = true;
    const requestVersion = modalVersion;
    button.disabled = true;
    setStatus('กำลังเปิดแชท…', false);
    try {
      const chat = await namespace.service.openDirectChat(user.id, friend.id);
      if (!chat || !chat.id) throw new Error('Server ไม่ได้ยืนยันห้องแชท');
      if (requestVersion !== modalVersion) return;
      namespace.list.openChat(chat);
      openingFriend = false;
      closeModal();
    } catch (error) {
      if (requestVersion !== modalVersion) return;
      setStatus(error.code === 'CHAT_SERVICE_NOT_READY' ? 'ระบบแชทยังไม่พร้อมเชื่อมต่อ' : 'เริ่มแชทไม่ได้ กรุณาลองอีกครั้ง', true);
    } finally {
      openingFriend = false;
      button.disabled = false;
    }
  }

  // วาดเฉพาะรายชื่อที่ service คืนจาก friend list ของบัญชีปัจจุบัน
  function renderFriends(friends) {
    results.replaceChildren();
    friends.forEach((friend) => {
      if (!friend || !friend.id) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chat-friend-row';
      button.append(createAvatar(friend));
      const copy = document.createElement('span');
      copy.className = 'chat-friend-copy';
      const name = document.createElement('strong');
      namespace.renderName(name, friend.displayName || friend.name || '', friend.role);
      copy.append(name);
      if (typeof friend.username === 'string' && friend.username.trim()) {
        const username = document.createElement('span');
        username.textContent = `@${friend.username}`;
        copy.append(username);
      }
      button.append(copy);
      const action = document.createElement('span');
      action.className = 'chat-friend-action';
      action.textContent = 'แชท';
      button.append(action);
      button.addEventListener('click', () => startChat(friend, button));
      results.append(button);
    });
  }

  // ค้นเฉพาะ friend list ที่ Server ส่งกลับ และแยกสถานะไม่มีเพื่อน/ไม่พบคำค้น
  async function searchFriends() {
    const requestId = ++searchRequestId;
    const query = search.value.trim();
    results.replaceChildren();
    if (!namespace.service.isReady()) {
      search.disabled = true;
      setStatus('ระบบเพื่อนยังไม่พร้อมเชื่อมต่อ จึงยังค้นหาเพื่อนไม่ได้', true);
      return;
    }
    search.disabled = false;
    setStatus('กำลังค้นหาเพื่อนในรายการ…', false);
    try {
      let user = namespace.list.getCurrentUser();
      if (!user) {
        await namespace.list.load();
        user = namespace.list.getCurrentUser();
      }
      if (!user || !user.id) throw new Error('ไม่พบข้อมูลบัญชีปัจจุบัน');
      const friends = await namespace.service.searchCurrentUserFriends(user.id, query);
      if (requestId !== searchRequestId || overlay.hidden) return;
      const items = Array.isArray(friends) ? friends : [];
      renderFriends(items);
      if (!items.length) setStatus(query ? 'ไม่พบคนที่คุณติดตามที่ตรงกับคำค้น' : 'ยังไม่มีคนที่คุณติดตาม · กดติดตามได้จากช่องค้นหาหรือหน้าแนะนำสำหรับคุณ', false);
      else setStatus('', false);
    } catch (error) {
      if (requestId !== searchRequestId) return;
      setStatus(error.code === 'CHAT_SERVICE_NOT_READY' ? 'ระบบเพื่อนยังไม่พร้อมเชื่อมต่อ' : 'เชื่อมต่อรายการเพื่อนไม่ได้', true);
    }
  }

  function openModal() {
    modalVersion += 1;
    returnFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('chat-dialog-open');
    search.value = '';
    search.disabled = !namespace.service.isReady();
    results.replaceChildren();
    setStatus('กำลังโหลดรายชื่อเพื่อน…', false);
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
