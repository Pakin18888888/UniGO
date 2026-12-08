// แสดงรายชื่อแนะนำพร้อมปุ่มติดตาม
var uiText = window.UniGoPreferences?.t || (text => text);
(function () {
  // เรียก Array.from() โดยส่ง document.querySelectorAll('#social-recommended-users, #suggested-users, #profile-suggested-user แล้วเก็บผลไว้ใน lists
  const lists = Array.from(document.querySelectorAll('#social-recommended-users, #suggested-users, #profile-suggested-users'));
  // ถ้า lists.length เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!lists.length) return;
  // เตรียมตัวแปร recommendationsPromise ไว้รับค่าภายหลัง
  let recommendationsPromise;
  // โหลดรายชื่อคนที่แนะนำให้ติดตาม
  function loadRecommendations() {
    // ถ้า recommendationsPromise เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!recommendationsPromise) {
      // เรียก window.UniGoApi.request('/api/v1/users/recommendations?limit=5').then(payload => { const users .catch() โดยส่ง error => { recommendationsPromise = null; throw error; } แล้วเก็บผลไว้ใน recommendationsPromise
      recommendationsPromise = window.UniGoApi.request('/api/v1/users/recommendations?limit=5').then(payload => {
        // เก็บ payload?.data?.users ไว้ใน users
        const users = payload?.data?.users;
        // ถ้า payload?.success ไม่เท่ากับ true หรือ Array.isArray(users) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (payload?.success !== true || !Array.isArray(users)) throw new Error('Invalid recommendations response');
        // ส่งค่าใน users กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return users;
      }).catch(error => { recommendationsPromise = null; throw error; });
    }
    // ส่งค่าใน recommendationsPromise กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return recommendationsPromise;
  }
  // นำข้อมูลปัจจุบันมาแสดงบนหน้า
  function render(list, users) {
    // ค่าที่รับมา: list / users

    // ล้างเนื้อหาที่อยู่ภายใน list
    list.replaceChildren();
    // ถ้า users.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!users.length) {
      // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน empty
      const empty = document.createElement('p');
      // กำหนดคลาสให้ empty เพื่อใช้จัดหน้าตาด้วย CSS
      empty.className = 'panel-subtitle';
      // กำหนดคุณสมบัติ “role” ของ empty เป็น “status”
      empty.setAttribute('role', 'status');
      // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีสมาชิกแนะนำในขณะนี้” เป็นข้อความที่แสดงใน empty
      empty.textContent = uiText('ยังไม่มีสมาชิกแนะนำในขณะนี้');
      // เพิ่ม empty ลงใน list
      list.append(empty);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ทำคำสั่งด้านในทีละรายการของ users
    users.forEach(user => {
      // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
      const row = document.createElement('article');
      // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
      row.className = 'recommended-member';
      // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
      const link = document.createElement('a');
      // กำหนดลิงก์ของ link เป็น เรียก window.UniGoPublicProfiles.getProfileUrl() โดยส่ง String(user.id)
      link.href = window.UniGoPublicProfiles.getProfileUrl(String(user.id));
      // กำหนดคลาสให้ link เพื่อใช้จัดหน้าตาด้วย CSS
      link.className = 'recommended-member-link';
      // ถ้า user.avatarUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (user.avatarUrl) {
        // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
        const avatar = document.createElement('img');
        // กำหนดลิงก์ของ avatar เป็น ค่า user.avatarUrl
        avatar.src = user.avatarUrl;
        // เก็บ “” ไว้ใน avatar.alt
        avatar.alt = '';
        // เก็บ 40 ไว้ใน avatar.width
        avatar.width = 40;
        // เก็บ 40 ไว้ใน avatar.height
        avatar.height = 40;
        // เก็บ “lazy” ไว้ใน avatar.loading
        avatar.loading = 'lazy';
        // เพิ่ม avatar ลงใน link
        link.append(avatar);
      }
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน identity
      const identity = document.createElement('span');
      // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน display
      const display = document.createElement('strong');
      // ใส่ ค่า user.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า user.username เป็นข้อความที่แสดงใน display
      display.textContent = user.displayName || user.username;
      // สร้างแท็ก “small” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
      const username = document.createElement('small');
      // ใส่ '@' + user.username เป็นข้อความที่แสดงใน username
      username.textContent = '@' + user.username;
      // เพิ่ม display, username ลงใน identity
      identity.append(display, username);
      // เพิ่ม identity ลงใน link
      link.append(identity);
      // เพิ่ม link ลงใน row
      row.append(link);
      // ถ้า window.UniGoFollowing?.createButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (window.UniGoFollowing?.createButton) row.append(window.UniGoFollowing.createButton({ id: String(user.id) }));
      // เพิ่ม row ลงใน list
      list.append(row);
    });
  }
  // ทำคำสั่งด้านในทีละรายการของ lists
  lists.forEach(list => {
    // ถ้า list.dataset.recommendationsInitialized เท่ากับ “true” ให้จบฟังก์ชันตรงนี้
    if (list.dataset.recommendationsInitialized === 'true') return;
    // เก็บ “true” ไว้ใน list.dataset.recommendationsInitialized
    list.dataset.recommendationsInitialized = 'true';
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
    const status = document.createElement('p');
    // กำหนดคลาสให้ status เพื่อใช้จัดหน้าตาด้วย CSS
    status.className = 'panel-subtitle';
    // กำหนดคุณสมบัติ “role” ของ status เป็น “status”
    status.setAttribute('role', 'status');
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดสมาชิกแนะนำ…” เป็นข้อความที่แสดงใน status
    status.textContent = uiText('กำลังโหลดสมาชิกแนะนำ…');
    // แทนเนื้อหาเดิมของ list ด้วย status
    list.replaceChildren(status);
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    loadRecommendations().then(users => render(list, users)).catch(error => {
      // ใส่ ค่าที่เลือกตามเงื่อนไข error?.status เท่ากับ 401 เป็นข้อความที่แสดงใน status
      status.textContent = error?.status === 401 ? uiText('เข้าสู่ระบบเพื่อดูสมาชิกแนะนำ') : uiText('โหลดสมาชิกแนะนำไม่สำเร็จ');
    });
  });
}());
