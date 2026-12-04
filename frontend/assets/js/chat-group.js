// เมนูกลุ่ม: ดูสมาชิก เปลี่ยนชื่อ/รูป และออกจากกลุ่มผ่าน service
(function () {
  const chat = window.UniGoChat;
  const menuArea = document.querySelector('#chat-group-menu-area');
  const menu = document.querySelector('#chat-group-menu');
  const toggle = document.querySelector('#chat-group-menu-toggle');
  const name = document.querySelector('#chat-room-name');
  const avatar = document.querySelector('#chat-room-avatar');
  const fileInput = document.querySelector('#chat-group-image');
  const dialog = document.querySelector('#chat-group-dialog');
  const title = document.querySelector('#chat-group-dialog-title');
  const body = document.querySelector('#chat-group-dialog-body');
  const status = document.querySelector('#chat-group-status');
  let selected = null;
  let busy = false;
  let version = 0;

  function closeMenu() { menu.hidden = true; toggle.setAttribute('aria-expanded', 'false'); }
  function openDialog(heading) {
    closeMenu();
    title.textContent = heading;
    body.replaceChildren();
    status.textContent = '';
    dialog.showModal();
    return ++version;
  }
  function closeDialog() { dialog.close(); version++; }
  document.querySelector('#chat-group-dialog-close').addEventListener('click', closeDialog);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDialog(); });
  dialog.addEventListener('cancel', () => { version++; });
  document.addEventListener('chat:opened', (event) => {
    selected = event.detail.type === 'group' ? event.detail : null;
    menuArea.hidden = !selected;
    avatar.disabled = !selected;
    avatar.title = selected ? 'กดเพื่อเปลี่ยนรูปกลุ่ม' : '';
    name.title = selected ? 'ดับเบิลคลิกเพื่อเปลี่ยนชื่อกลุ่ม' : '';
    closeMenu();
    if (dialog.open) closeDialog();
  });
  toggle.addEventListener('click', () => { menu.hidden = !menu.hidden; toggle.setAttribute('aria-expanded', String(!menu.hidden)); });
  document.addEventListener('click', (event) => { if (!menuArea.contains(event.target)) closeMenu(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });

  // แสดงสมาชิกพร้อมรูป ชื่อ และโรลจากข้อมูลของกลุ่มที่เลือก
  document.querySelector('#chat-group-members').addEventListener('click', async () => {
    if (!selected) return;
    const id = selected.id;
    const request = openDialog('สมาชิกกลุ่ม');
    status.textContent = 'กำลังโหลดสมาชิก…';
    try {
      const members = await chat.service.getGroupMembers(id);
      if (request !== version || !dialog.open) return;
      if (!Array.isArray(members)) throw new Error();
      status.textContent = members.length ? '' : 'ยังไม่มีข้อมูลสมาชิก';
      members.forEach((member) => {
        const row = document.createElement('div');
        row.className = 'chat-group-member';
        const photo = document.createElement('span');
        photo.className = 'chat-avatar';
        photo.textContent = Array.from(member.displayName || '?')[0];
        if (member.avatarUrl) {
          const image = document.createElement('img');
          image.src = member.avatarUrl;
          image.alt = '';
          image.addEventListener('error', () => image.remove());
          photo.append(image);
        }
        const copy = document.createElement('div');
        const memberName = document.createElement('strong');
        memberName.textContent = member.displayName || 'สมาชิก';
        const role = document.createElement('p');
        role.textContent = member.role || 'ยังไม่ระบุโรล';
        copy.append(memberName, role);
        row.append(photo, copy);
        body.append(row);
      });
    } catch { if (request === version) status.textContent = 'โหลดสมาชิกไม่ได้ กรุณาลองใหม่'; }
  });

  // ดับเบิลคลิกชื่อเพื่อเปิดฟอร์มแก้ไข โดยไม่เปลี่ยนข้อมูลจนกดบันทึก
  name.addEventListener('dblclick', () => {
    if (!selected || busy) return;
    const group = selected;
    openDialog('เปลี่ยนชื่อกลุ่ม');
    const form = document.createElement('form');
    form.className = 'chat-group-name-form';
    const input = document.createElement('input');
    input.className = 'chat-search';
    input.setAttribute('aria-label', 'ชื่อกลุ่ม');
    input.value = group.displayName;
    input.required = true;
    input.maxLength = 80;
    const save = document.createElement('button');
    save.className = 'primary-button';
    save.textContent = 'บันทึก';
    form.append(input, save);
    body.append(form);
    input.focus();
    input.select();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!input.value.trim() || busy) return;
      busy = true;
      save.disabled = true;
      try {
        const updated = await chat.service.updateGroup(group.id, { displayName: input.value.trim() });
        await applyUpdate(updated);
        closeDialog();
      } catch { status.textContent = 'เปลี่ยนชื่อไม่ได้ กรุณาลองใหม่'; }
      finally { busy = false; save.disabled = false; }
    });
  });
  async function applyUpdate(updated) {
    if (selected && selected.id === updated.id) {
      selected = updated;
      chat.messages.updateChat(updated);
    }
    await chat.list.refresh();
  }

  // เลือกรูปจากเครื่องแล้วแสดงให้ตรงกันทั้งหัวห้องและรายการแชท
  avatar.addEventListener('click', () => { if (selected && !busy) fileInput.click(); });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    const group = selected;
    fileInput.value = '';
    if (!file || !group || busy) return;
    openDialog('เปลี่ยนรูปกลุ่ม');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      status.textContent = 'เลือกรูป JPEG, PNG หรือ WebP ขนาดไม่เกิน 5 MB';
      return;
    }
    busy = true;
    status.textContent = 'กำลังเปลี่ยนรูป…';
    try {
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await applyUpdate(await chat.service.updateGroup(group.id, { avatarUrl: url }));
      closeDialog();
    } catch { status.textContent = 'เปลี่ยนรูปไม่ได้ กรุณาลองใหม่'; }
    finally { busy = false; }
  });

  // ยืนยันก่อนออกจากกลุ่ม แล้วนำกลุ่มออกจากรายการแชท
  document.querySelector('#chat-group-leave').addEventListener('click', () => {
    if (!selected || busy) return;
    const group = selected;
    openDialog('ออกจากกลุ่ม');
    const question = document.createElement('p');
    question.textContent = `ต้องการออกจากกลุ่ม “${group.displayName}” หรือไม่?`;
    const leave = document.createElement('button');
    leave.type = 'button';
    leave.className = 'primary-button chat-group-danger';
    leave.textContent = 'ออกจากกลุ่ม';
    body.append(question, leave);
    leave.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      leave.disabled = true;
      try {
        const result = await chat.service.leaveGroup(group.id);
        if (!result || result.confirmed !== true) throw new Error();
        if (selected && selected.id === group.id) {
          selected = null;
          menuArea.hidden = true;
          chat.messages.closeChat();
        }
        await chat.list.refresh();
        closeDialog();
      } catch { status.textContent = 'ออกจากกลุ่มไม่ได้ กรุณาลองใหม่'; }
      finally { busy = false; leave.disabled = false; }
    });
  });
}());
