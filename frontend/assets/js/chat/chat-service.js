var uiText = window.UniGoPreferences?.t || (text => text);
// กำหนดจุดเชื่อมข้อมูลแชทจากระบบของทีม โดยไม่สมมติ URL หรือรูปแบบ API
(function () {
  const namespace = window.UniGoChat = window.UniGoChat || {};
  // แสดงชื่อพร้อมโรล โดยใช้สีเดียวกันทั้งรายการแชทและหัวห้อง
  namespace.renderName = function (element, name, role) {
    element.textContent = name;
    if (!role) return;
    const label = document.createElement('span');
    label.className = 'chat-person-role';
    label.dataset.role = role;
    label.textContent = role;
    element.append(' · ', label);
  };
  const requiredMethods = [
    'getCurrentUser',
    'listChats',
    'searchCurrentUserFriends',
    'openDirectChat',
    'getMessages',
    'sendMessage'
  ];

  /*
   * Adapter contract for the team backend:
   * getCurrentUser -> { id }
   * listChats -> [{ id, type: 'direct'|'group', displayName, role?, avatarUrl?, lastMessage?, lastActivityAt?, unreadCount?, memberCount? }]
   * searchCurrentUserFriends -> active public users from the existing user-search API
   * openDirectChat -> server-created room; sender identity is taken only from the session
   * getMessages -> [{ id, chatId, senderId, senderName?, text, createdAt }]
   * sendMessage -> { confirmed: true, message? } only after server acknowledgement; reject or return confirmed:false on failure
   * subscribeToChat (optional) -> subscribe to this chat id and return an unsubscribe function
   * getGroupMembers -> [{ id, displayName, role, avatarUrl? }]
   * updateGroup -> updated chat; changes may contain displayName or avatarUrl (data URL)
   * leaveGroup -> { confirmed: true } after the current user leaves successfully
   */

  function serviceError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function adapter() {
    return window.UniGoChatBackend || null;
  }

  // ตรวจว่าระบบบัญชี เพื่อน ห้อง และข้อความพร้อมก่อนเปิดความสามารถแชท
  function isReady() {
    const backend = adapter();
    return Boolean(backend && requiredMethods.every((method) => typeof backend[method] === 'function'));
  }

  // เรียกเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้
  async function callBackend(method, data) {
    const backend = adapter();
    if (!backend || typeof backend[method] !== 'function') {
      throw serviceError('CHAT_SERVICE_NOT_READY', uiText('ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ'));
    }
    try {
      return await backend[method](data);
    } catch (error) {
      if (error && (error.code || error.status)) {
        if (!error.code) error.code = 'CHAT_API_ERROR';
        throw error;
      }
      throw serviceError('CHAT_CONNECTION_ERROR', uiText('เชื่อมต่อบริการแชทไม่ได้'));
    }
  }

  const service = {
    isReady,
    getGroupMembers(chatId) { return callBackend('getGroupMembers', { chatId }); },
    updateGroup(chatId, changes) { return callBackend('updateGroup', { chatId, changes }); },
    leaveGroup(chatId) { return callBackend('leaveGroup', { chatId }); },
    getCurrentUser() {
      return callBackend('getCurrentUser', {});
    },
    async listChats(userId) {
      const chats = await callBackend('listChats', { userId });
      if (!Array.isArray(chats)) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบรายการแชทไม่ถูกต้อง'));
      return chats;
    },
    // ค้นผู้ใช้ที่ active ผ่าน Search API; สิทธิ์เข้าห้องยังตรวจโดย server
    async searchCurrentUserFriends(userId, query) {
      const friends = await callBackend('searchCurrentUserFriends', { userId, query });
      if (!Array.isArray(friends)) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบรายการเพื่อนไม่ถูกต้อง'));
      return friends;
    },
    // ให้ Server คืนห้องเดิมถ้ามี เพื่อป้องกันห้องบุคคลซ้ำ
    async openDirectChat(userId, friendId) {
      const chat = await callBackend('openDirectChat', { userId, friendId });
      if (!chat || !chat.id) throw serviceError('CHAT_BAD_RESPONSE', uiText('Server ไม่ได้ยืนยันห้องแชท'));
      return chat;
    },
    async createGroupChat(userId, name, participantIds) {
      const chat = await callBackend('createGroupChat', { userId, name, participantIds });
      if (!chat || !chat.id || chat.type !== 'group') throw serviceError('CHAT_BAD_RESPONSE', uiText('Server ไม่ได้ยืนยันห้องกลุ่ม'));
      return chat;
    },
    async getMessages(chatId, options = {}) {
      const result = await callBackend('getMessages', { chatId: String(chatId), ...options });
      const messages = Array.isArray(result) ? result : result?.messages;
      if (!Array.isArray(messages)) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบข้อความไม่ถูกต้อง'));
      return messages;
    },
    async getMessagesPage(chatId, options = {}) {
      const backend = adapter();
      if (!backend || typeof backend.getMessagesPage !== 'function') {
        const messages = await service.getMessages(chatId, options);
        return { messages, pagination: { page: 1, totalPages: 1 } };
      }
      const result = await callBackend('getMessagesPage', { chatId: String(chatId), ...options });
      if (!result || !Array.isArray(result.messages) || !result.pagination) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบประวัติข้อความไม่ถูกต้อง'));
      return result;
    },
    async sendMessage(chatId, text) {
      const response = await callBackend('sendMessage', { chatId, text });
      if (!response || response.confirmed !== true) {
        throw serviceError('CHAT_SEND_NOT_CONFIRMED', uiText('Server ยังไม่ยืนยันการส่งข้อความ'));
      }
      return response;
    },
    // เชื่อม realtime ผ่าน adapter เมื่อทีมมี event/socket จริงแล้วเท่านั้น
    subscribeToChat(chatId, onMessage) {
      const backend = adapter();
      if (!backend || typeof backend.subscribeToChat !== 'function') return null;
      return backend.subscribeToChat({ chatId, onMessage });
    },
    canSend(chatId) {
      const backend = adapter();
      return typeof backend?.canSend === 'function' && backend.canSend(String(chatId));
    }
  };

  namespace.service = service;
}());
