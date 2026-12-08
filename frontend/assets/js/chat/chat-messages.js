// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   visibleName
// บันทึกและเปลี่ยนข้อมูล
//   setStatus, setComposerEnabled, addMessage, sendCurrentMessage
//   updateChat
// แสดงผลและสร้างส่วนหน้าจอ
//   formatMessageTime, renderHeader, createMessageNode, renderMessages
// อ่านข้อมูลและเรียก API
//   loadOlderMessages
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   stopSubscription, openChat, closeChat

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// โหลดและแสดงข้อความของห้องที่เลือก พร้อมส่งเมื่อ Server ยืนยันเท่านั้น
(function () {
  // เก็บ ค่า window.UniGoChat ไว้ใน namespace
  const namespace = window.UniGoChat;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-empty” จาก document แล้วเก็บไว้ใน roomEmpty
  const roomEmpty = document.querySelector('#chat-room-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-header” จาก document แล้วเก็บไว้ใน roomHeader
  const roomHeader = document.querySelector('#chat-room-header');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-content” จาก document แล้วเก็บไว้ใน roomContent
  const roomContent = document.querySelector('#chat-room-content');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-name” จาก document แล้วเก็บไว้ใน roomName
  const roomName = document.querySelector('#chat-room-name');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-details” จาก document แล้วเก็บไว้ใน roomDetails
  const roomDetails = document.querySelector('#chat-room-details');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-avatar” จาก document แล้วเก็บไว้ใน roomAvatar
  const roomAvatar = document.querySelector('#chat-room-avatar');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-messages-status” จาก document แล้วเก็บไว้ใน messagesStatus
  const messagesStatus = document.querySelector('#chat-messages-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-message-list” จาก document แล้วเก็บไว้ใน messageList
  const messageList = document.querySelector('#chat-message-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-load-older” จาก document แล้วเก็บไว้ใน loadOlderButton
  const loadOlderButton = document.querySelector('#chat-load-older');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-composer” จาก document แล้วเก็บไว้ใน composer
  const composer = document.querySelector('#chat-composer');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-message-input” จาก document แล้วเก็บไว้ใน messageInput
  const messageInput = document.querySelector('#chat-message-input');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-send-button” จาก document แล้วเก็บไว้ใน sendButton
  const sendButton = document.querySelector('#chat-send-button');
  // เก็บ ออบเจ็กต์ที่รวม chat, currentUserId, messages, messageIds, requestId, subscription และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน state
  const state = { chat: null, currentUserId: null, messages: [], messageIds: new Set(), requestId: 0, subscription: null, sendingChatIds: new Set(), drafts: new Map(), historyPage: 1, historyPages: 1, loadingOlder: false };

  // เลือกชื่อห้องที่ใช้แสดงในหัวแชท
  function visibleName(chat) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท

    // ส่ง ค่า chat.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า chat.name ถ้าเป็นค่าว่างหรือ false จึงใช้ ผลตรวจเงื่อนไข chat.friend เป็นจริงหรือมีค่า และ chat.friend.displayName เป็นจริงหรือมีค่า ถ้าเป็นค่าว่างหรือ false จึงใช้ “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return chat.displayName || chat.name || (chat.friend && chat.friend.displayName) || '';
  }

  // แสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
  function setStatus(message, isError) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / isError = ระบุว่าเป็นข้อผิดพลาดหรือข้อความทั่วไป

    // นำค่า message ไปแสดงเป็นข้อความใน messagesStatus
    messagesStatus.textContent = message;
    // ถ้า message มีค่าให้แสดง messagesStatus ถ้าค่าว่างหรือ false ให้ซ่อน
    messagesStatus.hidden = !message;
    // สลับคลาส “is-error” ของ messagesStatus เพื่ออัปเดตหน้าตาหรือสถานะ
    messagesStatus.classList.toggle('is-error', Boolean(isError));
  }

  // เปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
  function setComposerEnabled(enabled) {
    // ค่าที่รับมา: enabled = สถานะเปิดให้ใช้งาน

    // เก็บ ผลตรวจเงื่อนไข enabled เป็นจริงหรือมีค่า และ namespace.service.isReady() เป็นจริงหรือมีค่า และ namespace.service.canSend(state.chat?.id) เป็นจริงหรือมีค่า ไว้ใน ready
    const ready = enabled && namespace.service.isReady() && namespace.service.canSend(state.chat?.id);
    // เปิดหรือปิด messageInput ตาม ค่าตรงข้ามของ ready
    messageInput.disabled = !ready;
    // เปิดหรือปิด sendButton ตาม ค่าตรงข้ามของ ready ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Boolean() โดยส่ง state.chat && state.sendingChatIds.has(state.chat.id)
    sendButton.disabled = !ready || Boolean(state.chat && state.sendingChatIds.has(state.chat.id));
  }

  // จัดเวลาที่แนบกับข้อความแชท
  function formatMessageTime(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า value เป็นค่าว่างหรือ false ให้ส่ง '' กลับไปทันที
    if (!value) return '';
    // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
    const date = new Date(value);
    // ถ้า Number.isNaN(date.getTime()) เป็นจริงหรือมีค่า ให้ส่ง '' กลับไปทันที
    if (Number.isNaN(date.getTime())) return '';
    // ส่ง เรียก new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: '2-digit', minute.format() โดยส่ง date กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: '2-digit', minute: '2-digit' }).format(date);
  }

  // แสดงชื่อและข้อมูลของห้องแชทที่เปิดอยู่
  function renderHeader(chat) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท

    // เรียก visibleName() เพื่อเลือกชื่อห้องที่ใช้แสดงในหัวแชท แล้วเก็บผลไว้ใน name
    const name = visibleName(chat);
    // เรียก namespace.renderName() โดยส่ง roomName, name, chat.type === 'group' ? '' : (chat.role || (chat.friend && chat.friend.role))
    namespace.renderName(roomName, name, chat.type === 'group' ? '' : (chat.role || (chat.friend && chat.friend.role)));
    // ล้างเนื้อหาที่อยู่ภายใน roomAvatar
    roomAvatar.replaceChildren();
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน initials
    const initials = document.createElement('span');
    // ใส่ ค่า Array.from(name.trim())[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน initials
    initials.textContent = Array.from(name.trim())[0] || '';
    // เพิ่ม initials ลงใน roomAvatar
    roomAvatar.append(initials);
    // เก็บ ค่า chat.avatarUrl ถ้าเป็นค่าว่างหรือ false จึงใช้ ผลตรวจเงื่อนไข chat.friend เป็นจริงหรือมีค่า และ chat.friend.avatarUrl เป็นจริงหรือมีค่า ไว้ใน avatarUrl
    const avatarUrl = chat.avatarUrl || (chat.friend && chat.friend.avatarUrl);
    // ถ้า typeof avatarUrl เท่ากับ “string” และ avatarUrl.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น ค่าใน avatarUrl
      image.src = avatarUrl;
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // ตั้ง image.hidden เป็น true เพื่อซ่อนส่วนนี้
      image.hidden = true;
      // เมื่อเกิดเหตุการณ์ loadที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('load', () => { initials.hidden = true; image.hidden = false; });
      // เมื่อเกิดเหตุการณ์ errorที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('error', () => image.remove());
      // เพิ่ม image ลงใน roomAvatar
      roomAvatar.append(image);
    }
    // ถ้า chat.type เท่ากับ “group” ให้ทำคำสั่งในเงื่อนไขนี้
    if (chat.type === 'group') {
      // เก็บ ค่าที่เลือกตามเงื่อนไข Number.isInteger(chat.memberCount) เป็นจริงหรือมีค่า ไว้ใน memberCount
      let memberCount = Number.isInteger(chat.memberCount) ? chat.memberCount : null;
      // ถ้า memberCount เท่ากับ null และ Array.isArray(chat.members) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (memberCount === null && Array.isArray(chat.members)) memberCount = chat.members.length;
      // ใส่ ค่าที่เลือกตามเงื่อนไข memberCount เท่ากับ null เป็นข้อความที่แสดงใน roomDetails
      roomDetails.textContent = memberCount === null ? uiText('กลุ่มสนทนา') : uiFormat`สมาชิก ${memberCount} คน · กลุ่มสนทนา`;
    } else {
      // ใส่ ค่าที่เลือกตามเงื่อนไข typeof chat.description เท่ากับ “string” เป็นข้อความที่แสดงใน roomDetails
      roomDetails.textContent = typeof chat.description === 'string' ? chat.description : uiText('แชทส่วนตัว');
    }
  }

  // สร้างกล่องข้อความหนึ่งข้อความ
  function createMessageNode(message) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

    // ถ้า message เป็นค่าว่างหรือ false หรือ typeof message.text ไม่เท่ากับ “string” ให้ส่ง null กลับไปทันที
    if (!message || typeof message.text !== 'string') return null;
    // เรียก window.UniGoProfileStore.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    // เก็บ verifiedProfile?.userId === String(state.currentUserId) ไว้ใน currentIdentityMatches
    const currentIdentityMatches = verifiedProfile?.userId === String(state.currentUserId);
    // เก็บ ผลตรวจเงื่อนไข currentIdentityMatches เป็นจริงหรือมีค่า และ String(message.senderId) เท่ากับ verifiedProfile.userId ไว้ใน own
    const own = currentIdentityMatches && String(message.senderId) === verifiedProfile.userId;
    // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน article
    const article = document.createElement('article');
    // กำหนดคลาสให้ article เพื่อใช้จัดหน้าตาด้วย CSS
    article.className = `chat-message ${own ? 'is-own' : 'is-other'}`;
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน bubble
    const bubble = document.createElement('div');
    // กำหนดคลาสให้ bubble เพื่อใช้จัดหน้าตาด้วย CSS
    bubble.className = 'chat-message-bubble';
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน meta
    const meta = document.createElement('p');
    // กำหนดคลาสให้ meta เพื่อใช้จัดหน้าตาด้วย CSS
    meta.className = 'chat-message-meta';
    // เก็บ ค่าที่เลือกตามเงื่อนไข own เป็นจริงหรือมีค่า และ verifiedProfile?.userId เท่ากับ String(state.currentUserId) ไว้ใน sender
    const sender = own && verifiedProfile?.userId === String(state.currentUserId)
      ? window.UniGoPublicProfiles.getDisplayName(verifiedProfile)
      : (typeof message.senderName === 'string' ? message.senderName : '');
    // เรียก formatMessageTime() เพื่อจัดเวลาที่แนบกับข้อความแชท แล้วเก็บผลไว้ใน time
    const time = formatMessageTime(message.createdAt);
    // ใส่ รวมข้อความใน [sender, time].filter(Boolean) โดยคั่นด้วย “ · ” เป็นข้อความที่แสดงใน meta
    meta.textContent = [sender, time].filter(Boolean).join(' · ');
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน body
    const body = document.createElement('p');
    // กำหนดคลาสให้ body เพื่อใช้จัดหน้าตาด้วย CSS
    body.className = 'chat-message-text';
    // ใส่ ค่า message.text เป็นข้อความที่แสดงใน body
    body.textContent = message.text;
    // ถ้า meta.textContent เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (meta.textContent) bubble.append(meta);
    // เพิ่ม body ลงใน bubble
    bubble.append(body);
    // เพิ่ม bubble ลงใน article
    article.append(bubble);
    // ส่งค่าใน article กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return article;
  }

  // เพิ่มข้อความเข้าหน้าสนทนาโดยไม่สร้างรายการซ้ำ
  function addMessage(message) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

    // ถ้า !state.chat || !message หรือ String(message.chatId) !== String(state.chat.id) หรือ message.id เป็นค่าว่างหรือ false หรือ state.messageIds.has(String(message.id)) เป็นจริงหรือมีค่า ให้ส่ง false กลับไปทันที
    if (!state.chat || !message || String(message.chatId) !== String(state.chat.id) || !message.id || state.messageIds.has(String(message.id))) return false;
    // เรียก createMessageNode() เพื่อสร้างกล่องข้อความหนึ่งข้อความ แล้วเก็บผลไว้ใน node
    const node = createMessageNode(message);
    // ถ้า node เป็นค่าว่างหรือ false ให้ส่ง false กลับไปทันที
    if (!node) return false;
    // เรียก state.messageIds.add() โดยส่ง String(message.id)
    state.messageIds.add(String(message.id));
    // เพิ่ม message ต่อท้ายรายการ state.messages
    state.messages.push(message);
    // เพิ่ม node ลงใน messageList
    messageList.append(node);
    // ถ้า state.messages.length เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.messages.length === 1) setStatus('', false);
    // เก็บ ค่า messageList.scrollHeight ไว้ใน messageList.scrollTop
    messageList.scrollTop = messageList.scrollHeight;
    // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return true;
  }

  // แสดงข้อความของห้องตามลำดับ
  function renderMessages(messages) {
    // ค่าที่รับมา: messages

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน state.messages
    state.messages = [];
    // เรียก state.messageIds.clear()
    state.messageIds.clear();
    // ล้างเนื้อหาที่อยู่ภายใน messageList
    messageList.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ Array.isArray(messages) ? messages : []
    (Array.isArray(messages) ? messages : []).forEach((message) => addMessage(message));
    // ถ้า loadOlderButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (loadOlderButton) loadOlderButton.hidden = state.historyPage >= state.historyPages;
    // ถ้า state.messages.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!state.messages.length) setStatus(state.chat?.type === 'direct' ? uiText('ส่งข้อความแรกเพื่อเริ่มสนทนา อีกฝ่ายจะเห็นแชทหลังจากส่งข้อความแล้ว') : uiText('ยังไม่มีข้อความในห้องนี้'), false);
    else setStatus('', false);
  }

  // โหลดข้อความก่อนหน้ามาต่อในห้อง
  async function loadOlderMessages() {
    // ถ้า state.chat เป็นค่าว่างหรือ false หรือ state.loadingOlder เป็นจริงหรือมีค่า หรือ state.historyPage ไม่น้อยกว่า state.historyPages ให้จบฟังก์ชันตรงนี้
    if (!state.chat || state.loadingOlder || state.historyPage >= state.historyPages) return;
    // เรียก String() โดยส่ง state.chat.id แล้วเก็บผลไว้ใน chatId
    const chatId = String(state.chat.id);
    // เก็บ ค่า state.requestId ไว้ใน requestId
    const requestId = state.requestId;
    // เก็บ ค่า messageList.scrollHeight ไว้ใน oldHeight
    const oldHeight = messageList.scrollHeight;
    // เก็บ true ไว้ใน state.loadingOlder
    state.loadingOlder = true;
    // ตั้ง loadOlderButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    loadOlderButton.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // รอเรียก namespace.service.getMessagesPage() โดยส่ง chatId, { page: state.historyPage + 1, limit: 100 } และรอให้เสร็จ แล้วเก็บผลไว้ใน page
      const page = await namespace.service.getMessagesPage(chatId, { page: state.historyPage + 1, limit: 100 });
      // ถ้า requestId ไม่เท่ากับ state.requestId หรือ String(state.chat?.id) ไม่เท่ากับ chatId ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.requestId || String(state.chat?.id) !== chatId) return;
      // เรียก Number() โดยส่ง page.pagination.page ถ้าเป็นค่าว่างหรือ false จึงใช้ state.historyPage + 1 แล้วเก็บผลไว้ใน state.historyPage
      state.historyPage = Number(page.pagination.page) || state.historyPage + 1;
      // เรียก Number() โดยส่ง page.pagination.totalPages ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า state.historyPages แล้วเก็บผลไว้ใน state.historyPages
      state.historyPages = Number(page.pagination.totalPages) || state.historyPages;
      // เก็บ คัดลอกข้อมูลบางช่วงจาก state.messages โดยไม่ลบต้นฉบับ ไว้ใน existing
      const existing = state.messages.slice();
      // เรียก renderMessages() เพื่อแสดงข้อความของห้องตามลำดับ
      renderMessages([...page.messages, ...existing]);
      // เก็บ messageList.scrollHeight - oldHeight ไว้ใน messageList.scrollTop
      messageList.scrollTop = messageList.scrollHeight - oldHeight;
    } catch (error) {
      // ถ้า requestId เท่ากับ state.requestId ให้ทำคำสั่งในเงื่อนไขนี้
      if (requestId === state.requestId) setStatus(error.message || uiText('โหลดข้อความก่อนหน้าไม่ได้'), true);
    } finally {
      // เก็บ false ไว้ใน state.loadingOlder
      state.loadingOlder = false;
      // ตั้ง loadOlderButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      loadOlderButton.disabled = false;
    }
  }

  // หยุดรับข้อความจากห้องเดิม
  function stopSubscription() {
    // ถ้า typeof state.subscription เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof state.subscription === 'function') state.subscription();
    // เก็บ null ไว้ใน state.subscription
    state.subscription = null;
  }

  // เปลี่ยนห้องโดยล้างข้อมูลเดิมและใช้ request id กันผลตอบกลับจากห้องก่อนหน้า
  async function openChat(chat, currentUserId) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท / currentUserId

    // เรียก window.UniGoProfileStore.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    // ถ้า verifiedProfile เป็นค่าว่างหรือ false หรือ verifiedProfile.userId ไม่เท่ากับ String(currentUserId) ให้ทำคำสั่งในเงื่อนไขนี้
    if (!verifiedProfile || verifiedProfile.userId !== String(currentUserId)) {
      // เรียก closeChat() เพื่อปิดห้องปัจจุบันและหยุดรับข้อความ
      closeChat();
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('ยืนยันบัญชีก่อนเปิดข้อความแชท'), true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ผลตรวจเงื่อนไข state.chat เป็นจริงหรือมีค่า และ state.chat.id เป็นจริงหรือมีค่า ไว้ใน previousId
    const previousId = state.chat && state.chat.id;
    // ถ้า previousId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (previousId) state.drafts.set(previousId, messageInput.value);
    // เก็บ ++state.requestId ไว้ใน requestId
    const requestId = ++state.requestId;
    // เรียก stopSubscription() เพื่อหยุดรับข้อความจากห้องเดิม
    stopSubscription();
    // เก็บค่าจาก chat ไว้ใน state.chat
    state.chat = chat;
    // เก็บค่าจาก currentUserId ไว้ใน state.currentUserId
    state.currentUserId = currentUserId;
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน state.messages
    state.messages = [];
    // เรียก state.messageIds.clear()
    state.messageIds.clear();
    // ล้างเนื้อหาที่อยู่ภายใน messageList
    messageList.replaceChildren();
    // ตั้ง roomEmpty.hidden เป็น true เพื่อซ่อนส่วนนี้
    roomEmpty.hidden = true;
    // ตั้ง roomHeader.hidden เป็น false เพื่อแสดงส่วนนี้
    roomHeader.hidden = false;
    // ตั้ง roomContent.hidden เป็น false เพื่อแสดงส่วนนี้
    roomContent.hidden = false;
    // ตั้ง composer.hidden เป็น true เพื่อซ่อนส่วนนี้
    composer.hidden = true;
    // เรียก renderHeader() เพื่อแสดงชื่อและข้อมูลของห้องแชทที่เปิดอยู่
    renderHeader(chat);
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new CustomEvent('chat:opened', { detail: chat }));
    // เติมค่าของช่อง messageInput ด้วย เรียก state.drafts.get() โดยส่ง chat.id ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    messageInput.value = state.drafts.get(chat.id) || '';
    // เรียก setComposerEnabled() เพื่อเปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
    setComposerEnabled(false);
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('กำลังโหลดข้อความ…'), false);
    // ถ้า window.matchMedia('(max-width: 760px)').matches เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (window.matchMedia('(max-width: 760px)').matches) roomName.focus();
    // ถ้า namespace.service.isReady() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!namespace.service.isReady()) {
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('ระบบแชทยังไม่พร้อมเชื่อมต่อ'), true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รับข้อความใหม่ไว้ระหว่างโหลดประวัติ เพื่อไม่ให้ข้อความในช่วงรอยต่อหาย
      const incomingMessages = [];
      // เก็บ true ไว้ใน loadingHistory
      let loadingHistory = true;
      // เรียก namespace.service.subscribeToChat() โดยส่ง chat.id, (message) => { if (requestId !== state.requestId) return; if (loadingHistory) incomingMessages. แล้วเก็บผลไว้ใน state.subscription
      state.subscription = namespace.service.subscribeToChat(chat.id, (message) => {
        // ถ้า requestId ไม่เท่ากับ state.requestId ให้จบฟังก์ชันตรงนี้
        if (requestId !== state.requestId) return;
        // ถ้า loadingHistory เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (loadingHistory) incomingMessages.push(message);
        else addMessage(message);
      });
      // ถ้า state.subscription?.ready เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.subscription?.ready) await state.subscription.ready;
      // รอเรียก namespace.service.getMessagesPage() โดยส่ง chat.id, { page: 1, limit: 100 } และรอให้เสร็จ แล้วเก็บผลไว้ใน page
      const page = await namespace.service.getMessagesPage(chat.id, { page: 1, limit: 100 });
      // ถ้า requestId ไม่เท่ากับ state.requestId ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.requestId) return;
      // เรียก Number() โดยส่ง page.pagination.page ถ้าเป็นค่าว่างหรือ false จึงใช้ 1 แล้วเก็บผลไว้ใน state.historyPage
      state.historyPage = Number(page.pagination.page) || 1;
      // เรียก Number() โดยส่ง page.pagination.totalPages ถ้าเป็นค่าว่างหรือ false จึงใช้ 1 แล้วเก็บผลไว้ใน state.historyPages
      state.historyPages = Number(page.pagination.totalPages) || 1;
      // เรียก renderMessages() เพื่อแสดงข้อความของห้องตามลำดับ
      renderMessages([...page.messages, ...incomingMessages]);
      // เก็บ false ไว้ใน loadingHistory
      loadingHistory = false;
      // ตั้ง composer.hidden เป็น false เพื่อแสดงส่วนนี้
      composer.hidden = false;
      // เรียก setComposerEnabled() เพื่อเปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
      setComposerEnabled(true);
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.requestId ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.requestId) return;
      // เรียก stopSubscription() เพื่อหยุดรับข้อความจากห้องเดิม
      stopSubscription();
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(error.code === 'CHAT_SERVICE_NOT_READY' ? uiText('ระบบแชทยังไม่พร้อมเชื่อมต่อ') : (error.message || uiText('โหลดข้อความไม่ได้ กรุณาลองอีกครั้ง')), true);
      // เรียก setComposerEnabled() เพื่อเปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
      setComposerEnabled(false);
    }
  }

  // ส่งข้อความผ่าน service และล้างเฉพาะ draft ที่ Server ตอบรับสำเร็จ
  async function sendCurrentMessage() {
    // รอผลยืนยันจากระบบก่อนนับว่าส่งสำเร็จ เพื่อไม่แสดงข้อความที่ยังไม่ถูกบันทึกเป็นข้อความจริง

    const chat = state.chat;
    // ตัดช่องว่างหน้าและหลังข้อความใน messageInput.value แล้วเก็บไว้ใน text
    const text = messageInput.value.trim();
    // ถ้า !chat หรือ !text หรือ state.sendingChatIds.has(chat.id) เป็นจริงหรือมีค่า หรือ namespace.service.isReady() เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!chat || !text || state.sendingChatIds.has(chat.id) || !namespace.service.isReady()) return;
    // ถ้า namespace.service.canSend(chat.id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!namespace.service.canSend(chat.id)) {
      // เรียก setComposerEnabled() เพื่อเปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
      setComposerEnabled(false);
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('ยังไม่ได้ยืนยันการเชื่อมต่อห้องแชท กรุณารอแล้วลองใหม่'), true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก window.UniGoProfileStore.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    // ถ้า verifiedProfile เป็นค่าว่างหรือ false หรือ verifiedProfile.userId ไม่เท่ากับ String(state.currentUserId) ให้ทำคำสั่งในเงื่อนไขนี้
    if (!verifiedProfile || verifiedProfile.userId !== String(state.currentUserId)) {
      // เรียก setComposerEnabled() เพื่อเปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
      setComposerEnabled(false);
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('บัญชีเปลี่ยน กรุณาตรวจสอบ session ก่อนส่งข้อความ'), true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ค่าที่กรอกจาก messageInput ไว้ใน originalValue
    const originalValue = messageInput.value;
    // เรียก state.sendingChatIds.add() โดยส่ง chat.id
    state.sendingChatIds.add(chat.id);
    // ตั้ง sendButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    sendButton.disabled = true;
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus('', false);
    // เตรียมตัวแปร response ไว้รับค่าภายหลัง
    let response;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ผลจาก เรียก namespace.service.sendMessage() โดยส่ง chat.id, text และรอให้เสร็จ ไว้ใน response
      response = await namespace.service.sendMessage(chat.id, text);
    } catch (error) {
      // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.chat && state.chat.id === chat.id) setStatus(uiText('ส่งข้อความไม่สำเร็จ ข้อความยังอยู่ในช่องพิมพ์'), true);
      // เรียก state.sendingChatIds.delete() โดยส่ง chat.id
      state.sendingChatIds.delete(chat.id);
      // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.chat && state.chat.id === chat.id) setComposerEnabled(true);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า state.drafts.get(chat.id) เท่ากับ originalValue ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.drafts.get(chat.id) === originalValue) state.drafts.delete(chat.id);
    // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id และ messageInput.value เท่ากับ originalValue ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.chat && state.chat.id === chat.id && messageInput.value === originalValue) messageInput.value = '';
    // เรียก namespace.list.refresh()
    namespace.list.refresh();
    // ถ้า response.message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (response.message) {
      // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.chat && state.chat.id === chat.id) setStatus('', false);
      // เรียก addMessage() เพื่อเพิ่มข้อความเข้าหน้าสนทนาโดยไม่สร้างรายการซ้ำ
      addMessage(response.message);
    } else if (state.chat && state.chat.id === chat.id) {
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // รอเรียก namespace.service.getMessages() โดยส่ง chat.id และรอให้เสร็จ แล้วเก็บผลไว้ใน messages
        const messages = await namespace.service.getMessages(chat.id);
        // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
        if (state.chat && state.chat.id === chat.id) renderMessages(messages);
      } catch (error) {
        // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
        if (state.chat && state.chat.id === chat.id) setStatus(uiText('Server ยืนยันการส่งแล้ว แต่โหลดรายการข้อความล่าสุดไม่ได้'), true);
      }
    }
    // เรียก state.sendingChatIds.delete() โดยส่ง chat.id
    state.sendingChatIds.delete(chat.id);
    // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.chat && state.chat.id === chat.id) setComposerEnabled(true);
  }

  // เมื่อพิมพ์แก้ข้อมูลที่ composer ให้ทำคำสั่งในฟังก์ชันด้านใน
  composer.addEventListener('input', () => {
    // ถ้า state.chat เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.chat) state.drafts.set(state.chat.id, messageInput.value);
  });
  loadOlderButton?.addEventListener('click', loadOlderMessages);
  // เมื่อเกิดเหตุการณ์ unigo-chat-connection-stateที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-chat-connection-state', (event) => {
    // ถ้า state.chat เป็นค่าว่างหรือ false หรือ event.detail?.roomId เป็นจริงหรือมีค่า และ String(event.detail.roomId) ไม่เท่ากับ String(state.chat.id) ให้จบฟังก์ชันตรงนี้
    if (!state.chat || (event.detail?.roomId && String(event.detail.roomId) !== String(state.chat.id))) return;
    // ถ้า event.detail?.connected เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.detail?.connected) { setComposerEnabled(true); setStatus('', false); }
    else {
      // เรียก setComposerEnabled() เพื่อเปิดหรือปิดช่องส่งข้อความตามสถานะห้อง
      setComposerEnabled(false);
      // เก็บ ค่าที่เลือกตามเงื่อนไข event.detail?.reason เท่ากับ “io server disconnect” ไว้ใน message
      const message = event.detail?.reason === 'io server disconnect'
        ? uiText('การยืนยัน session หรือสิทธิ์แชทไม่ผ่าน กรุณาเข้าสู่ระบบใหม่')
        : uiText('การเชื่อมต่อแชทขาดหาย กำลังเชื่อมต่อใหม่…');
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(message, true);
    }
  });
  // เมื่อเกิดเหตุการณ์ unigo-chat-errorที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-chat-error', (event) => {
    // ถ้า state.chat เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!state.chat) return;
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(event.detail?.message || uiText('เกิดข้อผิดพลาดในแชท'), true);
    // ถ้า event.detail?.code เท่ากับ “UNAUTHORIZED” หรือ event.detail?.code เท่ากับ “CHAT_ACCOUNT_CHANGED” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.detail?.code === 'UNAUTHORIZED' || event.detail?.code === 'CHAT_ACCOUNT_CHANGED') setComposerEnabled(false);
  });
  // เมื่อส่งฟอร์มที่ composer ให้ทำคำสั่งในฟังก์ชันด้านใน
  composer.addEventListener('submit', (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เรียก sendCurrentMessage() เพื่อส่งข้อความผ่าน service และล้างเฉพาะ draft ที่ Server ตอบรับสำเร็จ
    sendCurrentMessage();
  });
  // เมื่อกดแป้นพิมพ์ที่ messageInput ให้ทำคำสั่งในฟังก์ชันด้านใน
  messageInput.addEventListener('keydown', (event) => {
    // ถ้า event.key !== 'Enter' หรือ event.shiftKey หรือ event.isComposing เป็นจริงหรือมีค่า หรือ event.keyCode เท่ากับ 229 ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เรียก composer.requestSubmit()
    composer.requestSubmit();
  });

  // ปิดห้องปัจจุบันและหยุดรับข้อความ
  function closeChat() {
    // เพิ่มค่า state.requestId ทีละ 1
    ++state.requestId;
    // เรียก stopSubscription() เพื่อหยุดรับข้อความจากห้องเดิม
    stopSubscription();
    // เก็บ null ไว้ใน state.chat
    state.chat = null;
    // เก็บ 1 ไว้ใน state.historyPage
    state.historyPage = 1; state.historyPages = 1; state.loadingOlder = false;
    // ตั้ง roomEmpty.hidden เป็น false เพื่อแสดงส่วนนี้
    roomEmpty.hidden = false;
    // ตั้ง roomHeader.hidden เป็น true เพื่อซ่อนส่วนนี้
    roomHeader.hidden = true;
    // ตั้ง roomContent.hidden เป็น true เพื่อซ่อนส่วนนี้
    roomContent.hidden = true;
    // ล้างเนื้อหาที่อยู่ภายใน messageList
    messageList.replaceChildren();
    // ถ้า loadOlderButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (loadOlderButton) loadOlderButton.hidden = true;
    // ล้างค่าที่กรอกในช่อง messageInput
    messageInput.value = '';
    // นำออกคลาส “has-open-room” ของ document.querySelector('#chat-workspace') เพื่ออัปเดตหน้าตาหรือสถานะ
    document.querySelector('#chat-workspace').classList.remove('has-open-room');
  }
  // ปรับข้อมูลห้องที่กำลังแสดง
  function updateChat(chat) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท

    // ถ้า state.chat เป็นจริงหรือมีค่า และ state.chat.id เท่ากับ chat.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.chat && state.chat.id === chat.id) { state.chat = chat; renderHeader(chat); }
  }
  // เก็บ ออบเจ็กต์ที่รวม openChat, closeChat, updateChat ไว้ใน namespace.messages
  namespace.messages = { openChat, closeChat, updateChat };
}());
