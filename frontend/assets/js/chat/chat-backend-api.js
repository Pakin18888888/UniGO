(function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);

  const api = window.UniGoApi;
  const store = window.UniGoProfileStore;
  const auth = window.UniGoAuth;
  const socketUrl = '/socket.io/socket.io.js';
  const state = { socket: null, userId: '', accountId: '', active: null, generation: 0 };
  const userCache = new Map();
  if (!api || !store || !auth) throw new Error(uiText('ระบบแชทต้องใช้ API และบัญชีที่ผ่านการตรวจสอบ'));

  function chatError(code, message) { const error = new Error(message); error.code = code; return error; }
  function assertId(value, label = uiText('รหัส')) {
    const id = String(value ?? '');
    if (!/^\d+$/.test(id)) throw chatError('CHAT_INVALID_ID', uiFormat`${label}ไม่ถูกต้อง`);
    return id;
  }

  async function verifiedAccount() {
    const account = await auth.getCurrentAccount();
    const userId = account?.user?.id;
    const profile = store.getVerifiedCurrentProfile();
    if (typeof userId !== 'string' || !/^\d+$/.test(userId) || !profile || profile.userId !== userId
      || !store.isCurrentAccountVerified(userId)) {
      throw chatError('CHAT_ACCOUNT_UNVERIFIED', uiText('กรุณายืนยันบัญชีและโปรไฟล์ก่อนใช้แชท'));
    }
    if (state.accountId !== userId) {
      destroySocket(); userCache.clear(); state.accountId = userId;
    }
    return { account, profile, userId };
  }

  function normalizeMessage(message) {
    return {
      id: String(message.id), chatId: String(message.room_id), senderId: String(message.sender_id),
      senderName: message.sender_name || message.sender_username || '', text: String(message.content || ''),
      createdAt: message.created_at || '',
    };
  }

  function educationRole(type) {
    return { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[type] || '';
  }

  function normalizeRoom(room, currentUserId) {
    const participants = Array.isArray(room.participants) ? room.participants : [];
    const others = participants.filter((person) => String(person.user_id) !== currentUserId);
    const other = others[0] || null;
    const last = room.last_message;
    const type = room.room_type === 'group' ? 'group' : 'direct';
    return {
      id: String(room.id), type,
      displayName: type === 'group' ? (room.name || uiText('กลุ่มแชท')) : (other?.display_name || other?.username || uiText('บัญชีผู้ใช้')),
      role: type === 'direct' ? educationRole(other?.education_type) : '', avatarUrl: type === 'direct' ? (other?.avatar_url || '') : '', username: type === 'direct' ? (other?.username || '') : '',
      friend: type === 'direct' && other ? { id: String(other.user_id), displayName: other.display_name || other.username || '', username: other.username || '', role: educationRole(other.education_type), avatarUrl: other.avatar_url || '' } : null,
      participants: participants.map((person) => ({ user_id: String(person.user_id), username: person.username || '', display_name: person.display_name || '', avatar_url: person.avatar_url || '' })),
      memberCount: participants.length,
      lastMessage: last ? { id: String(last.id), chatId: String(last.room_id), senderId: String(last.sender_id), senderName: last.sender_name || '', text: String(last.content || ''), createdAt: last.created_at || '' } : null,
      lastActivityAt: room.updated_at || room.created_at || '',
      lastMessageText: last?.content || '', unreadCount: 0,
    };
  }

  async function completeDirectRoomProfile(room) {
    if (room.type !== 'direct' || room.role || !room.friend?.id) return room;
    try {
      const payload = await api.request('/api/v1/profiles/' + encodeURIComponent(room.friend.id));
      const profile = payload?.data?.profile;
      if (String(profile?.userId) !== room.friend.id) return room;
      room.role = educationRole(profile.educationType);
      room.displayName = profile.displayName || room.displayName;
      room.avatarUrl = profile.avatarUrl || room.avatarUrl;
      room.friend = { ...room.friend, displayName: room.displayName, avatarUrl: room.avatarUrl, role: room.role };
    } catch { /* Keep the room usable if its public profile is unavailable. */ }
    return room;
  }

  async function fetchRoomList() {
    const { userId } = await verifiedAccount();
    const payload = await api.request('/api/v1/chat/rooms');
    const rooms = payload?.data?.rooms;
    if (!Array.isArray(rooms)) throw chatError('CHAT_BAD_RESPONSE', uiText('รูปแบบรายการห้องแชทไม่ถูกต้อง'));
    return Promise.all(rooms.map((room) => completeDirectRoomProfile(normalizeRoom(room, userId))));
  }

  async function searchUsers(query) {
    const term = String(query || '').trim();
    if (!term) return [];
    const social = window.UniGoSocialApi;
    if (typeof social?.searchUsers !== 'function') throw chatError('CHAT_SEARCH_UNAVAILABLE', uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อม'));
    let result;
    try {
      result = await social.searchUsers(term, { limit: 20 });
    } catch (error) {
      if (error && typeof error === 'object') { error.method ||= 'GET'; error.path ||= '/api/v1/users/search'; }
      throw error;
    }
    const users = result?.users;
    if (!Array.isArray(users)) throw chatError('CHAT_BAD_RESPONSE', uiText('รูปแบบผลค้นหาผู้ใช้ไม่ถูกต้อง'));
    const currentUserId = store.getVerifiedCurrentUserId();
    if (typeof currentUserId !== 'string' || !store.isCurrentAccountVerified(currentUserId)) throw chatError('CHAT_ACCOUNT_UNVERIFIED', uiText('กรุณายืนยันบัญชีก่อนค้นหาผู้ใช้'));
    const mapped = users.filter((user) => String(user.id) !== currentUserId).map((user) => ({
      id: String(user.id), username: user.username || '', displayName: user.displayName || user.display_name || user.username || '',
      avatarUrl: user.avatarUrl || user.avatar_url || '', role: educationRole(user.educationType || user.education_type),
    }));
    mapped.forEach((user) => userCache.set(user.id, user));
    return mapped;
  }

  function emitJoin(socket, subscription) {
    if (!socket || !socket.connected || state.active !== subscription) return Promise.reject(chatError('CHAT_SOCKET_OFFLINE', uiText('การเชื่อมต่อแชทขาดหาย')));
    subscription.joined = false;
    const generation = ++state.generation;
    return new Promise((resolve, reject) => {
      subscription.joinTimer = window.setTimeout(() => reject(chatError('CHAT_JOIN_TIMEOUT', uiText('เข้าห้องแชทไม่สำเร็จ กรุณาลองใหม่'))), 10000);
      socket.timeout(10000).emit('chat:join', { roomId: subscription.roomId }, (timeoutError, response) => {
        if (subscription.joinTimer) window.clearTimeout(subscription.joinTimer);
        if (state.active !== subscription || generation !== state.generation) return reject(chatError('CHAT_ROOM_CHANGED', uiText('ห้องแชทเปลี่ยนแล้ว')));
        if (timeoutError) return reject(chatError('CHAT_JOIN_TIMEOUT', uiText('ยืนยันการเข้าห้องแชทไม่สำเร็จ')));
        if (!response?.success || String(response.data?.roomId) !== subscription.roomId) {
          return reject(chatError(response?.error?.code || 'CHAT_JOIN_REJECTED', response?.error?.message || uiText('ไม่มีสิทธิ์เข้าห้องแชทนี้')));
        }
        subscription.joined = true;
        resolve(response.data);
      });
    });
  }

  async function getMessagesPage(chatId, options = {}) {
    await verifiedAccount();
    const id = assertId(chatId, uiText('รหัสห้อง'));
    const params = new URLSearchParams({ page: String(options.page || 1), limit: String(options.limit || 100) });
    const payload = await api.request(`/api/v1/chat/rooms/${encodeURIComponent(id)}/messages?${params.toString()}`);
    const data = payload?.data;
    if (!data || !Array.isArray(data.messages) || !data.pagination) throw chatError('CHAT_BAD_RESPONSE', uiText('รูปแบบประวัติข้อความไม่ถูกต้อง'));
    return { messages: data.messages.map(normalizeMessage), pagination: data.pagination };
  }

  function notifyError(error) {
    window.dispatchEvent(new CustomEvent('unigo-chat-error', { detail: { code: error?.code || 'CHAT_ERROR', message: error?.message || uiText('เกิดข้อผิดพลาดในแชท') } }));
  }

  function revalidateSocketSession(socket, subscription) {
    if (!subscription || subscription.authRetryUsed || state.active !== subscription || state.socket !== socket) return;
    subscription.authRetryUsed = true;
    auth.getCurrentAccount({ force: true, allowGuest: true }).then((account) => {
      if (account?.user?.id === subscription.userId && state.active === subscription && state.socket === socket && !socket.connected) {
        socket.connect();
      }
    }).catch(() => {});
  }

  function destroySocket() {
    state.generation += 1;
    if (state.active?.joinTimer) window.clearTimeout(state.active.joinTimer);
    if (state.active?.readyTimer) window.clearTimeout(state.active.readyTimer);
    state.active?.rejectReady?.(chatError('CHAT_ROOM_CHANGED', uiText('ห้องแชทถูกปิดหรือเปลี่ยนแล้ว')));
    state.active = null;
    const socket = state.socket;
    state.socket = null;
    state.userId = '';
    if (socket) { socket.removeAllListeners(); socket.disconnect(); }
  }

  function createSocket(userId) {
    if (typeof window.io !== 'function') throw chatError('CHAT_SOCKET_UNAVAILABLE', uiText('ไม่พบ Socket.IO client'));
    const socket = window.io({ autoConnect: false, withCredentials: true });
    state.socket = socket;
    state.userId = userId;
    socket.on('disconnect', (reason) => {
      const subscription = state.active;
      if (subscription) subscription.joined = false;
      window.dispatchEvent(new CustomEvent('unigo-chat-connection-state', { detail: { connected: false, reason: String(reason || '') } }));
      if (reason === 'io server disconnect') revalidateSocketSession(socket, subscription);
    });
    socket.on('chat:message', (message) => {
      const active = state.active;
      if (!active || String(message?.room_id) !== active.roomId) return;
      active.onMessage(normalizeMessage(message));
    });
    socket.on('chat:error', (error) => {
      const safe = chatError(error?.code || 'CHAT_ERROR', error?.message || uiText('เกิดข้อผิดพลาดในแชท'));
      notifyError(safe);
      if (safe.code === 'UNAUTHORIZED') {
        socket.disconnect();
        revalidateSocketSession(socket, state.active);
      }
    });
    return socket;
  }

  function subscribeToChat({ chatId, onMessage }) {
    const roomId = assertId(chatId, uiText('รหัสห้อง'));
    if (typeof onMessage !== 'function') throw new TypeError('Chat listener is required.');
    const userId = store.getVerifiedCurrentUserId();
    if (!userId || !store.isCurrentAccountVerified(userId)) throw chatError('CHAT_ACCOUNT_UNVERIFIED', uiText('กรุณายืนยันบัญชีก่อนเข้าห้องแชท'));
    if (state.accountId !== userId) {
      destroySocket(); userCache.clear(); state.accountId = userId;
    }
    if (state.active?.roomId === roomId && state.userId === userId) {
      state.active.onMessage = onMessage;
      return unsubscribeHandle(state.active);
    }
    destroySocket();
    const subscription = { roomId, userId, onMessage, joined: false, joinTimer: null, ready: null, authRetryUsed: false };
    state.active = subscription;
    const socket = createSocket(userId);
    let connectCount = 0;
    subscription.ready = new Promise((resolve, reject) => {
      subscription.resolveReady = resolve; subscription.rejectReady = reject;
    });
    subscription.readyTimer = window.setTimeout(() => {
      subscription.rejectReady?.(chatError('CHAT_SOCKET_CONNECTION_TIMEOUT', uiText('เชื่อมต่อห้องแชทไม่สำเร็จ กรุณาลองใหม่')));
      subscription.rejectReady = null;
    }, 15000);
    socket.on('connect_error', () => {
      const error = chatError('CHAT_SOCKET_CONNECTION_FAILED', uiText('เชื่อมต่อ Live Chat ไม่สำเร็จ'));
      notifyError(error);
      subscription.rejectReady?.(error); subscription.rejectReady = null;
    });
    // Resolve initial readiness only after the server confirms authorized room membership.
    socket.on('connect', async () => {
      const reconnect = connectCount > 0;
      connectCount += 1;
      try {
        await emitJoin(socket, subscription);
        if (subscription.readyTimer) window.clearTimeout(subscription.readyTimer);
        subscription.resolveReady?.(); subscription.resolveReady = null;
        window.dispatchEvent(new CustomEvent('unigo-chat-connection-state', { detail: { connected: true, roomId } }));
        if (reconnect && state.active === subscription) {
          const page = await getMessagesPage(roomId, { page: 1, limit: 100 });
          if (state.active === subscription) page.messages.forEach(onMessage);
        }
      } catch (error) {
        subscription.rejectReady?.(error); subscription.rejectReady = null; notifyError(error);
      }
    });
    socket.connect();
    return unsubscribeHandle(subscription);
  }

  function unsubscribeHandle(subscription) {
    const unsubscribe = () => {
      if (state.active !== subscription) return;
      destroySocket();
    };
    unsubscribe.ready = subscription.ready;
    return unsubscribe;
  }

  async function sendMessage({ chatId, text }) {
    const { userId } = await verifiedAccount();
    const roomId = assertId(chatId, uiText('รหัสห้อง'));
    const content = String(text || '').trim();
    if (!content || content.length > 2000) throw chatError('CHAT_INVALID_MESSAGE', uiText('ข้อความต้องมีความยาวไม่เกิน 2,000 ตัวอักษร'));
    const socket = state.socket; const subscription = state.active;
    if (!socket?.connected || !subscription?.joined || subscription.roomId !== roomId || state.userId !== userId) {
      throw chatError('CHAT_SOCKET_OFFLINE', uiText('ยังไม่ได้เชื่อมต่อห้องแชท กรุณารอแล้วลองส่งอีกครั้ง'));
    }
    const response = await new Promise((resolve, reject) => {
      socket.timeout(10000).emit('chat:send', { roomId, content }, (timeoutError, ack) => {
        if (timeoutError) return reject(chatError('CHAT_ACK_TIMEOUT', uiText('ยังไม่ได้รับคำยืนยันจากระบบ ข้อความอาจถูกบันทึกแล้ว จึงไม่ส่งซ้ำอัตโนมัติ')));
        if (!ack?.success || !ack.data?.id) return reject(chatError(ack?.error?.code || 'CHAT_SEND_REJECTED', ack?.error?.message || uiText('ระบบไม่ยืนยันการบันทึกข้อความ')));
        resolve(ack.data);
      });
    });
    return { confirmed: true, message: normalizeMessage(response) };
  }

  const backend = {
    async getCurrentUser() {
      const { account, profile, userId } = await verifiedAccount();
      return { id: userId, username: account.user.username || profile.username || '', displayName: profile.displayName || '', avatarUrl: profile.avatarUrl || '', role: account.user.role || 'user' };
    },
    async listChats({ userId } = {}) {
      const verified = await verifiedAccount();
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      return fetchRoomList();
    },
    async searchCurrentUserFriends({ userId, query } = {}) {
      let verified;
      try { verified = await verifiedAccount(); }
      catch (error) {
        if (error && typeof error === 'object') { error.method ||= 'GET'; error.path ||= '/api/v1/auth/me'; }
        throw error;
      }
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      return searchUsers(query);
    },
    async openDirectChat({ userId, friendId }) {
      const verified = await verifiedAccount();
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      const targetUserId = assertId(friendId, uiText('รหัสผู้ใช้'));
      if (targetUserId === verified.userId) throw chatError('CHAT_INVALID_TARGET', uiText('ไม่สามารถเริ่มแชทกับบัญชีตัวเองได้'));
      const payload = await api.request('/api/v1/chat/rooms', { method: 'POST', json: { roomType: 'direct', targetUserId } });
      const room = payload?.data?.room;
      if (!room?.id) throw chatError('CHAT_BAD_RESPONSE', uiText('ระบบไม่ยืนยันห้องแชท'));
      const participants = Array.isArray(room.participants) ? room.participants : [];
      const mapped = normalizeRoom({ ...room, participants, last_message: null }, verified.userId);
      if (!mapped.friend && room.room_type === 'direct') {
        const friend = userCache.get(targetUserId);
        if (friend) { mapped.friend = friend; mapped.displayName = friend.displayName; mapped.avatarUrl = friend.avatarUrl; mapped.role = friend.role; }
      }
      return completeDirectRoomProfile(mapped);
    },
    async createGroupChat({ userId, name, participantIds } = {}) {
      const verified = await verifiedAccount();
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      const groupName = String(name || '').trim();
      if (!groupName || groupName.length > 150) throw chatError('CHAT_INVALID_GROUP', uiText('ชื่อกลุ่มต้องมีความยาว 1–150 ตัวอักษร'));
      if (!Array.isArray(participantIds)) throw chatError('CHAT_INVALID_GROUP', uiText('เลือกรายชื่อสมาชิกอย่างน้อยหนึ่งคน'));
      const members = [...new Set(participantIds.map((id) => assertId(id, uiText('รหัสผู้ใช้'))).filter((id) => id !== verified.userId))];
      if (!members.length) throw chatError('CHAT_INVALID_GROUP', uiText('เลือกสมาชิกคนอื่นอย่างน้อยหนึ่งคน'));
      const payload = await api.request('/api/v1/chat/rooms', {
        method: 'POST', json: { roomType: 'group', name: groupName, participantIds: members },
      });
      const room = payload?.data?.room;
      if (!room?.id) throw chatError('CHAT_BAD_RESPONSE', uiText('ระบบไม่ยืนยันห้องกลุ่ม'));
      return normalizeRoom({ ...room, participants: Array.isArray(room.participants) ? room.participants : [], last_message: null }, verified.userId);
    },
    async getMessages({ chatId, page, limit } = {}) {
      return getMessagesPage(chatId, { page, limit });
    },
    async sendMessage({ chatId, text } = {}) { return sendMessage({ chatId, text }); },
    async getMessagesPage({ chatId, page, limit } = {}) { return getMessagesPage(chatId, { page, limit }); },
    subscribeToChat,
    canSend(chatId) { return Boolean(state.socket?.connected && state.active?.joined && state.active.roomId === String(chatId)); },
  };

  window.addEventListener('unigo-account-state-change', (event) => {
    const account = event.detail;
    const profile = store.getVerifiedCurrentProfile();
    const nextId = account?.status === 'authenticated' && typeof account.user?.id === 'string'
      && profile?.userId === account.user.id && store.isCurrentAccountVerified(account.user.id) ? account.user.id : '';
    if (state.accountId !== nextId) {
      destroySocket();
      userCache.clear();
      state.accountId = nextId;
    }
  });
  window.addEventListener('pagehide', destroySocket, { once: true });
  window.UniGoChatBackend = backend;
}());
