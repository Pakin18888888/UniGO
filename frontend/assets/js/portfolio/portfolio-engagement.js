// แสดงเจ้าของพอร์ตและปุ่มการทำงานในหน้าดูพอร์ต
var uiText = window.UniGoPreferences?.t || (text => text);
// Portfolio Like/Comment endpoints do not exist; only native sharing/copying is available.
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-like” จาก document แล้วเก็บไว้ใน like
  const like = document.querySelector('#portfolio-like');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-comment” จาก document แล้วเก็บไว้ใน comment
  const comment = document.querySelector('#portfolio-comment');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-share” จาก document แล้วเก็บไว้ใน share
  const share = document.querySelector('#portfolio-share');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-comment-list” จาก document แล้วเก็บไว้ใน list
  const list = document.querySelector('#portfolio-comment-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-comment-form” จาก document แล้วเก็บไว้ใน form
  const form = document.querySelector('#portfolio-comment-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-social-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#portfolio-social-status');
  // เก็บ null ไว้ใน current
  let current = null;

  // แสดงรูป ชื่อ บทบาท และเวลาของเจ้าของพอร์ต
  function renderAuthor(portfolio) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต

    // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer-author” จาก document แล้วเก็บไว้ใน root
    const root = document.querySelector('#portfolio-viewer-author');
    // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer .portfolio-manage” จาก document แล้วเก็บไว้ใน menu
    const menu = document.querySelector('#portfolio-viewer .portfolio-manage');
    // ล้างเนื้อหาที่อยู่ภายใน root
    root.replaceChildren();
    // เรียก String() โดยส่ง portfolio.authorId || portfolio.author?.id || portfolio.author?.userId || '' แล้วเก็บผลไว้ใน id
    const id = String(portfolio.authorId || portfolio.author?.id || portfolio.author?.userId || '');
    // เก็บ window.UniGoPublicProfiles?.getById(id) ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า portfolio.author ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน author
    const author = window.UniGoPublicProfiles?.getById(id) || portfolio.author || {};
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement('div');
    // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
    row.className = 'post-header';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
    const avatar = document.createElement('span');
    // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
    avatar.className = 'avatar avatar-user';
    window.UniGoPublicProfiles?.renderAvatar(avatar, { ...author, userId: id });
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน identity
    const identity = document.createElement('div'); identity.className = 'portfolio-author-identity';
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน name
    const name = document.createElement('div'); name.className = 'post-author';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน nickname
    const nickname = document.createElement('span');
    // กำหนดคลาสให้ nickname เพื่อใช้จัดหน้าตาด้วย CSS
    nickname.className = 'portfolio-author-name';
    // ใส่ ค่า author.nickname ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า author.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า author.username ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “ผู้ใช้ UniGO” เป็นข้อความที่แสดงใน nickname
    nickname.textContent = author.nickname || author.displayName || author.username || uiText('ผู้ใช้ UniGO');
    // เพิ่ม nickname ลงใน name
    name.append(nickname);
    // ถ้า author.role เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (author.role) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน role
      const role = document.createElement('span'); role.className = 'post-role';
      // เก็บ ค่า author.role ไว้ใน role.dataset.role
      role.dataset.role = author.role; role.textContent = author.role;
      // เพิ่ม “ - ”, role ลงใน name
      name.append(' - ', role);
    }
    // เพิ่ม name ลงใน identity
    identity.append(name);
    // ถ้า author.username เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (author.username) {
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
      const username = document.createElement('div'); username.className = 'portfolio-author-username';
      // ใส่ '@' + author.username เป็นข้อความที่แสดงใน username
      username.textContent = '@' + author.username; identity.append(username);
    }
    // เพิ่ม avatar, identity ลงใน row
    row.append(avatar, identity);
    // ถ้า portfolio.createdAt เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (portfolio.createdAt) {
      // สร้างแท็ก “time” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน time
      const time = document.createElement('time'); time.className = 'portfolio-author-time';
      // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
      const date = new Date(portfolio.createdAt);
      // ถ้า Number.isNaN(date.getTime()) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!Number.isNaN(date.getTime())) {
        // เรียก date.toISOString() แล้วเก็บผลไว้ใน time.dateTime
        time.dateTime = date.toISOString();
        // เรียก date.toLocaleString() โดยส่ง “th-TH”, { dateStyle: 'long', timeStyle: 'medium' } แล้วเก็บผลไว้ใน time.title
        time.title = date.toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'medium' });
        // เรียก Math.max() โดยส่ง 0, Math.floor((Date.now() - date.getTime()) / 60000) แล้วเก็บผลไว้ใน minutes
        const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
        // ถ้า minutes น้อยกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (minutes < 1) time.textContent = uiText('เมื่อสักครู่');
        else {
          // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน units
          const units = [[525600, 'ปี'], [43200, 'เดือน'], [1440, 'วัน'], [60, 'ชั่วโมง'], [1, 'นาที']];
          // หาตัวแรกใน units ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน [size, label]
          const [size, label] = units.find(([size]) => minutes >= size);
          // ใส่ uiFormat`เมื่อ ${Math.floor(minutes / size)} ${label}ที่แล้ว` เป็นข้อความที่แสดงใน time
          time.textContent = uiFormat`เมื่อ ${Math.floor(minutes / size)} ${label}ที่แล้ว`;
        }
        // เพิ่ม time ลงใน row
        row.append(time);
      }
    }
    // เพิ่ม row ลงใน root
    root.append(row);
    // ถ้า menu เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (menu) root.append(menu);
  }

  // แสดงเจ้าของพอร์ตและเตรียมปุ่มในหน้าดูพอร์ต
  function open(portfolio) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต

    // เก็บค่าจาก portfolio ไว้ใน current
    current = portfolio;
    // เรียก renderAuthor() เพื่อแสดงรูป ชื่อ บทบาท และเวลาของเจ้าของพอร์ต
    renderAuthor(portfolio);
    // ล้างเนื้อหาที่อยู่ภายใน list
    list.replaceChildren();
    // ตั้ง form.hidden เป็น false เพื่อแสดงส่วนนี้
    form.hidden = false;
    // ทำคำสั่งด้านในทีละรายการของ form.querySelectorAll('input, button')
    form.querySelectorAll('input, button').forEach(control => { control.disabled = true; });
    // ตั้ง like.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    like.disabled = true;
    // ตั้ง comment.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    comment.disabled = true;
    // ใส่ “0” เป็นข้อความที่แสดงใน like.querySelector('span')
    like.querySelector('span').textContent = '0';
    // ใส่ “0” เป็นข้อความที่แสดงใน comment.querySelector('span')
    comment.querySelector('span').textContent = '0';
    // เรียก uiText() โดยส่ง “Portfolio Like API ยังไม่รองรับ” แล้วเก็บผลไว้ใน like.title
    like.title = uiText('Portfolio Like API ยังไม่รองรับ');
    // เรียก uiText() โดยส่ง “Portfolio Comment API ยังไม่รองรับ” แล้วเก็บผลไว้ใน comment.title
    comment.title = uiText('Portfolio Comment API ยังไม่รองรับ');
    // ตั้ง share.querySelector('span').hidden เป็น true เพื่อซ่อนส่วนนี้
    share.querySelector('span').hidden = true;
    // ใส่ เรียก uiText() โดยส่ง “การถูกใจและความคิดเห็นยังไม่พร้อมใช้งาน” เป็นข้อความที่แสดงใน status
    status.textContent = uiText('การถูกใจและความคิดเห็นยังไม่พร้อมใช้งาน');
    // หาส่วนของหน้าเว็บที่ตรงกับ “.save-button” จาก share.parentElement แล้วเก็บไว้ใน oldSave
    const oldSave = share.parentElement.querySelector('.save-button');
    oldSave?.remove();
    // เพิ่ม window.createSavedButton({ type: 'portfolio', id: portfolio.id, title: portfolio.title || portf ลงใน share.parentElement
    share.parentElement.append(window.createSavedButton({ type: 'portfolio', id: portfolio.id, title: portfolio.title || portfolio.caption || 'พอร์ตโฟลิโอ', iconOnly: true }));
    // เรียก String() โดยส่ง portfolio.authorId || portfolio.author?.id || '' แล้วเก็บผลไว้ใน id
    const id = String(portfolio.authorId || portfolio.author?.id || '');
    // ถ้า id เป็นจริงหรือมีค่า และ window.UniGoAuth?.getPublicProfile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (id && window.UniGoAuth?.getPublicProfile) {
      // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
      window.UniGoAuth.getPublicProfile(id).then(() => { if (current === portfolio) renderAuthor(portfolio); }).catch(() => {});
    }
  }

  // เมื่อกดที่ share ให้ทำคำสั่งในฟังก์ชันด้านใน
  share.addEventListener('click', async () => {
    // ถ้า current เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!current) return;
    // เก็บ ค่า current.title ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “พอร์ตโฟลิโอ” ไว้ใน text
    const text = current.title || uiText('พอร์ตโฟลิโอ');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // ถ้า navigator.share เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (navigator.share) await navigator.share({ text, url: location.href });
      else {
        // เรียก navigator.clipboard.writeText() โดยส่ง `${text}\n${location.href}` และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await navigator.clipboard.writeText(`${text}\n${location.href}`);
        // ใส่ เรียก uiText() โดยส่ง “คัดลอกข้อความและลิงก์หน้าพอร์ตแล้ว” เป็นข้อความที่แสดงใน status
        status.textContent = uiText('คัดลอกข้อความและลิงก์หน้าพอร์ตแล้ว');
      }
    } catch (error) {
      // ถ้า error.name ไม่เท่ากับ “AbortError” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error.name !== 'AbortError') status.textContent = uiText('แชร์ไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  });
  // เรียก Object.freeze() โดยส่ง { open } แล้วเก็บผลไว้ใน window.UniGoPortfolio.engagement
  window.UniGoPortfolio.engagement = Object.freeze({ open });
}());
