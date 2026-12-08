var uiText = window.UniGoPreferences?.t || (text => text);
// เมนูจัดการโพสต์ของเรา: แก้ไขผ่านฟอร์มเดิม หรือลบหลังยืนยัน
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#posts, .profile-column” จาก document แล้วเก็บไว้ใน posts
  const posts = document.querySelector('#posts, .profile-column');
  // เก็บ false ไว้ใน deleting
  let deleting = false;
  // เมื่อกดที่ posts ให้ทำคำสั่งในฟังก์ชันด้านใน
  posts.addEventListener('click', async (event) => {
    // เรียก event.target.closest() โดยส่ง “.post-edit-button, .post-delete-button” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('.post-edit-button, .post-delete-button');
    // ถ้า button เป็นค่าว่างหรือ false หรือ deleting เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!button || deleting) return;
    // เรียก button.closest() โดยส่ง “.post” แล้วเก็บผลไว้ใน card
    const card = button.closest('.post');
    // หาตัวแรกใน window.UniGoPublicPosts ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน post
    const post = window.UniGoPublicPosts.find((item) => item.id === card.dataset.id);
    // ถ้า window.UniGoPortfolio.isOwnPost(post) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!window.UniGoPortfolio.isOwnPost(post)) return;
    // ตั้ง card.querySelector('.post-more-menu').hidden เป็น true เพื่อซ่อนส่วนนี้
    card.querySelector('.post-more-menu').hidden = true;
    // กำหนดคุณสมบัติ “aria-expanded” ของ card.querySelector('.post-more-button') เป็น “false”
    card.querySelector('.post-more-button').setAttribute('aria-expanded', 'false');
    // ถ้า button.classList.contains('post-edit-button') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (button.classList.contains('post-edit-button')) {
      // เรียก window.UniGoPostEditor() โดยส่ง post
      window.UniGoPostEditor(post);
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า window.confirm(uiText('ต้องการลบโพสต์นี้หรือไม่?')) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!window.confirm(uiText('ต้องการลบโพสต์นี้หรือไม่?'))) return;
    // เก็บ true ไว้ใน deleting
    deleting = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoPostStorage.remove() โดยส่ง post.id และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoPostStorage.remove(post.id);
      // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
      window.UniGoSaved.remove('post', post.id).catch(() => {});
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
      document.dispatchEvent(new Event('post:close-detail'));
      // นำ card ออกจากองค์ประกอบแม่หรือรายการเดิม
      card.remove();
      // คัดรายการใน window.UniGoPublicPosts ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน window.UniGoPublicPosts
      window.UniGoPublicPosts = window.UniGoPublicPosts.filter((item) => item.id !== post.id);
      // กำหนดว่าจะแสดงหรือซ่อน document.querySelector('#posts-empty, #profile-posts-empty') ตาม window.UniGoPublicPosts.length > 0
      document.querySelector('#posts-empty, #profile-posts-empty').hidden = window.UniGoPublicPosts.length > 0;
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
      document.dispatchEvent(new Event('social:post-created'));
    } catch { window.alert(uiText('ลบโพสต์ไม่ได้ กรุณาลองอีกครั้ง')); }
    finally { deleting = false; }
  });
}());
