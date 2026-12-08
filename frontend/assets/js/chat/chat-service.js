// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   serviceError, adapter
// ตรวจข้อมูลและสิทธิ์
//   isReady
// อ่านข้อมูลและเรียก API
//   callBackend

var uiText = window.UniGoPreferences?.t || (text => text);
// กำหนดจุดเชื่อมข้อมูลแชทจากระบบของทีม โดยไม่สมมติ URL หรือรูปแบบ API
(function () {
  // เก็บ window.UniGoChat = window.UniGoChat || {} ไว้ใน namespace
  const namespace = window.UniGoChat = window.UniGoChat || {};
  // แสดงชื่อพร้อมโรล โดยใช้สีเดียวกันทั้งรายการแชทและหัวห้อง
  namespace.renderName = function (element, name, role) {
    // ค่าที่รับมา: element = องค์ประกอบบนหน้าที่จะใช้ / name = ชื่อที่ใช้ระบุรายการ / role

    // นำค่า name ไปแสดงเป็นข้อความใน element
    element.textContent = name;
    // ถ้า role เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!role) return;
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน label
    const label = document.createElement('span');
    // กำหนดคลาสให้ label เพื่อใช้จัดหน้าตาด้วย CSS
    label.className = 'chat-person-role';
    // เก็บค่าจาก role ไว้ใน label.dataset.role
    label.dataset.role = role;
    // นำค่า role ไปแสดงเป็นข้อความใน label
    label.textContent = role;
    // เพิ่ม “ · ”, label ลงใน element
    element.append(' · ', label);
  };
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน requiredMethods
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

  // สร้างข้อผิดพลาดที่ส่วนเรียกใช้แยกประเภทได้
  function serviceError(code, message) {
    // ค่าที่รับมา: code / message = ข้อความที่จะใช้แจ้งผล

    // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
    const error = new Error(message);
    // เก็บค่าจาก code ไว้ใน error.code
    error.code = code;
    // ส่งค่าใน error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return error;
  }

  // อ่านตัวเชื่อมต่อแชทกับระบบหลังบ้าน
  function adapter() {
    // ส่ง ค่า window.UniGoChatBackend ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return window.UniGoChatBackend || null;
  }

  // ตรวจว่าระบบบัญชี เพื่อน ห้อง และข้อความพร้อมก่อนเปิดความสามารถแชท
  function isReady() {
    // เรียก adapter() เพื่ออ่านตัวเชื่อมต่อแชทกับระบบหลังบ้าน แล้วเก็บผลไว้ใน backend
    const backend = adapter();
    // ส่ง เรียก Boolean() โดยส่ง backend && requiredMethods.every((method) => typeof backend[method] === 'function') กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Boolean(backend && requiredMethods.every((method) => typeof backend[method] === 'function'));
  }

  // เรียกเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้
  async function callBackend(method, data) {
    // ค่าที่รับมา: method = วิธีส่งคำขอ / data = ข้อมูลที่จะนำไปใช้

    // เรียก adapter() เพื่ออ่านตัวเชื่อมต่อแชทกับระบบหลังบ้าน แล้วเก็บผลไว้ใน backend
    const backend = adapter();
    // ถ้า backend เป็นค่าว่างหรือ false หรือ typeof backend[method] ไม่เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
    if (!backend || typeof backend[method] !== 'function') {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw serviceError('CHAT_SERVICE_NOT_READY', uiText('ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ'));
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // ส่ง ผลจาก เรียก backend[method]() โดยส่ง data และรอให้เสร็จ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return await backend[method](data);
    } catch (error) {
      // ถ้า error เป็นจริงหรือมีค่า และ error.code เป็นจริงหรือมีค่า หรือ error.status เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (error && (error.code || error.status)) {
        // ถ้า error.code เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!error.code) error.code = 'CHAT_API_ERROR';
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
      }
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw serviceError('CHAT_CONNECTION_ERROR', uiText('เชื่อมต่อบริการแชทไม่ได้'));
    }
  }

  // เก็บ ออบเจ็กต์ที่รวม isReady, getGroupMembers, updateGroup, leaveGroup, getCurrentUser, listChats และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน service
  const service = {
    isReady,
    // อ่านรายชื่อสมาชิกของกลุ่มที่เลือก
    getGroupMembers(chatId) { return callBackend('getGroupMembers', { chatId }); },
    // ส่งข้อมูลชื่อหรือรูปกลุ่มที่แก้ไข
    updateGroup(chatId, changes) { return callBackend('updateGroup', { chatId, changes }); },
    // ขอออกจากกลุ่มที่เลือก
    leaveGroup(chatId) { return callBackend('leaveGroup', { chatId }); },
    // อ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ
    getCurrentUser() {
      // ส่ง เรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return callBackend('getCurrentUser', {});
    },
    // อ่านรายชื่อห้องแชทของบัญชีปัจจุบัน
    async listChats(userId) {
      // ค่าที่รับมา: userId = รหัสผู้ใช้

      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน chats
      const chats = await callBackend('listChats', { userId });
      // ถ้า Array.isArray(chats) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!Array.isArray(chats)) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบรายการแชทไม่ถูกต้อง'));
      // ส่งค่าใน chats กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return chats;
    },
    // ค้นผู้ใช้ที่ active ผ่าน Search API; สิทธิ์เข้าห้องยังตรวจโดย server
    async searchCurrentUserFriends(userId, query) {
      // ค่าที่รับมา: userId = รหัสผู้ใช้ / query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน friends
      const friends = await callBackend('searchCurrentUserFriends', { userId, query });
      // ถ้า Array.isArray(friends) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!Array.isArray(friends)) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบรายการเพื่อนไม่ถูกต้อง'));
      // ส่งค่าใน friends กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return friends;
    },
    // ให้ Server คืนห้องเดิมถ้ามี เพื่อป้องกันห้องบุคคลซ้ำ
    async openDirectChat(userId, friendId) {
      // ค่าที่รับมา: userId = รหัสผู้ใช้ / friendId

      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน chat
      const chat = await callBackend('openDirectChat', { userId, friendId });
      // ถ้า chat เป็นค่าว่างหรือ false หรือ chat.id เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!chat || !chat.id) throw serviceError('CHAT_BAD_RESPONSE', uiText('Server ไม่ได้ยืนยันห้องแชท'));
      // ส่งค่าใน chat กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return chat;
    },
    // ส่งคำขอสร้างห้องแชทกลุ่ม
    async createGroupChat(userId, name, participantIds) {
      // ค่าที่รับมา: userId = รหัสผู้ใช้ / name = ชื่อที่ใช้ระบุรายการ / participantIds

      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน chat
      const chat = await callBackend('createGroupChat', { userId, name, participantIds });
      // ถ้า chat เป็นค่าว่างหรือ false หรือ chat.id เป็นค่าว่างหรือ false หรือ chat.type ไม่เท่ากับ “group” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!chat || !chat.id || chat.type !== 'group') throw serviceError('CHAT_BAD_RESPONSE', uiText('Server ไม่ได้ยืนยันห้องกลุ่ม'));
      // ส่งค่าใน chat กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return chat;
    },
    // โหลดข้อความในห้องตามเงื่อนไขที่ส่งมา
    async getMessages(chatId, options = {}) {
      // ค่าที่รับมา: chatId = รหัสห้องแชท / options = ตัวเลือกเพิ่มเติมของการทำงาน

      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน result
      const result = await callBackend('getMessages', { chatId: String(chatId), ...options });
      // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(result) เป็นจริงหรือมีค่า ไว้ใน messages
      const messages = Array.isArray(result) ? result : result?.messages;
      // ถ้า Array.isArray(messages) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!Array.isArray(messages)) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบข้อความไม่ถูกต้อง'));
      // ส่งค่าใน messages กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return messages;
    },
    // โหลดข้อความแชททีละหน้าตามเงื่อนไข
    async getMessagesPage(chatId, options = {}) {
      // ค่าที่รับมา: chatId = รหัสห้องแชท / options = ตัวเลือกเพิ่มเติมของการทำงาน

      // เรียก adapter() เพื่ออ่านตัวเชื่อมต่อแชทกับระบบหลังบ้าน แล้วเก็บผลไว้ใน backend
      const backend = adapter();
      // ถ้า backend เป็นค่าว่างหรือ false หรือ typeof backend.getMessagesPage ไม่เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
      if (!backend || typeof backend.getMessagesPage !== 'function') {
        // รอเรียก service.getMessages() โดยส่ง chatId, options และรอให้เสร็จ แล้วเก็บผลไว้ใน messages
        const messages = await service.getMessages(chatId, options);
        // ส่ง ออบเจ็กต์ที่รวม messages, pagination กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { messages, pagination: { page: 1, totalPages: 1 } };
      }
      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน result
      const result = await callBackend('getMessagesPage', { chatId: String(chatId), ...options });
      // ถ้า result เป็นค่าว่างหรือ false หรือ Array.isArray(result.messages) เป็นค่าว่างหรือ false หรือ result.pagination เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!result || !Array.isArray(result.messages) || !result.pagination) throw serviceError('CHAT_BAD_RESPONSE', uiText('รูปแบบประวัติข้อความไม่ถูกต้อง'));
      // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return result;
    },
    // ส่งข้อความไปยังห้องและรอผลยืนยันจากระบบ
    async sendMessage(chatId, text) {
      // ค่าที่รับมา: chatId = รหัสห้องแชท / text = ข้อความที่ต้องแสดงหรือบันทึก

      // รอเรียก callBackend() เพื่อเมธอดผ่าน adapter เดียว พร้อมคืนข้อผิดพลาดที่ UI ใช้บอกสถานะได้ แล้วเก็บผลไว้ใน response
      const response = await callBackend('sendMessage', { chatId, text });
      // ถ้า response เป็นค่าว่างหรือ false หรือ response.confirmed ไม่เท่ากับ true ให้ทำคำสั่งในเงื่อนไขนี้
      if (!response || response.confirmed !== true) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw serviceError('CHAT_SEND_NOT_CONFIRMED', uiText('Server ยังไม่ยืนยันการส่งข้อความ'));
      }
      // ส่งค่าใน response กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return response;
    },
    // เชื่อม realtime ผ่าน adapter เมื่อทีมมี event/socket จริงแล้วเท่านั้น
    subscribeToChat(chatId, onMessage) {
      // ค่าที่รับมา: chatId = รหัสห้องแชท / onMessage

      // เรียก adapter() เพื่ออ่านตัวเชื่อมต่อแชทกับระบบหลังบ้าน แล้วเก็บผลไว้ใน backend
      const backend = adapter();
      // ถ้า backend เป็นค่าว่างหรือ false หรือ typeof backend.subscribeToChat ไม่เท่ากับ “function” ให้ส่ง null กลับไปทันที
      if (!backend || typeof backend.subscribeToChat !== 'function') return null;
      // ส่ง เรียก backend.subscribeToChat() โดยส่ง { chatId, onMessage } กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return backend.subscribeToChat({ chatId, onMessage });
    },
    // ตรวจว่าห้องพร้อมให้ส่งข้อความได้หรือไม่
    canSend(chatId) {
      // ค่าที่รับมา: chatId = รหัสห้องแชท

      // เรียก adapter() เพื่ออ่านตัวเชื่อมต่อแชทกับระบบหลังบ้าน แล้วเก็บผลไว้ใน backend
      const backend = adapter();
      // ส่ง ผลตรวจเงื่อนไข typeof backend?.canSend เท่ากับ “function” และ backend.canSend(String(chatId)) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return typeof backend?.canSend === 'function' && backend.canSend(String(chatId));
    }
  };

  // เก็บค่าจาก service ไว้ใน namespace.service
  namespace.service = service;
}());
