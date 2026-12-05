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
  const state = { user: null, chats: [], filter: 'all', query: '', loaded: false, selectedId: null, selectedButton: null };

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
      return new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit' }).format(date);
    }
    return new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' }).format(date);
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

  function setStatus(message, isError) {
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle('is-error', Boolean(isError));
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
      unread.setAttribute('aria-label', `${chat.unreadCount} ข้อความที่ยังไม่อ่าน`);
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
        empty.textContent = 'ยังไม่มีรายการแชท';
      } else if (state.query) {
        empty.textContent = 'ไม่พบรายการแชทที่ตรงกับคำค้น';
      } else {
        empty.textContent = 'ไม่พบแชทในหมวดนี้';
      }
      listItems.append(empty);
      return;
    }
    visible.forEach((chat) => listItems.append(createChatRow(chat)));
  }

  // โหลดบัญชีปัจจุบันและรายการห้องจาก service; เมื่อไม่มี adapter จะแสดงสถานะจริง
  async function loadChats() {
    setStatus('กำลังโหลดรายการแชท…', false);
    roomEmptyStatus.textContent = 'รายการแชทจะแสดงเมื่อเชื่อมต่อระบบแล้ว';
    if (!namespace.service.isReady()) {
      state.loaded = false;
      setStatus('ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ', true);
      roomEmptyStatus.textContent = 'ระบบแชทยังไม่พร้อมเชื่อมต่อ';
      return;
    }
    try {
      state.user = await namespace.service.getCurrentUser();
      if (!state.user || !state.user.id) throw new Error('ไม่พบข้อมูลบัญชีปัจจุบัน');
      const chats = await namespace.service.listChats(state.user.id);
      state.chats = sortChats(Array.isArray(chats) ? chats.filter((chat) => chat && chat.id) : []);
      state.loaded = true;
      setStatus('', false);
      roomEmptyStatus.textContent = state.chats.length ? 'เลือกแชทจากรายการเพื่อเริ่มสนทนา' : 'เมื่อมีรายการแชท รายการจะแสดงที่นี่';
      renderList();
    } catch (error) {
      state.loaded = false;
      setStatus(error.code === 'CHAT_SERVICE_NOT_READY' ? 'ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ' : 'เชื่อมต่อรายการแชทไม่ได้', true);
      roomEmptyStatus.textContent = 'โหลดรายการแชทไม่ได้ในขณะนี้';
    }
  }

  // เปิดห้องที่ระบบส่งกลับ โดยอัปเดตรายการเดิมตาม id แทนการสร้างซ้ำ
  function openChat(chat) {
    if (!chat || !chat.id) return;
    const existingIndex = state.chats.findIndex((item) => item.id === chat.id);
    if (existingIndex >= 0) state.chats[existingIndex] = chat;
    else state.chats.push(chat);
    state.chats = sortChats(state.chats);
    state.selectedId = chat.id;
    renderList();
    state.selectedButton = Array.from(listItems.querySelectorAll('[data-chat-id]')).find((item) => item.dataset.chatId === String(chat.id)) || null;
    workspace.classList.add('has-open-room');
    namespace.messages.openChat(chat, state.user && state.user.id);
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

  const menuButton = document.querySelector('#chat-menu-toggle');
  const settingsMenu = document.querySelector('#chat-settings-menu');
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
