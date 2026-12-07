var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการรายการแชท คำค้น ตัวกรอง และเลือกห้องจากข้อมูลของระบบ
(function () {
  const namespace = window.UniGoChat;
  const workspace = document.querySelector('#chat-workspace');
  const listItems = document.querySelector('#chat-list-items');
  const status = document.querySelector('#chat-list-status');
  const search = document.querySelector('#chat-search');
  const filterButtons = Array.from(document.querySelectorAll('[data-chat-filter]'));
  const roomEmptyStatus = document.querySelector('#chat-room-empty-status');
  const backButton = document.querySelector('#chat-back-to-list');
  const refreshButton = document.querySelector('#chat-list-refresh');
  const state = { user: null, chats: [], filter: 'all', query: '', loaded: false, selectedId: null, selectedButton: null, loadRequest: 0 };

  function activityTime(chat) {
    return chat.lastActivityAt || chat.updatedAt || (chat.lastMessage && chat.lastMessage.createdAt) || '';
  }

  function sortChats(chats) {
    return chats.map((chat, index) => ({ chat, index }))
      .sort((a, b) => {
        const timeA = Date.parse(activityTime(a.chat)) || 0;
        const timeB = Date.parse(activityTime(b.chat)) || 0;
        return timeB - timeA || a.index - b.index;
      })
      .map((entry) => entry.chat);
  }

  function formatChatTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: '2-digit', minute: '2-digit' }).format(date);
    }
    return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { day: 'numeric', month: 'short' }).format(date);
  }

  function displayName(chat) {
    if (typeof chat.displayName === 'string') return chat.displayName;
    if (typeof chat.name === 'string') return chat.name;
    if (chat.friend && typeof chat.friend.displayName === 'string') return chat.friend.displayName;
    return '';
  }

  function createAvatar(name, source, extraClass) {
    const avatar = document.createElement('span');
    avatar.className = `chat-avatar ${extraClass || ''}`;
    avatar.setAttribute('aria-hidden', 'true');
    const initials = document.createElement('span');
    initials.textContent = Array.from(name.trim())[0] || '';
    avatar.append(initials);
    if (typeof source === 'string' && source.trim()) {
      const image = document.createElement('img');
      image.src = source;
      image.alt = '';
      image.addEventListener('load', () => { initials.hidden = true; image.hidden = false; });
      image.addEventListener('error', () => image.remove());
      image.hidden = true;
      avatar.append(image);
    }
    return avatar;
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
      window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
    } else {
      for (const key of ['operation', 'method', 'path', 'status', 'errorCode']) delete status.dataset[key];
    }
  }

  function createChatRow(chat) {
    const name = displayName(chat);
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'chat-list-row';
    row.dataset.chatId = String(chat.id);
    row.classList.toggle('is-active', chat.id === state.selectedId);
    row.setAttribute('aria-current', chat.id === state.selectedId ? 'true' : 'false');
    row.append(createAvatar(name, chat.avatarUrl || (chat.friend && chat.friend.avatarUrl), 'chat-list-avatar'));

    const copy = document.createElement('span');
    copy.className = 'chat-list-copy';
    const title = document.createElement('span');
    title.className = 'chat-list-title';
    namespace.renderName(title, name, chat.type === 'group' ? '' : (chat.role || (chat.friend && chat.friend.role)));
    copy.append(title);
    const previewText = chat.lastMessage && typeof chat.lastMessage.text === 'string'
      ? chat.lastMessage.text
      : (typeof chat.lastMessageText === 'string' ? chat.lastMessageText : '');
    if (previewText) {
      const preview = document.createElement('span');
      preview.className = 'chat-list-preview';
      preview.textContent = previewText;
      copy.append(preview);
    }
    row.append(copy);

    const meta = document.createElement('span');
    meta.className = 'chat-list-meta';
    const time = formatChatTime(activityTime(chat));
    if (time) {
      const timeNode = document.createElement('span');
      timeNode.className = 'chat-list-time';
      timeNode.textContent = time;
      meta.append(timeNode);
    }
    if (Number.isInteger(chat.unreadCount) && chat.unreadCount > 0) {
      const unread = document.createElement('span');
      unread.className = 'chat-unread-count';
      unread.textContent = String(chat.unreadCount);
      unread.setAttribute('aria-label', uiFormat`${chat.unreadCount} ข้อความที่ยังไม่อ่าน`);
      meta.append(unread);
    }
    row.append(meta);
    row.addEventListener('click', () => {
      state.selectedButton = row;
      openChat(chat);
    });
    return row;
  }

  function filteredChats() {
    const query = state.query.trim().toLocaleLowerCase();
    return state.chats.filter((chat) => {
      const type = chat.type === 'group' ? 'group' : 'direct';
      const matchesType = state.filter === 'all' || type === state.filter;
      const matchesName = !query || displayName(chat).trim().toLocaleLowerCase().includes(query);
      return matchesType && matchesName;
    });
  }

  // วาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
  function renderList() {
    listItems.replaceChildren();
    if (!state.loaded) return;
    const visible = filteredChats();
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'chat-list-empty';
      if (state.chats.length === 0 && !state.query && state.filter === 'all') {
        empty.textContent = uiText('ยังไม่มีรายการแชท');
      } else if (state.query) {
        empty.textContent = uiText('ไม่พบรายการแชทที่ตรงกับคำค้น');
      } else {
        empty.textContent = uiText('ไม่พบแชทในหมวดนี้');
      }
      listItems.append(empty);
      return;
    }
    visible.forEach((chat) => listItems.append(createChatRow(chat)));
  }

  // โหลดบัญชีปัจจุบันและรายการห้องจาก service; เมื่อไม่มี adapter จะแสดงสถานะจริง
  async function loadChats(expectedUserId = '') {
    const requestId = ++state.loadRequest;
    setStatus(uiText('กำลังโหลดรายการแชท…'), false);
    roomEmptyStatus.textContent = uiText('รายการแชทจะแสดงเมื่อเชื่อมต่อระบบแล้ว');
    if (!namespace.service.isReady()) {
      if (requestId !== state.loadRequest) return;
      state.loaded = false;
      setStatus(uiText('ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ'), true);
      roomEmptyStatus.textContent = uiText('ระบบแชทยังไม่พร้อมเชื่อมต่อ');
      return;
    }
    let stage = 'session';
    try {
      const user = await namespace.service.getCurrentUser();
      if (requestId !== state.loadRequest) return;
      if (!user || !user.id || (expectedUserId && String(user.id) !== String(expectedUserId))) throw new Error(uiText('ไม่พบข้อมูลบัญชีปัจจุบัน'));
      const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
      if (!verifiedProfile || verifiedProfile.userId !== String(user.id)) {
        throw new Error(uiText('ยืนยันบัญชีแชทกับ session ปัจจุบันไม่ได้'));
      }
      stage = 'rooms';
      const chats = await namespace.service.listChats(String(user.id));
      if (requestId !== state.loadRequest) return;
      if (window.UniGoProfileStore.getVerifiedCurrentUserId?.() !== String(user.id)) return;
      state.user = { ...user, id: String(user.id) };
      state.chats = sortChats(Array.isArray(chats) ? chats.filter((chat) => chat && chat.id) : []);
      state.loaded = true;
      setStatus('', false);
      roomEmptyStatus.textContent = state.chats.length ? uiText('เลือกแชทจากรายการเพื่อเริ่มสนทนา') : uiText('เมื่อมีรายการแชท รายการจะแสดงที่นี่');
      renderList();
    } catch (error) {
      if (requestId !== state.loadRequest) return;
      state.user = null;
      state.chats = [];
      state.loaded = false;
      renderList();
      const statusCode = Number(error?.status) || 0;
      const path = stage === 'session' ? '/api/v1/auth/me' : '/api/v1/chat/rooms';
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
        ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR');
      const message = statusCode === 401 ? uiText('กรุณาเข้าสู่ระบบใหม่เพื่อดูรายการแชท')
        : statusCode === 403 ? uiText('บัญชีนี้ไม่มีสิทธิ์ดูรายการแชท')
          : statusCode === 429 ? uiText('โหลดรายการแชทบ่อยเกินไป กรุณารอสักครู่')
            : statusCode >= 500 ? uiText('ระบบแชทขัดข้องชั่วคราว')
              : uiText('เชื่อมต่อรายการแชทไม่ได้');
      setStatus(message, true, { operation: 'chat-room-list', method: 'GET', path, status: statusCode, code });
      roomEmptyStatus.textContent = uiText('โหลดรายการแชทไม่ได้ในขณะนี้');
    }
  }

  // เปิดห้องที่ระบบส่งกลับ โดยอัปเดตรายการเดิมตาม id แทนการสร้างซ้ำ
  function openChat(chat, verifiedUser = null) {
    if (!chat || !chat.id) return;
    if (verifiedUser && /^\d+$/.test(String(verifiedUser.id || ''))
      && window.UniGoProfileStore.isCurrentAccountVerified(String(verifiedUser.id))) {
      const userId = String(verifiedUser.id);
      if (state.user?.id !== userId) {
        state.loadRequest += 1;
        state.chats = [];
        state.selectedId = null;
      }
      state.user = { ...verifiedUser, id: userId };
      state.loaded = true;
    }
    if (!state.user?.id || !window.UniGoProfileStore.isCurrentAccountVerified(String(state.user.id))) return;
    const openedChat = { ...chat, id: String(chat.id) };
    const existingIndex = state.chats.findIndex((item) => String(item.id) === openedChat.id);
    if (existingIndex >= 0) state.chats[existingIndex] = openedChat;
    else state.chats.push(openedChat);
    state.chats = sortChats(state.chats);
    state.selectedId = openedChat.id;
    renderList();
    state.selectedButton = Array.from(listItems.querySelectorAll('[data-chat-id]')).find((item) => item.dataset.chatId === openedChat.id) || null;
    workspace.classList.add('has-open-room');
    namespace.messages.openChat(openedChat, state.user.id);
  }

  search.addEventListener('input', () => {
    state.query = search.value.trim();
    renderList();
  });
  filterButtons.forEach((button) => button.addEventListener('click', () => {
    state.filter = button.dataset.chatFilter;
    filterButtons.forEach((item) => {
      const selected = item === button;
      item.classList.toggle('is-selected', selected);
      item.setAttribute('aria-pressed', String(selected));
    });
    renderList();
  }));
  backButton.addEventListener('click', () => {
    workspace.classList.remove('has-open-room');
    if (state.selectedId) state.selectedButton = Array.from(listItems.querySelectorAll('[data-chat-id]')).find((item) => item.dataset.chatId === String(state.selectedId)) || null;
    if (state.selectedButton && document.contains(state.selectedButton)) state.selectedButton.focus();
    else search.focus();
  });
  refreshButton?.addEventListener('click', () => loadChats(state.user?.id || ''));
  window.addEventListener('focus', () => { if (state.user?.id) loadChats(state.user.id); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.user?.id) loadChats(state.user.id);
  });

  window.addEventListener('unigo-account-state-change', (event) => {
    const account = event.detail;
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    if (account?.status !== 'authenticated' || !account.user?.id
      || !verifiedProfile || verifiedProfile.userId !== account.user.id) {
      state.loadRequest += 1;
      state.user = null;
      state.chats = [];
      state.loaded = false;
      state.selectedId = null;
      state.selectedButton = null;
      renderList();
      namespace.messages.closeChat();
      setStatus(account?.status === 'pending' ? uiText('กำลังตรวจสอบบัญชี') : uiText('กรุณาเข้าสู่ระบบเพื่อดูแชท'), false);
      return;
    }
    if (state.user?.id !== account.user.id) {
      state.loadRequest += 1;
      state.user = null;
      state.chats = [];
      state.loaded = false;
      state.selectedId = null;
      state.selectedButton = null;
      renderList();
      namespace.messages.closeChat();
      loadChats(account.user.id);
    }
  });

  const menuButton = document.querySelector('#menu-toggle');
  const settingsMenu = document.querySelector('#settings-menu');
  menuButton.addEventListener('click', () => {
    settingsMenu.hidden = !settingsMenu.hidden;
    menuButton.setAttribute('aria-expanded', String(!settingsMenu.hidden));
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.menu-area')) {
      settingsMenu.hidden = true;
      menuButton.setAttribute('aria-expanded', 'false');
    }
  });

  namespace.list = {
    load: loadChats,
    openChat,
    getCurrentUser: () => state.user,
    refresh: loadChats
  };
  loadChats();
}());
