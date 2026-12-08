// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   chatError, verifiedAccount, normalizeMessage, educationRole
//   normalizeRoom, emitJoin, notifyError, revalidateSocketSession
//   destroySocket, unsubscribeHandle
// ตรวจข้อมูลและสิทธิ์
//   assertId
// บันทึกและเปลี่ยนข้อมูล
//   completeDirectRoomProfile, createSocket, sendMessage
// อ่านข้อมูลและเรียก API
//   fetchRoomList, searchUsers, getMessagesPage, subscribeToChat

// เชื่อมข้อมูลห้อง ข้อความ และเหตุการณ์แชทกับระบบ
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);

  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // เก็บ ค่า window.UniGoAuth ไว้ใน auth
  const auth = window.UniGoAuth;
  // เก็บ “/socket.io/socket.io.js” ไว้ใน socketUrl
  const socketUrl = '/socket.io/socket.io.js';
  // เก็บ ออบเจ็กต์ที่รวม socket, userId, accountId, active, generation ไว้ใน state
  const state = { socket: null, userId: '', accountId: '', active: null, generation: 0 };
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน userCache
  const userCache = new Map();
  // ถ้า api เป็นค่าว่างหรือ false หรือ store เป็นค่าว่างหรือ false หรือ auth เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!api || !store || !auth) throw new Error(uiText('ระบบแชทต้องใช้ API และบัญชีที่ผ่านการตรวจสอบ'));

  // สร้างข้อผิดพลาดพร้อมรหัสสำหรับส่วนแชท
  function chatError(code, message) { const error = new Error(message); error.code = code; return error; }
  // ตรวจรหัสก่อนนำไปเรียกข้อมูล
  function assertId(value, label = uiText('รหัส')) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน / label = ข้อความหัวข้อ

    // เรียก String() โดยส่ง value ?? '' แล้วเก็บผลไว้ใน id
    const id = String(value ?? '');
    // ถ้า /^\d+$/.test(id) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!/^\d+$/.test(id)) throw chatError('CHAT_INVALID_ID', uiFormat`${label}ไม่ถูกต้อง`);
    // ส่งค่าใน id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return id;
  }

  // ยืนยันบัญชีปัจจุบันก่อนทำรายการ
  async function verifiedAccount() {
    // รอเรียก auth.getCurrentAccount() และรอให้เสร็จ แล้วเก็บผลไว้ใน account
    const account = await auth.getCurrentAccount();
    // เก็บ account?.user?.id ไว้ใน userId
    const userId = account?.user?.id;
    // เรียก store.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน profile
    const profile = store.getVerifiedCurrentProfile();
    // ถ้า typeof userId !== 'string' || !/^\d+$/.test(userId) หรือ !profile หรือ profile.userId ไม่เท่ากับ userId หรือ store.isCurrentAccountVerified(userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof userId !== 'string' || !/^\d+$/.test(userId) || !profile || profile.userId !== userId
      || !store.isCurrentAccountVerified(userId)) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw chatError('CHAT_ACCOUNT_UNVERIFIED', uiText('กรุณายืนยันบัญชีและโปรไฟล์ก่อนใช้แชท'));
    }
    // ถ้า state.accountId ไม่เท่ากับ userId ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.accountId !== userId) {
      // เรียก destroySocket() เพื่อตัดการเชื่อมต่อและล้างข้อมูล Socket เดิม
      destroySocket(); userCache.clear(); state.accountId = userId;
    }
    // ส่ง ออบเจ็กต์ที่รวม account, profile, userId กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { account, profile, userId };
  }

  // จัดรูปแบบข้อความแชทให้ใช้ร่วมกันได้
  function normalizeMessage(message) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล

    // ส่ง ออบเจ็กต์ที่รวม id, chatId, senderId, senderName, text, createdAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
      id: String(message.id), chatId: String(message.room_id), senderId: String(message.sender_id),
      senderName: message.sender_name || message.sender_username || '', text: String(message.content || ''),
      createdAt: message.created_at || '',
    };
  }

  // แปลงประเภทการศึกษาเป็นชื่อบทบาท
  function educationRole(type) {
    // ค่าที่รับมา: type = ชนิดของรายการ

    // ส่ง ค่า { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[type] ถ้าเป็นค่าว่างหรือ false จึงใช้ “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[type] || '';
  }

  // จัดข้อมูลห้องแชทให้อยู่ในรูปแบบที่หน้าเว็บใช้
  function normalizeRoom(room, currentUserId) {
    // ค่าที่รับมา: room / currentUserId

    // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(room.participants) เป็นจริงหรือมีค่า ไว้ใน participants
    const participants = Array.isArray(room.participants) ? room.participants : [];
    // คัดรายการใน participants ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน others
    const others = participants.filter((person) => String(person.user_id) !== currentUserId);
    // เก็บ ค่า others[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null ไว้ใน other
    const other = others[0] || null;
    // เก็บ ค่า room.last_message ไว้ใน last
    const last = room.last_message;
    // เก็บ ค่าที่เลือกตามเงื่อนไข room.room_type เท่ากับ “group” ไว้ใน type
    const type = room.room_type === 'group' ? 'group' : 'direct';
    // ส่ง ออบเจ็กต์ที่รวม id, type, displayName, role, avatarUrl, username และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

  // เติมข้อมูลคู่สนทนาให้ห้องแชทส่วนตัว
  async function completeDirectRoomProfile(room) {
    // ค่าที่รับมา: room

    // ถ้า room.type ไม่เท่ากับ “direct” หรือ room.role เป็นจริงหรือมีค่า หรือ room.friend?.id เป็นค่าว่างหรือ false ให้ส่ง room กลับไปทันที
    if (room.type !== 'direct' || room.role || !room.friend?.id) return room;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอส่งคำขอไป '/api/v1/profiles/' + encodeURIComponent(room.friend.id) แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
      const payload = await api.request('/api/v1/profiles/' + encodeURIComponent(room.friend.id));
      // เก็บ payload?.data?.profile ไว้ใน profile
      const profile = payload?.data?.profile;
      // ถ้า String(profile?.userId) ไม่เท่ากับ room.friend.id ให้ส่ง room กลับไปทันที
      if (String(profile?.userId) !== room.friend.id) return room;
      // เรียก educationRole() เพื่อแปลงประเภทการศึกษาเป็นชื่อบทบาท แล้วเก็บผลไว้ใน room.role
      room.role = educationRole(profile.educationType);
      // เก็บ ค่า profile.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า room.displayName ไว้ใน room.displayName
      room.displayName = profile.displayName || room.displayName;
      // เก็บ ค่า profile.avatarUrl ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า room.avatarUrl ไว้ใน room.avatarUrl
      room.avatarUrl = profile.avatarUrl || room.avatarUrl;
      // เก็บ ออบเจ็กต์ที่รวม displayName, avatarUrl, role ไว้ใน room.friend
      room.friend = { ...room.friend, displayName: room.displayName, avatarUrl: room.avatarUrl, role: room.role };
    } catch { /* Keep the room usable if its public profile is unavailable. */ }
    // ส่งค่าใน room กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return room;
  }

  // โหลดรายการห้องแชทของบัญชีปัจจุบัน
  async function fetchRoomList() {
    // รอเรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ แล้วเก็บผลไว้ใน { userId }
    const { userId } = await verifiedAccount();
    // รอส่งคำขอไป “/api/v1/chat/rooms” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request('/api/v1/chat/rooms');
    // เก็บ payload?.data?.rooms ไว้ใน rooms
    const rooms = payload?.data?.rooms;
    // ถ้า Array.isArray(rooms) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(rooms)) throw chatError('CHAT_BAD_RESPONSE', uiText('รูปแบบรายการห้องแชทไม่ถูกต้อง'));
    // ส่ง รอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Promise.all(rooms.map((room) => completeDirectRoomProfile(normalizeRoom(room, userId))));
  }

  // ค้นหารายชื่อผู้ใช้ตามคำที่ระบุ
  async function searchUsers(query) {
    // ค่าที่รับมา: query = คำค้นหรือเงื่อนไขที่ใช้ค้นหา

    // ตัดช่องว่างหน้าและหลังข้อความใน String(query || '') แล้วเก็บไว้ใน term
    const term = String(query || '').trim();
    // ถ้า term เป็นค่าว่างหรือ false ให้ส่ง [] กลับไปทันที
    if (!term) return [];
    // เก็บ ค่า window.UniGoSocialApi ไว้ใน social
    const social = window.UniGoSocialApi;
    // ถ้า typeof social?.searchUsers ไม่เท่ากับ “function” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (typeof social?.searchUsers !== 'function') throw chatError('CHAT_SEARCH_UNAVAILABLE', uiText('ระบบค้นหาผู้ใช้ยังไม่พร้อม'));
    // เตรียมตัวแปร result ไว้รับค่าภายหลัง
    let result;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ผลจาก เรียก social.searchUsers() เพื่อค้นหารายชื่อผู้ใช้ตามคำที่ระบุ ไว้ใน result
      result = await social.searchUsers(term, { limit: 20 });
    } catch (error) {
      // ถ้า error เป็นจริงหรือมีค่า และ typeof error เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error && typeof error === 'object') { error.method ||= 'GET'; error.path ||= '/api/v1/users/search'; }
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
    // เก็บ result?.users ไว้ใน users
    const users = result?.users;
    // ถ้า Array.isArray(users) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!Array.isArray(users)) throw chatError('CHAT_BAD_RESPONSE', uiText('รูปแบบผลค้นหาผู้ใช้ไม่ถูกต้อง'));
    // เรียก store.getVerifiedCurrentUserId() แล้วเก็บผลไว้ใน currentUserId
    const currentUserId = store.getVerifiedCurrentUserId();
    // ถ้า typeof currentUserId ไม่เท่ากับ “string” หรือ store.isCurrentAccountVerified(currentUserId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (typeof currentUserId !== 'string' || !store.isCurrentAccountVerified(currentUserId)) throw chatError('CHAT_ACCOUNT_UNVERIFIED', uiText('กรุณายืนยันบัญชีก่อนค้นหาผู้ใช้'));
    // แปลงแต่ละรายการใน users.filter((user) => String(user.id) !== currentUserId) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน mapped
    const mapped = users.filter((user) => String(user.id) !== currentUserId).map((user) => ({
      id: String(user.id), username: user.username || '', displayName: user.displayName || user.display_name || user.username || '',
      avatarUrl: user.avatarUrl || user.avatar_url || '', role: educationRole(user.educationType || user.education_type),
    }));
    // ทำคำสั่งด้านในทีละรายการของ mapped
    mapped.forEach((user) => userCache.set(user.id, user));
    // ส่งค่าใน mapped กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return mapped;
  }

  // ขอเข้าร่วมห้องผ่าน Socket และรอการยืนยัน
  function emitJoin(socket, subscription) {
    // ค่าที่รับมา: socket = การเชื่อมต่อแชท / subscription

    // ถ้า socket เป็นค่าว่างหรือ false หรือ socket.connected เป็นค่าว่างหรือ false หรือ state.active ไม่เท่ากับ subscription ให้ส่ง Promise.reject(chatError('CHAT_SOCKET_OFFLINE', uiText('การเชื่อมต่อแชทขาดหาย'))) กลับไปทันที
    if (!socket || !socket.connected || state.active !== subscription) return Promise.reject(chatError('CHAT_SOCKET_OFFLINE', uiText('การเชื่อมต่อแชทขาดหาย')));
    // เก็บ false ไว้ใน subscription.joined
    subscription.joined = false;
    // เก็บ ++state.generation ไว้ใน generation
    const generation = ++state.generation;
    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
      // เรียก window.setTimeout() โดยส่ง () => reject(chatError('CHAT_JOIN_TIMEOUT', uiText('เข้าห้องแชทไม่สำเร็จ กรุณาลองใหม่'))), 10000 แล้วเก็บผลไว้ใน subscription.joinTimer
      subscription.joinTimer = window.setTimeout(() => reject(chatError('CHAT_JOIN_TIMEOUT', uiText('เข้าห้องแชทไม่สำเร็จ กรุณาลองใหม่'))), 10000);
      // ส่งเหตุการณ์ “chat:join” พร้อมข้อมูลผ่าน socket.timeout(10000)
      socket.timeout(10000).emit('chat:join', { roomId: subscription.roomId }, (timeoutError, response) => {
        // ถ้า subscription.joinTimer เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (subscription.joinTimer) window.clearTimeout(subscription.joinTimer);
        // ถ้า state.active ไม่เท่ากับ subscription หรือ generation ไม่เท่ากับ state.generation ให้ส่ง reject(chatError('CHAT_ROOM_CHANGED', uiText('ห้องแชทเปลี่ยนแล้ว'))) กลับไปทันที
        if (state.active !== subscription || generation !== state.generation) return reject(chatError('CHAT_ROOM_CHANGED', uiText('ห้องแชทเปลี่ยนแล้ว')));
        // ถ้า timeoutError เป็นจริงหรือมีค่า ให้ส่ง reject(chatError('CHAT_JOIN_TIMEOUT', uiText('ยืนยันการเข้าห้องแชทไม่สำเร็จ'))) กลับไปทันที
        if (timeoutError) return reject(chatError('CHAT_JOIN_TIMEOUT', uiText('ยืนยันการเข้าห้องแชทไม่สำเร็จ')));
        // ถ้า response?.success เป็นค่าว่างหรือ false หรือ String(response.data?.roomId) ไม่เท่ากับ subscription.roomId ให้ทำคำสั่งในเงื่อนไขนี้
        if (!response?.success || String(response.data?.roomId) !== subscription.roomId) {
          // ส่ง เรียก reject() โดยส่ง chatError(response?.error?.code || 'CHAT_JOIN_REJECTED', response?.error?.message || uiText('ไม กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return reject(chatError(response?.error?.code || 'CHAT_JOIN_REJECTED', response?.error?.message || uiText('ไม่มีสิทธิ์เข้าห้องแชทนี้')));
        }
        // เก็บ true ไว้ใน subscription.joined
        subscription.joined = true;
        // เรียก resolve() โดยส่ง response.data
        resolve(response.data);
      });
    });
  }

  // โหลดข้อความแชททีละหน้าตามเงื่อนไข
  async function getMessagesPage(chatId, options = {}) {
    // ค่าที่รับมา: chatId = รหัสห้องแชท / options = ตัวเลือกเพิ่มเติมของการทำงาน

    // เรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ ก่อนทำคำสั่งถัดไป
    await verifiedAccount();
    // เรียก assertId() เพื่อตรวจรหัสก่อนนำไปเรียกข้อมูล แล้วเก็บผลไว้ใน id
    const id = assertId(chatId, uiText('รหัสห้อง'));
    // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน params
    const params = new URLSearchParams({ page: String(options.page || 1), limit: String(options.limit || 100) });
    // รอส่งคำขอไป `/api/v1/chat/rooms/${encodeURIComponent(id)}/messages?${params.toString()}` แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
    const payload = await api.request(`/api/v1/chat/rooms/${encodeURIComponent(id)}/messages?${params.toString()}`);
    // เก็บ payload?.data ไว้ใน data
    const data = payload?.data;
    // ถ้า data เป็นค่าว่างหรือ false หรือ Array.isArray(data.messages) เป็นค่าว่างหรือ false หรือ data.pagination เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!data || !Array.isArray(data.messages) || !data.pagination) throw chatError('CHAT_BAD_RESPONSE', uiText('รูปแบบประวัติข้อความไม่ถูกต้อง'));
    // ส่ง ออบเจ็กต์ที่รวม messages, pagination กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { messages: data.messages.map(normalizeMessage), pagination: data.pagination };
  }

  // แจ้งข้อผิดพลาดจากการเชื่อมต่อแชท
  function notifyError(error) {
    // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น

    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
    window.dispatchEvent(new CustomEvent('unigo-chat-error', { detail: { code: error?.code || 'CHAT_ERROR', message: error?.message || uiText('เกิดข้อผิดพลาดในแชท') } }));
  }

  // ตรวจสถานะบัญชีอีกครั้งก่อนเชื่อมต่อแชทใหม่
  function revalidateSocketSession(socket, subscription) {
    // ค่าที่รับมา: socket = การเชื่อมต่อแชท / subscription

    // ตรวจว่าบัญชียังเป็นคนเดิมและ session ยังใช้ได้ก่อนเชื่อมต่อใหม่ ไม่เด้งเชื่อมต่อหลังออกจากระบบ

    if (!subscription || subscription.authRetryUsed || state.active !== subscription || state.socket !== socket) return;
    // เก็บ true ไว้ใน subscription.authRetryUsed
    subscription.authRetryUsed = true;
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    auth.getCurrentAccount({ force: true, allowGuest: true }).then((account) => {
      // ถ้า account?.user?.id === subscription.userId และ state.active === subscription และ state.socket เท่ากับ socket และ socket.connected เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (account?.user?.id === subscription.userId && state.active === subscription && state.socket === socket && !socket.connected) {
        // เรียก socket.connect()
        socket.connect();
      }
    }).catch(() => {});
  }

  // ตัดการเชื่อมต่อและล้างข้อมูล Socket เดิม
  function destroySocket() {
    // ปรับค่า state.generation ด้วย += 1
    state.generation += 1;
    // ถ้า state.active?.joinTimer เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.active?.joinTimer) window.clearTimeout(state.active.joinTimer);
    // ถ้า state.active?.readyTimer เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.active?.readyTimer) window.clearTimeout(state.active.readyTimer);
    state.active?.rejectReady?.(chatError('CHAT_ROOM_CHANGED', uiText('ห้องแชทถูกปิดหรือเปลี่ยนแล้ว')));
    // เก็บ null ไว้ใน state.active
    state.active = null;
    // เก็บ ค่า state.socket ไว้ใน socket
    const socket = state.socket;
    // เก็บ null ไว้ใน state.socket
    state.socket = null;
    // เก็บ “” ไว้ใน state.userId
    state.userId = '';
    // ถ้า socket เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (socket) { socket.removeAllListeners(); socket.disconnect(); }
  }

  // สร้างการเชื่อมต่อแชทของผู้ใช้ปัจจุบัน
  function createSocket(userId) {
    // ค่าที่รับมา: userId = รหัสผู้ใช้

    // ถ้า typeof window.io ไม่เท่ากับ “function” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (typeof window.io !== 'function') throw chatError('CHAT_SOCKET_UNAVAILABLE', uiText('ไม่พบ Socket.IO client'));
    // เรียก window.io() โดยส่ง { autoConnect: false, withCredentials: true } แล้วเก็บผลไว้ใน socket
    const socket = window.io({ autoConnect: false, withCredentials: true });
    // เก็บค่าจาก socket ไว้ใน state.socket
    state.socket = socket;
    // เก็บค่าจาก userId ไว้ใน state.userId
    state.userId = userId;
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “disconnect” จาก socket
    socket.on('disconnect', (reason) => {
      // เก็บ ค่า state.active ไว้ใน subscription
      const subscription = state.active;
      // ถ้า subscription เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (subscription) subscription.joined = false;
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
      window.dispatchEvent(new CustomEvent('unigo-chat-connection-state', { detail: { connected: false, reason: String(reason || '') } }));
      // ถ้า reason เท่ากับ “io server disconnect” ให้ทำคำสั่งในเงื่อนไขนี้
      if (reason === 'io server disconnect') revalidateSocketSession(socket, subscription);
    });
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “chat:message” จาก socket
    socket.on('chat:message', (message) => {
      // เก็บ ค่า state.active ไว้ใน active
      const active = state.active;
      // ถ้า active เป็นค่าว่างหรือ false หรือ String(message?.room_id) ไม่เท่ากับ active.roomId ให้จบฟังก์ชันตรงนี้
      if (!active || String(message?.room_id) !== active.roomId) return;
      // เรียก active.onMessage() โดยส่ง normalizeMessage(message)
      active.onMessage(normalizeMessage(message));
    });
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “chat:error” จาก socket
    socket.on('chat:error', (error) => {
      // เรียก chatError() เพื่อสร้างข้อผิดพลาดพร้อมรหัสสำหรับส่วนแชท แล้วเก็บผลไว้ใน safe
      const safe = chatError(error?.code || 'CHAT_ERROR', error?.message || uiText('เกิดข้อผิดพลาดในแชท'));
      // เรียก notifyError() เพื่อแจ้งข้อผิดพลาดจากการเชื่อมต่อแชท
      notifyError(safe);
      // ถ้า safe.code เท่ากับ “UNAUTHORIZED” ให้ทำคำสั่งในเงื่อนไขนี้
      if (safe.code === 'UNAUTHORIZED') {
        // เรียก socket.disconnect()
        socket.disconnect();
        // เรียก revalidateSocketSession() เพื่อตรวจสถานะบัญชีอีกครั้งก่อนเชื่อมต่อแชทใหม่
        revalidateSocketSession(socket, state.active);
      }
    });
    // ส่งค่าใน socket กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return socket;
  }

  // เริ่มรับข้อความใหม่ของห้องที่เปิดอยู่
  function subscribeToChat({ chatId, onMessage }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ chatId, onMessage

    // เข้าร่วมห้องให้สำเร็จก่อนรับหรือส่งข้อความ และยกเลิกการติดตามห้องเดิมเมื่อเปลี่ยนห้อง

    const roomId = assertId(chatId, uiText('รหัสห้อง'));
    // ถ้า typeof onMessage ไม่เท่ากับ “function” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (typeof onMessage !== 'function') throw new TypeError('Chat listener is required.');
    // เรียก store.getVerifiedCurrentUserId() แล้วเก็บผลไว้ใน userId
    const userId = store.getVerifiedCurrentUserId();
    // ถ้า userId เป็นค่าว่างหรือ false หรือ store.isCurrentAccountVerified(userId) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!userId || !store.isCurrentAccountVerified(userId)) throw chatError('CHAT_ACCOUNT_UNVERIFIED', uiText('กรุณายืนยันบัญชีก่อนเข้าห้องแชท'));
    // ถ้า state.accountId ไม่เท่ากับ userId ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.accountId !== userId) {
      // เรียก destroySocket() เพื่อตัดการเชื่อมต่อและล้างข้อมูล Socket เดิม
      destroySocket(); userCache.clear(); state.accountId = userId;
    }
    // ถ้า state.active?.roomId เท่ากับ roomId และ state.userId เท่ากับ userId ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.active?.roomId === roomId && state.userId === userId) {
      // เก็บค่าจาก onMessage ไว้ใน state.active.onMessage
      state.active.onMessage = onMessage;
      // ส่ง เรียก unsubscribeHandle() เพื่อยกเลิกการรับข้อความของห้องเดิม กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return unsubscribeHandle(state.active);
    }
    // เรียก destroySocket() เพื่อตัดการเชื่อมต่อและล้างข้อมูล Socket เดิม
    destroySocket();
    // เก็บ ออบเจ็กต์ที่รวม roomId, userId, onMessage, joined, joinTimer, ready และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน subscription
    const subscription = { roomId, userId, onMessage, joined: false, joinTimer: null, ready: null, authRetryUsed: false };
    // เก็บค่าจาก subscription ไว้ใน state.active
    state.active = subscription;
    // เรียก createSocket() เพื่อสร้างการเชื่อมต่อแชทของผู้ใช้ปัจจุบัน แล้วเก็บผลไว้ใน socket
    const socket = createSocket(userId);
    // เก็บ 0 ไว้ใน connectCount
    let connectCount = 0;
    // เก็บ เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject ไว้ใน subscription.ready
    subscription.ready = new Promise((resolve, reject) => {
      // เก็บค่าจาก resolve ไว้ใน subscription.resolveReady
      subscription.resolveReady = resolve; subscription.rejectReady = reject;
    });
    // เรียก window.setTimeout() โดยส่ง () => { subscription.rejectReady?.(chatError('CHAT_SOCKET_CONNECTION_TIMEOUT', uiText('เชื่อมต่, 15000 แล้วเก็บผลไว้ใน subscription.readyTimer
    subscription.readyTimer = window.setTimeout(() => {
      subscription.rejectReady?.(chatError('CHAT_SOCKET_CONNECTION_TIMEOUT', uiText('เชื่อมต่อห้องแชทไม่สำเร็จ กรุณาลองใหม่')));
      // เก็บ null ไว้ใน subscription.rejectReady
      subscription.rejectReady = null;
    }, 15000);
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “connect_error” จาก socket
    socket.on('connect_error', () => {
      // เรียก chatError() เพื่อสร้างข้อผิดพลาดพร้อมรหัสสำหรับส่วนแชท แล้วเก็บผลไว้ใน error
      const error = chatError('CHAT_SOCKET_CONNECTION_FAILED', uiText('เชื่อมต่อ Live Chat ไม่สำเร็จ'));
      // เรียก notifyError() เพื่อแจ้งข้อผิดพลาดจากการเชื่อมต่อแชท
      notifyError(error);
      subscription.rejectReady?.(error); subscription.rejectReady = null;
    });
    // Resolve initial readiness only after the server confirms authorized room membership.
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “connect” จาก socket
    socket.on('connect', async () => {
      // เก็บ connectCount > 0 ไว้ใน reconnect
      const reconnect = connectCount > 0;
      // ปรับค่า connectCount ด้วย += 1
      connectCount += 1;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // เรียก emitJoin() เพื่อขอเข้าร่วมห้องผ่าน Socket และรอการยืนยัน ก่อนทำคำสั่งถัดไป
        await emitJoin(socket, subscription);
        // ถ้า subscription.readyTimer เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (subscription.readyTimer) window.clearTimeout(subscription.readyTimer);
        subscription.resolveReady?.(); subscription.resolveReady = null;
        // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
        window.dispatchEvent(new CustomEvent('unigo-chat-connection-state', { detail: { connected: true, roomId } }));
        // ถ้า reconnect เป็นจริงหรือมีค่า และ state.active เท่ากับ subscription ให้ทำคำสั่งในเงื่อนไขนี้
        if (reconnect && state.active === subscription) {
          // รอเรียก getMessagesPage() เพื่อโหลดข้อความแชททีละหน้าตามเงื่อนไข แล้วเก็บผลไว้ใน page
          const page = await getMessagesPage(roomId, { page: 1, limit: 100 });
          // ถ้า state.active เท่ากับ subscription ให้ทำคำสั่งในเงื่อนไขนี้
          if (state.active === subscription) page.messages.forEach(onMessage);
        }
      } catch (error) {
        subscription.rejectReady?.(error); subscription.rejectReady = null; notifyError(error);
      }
    });
    // เรียก socket.connect()
    socket.connect();
    // ส่ง เรียก unsubscribeHandle() เพื่อยกเลิกการรับข้อความของห้องเดิม กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return unsubscribeHandle(subscription);
  }

  // ยกเลิกการรับข้อความของห้องเดิม
  function unsubscribeHandle(subscription) {
    // ค่าที่รับมา: subscription

    // หยุดรับข้อมูลจากการติดตามเดิม
    const unsubscribe = () => {
      // ถ้า state.active ไม่เท่ากับ subscription ให้จบฟังก์ชันตรงนี้
      if (state.active !== subscription) return;
      // เรียก destroySocket() เพื่อตัดการเชื่อมต่อและล้างข้อมูล Socket เดิม
      destroySocket();
    };
    // เก็บ ค่า subscription.ready ไว้ใน unsubscribe.ready
    unsubscribe.ready = subscription.ready;
    // ส่งค่าใน unsubscribe กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return unsubscribe;
  }

  // ส่งข้อความไปยังห้องและรอผลยืนยันจากระบบ
  async function sendMessage({ chatId, text }) {
    // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ chatId, text

    // รอเรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ แล้วเก็บผลไว้ใน { userId }
    const { userId } = await verifiedAccount();
    // เรียก assertId() เพื่อตรวจรหัสก่อนนำไปเรียกข้อมูล แล้วเก็บผลไว้ใน roomId
    const roomId = assertId(chatId, uiText('รหัสห้อง'));
    // ตัดช่องว่างหน้าและหลังข้อความใน String(text || '') แล้วเก็บไว้ใน content
    const content = String(text || '').trim();
    // ถ้า content เป็นค่าว่างหรือ false หรือ content.length มากกว่า 2000 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!content || content.length > 2000) throw chatError('CHAT_INVALID_MESSAGE', uiText('ข้อความต้องมีความยาวไม่เกิน 2,000 ตัวอักษร'));
    // เก็บ ค่า state.socket ไว้ใน socket
    const socket = state.socket; const subscription = state.active;
    // ถ้า !socket?.connected หรือ !subscription?.joined หรือ subscription.roomId ไม่เท่ากับ roomId หรือ state.userId ไม่เท่ากับ userId ให้ทำคำสั่งในเงื่อนไขนี้
    if (!socket?.connected || !subscription?.joined || subscription.roomId !== roomId || state.userId !== userId) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw chatError('CHAT_SOCKET_OFFLINE', uiText('ยังไม่ได้เชื่อมต่อห้องแชท กรุณารอแล้วลองส่งอีกครั้ง'));
    }
    // รอเริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject แล้วเก็บผลไว้ใน response
    const response = await new Promise((resolve, reject) => {
      // ส่งเหตุการณ์ “chat:send” พร้อมข้อมูลผ่าน socket.timeout(10000)
      socket.timeout(10000).emit('chat:send', { roomId, content }, (timeoutError, ack) => {
        // ถ้า timeoutError เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
        if (timeoutError) return reject(chatError('CHAT_ACK_TIMEOUT', uiText('ยังไม่ได้รับคำยืนยันจากระบบ ข้อความอาจถูกบันทึกแล้ว จึงไม่ส่งซ้ำอัตโนมัติ')));
        // ถ้า ack?.success เป็นค่าว่างหรือ false หรือ ack.data?.id เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
        if (!ack?.success || !ack.data?.id) return reject(chatError(ack?.error?.code || 'CHAT_SEND_REJECTED', ack?.error?.message || uiText('ระบบไม่ยืนยันการบันทึกข้อความ')));
        // เรียก resolve() โดยส่ง ack.data
        resolve(ack.data);
      });
    });
    // ส่ง ออบเจ็กต์ที่รวม confirmed, message กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { confirmed: true, message: normalizeMessage(response) };
  }

  // เก็บ ออบเจ็กต์ที่รวม getCurrentUser, listChats, searchCurrentUserFriends, openDirectChat, createGroupChat, getMessages และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน backend
  const backend = {
    // อ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ
    async getCurrentUser() {
      // รอเรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ แล้วเก็บผลไว้ใน { account, profile, userId }
      const { account, profile, userId } = await verifiedAccount();
      // ส่ง ออบเจ็กต์ที่รวม id, username, displayName, avatarUrl, role กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return { id: userId, username: account.user.username || profile.username || '', displayName: profile.displayName || '', avatarUrl: profile.avatarUrl || '', role: account.user.role || 'user' };
    },
    // อ่านรายชื่อห้องแชทของบัญชีปัจจุบัน
    async listChats({ userId } = {}) {
      // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ userId

      // รอเรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ แล้วเก็บผลไว้ใน verified
      const verified = await verifiedAccount();
      // ถ้า userId เป็นจริงหรือมีค่า และ String(userId) ไม่เท่ากับ verified.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      // ส่ง เรียก fetchRoomList() เพื่อโหลดรายการห้องแชทของบัญชีปัจจุบัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return fetchRoomList();
    },
    // ค้นหาผู้ใช้สำหรับเริ่มสนทนา
    async searchCurrentUserFriends({ userId, query } = {}) {
      // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ userId, query

      // เตรียมตัวแปร verified ไว้รับค่าภายหลัง
      let verified;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try { verified = await verifiedAccount(); }
      catch (error) {
        // ถ้า error เป็นจริงหรือมีค่า และ typeof error เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error && typeof error === 'object') { error.method ||= 'GET'; error.path ||= '/api/v1/auth/me'; }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
      }
      // ถ้า userId เป็นจริงหรือมีค่า และ String(userId) ไม่เท่ากับ verified.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      // ส่ง เรียก searchUsers() เพื่อค้นหารายชื่อผู้ใช้ตามคำที่ระบุ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return searchUsers(query);
    },
    // เปิดหรือสร้างห้องแชทส่วนตัวกับผู้ใช้ที่เลือก
    async openDirectChat({ userId, friendId }) {
      // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ userId, friendId

      // รอเรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ แล้วเก็บผลไว้ใน verified
      const verified = await verifiedAccount();
      // ถ้า userId เป็นจริงหรือมีค่า และ String(userId) ไม่เท่ากับ verified.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      // เรียก assertId() เพื่อตรวจรหัสก่อนนำไปเรียกข้อมูล แล้วเก็บผลไว้ใน targetUserId
      const targetUserId = assertId(friendId, uiText('รหัสผู้ใช้'));
      // ถ้า targetUserId เท่ากับ verified.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (targetUserId === verified.userId) throw chatError('CHAT_INVALID_TARGET', uiText('ไม่สามารถเริ่มแชทกับบัญชีตัวเองได้'));
      // รอส่งคำขอไป “/api/v1/chat/rooms” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
      const payload = await api.request('/api/v1/chat/rooms', { method: 'POST', json: { roomType: 'direct', targetUserId } });
      // เก็บ payload?.data?.room ไว้ใน room
      const room = payload?.data?.room;
      // ถ้า room?.id เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!room?.id) throw chatError('CHAT_BAD_RESPONSE', uiText('ระบบไม่ยืนยันห้องแชท'));
      // เก็บ ค่าที่เลือกตามเงื่อนไข Array.isArray(room.participants) เป็นจริงหรือมีค่า ไว้ใน participants
      const participants = Array.isArray(room.participants) ? room.participants : [];
      // เรียก normalizeRoom() เพื่อจัดข้อมูลห้องแชทให้อยู่ในรูปแบบที่หน้าเว็บใช้ แล้วเก็บผลไว้ใน mapped
      const mapped = normalizeRoom({ ...room, participants, last_message: null }, verified.userId);
      // ถ้า mapped.friend เป็นค่าว่างหรือ false และ room.room_type เท่ากับ “direct” ให้ทำคำสั่งในเงื่อนไขนี้
      if (!mapped.friend && room.room_type === 'direct') {
        // เรียก userCache.get() โดยส่ง targetUserId แล้วเก็บผลไว้ใน friend
        const friend = userCache.get(targetUserId);
        // ถ้า friend เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (friend) { mapped.friend = friend; mapped.displayName = friend.displayName; mapped.avatarUrl = friend.avatarUrl; mapped.role = friend.role; }
      }
      // ส่ง เรียก completeDirectRoomProfile() เพื่อเติมข้อมูลคู่สนทนาให้ห้องแชทส่วนตัว กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return completeDirectRoomProfile(mapped);
    },
    // ส่งคำขอสร้างห้องแชทกลุ่ม
    async createGroupChat({ userId, name, participantIds } = {}) {
      // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ userId, name, participantIds

      // รอเรียก verifiedAccount() เพื่อยืนยันบัญชีปัจจุบันก่อนทำรายการ แล้วเก็บผลไว้ใน verified
      const verified = await verifiedAccount();
      // ถ้า userId เป็นจริงหรือมีค่า และ String(userId) ไม่เท่ากับ verified.userId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (userId && String(userId) !== verified.userId) throw chatError('CHAT_ACCOUNT_CHANGED', uiText('บัญชีแชทเปลี่ยนแล้ว'));
      // ตัดช่องว่างหน้าและหลังข้อความใน String(name || '') แล้วเก็บไว้ใน groupName
      const groupName = String(name || '').trim();
      // ถ้า groupName เป็นค่าว่างหรือ false หรือ groupName.length มากกว่า 150 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!groupName || groupName.length > 150) throw chatError('CHAT_INVALID_GROUP', uiText('ชื่อกลุ่มต้องมีความยาว 1–150 ตัวอักษร'));
      // ถ้า Array.isArray(participantIds) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!Array.isArray(participantIds)) throw chatError('CHAT_INVALID_GROUP', uiText('เลือกรายชื่อสมาชิกอย่างน้อยหนึ่งคน'));
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน members
      const members = [...new Set(participantIds.map((id) => assertId(id, uiText('รหัสผู้ใช้'))).filter((id) => id !== verified.userId))];
      // ถ้า members.length เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!members.length) throw chatError('CHAT_INVALID_GROUP', uiText('เลือกสมาชิกคนอื่นอย่างน้อยหนึ่งคน'));
      // รอส่งคำขอไป “/api/v1/chat/rooms” แล้วรอผลตอบกลับ แล้วเก็บผลไว้ใน payload
      const payload = await api.request('/api/v1/chat/rooms', {
        method: 'POST', json: { roomType: 'group', name: groupName, participantIds: members },
      });
      // เก็บ payload?.data?.room ไว้ใน room
      const room = payload?.data?.room;
      // ถ้า room?.id เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!room?.id) throw chatError('CHAT_BAD_RESPONSE', uiText('ระบบไม่ยืนยันห้องกลุ่ม'));
      // ส่ง เรียก normalizeRoom() เพื่อจัดข้อมูลห้องแชทให้อยู่ในรูปแบบที่หน้าเว็บใช้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return normalizeRoom({ ...room, participants: Array.isArray(room.participants) ? room.participants : [], last_message: null }, verified.userId);
    },
    // โหลดข้อความในห้องตามเงื่อนไขที่ส่งมา
    async getMessages({ chatId, page, limit } = {}) {
      // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ chatId, page, limit

      // ส่ง เรียก getMessagesPage() เพื่อโหลดข้อความแชททีละหน้าตามเงื่อนไข กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return getMessagesPage(chatId, { page, limit });
    },
    // ส่งข้อความไปยังห้องและรอผลยืนยันจากระบบ
    async sendMessage({ chatId, text } = {}) { return sendMessage({ chatId, text }); },
    // โหลดข้อความแชททีละหน้าตามเงื่อนไข
    async getMessagesPage({ chatId, page, limit } = {}) { return getMessagesPage(chatId, { page, limit }); },
    subscribeToChat,
    // ตรวจว่าห้องพร้อมให้ส่งข้อความได้หรือไม่
    canSend(chatId) { return Boolean(state.socket?.connected && state.active?.joined && state.active.roomId === String(chatId)); },
  };

  // เมื่อเกิดเหตุการณ์ unigo-account-state-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-account-state-change', (event) => {
    // เก็บ ค่า event.detail ไว้ใน account
    const account = event.detail;
    // เรียก store.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน profile
    const profile = store.getVerifiedCurrentProfile();
    // เก็บ ค่าที่เลือกตามเงื่อนไข account?.status === 'authenticated' และ typeof account.user?.id === 'string' และ profile?.userId เท่ากับ account.user.id และ store.isCurrentAccountVerified(account.user.id) เป็นจริงหรือมีค่า ไว้ใน nextId
    const nextId = account?.status === 'authenticated' && typeof account.user?.id === 'string'
      && profile?.userId === account.user.id && store.isCurrentAccountVerified(account.user.id) ? account.user.id : '';
    // ถ้า state.accountId ไม่เท่ากับ nextId ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.accountId !== nextId) {
      // เรียก destroySocket() เพื่อตัดการเชื่อมต่อและล้างข้อมูล Socket เดิม
      destroySocket();
      // เรียก userCache.clear()
      userCache.clear();
      // เก็บค่าจาก nextId ไว้ใน state.accountId
      state.accountId = nextId;
    }
  });
  // เมื่อเกิดเหตุการณ์ pagehideที่ window ให้เรียก destroySocket() ต่อ
  window.addEventListener('pagehide', destroySocket, { once: true });
  // เก็บค่าจาก backend ไว้ใน window.UniGoChatBackend
  window.UniGoChatBackend = backend;
}());
