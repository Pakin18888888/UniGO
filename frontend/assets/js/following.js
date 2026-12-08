// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   has
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   state
// อ่านข้อมูลและเรียก API
//   loadState
// บันทึกและเปลี่ยนข้อมูล
//   set
// แสดงผลและสร้างส่วนหน้าจอ
//   createButton, updateButton, updateButtons

// ดูสถานะติดตามและอัปเดตปุ่มที่ใช้ร่วมกัน
// Follow state is loaded from the API and kept in memory for this page only.
(function () {
  'use strict';
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน states
  const states = new Map();
  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน pending
  const pending = new Map();
  // สร้าง WeakSet ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน busyButtons
  const busyButtons = new WeakSet();
  // อ่านรหัสบัญชีที่กำลังใช้งาน
  const ownId = () => window.UniGoProfileStore.getVerifiedCurrentUserId?.() || '';
  // เก็บ 0 ไว้ใน accountGeneration
  let accountGeneration = 0;

  // ตรวจว่ามีรายการตามรหัสที่ส่งมาหรือไม่
  function has(id) { return states.get(String(id)) === true; }
  // อ่านสถานะที่จำไว้ของรายการนั้น
  function state(id) { return states.has(String(id)) ? states.get(String(id)) : null; }

  // โหลดสถานะล่าสุดก่อนให้เปลี่ยนค่า
  async function loadState(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เรียก String() โดยส่ง id || '' แล้วเก็บผลไว้ใน userId
    const userId = String(id || '');
    // ถ้า /^\d+$/.test(userId) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!/^\d+$/.test(userId)) return null;
    // ถ้า states.has(userId) เป็นจริงหรือมีค่า ให้ส่ง states.get(userId) กลับไปทันที
    if (states.has(userId)) return states.get(userId);
    // ถ้า pending.has(userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!pending.has(userId)) {
      // เก็บค่าจาก accountGeneration ไว้ใน generation
      const generation = accountGeneration;
      // เรียก window.UniGoSocialApi.getFollowSummary(userId) .then((summary) => { if (typeof summary.isFollow.finally() โดยส่ง () => { if (pending.get(userId) === request) pending.delete(userId); } แล้วเก็บผลไว้ใน request
      const request = window.UniGoSocialApi.getFollowSummary(userId)
        .then((summary) => {
          // ถ้า typeof summary.isFollowing ไม่เท่ากับ “boolean” และ summary.isFollowing ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
          if (typeof summary.isFollowing !== 'boolean' && summary.isFollowing !== null) throw new Error(uiText('รูปแบบสถานะติดตามไม่ถูกต้อง'));
          // ถ้า generation เท่ากับ accountGeneration ให้ทำคำสั่งในเงื่อนไขนี้
          if (generation === accountGeneration) {
            // เรียก states.set() เพื่อเปลี่ยนสถานะของรายการตามค่าที่ต้องการ
            states.set(userId, summary.isFollowing === true);
            // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
            document.dispatchEvent(new Event('following:changed'));
          }
          // ส่ง summary.isFollowing === true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return summary.isFollowing === true;
        })
        .finally(() => { if (pending.get(userId) === request) pending.delete(userId); });
      // เรียก pending.set() เพื่อเปลี่ยนสถานะของรายการตามค่าที่ต้องการ
      pending.set(userId, request);
    }
    // ส่ง เรียก pending.get() โดยส่ง userId กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return pending.get(userId);
  }

  // เปลี่ยนสถานะของรายการตามค่าที่ต้องการ
  async function set(id, followed) {
    // ค่าที่รับมา: id = รหัสรายการ / followed = สถานะติดตาม

    // เรียก String() โดยส่ง id || '' แล้วเก็บผลไว้ใน userId
    const userId = String(id || '');
    // เรียก String() โดยส่ง ownId() แล้วเก็บผลไว้ใน accountId
    const accountId = String(ownId());
    // เก็บค่าจาก accountGeneration ไว้ใน generation
    const generation = accountGeneration;
    // ถ้า accountId เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!accountId) throw new Error(uiText('กรุณาเข้าสู่ระบบก่อนติดตามสมาชิก'));
    // ถ้า /^\d+$/.test(userId) เป็นค่าว่างหรือ false หรือ userId เท่ากับ accountId ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!/^\d+$/.test(userId) || userId === accountId) throw new Error(uiText('ไม่สามารถติดตามบัญชีนี้ได้'));
    // รอเรียก window.UniGoSocialApi.setFollow() โดยส่ง userId, Boolean(followed) และรอให้เสร็จ แล้วเก็บผลไว้ใน result
    const result = await window.UniGoSocialApi.setFollow(userId, Boolean(followed));
    // ถ้า result.userId ไม่เท่ากับ userId หรือ typeof result.isFollowing ไม่เท่ากับ “boolean” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (result.userId !== userId || typeof result.isFollowing !== 'boolean') throw new Error(uiText('ยืนยันสถานะติดตามจากเซิร์ฟเวอร์ไม่ได้'));
    // ถ้า generation เท่ากับ accountGeneration และ String(ownId()) เท่ากับ accountId ให้ทำคำสั่งในเงื่อนไขนี้
    if (generation === accountGeneration && String(ownId()) === accountId) {
      // เรียก states.set() เพื่อเปลี่ยนสถานะของรายการตามค่าที่ต้องการ
      states.set(userId, result.isFollowing);
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
      document.dispatchEvent(new Event('following:changed'));
    }
    // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result;
  }

  // สร้างปุ่มและผูกการทำงานของรายการนั้น
  function createButton(person) {
    // ค่าที่รับมา: person

    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
    button.className = 'follow-button';
    // เรียก String() โดยส่ง person.userId || person.id || '' แล้วเก็บผลไว้ใน button.dataset.followUser
    button.dataset.followUser = String(person.userId || person.id || '');
    // ใส่ เรียก uiText() โดยส่ง “กำลังตรวจสอบ…” เป็นข้อความที่แสดงใน button
    button.textContent = uiText('กำลังตรวจสอบ…');
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น “false”
    button.setAttribute('aria-pressed', 'false');
    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', async () => {
      // ถ้า button.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
      if (button.disabled) return;
      // เก็บ ค่าตรงข้ามของ has(button.dataset.followUser) ไว้ใน next
      const next = !has(button.dataset.followUser);
      // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      button.disabled = true;
      // เรียก busyButtons.add() โดยส่ง button
      busyButtons.add(button);
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
      try {
        // เรียก set() เพื่อเปลี่ยนสถานะของรายการตามค่าที่ต้องการ ก่อนทำคำสั่งถัดไป
        await set(button.dataset.followUser, next);
        // ใส่ ค่าที่เลือกตามเงื่อนไข next เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน button
        button.textContent = next ? uiText('กำลังติดตาม') : uiText('ติดตาม');
        // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(next)
        button.setAttribute('aria-pressed', String(next));
      } catch (error) {
        // เก็บ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “เปลี่ยนสถานะติดตามไม่ได้” ไว้ใน button.title
        button.title = error.message || uiText('เปลี่ยนสถานะติดตามไม่ได้');
      } finally { busyButtons.delete(button); updateButton(button); }
    });
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    loadState(button.dataset.followUser).then((following) => {
      // เรียก updateButton() เพื่อยืนยันบัญชีแล้วต้องอัปเดตทั้งข้อความและสถานะกดได้ ไม่ให้ปุ่มค้าง disabled
      updateButton(button);
    }).catch((error) => {
      // เก็บ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “โหลดสถานะติดตามไม่ได้” ไว้ใน button.title
      button.title = error.message || uiText('โหลดสถานะติดตามไม่ได้');
      // ใส่ เรียก uiText() โดยส่ง “ติดตาม” เป็นข้อความที่แสดงใน button
      button.textContent = uiText('ติดตาม');
      // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
      button.disabled = true;
    });
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }

  // ยืนยันบัญชีแล้วต้องอัปเดตทั้งข้อความและสถานะกดได้ ไม่ให้ปุ่มค้าง disabled
  function updateButton(button) {
    // ค่าที่รับมา: button = ปุ่มที่ต้องอัปเดต

    // ปุ่มต้องอิงทั้งบัญชีที่ยืนยันแล้วและสถานะกำลังบันทึก เพื่อไม่เปิดให้กดซ้ำระหว่างรอระบบ

    const id = String(button.dataset.followUser || '');
    // เรียก String() โดยส่ง ownId() แล้วเก็บผลไว้ใน accountId
    const accountId = String(ownId());
    // เปิดหรือปิด button ตาม ค่าตรงข้ามของ accountId ถ้าเป็นค่าว่างหรือ false จึงใช้ id === accountId ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ states.has(id) ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก busyButtons.has() เพื่อตรวจว่ามีรายการตามรหัสที่ส่งมาหรือไม่
    button.disabled = !accountId || id === accountId || !states.has(id) || busyButtons.has(button);
    // ถ้า states.has(id) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!states.has(id)) return;
    // เรียก states.get() โดยส่ง id แล้วเก็บผลไว้ใน following
    const following = states.get(id);
    // ใส่ ค่าที่เลือกตามเงื่อนไข following เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน button
    button.textContent = following ? uiText('กำลังติดตาม') : uiText('ติดตาม');
    // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(following)
    button.setAttribute('aria-pressed', String(following));
  }

  // อัปเดตปุ่มที่เกี่ยวข้องให้ตรงกับสถานะล่าสุด
  function updateButtons() {
    // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('[data-follow-user]')
    document.querySelectorAll('[data-follow-user]').forEach((button) => {
      // เรียก String() โดยส่ง button.dataset.followUser || '' แล้วเก็บผลไว้ใน id
      const id = String(button.dataset.followUser || '');
      // เรียก updateButton() เพื่อยืนยันบัญชีแล้วต้องอัปเดตทั้งข้อความและสถานะกดได้ ไม่ให้ปุ่มค้าง disabled
      updateButton(button);
      // ถ้า states.has(id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!states.has(id)) { loadState(id).catch(() => {}); return; }
    });
  }

  // เรียก Object.freeze() โดยส่ง { has, state, loadState, set, createButton, updateButtons } แล้วเก็บผลไว้ใน window.UniGoFollowing
  window.UniGoFollowing = Object.freeze({ has, state, loadState, set, createButton, updateButtons });
  // เมื่อเกิดเหตุการณ์ following:changedที่ document ให้เรียก updateButtons() ต่อ
  document.addEventListener('following:changed', updateButtons);
  // เมื่อเกิดเหตุการณ์ unigo-account-state-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-account-state-change', () => {
    // ปรับค่า accountGeneration ด้วย += 1
    accountGeneration += 1;
    // เรียก states.clear()
    states.clear();
    // เรียก pending.clear()
    pending.clear();
    // เรียก updateButtons() เพื่ออัปเดตปุ่มที่เกี่ยวข้องให้ตรงกับสถานะล่าสุด
    updateButtons();
  });
}());
