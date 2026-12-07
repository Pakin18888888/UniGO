var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// โหลดและแสดงข้อความของห้องที่เลือก พร้อมส่งเมื่อ Server ยืนยันเท่านั้น
(function () {
  const namespace = window.UniGoChat;
  const roomEmpty = document.querySelector('#chat-room-empty');
  const roomHeader = document.querySelector('#chat-room-header');
  const roomContent = document.querySelector('#chat-room-content');
  const roomName = document.querySelector('#chat-room-name');
  const roomDetails = document.querySelector('#chat-room-details');
  const roomAvatar = document.querySelector('#chat-room-avatar');
  const messagesStatus = document.querySelector('#chat-messages-status');
  const messageList = document.querySelector('#chat-message-list');
  const loadOlderButton = document.querySelector('#chat-load-older');
  const composer = document.querySelector('#chat-composer');
  const messageInput = document.querySelector('#chat-message-input');
  const sendButton = document.querySelector('#chat-send-button');
  const state = { chat: null, currentUserId: null, messages: [], messageIds: new Set(), requestId: 0, subscription: null, sendingChatIds: new Set(), drafts: new Map(), historyPage: 1, historyPages: 1, loadingOlder: false };

  function visibleName(chat) {
    return chat.displayName || chat.name || (chat.friend && chat.friend.displayName) || '';
  }

  function setStatus(message, isError) {
    messagesStatus.textContent = message;
    messagesStatus.hidden = !message;
    messagesStatus.classList.toggle('is-error', Boolean(isError));
  }

  function setComposerEnabled(enabled) {
    const ready = enabled && namespace.service.isReady() && namespace.service.canSend(state.chat?.id);
    messageInput.disabled = !ready;
    sendButton.disabled = !ready || Boolean(state.chat && state.sendingChatIds.has(state.chat.id));
  }

  function formatMessageTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function renderHeader(chat) {
    const name = visibleName(chat);
    namespace.renderName(roomName, name, chat.type === 'group' ? '' : (chat.role || (chat.friend && chat.friend.role)));
    roomAvatar.replaceChildren();
    const initials = document.createElement('span');
    initials.textContent = Array.from(name.trim())[0] || '';
    roomAvatar.append(initials);
    const avatarUrl = chat.avatarUrl || (chat.friend && chat.friend.avatarUrl);
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      const image = document.createElement('img');
      image.src = avatarUrl;
      image.alt = '';
      image.hidden = true;
      image.addEventListener('load', () => { initials.hidden = true; image.hidden = false; });
      image.addEventListener('error', () => image.remove());
      roomAvatar.append(image);
    }
    if (chat.type === 'group') {
      let memberCount = Number.isInteger(chat.memberCount) ? chat.memberCount : null;
      if (memberCount === null && Array.isArray(chat.members)) memberCount = chat.members.length;
      roomDetails.textContent = memberCount === null ? uiText('กลุ่มสนทนา') : uiFormat`สมาชิก ${memberCount} คน · กลุ่มสนทนา`;
    } else {
      roomDetails.textContent = typeof chat.description === 'string' ? chat.description : uiText('แชทส่วนตัว');
    }
  }

  function createMessageNode(message) {
    if (!message || typeof message.text !== 'string') return null;
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    const currentIdentityMatches = verifiedProfile?.userId === String(state.currentUserId);
    const own = currentIdentityMatches && String(message.senderId) === verifiedProfile.userId;
    const article = document.createElement('article');
    article.className = `chat-message ${own ? 'is-own' : 'is-other'}`;
    const bubble = document.createElement('div');
    bubble.className = 'chat-message-bubble';
    const meta = document.createElement('p');
    meta.className = 'chat-message-meta';
    const sender = own && verifiedProfile?.userId === String(state.currentUserId)
      ? window.UniGoPublicProfiles.getDisplayName(verifiedProfile)
      : (typeof message.senderName === 'string' ? message.senderName : '');
    const time = formatMessageTime(message.createdAt);
    meta.textContent = [sender, time].filter(Boolean).join(' · ');
    const body = document.createElement('p');
    body.className = 'chat-message-text';
    body.textContent = message.text;
    if (meta.textContent) bubble.append(meta);
    bubble.append(body);
    article.append(bubble);
    return article;
  }

  function addMessage(message) {
    if (!state.chat || !message || String(message.chatId) !== String(state.chat.id) || !message.id || state.messageIds.has(String(message.id))) return false;
    const node = createMessageNode(message);
    if (!node) return false;
    state.messageIds.add(String(message.id));
    state.messages.push(message);
    messageList.append(node);
    if (state.messages.length === 1) setStatus('', false);
    messageList.scrollTop = messageList.scrollHeight;
    return true;
  }

  function renderMessages(messages) {
    state.messages = [];
    state.messageIds.clear();
    messageList.replaceChildren();
    (Array.isArray(messages) ? messages : []).forEach((message) => addMessage(message));
    if (loadOlderButton) loadOlderButton.hidden = state.historyPage >= state.historyPages;
    if (!state.messages.length) setStatus(state.chat?.type === 'direct' ? uiText('ส่งข้อความแรกเพื่อเริ่มสนทนา อีกฝ่ายจะเห็นแชทหลังจากส่งข้อความแล้ว') : uiText('ยังไม่มีข้อความในห้องนี้'), false);
    else setStatus('', false);
  }

  async function loadOlderMessages() {
    if (!state.chat || state.loadingOlder || state.historyPage >= state.historyPages) return;
    const chatId = String(state.chat.id);
    const requestId = state.requestId;
    const oldHeight = messageList.scrollHeight;
    state.loadingOlder = true;
    loadOlderButton.disabled = true;
    try {
      const page = await namespace.service.getMessagesPage(chatId, { page: state.historyPage + 1, limit: 100 });
      if (requestId !== state.requestId || String(state.chat?.id) !== chatId) return;
      state.historyPage = Number(page.pagination.page) || state.historyPage + 1;
      state.historyPages = Number(page.pagination.totalPages) || state.historyPages;
      const existing = state.messages.slice();
      renderMessages([...page.messages, ...existing]);
      messageList.scrollTop = messageList.scrollHeight - oldHeight;
    } catch (error) {
      if (requestId === state.requestId) setStatus(error.message || uiText('โหลดข้อความก่อนหน้าไม่ได้'), true);
    } finally {
      state.loadingOlder = false;
      loadOlderButton.disabled = false;
    }
  }

  function stopSubscription() {
    if (typeof state.subscription === 'function') state.subscription();
    state.subscription = null;
  }

  // เปลี่ยนห้องโดยล้างข้อมูลเดิมและใช้ request id กันผลตอบกลับจากห้องก่อนหน้า
  async function openChat(chat, currentUserId) {
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    if (!verifiedProfile || verifiedProfile.userId !== String(currentUserId)) {
      closeChat();
      setStatus(uiText('ยืนยันบัญชีก่อนเปิดข้อความแชท'), true);
      return;
    }
    const previousId = state.chat && state.chat.id;
    if (previousId) state.drafts.set(previousId, messageInput.value);
    const requestId = ++state.requestId;
    stopSubscription();
    state.chat = chat;
    state.currentUserId = currentUserId;
    state.messages = [];
    state.messageIds.clear();
    messageList.replaceChildren();
    roomEmpty.hidden = true;
    roomHeader.hidden = false;
    roomContent.hidden = false;
    composer.hidden = true;
    renderHeader(chat);
    document.dispatchEvent(new CustomEvent('chat:opened', { detail: chat }));
    messageInput.value = state.drafts.get(chat.id) || '';
    setComposerEnabled(false);
    setStatus(uiText('กำลังโหลดข้อความ…'), false);
    if (window.matchMedia('(max-width: 760px)').matches) roomName.focus();
    if (!namespace.service.isReady()) {
      setStatus(uiText('ระบบแชทยังไม่พร้อมเชื่อมต่อ'), true);
      return;
    }
    try {
      // รับข้อความใหม่ไว้ระหว่างโหลดประวัติ เพื่อไม่ให้ข้อความในช่วงรอยต่อหาย
      const incomingMessages = [];
      let loadingHistory = true;
      state.subscription = namespace.service.subscribeToChat(chat.id, (message) => {
        if (requestId !== state.requestId) return;
        if (loadingHistory) incomingMessages.push(message);
        else addMessage(message);
      });
      if (state.subscription?.ready) await state.subscription.ready;
      const page = await namespace.service.getMessagesPage(chat.id, { page: 1, limit: 100 });
      if (requestId !== state.requestId) return;
      state.historyPage = Number(page.pagination.page) || 1;
      state.historyPages = Number(page.pagination.totalPages) || 1;
      renderMessages([...page.messages, ...incomingMessages]);
      loadingHistory = false;
      composer.hidden = false;
      setComposerEnabled(true);
    } catch (error) {
      if (requestId !== state.requestId) return;
      stopSubscription();
      setStatus(error.code === 'CHAT_SERVICE_NOT_READY' ? uiText('ระบบแชทยังไม่พร้อมเชื่อมต่อ') : (error.message || uiText('โหลดข้อความไม่ได้ กรุณาลองอีกครั้ง')), true);
      setComposerEnabled(false);
    }
  }

  // ส่งข้อความผ่าน service และล้างเฉพาะ draft ที่ Server ตอบรับสำเร็จ
  async function sendCurrentMessage() {
    const chat = state.chat;
    const text = messageInput.value.trim();
    if (!chat || !text || state.sendingChatIds.has(chat.id) || !namespace.service.isReady()) return;
    if (!namespace.service.canSend(chat.id)) {
      setComposerEnabled(false);
      setStatus(uiText('ยังไม่ได้ยืนยันการเชื่อมต่อห้องแชท กรุณารอแล้วลองใหม่'), true);
      return;
    }
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    if (!verifiedProfile || verifiedProfile.userId !== String(state.currentUserId)) {
      setComposerEnabled(false);
      setStatus(uiText('บัญชีเปลี่ยน กรุณาตรวจสอบ session ก่อนส่งข้อความ'), true);
      return;
    }
    const originalValue = messageInput.value;
    state.sendingChatIds.add(chat.id);
    sendButton.disabled = true;
    setStatus('', false);
    let response;
    try {
      response = await namespace.service.sendMessage(chat.id, text);
    } catch (error) {
      if (state.chat && state.chat.id === chat.id) setStatus(uiText('ส่งข้อความไม่สำเร็จ ข้อความยังอยู่ในช่องพิมพ์'), true);
      state.sendingChatIds.delete(chat.id);
      if (state.chat && state.chat.id === chat.id) setComposerEnabled(true);
      return;
    }
    if (state.drafts.get(chat.id) === originalValue) state.drafts.delete(chat.id);
    if (state.chat && state.chat.id === chat.id && messageInput.value === originalValue) messageInput.value = '';
    namespace.list.refresh();
    if (response.message) {
      if (state.chat && state.chat.id === chat.id) setStatus('', false);
      addMessage(response.message);
    } else if (state.chat && state.chat.id === chat.id) {
      try {
        const messages = await namespace.service.getMessages(chat.id);
        if (state.chat && state.chat.id === chat.id) renderMessages(messages);
      } catch (error) {
        if (state.chat && state.chat.id === chat.id) setStatus(uiText('Server ยืนยันการส่งแล้ว แต่โหลดรายการข้อความล่าสุดไม่ได้'), true);
      }
    }
    state.sendingChatIds.delete(chat.id);
    if (state.chat && state.chat.id === chat.id) setComposerEnabled(true);
  }

  composer.addEventListener('input', () => {
    if (state.chat) state.drafts.set(state.chat.id, messageInput.value);
  });
  loadOlderButton?.addEventListener('click', loadOlderMessages);
  window.addEventListener('unigo-chat-connection-state', (event) => {
    if (!state.chat || (event.detail?.roomId && String(event.detail.roomId) !== String(state.chat.id))) return;
    if (event.detail?.connected) { setComposerEnabled(true); setStatus('', false); }
    else {
      setComposerEnabled(false);
      const message = event.detail?.reason === 'io server disconnect'
        ? uiText('การยืนยัน session หรือสิทธิ์แชทไม่ผ่าน กรุณาเข้าสู่ระบบใหม่')
        : uiText('การเชื่อมต่อแชทขาดหาย กำลังเชื่อมต่อใหม่…');
      setStatus(message, true);
    }
  });
  window.addEventListener('unigo-chat-error', (event) => {
    if (!state.chat) return;
    setStatus(event.detail?.message || uiText('เกิดข้อผิดพลาดในแชท'), true);
    if (event.detail?.code === 'UNAUTHORIZED' || event.detail?.code === 'CHAT_ACCOUNT_CHANGED') setComposerEnabled(false);
  });
  composer.addEventListener('submit', (event) => {
    event.preventDefault();
    sendCurrentMessage();
  });
  messageInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    composer.requestSubmit();
  });

  function closeChat() {
    ++state.requestId;
    stopSubscription();
    state.chat = null;
    state.historyPage = 1; state.historyPages = 1; state.loadingOlder = false;
    roomEmpty.hidden = false;
    roomHeader.hidden = true;
    roomContent.hidden = true;
    messageList.replaceChildren();
    if (loadOlderButton) loadOlderButton.hidden = true;
    messageInput.value = '';
    document.querySelector('#chat-workspace').classList.remove('has-open-room');
  }
  function updateChat(chat) {
    if (state.chat && state.chat.id === chat.id) { state.chat = chat; renderHeader(chat); }
  }
  namespace.messages = { openChat, closeChat, updateChat };
}());
