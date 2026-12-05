// ข้อมูลแชทตัวอย่างในหน่วยความจำ สำหรับทดลอง Frontend ก่อนเชื่อม Backend
(function () {
  if (window.UniGoChatBackend) return;
  const user = { id: 'demo-me', displayName: 'คุณ' };
  const friends = window.UniGoDemo.people;
  const chats = [
    { id: 'demo-chat-pim', type: 'direct', friendId: 'demo-pim', displayName: friends[0].displayName, unreadCount: 1 },
    { id: 'demo-chat-portfolio', type: 'group', displayName: 'เพื่อนเตรียมพอร์ต · ตัวอย่าง', memberCount: 4, unreadCount: 2 },
    { id: 'demo-chat-bright', type: 'direct', friendId: 'demo-bright', displayName: friends[1].displayName, unreadCount: 0 },
    { id: 'demo-chat-tgat', type: 'group', displayName: 'ติว TGAT · ตัวอย่าง', memberCount: 5, unreadCount: 0 }
  ];
  const histories = new Map();
  chats.filter((chat) => chat.type === 'direct').forEach((chat) => {
    const friend = friends.find((person) => person.id === chat.friendId);
    chat.role = friend.role;
    chat.avatarUrl = friend.avatarUrl;
    chat.initiatorId = user.id;
    chat.recipientId = chat.friendId;
    chat.started = true;
  });
  const members = [user, ...friends].map((member) => ({ ...member, role: member.role || 'นักเรียน' }));
  chats.filter((chat) => chat.type === 'group').forEach((chat) => {
    chat.members = structuredClone(members);
    chat.memberCount = members.length;
  });

  function groupById(id) {
    const chat = chats.find((item) => item.id === id && item.type === 'group');
    if (!chat) throw new Error('ไม่พบกลุ่มตัวอย่าง');
    return chat;
  }

  // สร้างบทสนทนาเริ่มต้น โดยเวลาจะอิงจากเวลาที่เปิดหน้าเว็บ
  function seed(chat, lines, minutesAgo) {
    const messages = lines.map(([senderId, senderName, text], index) => ({
      id: `${chat.id}-${index}`, chatId: chat.id, senderId, senderName, text,
      createdAt: new Date(Date.now() - (minutesAgo - index) * 60000).toISOString()
    }));
    histories.set(chat.id, messages);
    chat.lastMessage = messages[messages.length - 1];
    chat.lastActivityAt = chat.lastMessage.createdAt;
  }
  seed(chats[0], [
    ['demo-pim', 'พิม', 'แจนเริ่มทำพอร์ตหรือยัง เรากำลังเลือกผลงานอยู่เลย'],
    [user.id, 'คุณ', 'เริ่มแล้ว กำลังจัดหน้ากิจกรรมกับผลงานออกแบบ'],
    ['demo-pim', 'พิม', 'ลองเรียงจากผลงานที่เกี่ยวกับคณะที่จะยื่นก่อนนะ'],
    [user.id, 'คุณ', 'โอเค ขอบคุณมาก เดี๋ยวลองจัดใหม่'],
    ['demo-pim', 'พิม', 'ถ้าแชร์ลง Portfolio Hub แล้วส่งมาบอกด้วยนะ']
  ], 12);
  seed(chats[1], [
    ['demo-bright', 'ไบรท์', 'ทุกคนใส่คำอธิบายผลงานยาวแค่ไหนกัน'],
    ['demo-mint', 'มิ้นท์', 'เราเขียนว่าโจทย์คืออะไร ทำอะไร และได้เรียนรู้อะไร'],
    [user.id, 'คุณ', 'แบบนี้อ่านง่ายดี เดี๋ยวลองใช้กับงานของเรา'],
    ['demo-pim', 'พิม', 'อย่าลืมเช็กข้อกำหนดจำนวนหน้าของแต่ละคณะด้วยนะ']
  ], 25);
  seed(chats[2], [
    ['demo-bright', 'ไบรท์', 'พรุ่งนี้อ่านหนังสือด้วยกันไหม'],
    [user.id, 'คุณ', 'ได้เลย เริ่มช่วงบ่ายได้ไหม'],
    ['demo-bright', 'ไบรท์', 'ได้ บ่ายสองนะ เจอกัน']
  ], 65);
  seed(chats[3], [
    ['demo-mint', 'มิ้นท์', 'วันนี้ลองจับเวลาทำแนวข้อสอบ TGAT กันไหม'],
    ['demo-pim', 'พิม', 'เอาสิ แล้วค่อยมาคุยข้อที่ยังไม่เข้าใจกัน'],
    [user.id, 'คุณ', 'เราเตรียมสมุดจดไว้แล้ว'],
    ['demo-mint', 'มิ้นท์', 'โอเค เจอกันตอนเย็นนะ']
  ], 120);

  // ใช้รูปแบบเดียวกับ service จริง เพื่อให้เปลี่ยนไปเชื่อม Backend ได้ภายหลัง
  window.UniGoChatDemo = {
    async getGroupMembers({ chatId }) { return structuredClone(groupById(chatId).members); },
    async updateGroup({ chatId, changes }) {
      const chat = groupById(chatId);
      if (typeof changes.displayName === 'string' && changes.displayName.trim()) chat.displayName = changes.displayName.trim();
      if (typeof changes.avatarUrl === 'string') chat.avatarUrl = changes.avatarUrl;
      return structuredClone(chat);
    },
    async leaveGroup({ chatId }) {
      groupById(chatId);
      chats.splice(chats.findIndex((chat) => chat.id === chatId), 1);
      histories.delete(chatId);
      return { confirmed: true };
    },
    async getCurrentUser() { return { ...user }; },
    // ห้องที่ยังไม่ได้ส่งข้อความแรกเห็นเฉพาะผู้เริ่ม ส่วนผู้รับยังไม่เห็น
    async listChats({ userId }) {
      return structuredClone(chats.filter((chat) => chat.type === 'group'
        ? chat.members.some((member) => member.id === userId)
        : chat.initiatorId === userId || (chat.recipientId === userId && chat.started)));
    },
    async searchCurrentUserFriends({ query }) {
      const search = query.trim().toLocaleLowerCase();
      return friends.filter((friend) => window.UniGoFollowing.has(friend.id) && `${friend.displayName} ${friend.username}`.toLocaleLowerCase().includes(search));
    },
    async openDirectChat({ friendId }) {
      const friend = friends.find((item) => item.id === friendId);
      if (!friend) throw new Error('ไม่พบเพื่อนตัวอย่าง');
      if (!window.UniGoFollowing.has(friendId)) throw new Error('ต้องติดตามผู้ใช้นี้ก่อนเพิ่มแชท');
      let chat = chats.find((item) => item.type === 'direct' && item.friendId === friendId);
      if (!chat) {
        chat = { id: `demo-chat-${friendId}`, type: 'direct', friendId, initiatorId: user.id, recipientId: friendId, started: false, displayName: friend.displayName, role: friend.role, avatarUrl: friend.avatarUrl, unreadCount: 0 };
        chats.push(chat);
        histories.set(chat.id, []);
      }
      return structuredClone(chat);
    },
    async getMessages({ chatId }) { return structuredClone(histories.get(chatId) || []); },
    // เพิ่มเฉพาะข้อความที่ผู้ใช้ส่งเอง ไม่มีการตอบกลับอัตโนมัติ
    async sendMessage({ chatId, text }) {
      const chat = chats.find((item) => item.id === chatId);
      if (!chat) throw new Error('ไม่พบห้องตัวอย่าง');
      if (!text.trim()) throw new Error('กรุณาพิมพ์ข้อความ');
      const message = { id: crypto.randomUUID(), chatId, senderId: user.id, senderName: user.displayName, text: text.trim(), createdAt: new Date().toISOString() };
      histories.get(chatId).push(message);
      chat.lastMessage = message;
      chat.lastActivityAt = message.createdAt;
      if (chat.type === 'direct') chat.started = true;
      return { confirmed: true, message: { ...message } };
    }
  };
  document.querySelector('#chat-demo-note').hidden = false;
}());
