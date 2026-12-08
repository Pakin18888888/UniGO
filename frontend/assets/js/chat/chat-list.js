// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   activityTime, sortChats, displayName, filteredChats
// แสดงผลและสร้างส่วนหน้าจอ
//   formatChatTime, createAvatar, createChatRow, renderList
// บันทึกและเปลี่ยนข้อมูล
//   setStatus
// อ่านข้อมูลและเรียก API
//   loadChats
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openChat

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการรายการแชท คำค้น ตัวกรอง และเลือกห้องจากข้อมูลของระบบ
(function () {
  // เก็บ ค่า window.UniGoChat ไว้ใน namespace
  const namespace = window.UniGoChat;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-workspace” จาก document แล้วเก็บไว้ใน workspace
  const workspace = document.querySelector('#chat-workspace');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-list-items” จาก document แล้วเก็บไว้ใน listItems
  const listItems = document.querySelector('#chat-list-items');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-list-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#chat-list-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-search” จาก document แล้วเก็บไว้ใน search
  const search = document.querySelector('#chat-search');
  // เรียก Array.from() โดยส่ง document.querySelectorAll('[data-chat-filter]') แล้วเก็บผลไว้ใน filterButtons
  const filterButtons = Array.from(document.querySelectorAll('[data-chat-filter]'));
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-room-empty-status” จาก document แล้วเก็บไว้ใน roomEmptyStatus
  const roomEmptyStatus = document.querySelector('#chat-room-empty-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-back-to-list” จาก document แล้วเก็บไว้ใน backButton
  const backButton = document.querySelector('#chat-back-to-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#chat-list-refresh” จาก document แล้วเก็บไว้ใน refreshButton
  const refreshButton = document.querySelector('#chat-list-refresh');
  // เก็บ ออบเจ็กต์ที่รวม user, chats, filter, query, loaded, selectedId และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน state
  const state = { user: null, chats: [], filter: 'all', query: '', loaded: false, selectedId: null, selectedButton: null, loadRequest: 0 };

  // อ่านเวลาล่าสุดสำหรับเรียงรายการแชท
  function activityTime(chat) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท

    // ส่ง ค่า chat.lastActivityAt ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า chat.updatedAt ถ้าเป็นค่าว่างหรือ false จึงใช้ ผลตรวจเงื่อนไข chat.lastMessage เป็นจริงหรือมีค่า และ chat.lastMessage.createdAt เป็นจริงหรือมีค่า ถ้าเป็นค่าว่างหรือ false จึงใช้ “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return chat.lastActivityAt || chat.updatedAt || (chat.lastMessage && chat.lastMessage.createdAt) || '';
  }

  // เรียงห้องตามความเคลื่อนไหวล่าสุด
  function sortChats(chats) {
    // ค่าที่รับมา: chats

    // ส่ง แปลงแต่ละรายการใน chats.map((chat, index) => ({ chat, index })) .sort((a, b) => { const timeA = Date.parse(activi แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return chats.map((chat, index) => ({ chat, index }))
      .sort((a, b) => {
        // เรียก Date.parse() โดยส่ง activityTime(a.chat) ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน timeA
        const timeA = Date.parse(activityTime(a.chat)) || 0;
        // เรียก Date.parse() โดยส่ง activityTime(b.chat) ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน timeB
        const timeB = Date.parse(activityTime(b.chat)) || 0;
        // ส่ง timeB - timeA ถ้าเป็นค่าว่างหรือ false จึงใช้ a.index - b.index กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return timeB - timeA || a.index - b.index;
      })
      .map((entry) => entry.chat);
  }

  // จัดเวลาล่าสุดของห้องแชทสำหรับแสดงในรายการ
  function formatChatTime(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ถ้า value เป็นค่าว่างหรือ false ให้ส่ง '' กลับไปทันที
    if (!value) return '';
    // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
    const date = new Date(value);
    // ถ้า Number.isNaN(date.getTime()) เป็นจริงหรือมีค่า ให้ส่ง '' กลับไปทันที
    if (Number.isNaN(date.getTime())) return '';
    // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน now
    const now = new Date();
    // ถ้า date.toDateString() เท่ากับ now.toDateString() ให้ทำคำสั่งในเงื่อนไขนี้
    if (date.toDateString() === now.toDateString()) {
      // ส่ง เรียก new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: '2-digit', minute.format() โดยส่ง date กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: '2-digit', minute: '2-digit' }).format(date);
    }
    // ส่ง เรียก new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { day: 'numeric', month: .format() โดยส่ง date กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { day: 'numeric', month: 'short' }).format(date);
  }

  // เลือกชื่อที่ใช้แสดงของห้องหรือคู่สนทนา
  function displayName(chat) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท

    // ถ้า typeof chat.displayName เท่ากับ “string” ให้ส่ง chat.displayName กลับไปทันที
    if (typeof chat.displayName === 'string') return chat.displayName;
    // ถ้า typeof chat.name เท่ากับ “string” ให้ส่ง chat.name กลับไปทันที
    if (typeof chat.name === 'string') return chat.name;
    // ถ้า chat.friend เป็นจริงหรือมีค่า และ typeof chat.friend.displayName เท่ากับ “string” ให้ส่ง chat.friend.displayName กลับไปทันที
    if (chat.friend && typeof chat.friend.displayName === 'string') return chat.friend.displayName;
    // ส่ง “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return '';
  }

  // สร้างรูปโปรไฟล์หรือใช้ตัวอักษรแทนเมื่อไม่มีรูป
  function createAvatar(name, source, extraClass) {
    // ค่าที่รับมา: name = ชื่อที่ใช้ระบุรายการ / source / extraClass

    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
    const avatar = document.createElement('span');
    // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
    avatar.className = `chat-avatar ${extraClass || ''}`;
    // กำหนดคุณสมบัติ “aria-hidden” ของ avatar เป็น “true”
    avatar.setAttribute('aria-hidden', 'true');
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน initials
    const initials = document.createElement('span');
    // ใส่ ค่า Array.from(name.trim())[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน initials
    initials.textContent = Array.from(name.trim())[0] || '';
    // เพิ่ม initials ลงใน avatar
    avatar.append(initials);
    // ถ้า typeof source เท่ากับ “string” และ source.trim() เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof source === 'string' && source.trim()) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น ค่าใน source
      image.src = source;
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // เมื่อเกิดเหตุการณ์ loadที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('load', () => { initials.hidden = true; image.hidden = false; });
      // เมื่อเกิดเหตุการณ์ errorที่ image ให้ทำคำสั่งในฟังก์ชันด้านใน
      image.addEventListener('error', () => image.remove());
      // ตั้ง image.hidden เป็น true เพื่อซ่อนส่วนนี้
      image.hidden = true;
      // เพิ่ม image ลงใน avatar
      avatar.append(image);
    }
    // ส่งค่าใน avatar กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return avatar;
  }

  // แสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
  function setStatus(message, isError, diagnostic = null) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / isError = ระบุว่าเป็นข้อผิดพลาดหรือข้อความทั่วไป / diagnostic

    // นำค่า message ไปแสดงเป็นข้อความใน status
    status.textContent = message;
    // ถ้า message มีค่าให้แสดง status ถ้าค่าว่างหรือ false ให้ซ่อน
    status.hidden = !message;
    // สลับคลาส “is-error” ของ status เพื่ออัปเดตหน้าตาหรือสถานะ
    status.classList.toggle('is-error', Boolean(isError));
    // ถ้า diagnostic เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (diagnostic) {
      // เก็บ ค่า diagnostic.operation ไว้ใน status.dataset.operation
      status.dataset.operation = diagnostic.operation;
      // เก็บ ค่า diagnostic.method ไว้ใน status.dataset.method
      status.dataset.method = diagnostic.method;
      // เก็บ ค่า diagnostic.path ไว้ใน status.dataset.path
      status.dataset.path = diagnostic.path;
      // เรียก String() โดยส่ง diagnostic.status แล้วเก็บผลไว้ใน status.dataset.status
      status.dataset.status = String(diagnostic.status);
      // เก็บ ค่า diagnostic.code ไว้ใน status.dataset.errorCode
      status.dataset.errorCode = diagnostic.code;
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก window ทำงานต่อ
      window.dispatchEvent(new CustomEvent('unigo-chat-diagnostic', { detail: diagnostic }));
    } else {
      // อ่าน ['operation', 'method', 'path', 'status', 'errorCode'] ทีละรายการแล้วทำคำสั่งในลูป
      for (const key of ['operation', 'method', 'path', 'status', 'errorCode']) delete status.dataset[key];
    }
  }

  // สร้างหนึ่งแถวในรายการแชท
  function createChatRow(chat) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท

    // เรียก displayName() เพื่อเลือกชื่อที่ใช้แสดงของห้องหรือคู่สนทนา แล้วเก็บผลไว้ใน name
    const name = displayName(chat);
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement('button');
    // เปลี่ยนชนิดของ row เป็น “button”
    row.type = 'button';
    // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
    row.className = 'chat-list-row';
    // เรียก String() โดยส่ง chat.id แล้วเก็บผลไว้ใน row.dataset.chatId
    row.dataset.chatId = String(chat.id);
    // สลับคลาส “is-active” ของ row เพื่ออัปเดตหน้าตาหรือสถานะ
    row.classList.toggle('is-active', chat.id === state.selectedId);
    // กำหนดคุณสมบัติ “aria-current” ของ row เป็น chat.id === state.selectedId ? 'true' : 'false'
    row.setAttribute('aria-current', chat.id === state.selectedId ? 'true' : 'false');
    // เพิ่ม createAvatar(name, chat.avatarUrl || (chat.friend && chat.friend.avatarUrl), 'chat-list-avatar' ลงใน row
    row.append(createAvatar(name, chat.avatarUrl || (chat.friend && chat.friend.avatarUrl), 'chat-list-avatar'));

    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน copy
    const copy = document.createElement('span');
    // กำหนดคลาสให้ copy เพื่อใช้จัดหน้าตาด้วย CSS
    copy.className = 'chat-list-copy';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
    const title = document.createElement('span');
    // กำหนดคลาสให้ title เพื่อใช้จัดหน้าตาด้วย CSS
    title.className = 'chat-list-title';
    // เรียก namespace.renderName() โดยส่ง title, name, chat.type === 'group' ? '' : (chat.role || (chat.friend && chat.friend.role))
    namespace.renderName(title, name, chat.type === 'group' ? '' : (chat.role || (chat.friend && chat.friend.role)));
    // เพิ่ม title ลงใน copy
    copy.append(title);
    // เก็บ ค่าที่เลือกตามเงื่อนไข chat.lastMessage เป็นจริงหรือมีค่า และ typeof chat.lastMessage.text เท่ากับ “string” ไว้ใน previewText
    const previewText = chat.lastMessage && typeof chat.lastMessage.text === 'string'
      ? chat.lastMessage.text
      : (typeof chat.lastMessageText === 'string' ? chat.lastMessageText : '');
    // ถ้า previewText เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (previewText) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน preview
      const preview = document.createElement('span');
      // กำหนดคลาสให้ preview เพื่อใช้จัดหน้าตาด้วย CSS
      preview.className = 'chat-list-preview';
      // นำค่า previewText ไปแสดงเป็นข้อความใน preview
      preview.textContent = previewText;
      // เพิ่ม preview ลงใน copy
      copy.append(preview);
    }
    // เพิ่ม copy ลงใน row
    row.append(copy);

    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน meta
    const meta = document.createElement('span');
    // กำหนดคลาสให้ meta เพื่อใช้จัดหน้าตาด้วย CSS
    meta.className = 'chat-list-meta';
    // เรียก formatChatTime() เพื่อจัดเวลาล่าสุดของห้องแชทสำหรับแสดงในรายการ แล้วเก็บผลไว้ใน time
    const time = formatChatTime(activityTime(chat));
    // ถ้า time เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (time) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน timeNode
      const timeNode = document.createElement('span');
      // กำหนดคลาสให้ timeNode เพื่อใช้จัดหน้าตาด้วย CSS
      timeNode.className = 'chat-list-time';
      // นำค่า time ไปแสดงเป็นข้อความใน timeNode
      timeNode.textContent = time;
      // เพิ่ม timeNode ลงใน meta
      meta.append(timeNode);
    }
    // ถ้า Number.isInteger(chat.unreadCount) เป็นจริงหรือมีค่า และ chat.unreadCount มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number.isInteger(chat.unreadCount) && chat.unreadCount > 0) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน unread
      const unread = document.createElement('span');
      // กำหนดคลาสให้ unread เพื่อใช้จัดหน้าตาด้วย CSS
      unread.className = 'chat-unread-count';
      // ใส่ เรียก String() โดยส่ง chat.unreadCount เป็นข้อความที่แสดงใน unread
      unread.textContent = String(chat.unreadCount);
      // กำหนดคุณสมบัติ “aria-label” ของ unread เป็น uiFormat`${chat.unreadCount} ข้อความที่ยังไม่อ่าน`
      unread.setAttribute('aria-label', uiFormat`${chat.unreadCount} ข้อความที่ยังไม่อ่าน`);
      // เพิ่ม unread ลงใน meta
      meta.append(unread);
    }
    // เพิ่ม meta ลงใน row
    row.append(meta);
    // เมื่อกดที่ row ให้ทำคำสั่งในฟังก์ชันด้านใน
    row.addEventListener('click', () => {
      // เก็บค่าจาก row ไว้ใน state.selectedButton
      state.selectedButton = row;
      // เรียก openChat() เพื่อเปิดห้องที่ระบบส่งกลับ โดยอัปเดตรายการเดิมตาม id แทนการสร้างซ้ำ
      openChat(chat);
    });
    // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return row;
  }

  // เลือกห้องแชทที่ตรงกับคำค้นและหมวดที่เลือก
  function filteredChats() {
    // เรียก state.query.trim().toLocaleLowerCase() แล้วเก็บผลไว้ใน query
    const query = state.query.trim().toLocaleLowerCase();
    // ส่ง คัดรายการใน state.chats ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return state.chats.filter((chat) => {
      // เก็บ ค่าที่เลือกตามเงื่อนไข chat.type เท่ากับ “group” ไว้ใน type
      const type = chat.type === 'group' ? 'group' : 'direct';
      // เก็บ state.filter === 'all' ถ้าเป็นค่าว่างหรือ false จึงใช้ type === state.filter ไว้ใน matchesType
      const matchesType = state.filter === 'all' || type === state.filter;
      // เก็บ ค่าตรงข้ามของ query ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก displayName(chat).trim().toLocaleLowerCase().includes() โดยส่ง query ไว้ใน matchesName
      const matchesName = !query || displayName(chat).trim().toLocaleLowerCase().includes(query);
      // ส่ง ผลตรวจเงื่อนไข matchesType เป็นจริงหรือมีค่า และ matchesName เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return matchesType && matchesName;
    });
  }

  // วาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
  function renderList() {
    // ล้างเนื้อหาที่อยู่ภายใน listItems
    listItems.replaceChildren();
    // ถ้า state.loaded เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!state.loaded) return;
    // เรียก filteredChats() เพื่อเลือกห้องแชทที่ตรงกับคำค้นและหมวดที่เลือก แล้วเก็บผลไว้ใน visible
    const visible = filteredChats();
    // ถ้า visible.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!visible.length) {
      // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน empty
      const empty = document.createElement('p');
      // กำหนดคลาสให้ empty เพื่อใช้จัดหน้าตาด้วย CSS
      empty.className = 'chat-list-empty';
      // ถ้า state.chats.length เท่ากับ 0 และ state.query เป็นค่าว่างหรือ false และ state.filter เท่ากับ “all” ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.chats.length === 0 && !state.query && state.filter === 'all') {
        // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีรายการแชท” เป็นข้อความที่แสดงใน empty
        empty.textContent = uiText('ยังไม่มีรายการแชท');
      } else if (state.query) {
        // ใส่ เรียก uiText() โดยส่ง “ไม่พบรายการแชทที่ตรงกับคำค้น” เป็นข้อความที่แสดงใน empty
        empty.textContent = uiText('ไม่พบรายการแชทที่ตรงกับคำค้น');
      } else {
        // ใส่ เรียก uiText() โดยส่ง “ไม่พบแชทในหมวดนี้” เป็นข้อความที่แสดงใน empty
        empty.textContent = uiText('ไม่พบแชทในหมวดนี้');
      }
      // เพิ่ม empty ลงใน listItems
      listItems.append(empty);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ทำคำสั่งด้านในทีละรายการของ visible
    visible.forEach((chat) => listItems.append(createChatRow(chat)));
  }

  // โหลดบัญชีปัจจุบันและรายการห้องจาก service; เมื่อไม่มี adapter จะแสดงสถานะจริง
  async function loadChats(expectedUserId = '') {
    // ค่าที่รับมา: expectedUserId

    // เก็บ ++state.loadRequest ไว้ใน requestId
    const requestId = ++state.loadRequest;
    // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
    setStatus(uiText('กำลังโหลดรายการแชท…'), false);
    // ใส่ เรียก uiText() โดยส่ง “รายการแชทจะแสดงเมื่อเชื่อมต่อระบบแล้ว” เป็นข้อความที่แสดงใน roomEmptyStatus
    roomEmptyStatus.textContent = uiText('รายการแชทจะแสดงเมื่อเชื่อมต่อระบบแล้ว');
    // ถ้า namespace.service.isReady() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!namespace.service.isReady()) {
      // ถ้า requestId ไม่เท่ากับ state.loadRequest ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.loadRequest) return;
      // เก็บ false ไว้ใน state.loaded
      state.loaded = false;
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(uiText('ระบบบัญชีและแชทยังไม่พร้อมเชื่อมต่อ'), true);
      // ใส่ เรียก uiText() โดยส่ง “ระบบแชทยังไม่พร้อมเชื่อมต่อ” เป็นข้อความที่แสดงใน roomEmptyStatus
      roomEmptyStatus.textContent = uiText('ระบบแชทยังไม่พร้อมเชื่อมต่อ');
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ “session” ไว้ใน stage
    let stage = 'session';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก namespace.service.getCurrentUser() และรอให้เสร็จ แล้วเก็บผลไว้ใน user
      const user = await namespace.service.getCurrentUser();
      // ถ้า requestId ไม่เท่ากับ state.loadRequest ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.loadRequest) return;
      // ถ้า user เป็นค่าว่างหรือ false หรือ user.id เป็นค่าว่างหรือ false หรือ expectedUserId เป็นจริงหรือมีค่า และ String(user.id) ไม่เท่ากับ String(expectedUserId) ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!user || !user.id || (expectedUserId && String(user.id) !== String(expectedUserId))) throw new Error(uiText('ไม่พบข้อมูลบัญชีปัจจุบัน'));
      // เรียก window.UniGoProfileStore.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
      const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
      // ถ้า verifiedProfile เป็นค่าว่างหรือ false หรือ verifiedProfile.userId ไม่เท่ากับ String(user.id) ให้ทำคำสั่งในเงื่อนไขนี้
      if (!verifiedProfile || verifiedProfile.userId !== String(user.id)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(uiText('ยืนยันบัญชีแชทกับ session ปัจจุบันไม่ได้'));
      }
      // เก็บ “rooms” ไว้ใน stage
      stage = 'rooms';
      // รอเรียก namespace.service.listChats() โดยส่ง String(user.id) และรอให้เสร็จ แล้วเก็บผลไว้ใน chats
      const chats = await namespace.service.listChats(String(user.id));
      // ถ้า requestId ไม่เท่ากับ state.loadRequest ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.loadRequest) return;
      // ถ้า window.UniGoProfileStore.getVerifiedCurrentUserId?.() ไม่เท่ากับ String(user.id) ให้จบฟังก์ชันตรงนี้
      if (window.UniGoProfileStore.getVerifiedCurrentUserId?.() !== String(user.id)) return;
      // เก็บ ออบเจ็กต์ที่รวม id ไว้ใน state.user
      state.user = { ...user, id: String(user.id) };
      // เรียก sortChats() เพื่อเรียงห้องตามความเคลื่อนไหวล่าสุด แล้วเก็บผลไว้ใน state.chats
      state.chats = sortChats(Array.isArray(chats) ? chats.filter((chat) => chat && chat.id) : []);
      // เก็บ true ไว้ใน state.loaded
      state.loaded = true;
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus('', false);
      // ใส่ ค่าที่เลือกตามเงื่อนไข state.chats.length เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน roomEmptyStatus
      roomEmptyStatus.textContent = state.chats.length ? uiText('เลือกแชทจากรายการเพื่อเริ่มสนทนา') : uiText('เมื่อมีรายการแชท รายการจะแสดงที่นี่');
      // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
      renderList();
    } catch (error) {
      // ถ้า requestId ไม่เท่ากับ state.loadRequest ให้จบฟังก์ชันตรงนี้
      if (requestId !== state.loadRequest) return;
      // เก็บ null ไว้ใน state.user
      state.user = null;
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน state.chats
      state.chats = [];
      // เก็บ false ไว้ใน state.loaded
      state.loaded = false;
      // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
      renderList();
      // เรียก Number() โดยส่ง error?.status ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 แล้วเก็บผลไว้ใน statusCode
      const statusCode = Number(error?.status) || 0;
      // เก็บ ค่าที่เลือกตามเงื่อนไข stage เท่ากับ “session” ไว้ใน path
      const path = stage === 'session' ? '/api/v1/auth/me' : '/api/v1/chat/rooms';
      // เก็บ ค่าที่เลือกตามเงื่อนไข typeof error?.code เท่ากับ “string” และ /^[A-Z0-9_]{1,50}$/.test(error.code) เป็นจริงหรือมีค่า ไว้ใน code
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,50}$/.test(error.code)
        ? error.code : (statusCode ? `HTTP_${statusCode}` : 'NETWORK_OR_RESPONSE_ERROR');
      // เก็บ ค่าที่เลือกตามเงื่อนไข statusCode เท่ากับ 401 ไว้ใน message
      const message = statusCode === 401 ? uiText('กรุณาเข้าสู่ระบบใหม่เพื่อดูรายการแชท')
        : statusCode === 403 ? uiText('บัญชีนี้ไม่มีสิทธิ์ดูรายการแชท')
          : statusCode === 429 ? uiText('โหลดรายการแชทบ่อยเกินไป กรุณารอสักครู่')
            : statusCode >= 500 ? uiText('ระบบแชทขัดข้องชั่วคราว')
              : uiText('เชื่อมต่อรายการแชทไม่ได้');
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(message, true, { operation: 'chat-room-list', method: 'GET', path, status: statusCode, code });
      // ใส่ เรียก uiText() โดยส่ง “โหลดรายการแชทไม่ได้ในขณะนี้” เป็นข้อความที่แสดงใน roomEmptyStatus
      roomEmptyStatus.textContent = uiText('โหลดรายการแชทไม่ได้ในขณะนี้');
    }
  }

  // เปิดห้องที่ระบบส่งกลับ โดยอัปเดตรายการเดิมตาม id แทนการสร้างซ้ำ
  function openChat(chat, verifiedUser = null) {
    // ค่าที่รับมา: chat = ข้อมูลห้องแชท / verifiedUser

    // ถ้า chat เป็นค่าว่างหรือ false หรือ chat.id เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!chat || !chat.id) return;
    // ถ้า verifiedUser เป็นจริงหรือมีค่า และ /^\d+$/.test(String(verifiedUser.id || '')) เป็นจริงหรือมีค่า และ window.UniGoProfileStore.isCurrentAccountVerified(String(verifiedUser.id)) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (verifiedUser && /^\d+$/.test(String(verifiedUser.id || ''))
      && window.UniGoProfileStore.isCurrentAccountVerified(String(verifiedUser.id))) {
      // เรียก String() โดยส่ง verifiedUser.id แล้วเก็บผลไว้ใน userId
      const userId = String(verifiedUser.id);
      // ถ้า state.user?.id ไม่เท่ากับ userId ให้ทำคำสั่งในเงื่อนไขนี้
      if (state.user?.id !== userId) {
        // ปรับค่า state.loadRequest ด้วย += 1
        state.loadRequest += 1;
        // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน state.chats
        state.chats = [];
        // เก็บ null ไว้ใน state.selectedId
        state.selectedId = null;
      }
      // เก็บ ออบเจ็กต์ที่รวม id ไว้ใน state.user
      state.user = { ...verifiedUser, id: userId };
      // เก็บ true ไว้ใน state.loaded
      state.loaded = true;
    }
    // ถ้า state.user?.id เป็นค่าว่างหรือ false หรือ window.UniGoProfileStore.isCurrentAccountVerified(String(state.user.id)) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!state.user?.id || !window.UniGoProfileStore.isCurrentAccountVerified(String(state.user.id))) return;
    // เก็บ ออบเจ็กต์ที่รวม id ไว้ใน openedChat
    const openedChat = { ...chat, id: String(chat.id) };
    // หาตำแหน่งรายการที่ตรงเงื่อนไขใน state.chats แล้วเก็บไว้ใน existingIndex
    const existingIndex = state.chats.findIndex((item) => String(item.id) === openedChat.id);
    // ถ้า existingIndex ไม่น้อยกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (existingIndex >= 0) state.chats[existingIndex] = openedChat;
    else state.chats.push(openedChat);
    // เรียก sortChats() เพื่อเรียงห้องตามความเคลื่อนไหวล่าสุด แล้วเก็บผลไว้ใน state.chats
    state.chats = sortChats(state.chats);
    // เก็บ ค่า openedChat.id ไว้ใน state.selectedId
    state.selectedId = openedChat.id;
    // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
    renderList();
    // หาตัวแรกใน Array.from(listItems.querySelectorAll('[data-chat-id]')) ที่ตรงกับเงื่อนไข ถ้าเป็นค่าว่างหรือ false จึงใช้ null แล้วเก็บไว้ใน state.selectedButton
    state.selectedButton = Array.from(listItems.querySelectorAll('[data-chat-id]')).find((item) => item.dataset.chatId === openedChat.id) || null;
    // เพิ่มคลาส “has-open-room” ของ workspace เพื่ออัปเดตหน้าตาหรือสถานะ
    workspace.classList.add('has-open-room');
    // เรียก namespace.messages.openChat() เพื่อเปิดห้องที่ระบบส่งกลับ โดยอัปเดตรายการเดิมตาม id แทนการสร้างซ้ำ
    namespace.messages.openChat(openedChat, state.user.id);
  }

  // เมื่อพิมพ์แก้ข้อมูลที่ search ให้ทำคำสั่งในฟังก์ชันด้านใน
  search.addEventListener('input', () => {
    // ตัดช่องว่างหน้าและหลังข้อความใน search.value แล้วเก็บไว้ใน state.query
    state.query = search.value.trim();
    // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
    renderList();
  });
  // ทำคำสั่งด้านในทีละรายการของ filterButtons
  filterButtons.forEach((button) => button.addEventListener('click', () => {
    // เก็บ ค่า button.dataset.chatFilter ไว้ใน state.filter
    state.filter = button.dataset.chatFilter;
    // ทำคำสั่งด้านในทีละรายการของ filterButtons
    filterButtons.forEach((item) => {
      // เก็บ item === button ไว้ใน selected
      const selected = item === button;
      // สลับคลาส “is-selected” ของ item เพื่ออัปเดตหน้าตาหรือสถานะ
      item.classList.toggle('is-selected', selected);
      // กำหนดคุณสมบัติ “aria-pressed” ของ item เป็น String(selected)
      item.setAttribute('aria-pressed', String(selected));
    });
    // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
    renderList();
  }));
  // เมื่อกดที่ backButton ให้ทำคำสั่งในฟังก์ชันด้านใน
  backButton.addEventListener('click', () => {
    // นำออกคลาส “has-open-room” ของ workspace เพื่ออัปเดตหน้าตาหรือสถานะ
    workspace.classList.remove('has-open-room');
    // ถ้า state.selectedId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.selectedId) state.selectedButton = Array.from(listItems.querySelectorAll('[data-chat-id]')).find((item) => item.dataset.chatId === String(state.selectedId)) || null;
    // ถ้า state.selectedButton เป็นจริงหรือมีค่า และ document.contains(state.selectedButton) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.selectedButton && document.contains(state.selectedButton)) state.selectedButton.focus();
    else search.focus();
  });
  refreshButton?.addEventListener('click', () => loadChats(state.user?.id || ''));
  // เมื่อเกิดเหตุการณ์ focusที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('focus', () => { if (state.user?.id) loadChats(state.user.id); });
  // เมื่อเกิดเหตุการณ์ visibilitychangeที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('visibilitychange', () => {
    // ถ้า document.visibilityState เท่ากับ “visible” และ state.user?.id เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (document.visibilityState === 'visible' && state.user?.id) loadChats(state.user.id);
  });

  // เมื่อเกิดเหตุการณ์ unigo-account-state-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-account-state-change', (event) => {
    // เก็บ ค่า event.detail ไว้ใน account
    const account = event.detail;
    // เรียก window.UniGoProfileStore.getVerifiedCurrentProfile() แล้วเก็บผลไว้ใน verifiedProfile
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    // ถ้า account?.status !== 'authenticated' หรือ !account.user?.id หรือ verifiedProfile เป็นค่าว่างหรือ false หรือ verifiedProfile.userId ไม่เท่ากับ account.user.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (account?.status !== 'authenticated' || !account.user?.id
      || !verifiedProfile || verifiedProfile.userId !== account.user.id) {
      // ปรับค่า state.loadRequest ด้วย += 1
      state.loadRequest += 1;
      // เก็บ null ไว้ใน state.user
      state.user = null;
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน state.chats
      state.chats = [];
      // เก็บ false ไว้ใน state.loaded
      state.loaded = false;
      // เก็บ null ไว้ใน state.selectedId
      state.selectedId = null;
      // เก็บ null ไว้ใน state.selectedButton
      state.selectedButton = null;
      // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
      renderList();
      // เรียก namespace.messages.closeChat()
      namespace.messages.closeChat();
      // เรียก setStatus() เพื่อแสดงข้อความสถานะหรือข้อผิดพลาดของส่วนนี้
      setStatus(account?.status === 'pending' ? uiText('กำลังตรวจสอบบัญชี') : uiText('กรุณาเข้าสู่ระบบเพื่อดูแชท'), false);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า state.user?.id ไม่เท่ากับ account.user.id ให้ทำคำสั่งในเงื่อนไขนี้
    if (state.user?.id !== account.user.id) {
      // ปรับค่า state.loadRequest ด้วย += 1
      state.loadRequest += 1;
      // เก็บ null ไว้ใน state.user
      state.user = null;
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน state.chats
      state.chats = [];
      // เก็บ false ไว้ใน state.loaded
      state.loaded = false;
      // เก็บ null ไว้ใน state.selectedId
      state.selectedId = null;
      // เก็บ null ไว้ใน state.selectedButton
      state.selectedButton = null;
      // เรียก renderList() เพื่อวาดรายการตามคำค้นและประเภท โดยไม่ค้นหาผู้ใช้หรือห้องที่ยังไม่อยู่ในรายการ
      renderList();
      // เรียก namespace.messages.closeChat()
      namespace.messages.closeChat();
      // เรียก loadChats() เพื่อโหลดบัญชีปัจจุบันและรายการห้องจาก service; เมื่อไม่มี adapter จะแสดงสถานะจริง
      loadChats(account.user.id);
    }
  });

  // เก็บ ออบเจ็กต์ที่รวม load, openChat, getCurrentUser, refresh ไว้ใน namespace.list
  namespace.list = {
    load: loadChats,
    openChat,
    // อ่านข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบ
    getCurrentUser: () => state.user,
    refresh: loadChats
  };
  // เรียก loadChats() เพื่อโหลดบัญชีปัจจุบันและรายการห้องจาก service; เมื่อไม่มี adapter จะแสดงสถานะจริง
  loadChats();
}());
