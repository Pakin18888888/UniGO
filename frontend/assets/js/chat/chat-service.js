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
   * searchCurrentUserFriends -> followed users only [{ id, displayName, role?, username?, avatarUrl? }]
   * openDirectChat -> check following permission, return existing room or sender-only draft (started:false)
   * listChats -> recipients see a direct room only after its first non-empty message is confirmed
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
    return window.UniGoChatBackend || window.UniGoChatDemo || null;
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
      throw serviceError('CHAT_SERVICE_NOT_READY', 'ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ');
    }
    try {
      return await backend[method](data);
    } catch (error) {
      if (error && error.code) throw error;
      throw serviceError('CHAT_CONNECTION_ERROR', 'เชื่อมต่อบริการแชทไม่ได้');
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
      if (!Array.isArray(chats)) throw serviceError('CHAT_BAD_RESPONSE', 'รูปแบบรายการแชทไม่ถูกต้อง');
      return chats;
    },
    // ค้นเฉพาะเพื่อนของบัญชีปัจจุบัน ไม่ค้นผู้ใช้ทั่วไปในเว็บไซต์
    async searchCurrentUserFriends(userId, query) {
      const friends = await callBackend('searchCurrentUserFriends', { userId, query });
      if (!Array.isArray(friends)) throw serviceError('CHAT_BAD_RESPONSE', 'รูปแบบรายการเพื่อนไม่ถูกต้อง');
      return friends;
    },
    // ให้ Server คืนห้องเดิมถ้ามี เพื่อป้องกันห้องบุคคลซ้ำ
    async openDirectChat(userId, friendId) {
      const chat = await callBackend('openDirectChat', { userId, friendId });
      if (!chat || !chat.id) throw serviceError('CHAT_BAD_RESPONSE', 'Server ไม่ได้ยืนยันห้องแชท');
      return chat;
    },
    async getMessages(chatId) {
      const messages = await callBackend('getMessages', { chatId });
      if (!Array.isArray(messages)) throw serviceError('CHAT_BAD_RESPONSE', 'รูปแบบข้อความไม่ถูกต้อง');
      return messages;
    },
    async sendMessage(chatId, text) {
      const response = await callBackend('sendMessage', { chatId, text });
      if (!response || response.confirmed !== true) {
        throw serviceError('CHAT_SEND_NOT_CONFIRMED', 'Server ยังไม่ยืนยันการส่งข้อความ');
      }
      return response;
    },
    // เชื่อม realtime ผ่าน adapter เมื่อทีมมี event/socket จริงแล้วเท่านั้น
    subscribeToChat(chatId, onMessage) {
      const backend = adapter();
      if (!backend || typeof backend.subscribeToChat !== 'function') return null;
      return backend.subscribeToChat({ chatId, onMessage });
    }
  };

  namespace.service = service;
}());
