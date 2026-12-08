var uiText = window.UniGoPreferences?.t || (text => text);
// แชร์ข้อความโพสต์ด้วยระบบแชร์ของเครื่อง หรือคัดลอกข้อความเมื่อใช้ระบบแชร์ไม่ได้
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#posts, .profile-column” จาก document แล้วเก็บไว้ใน posts
  const posts = document.querySelector('#posts, .profile-column');

  // เมื่อกดที่ posts ให้ทำคำสั่งในฟังก์ชันด้านใน
  posts.addEventListener('click', async (event) => {
    // เรียก event.target.closest() โดยส่ง “.share-button” แล้วเก็บผลไว้ใน button
    const button = event.target.closest('.share-button');
    // ถ้า button เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!button) return;
    // เรียก button.closest() โดยส่ง “.post” แล้วเก็บผลไว้ใน post
    const post = button.closest('.post');
    // เก็บ ค่า post.dataset.shareText ไว้ใน text
    const text = post.dataset.shareText;
    // เก็บ ค่า location.href.split('#')[0] ไว้ใน url
    const url = location.href.split('#')[0];

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // ถ้า navigator.share เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (navigator.share) await navigator.share({ text, url });
      else {
        // เรียก navigator.clipboard.writeText() โดยส่ง `${text}\n${url}` และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await navigator.clipboard.writeText(`${text}\n${url}`);
        // เรียก uiText() โดยส่ง “คัดลอกข้อความโพสต์แล้ว” แล้วเก็บผลไว้ใน button.title
        button.title = uiText('คัดลอกข้อความโพสต์แล้ว');
      }
      // กำหนดลิงก์ของ button.querySelector('img') เป็น “assets/icons/share-active.svg”
      button.querySelector('img').src = 'assets/icons/share-active.svg';
      // เรียก uiText() โดยส่ง “แชร์หรือคัดลอกโพสต์แล้ว (ไม่มีตัวนับยอดแชร์ใน API)” แล้วเก็บผลไว้ใน button.title
      button.title = uiText('แชร์หรือคัดลอกโพสต์แล้ว (ไม่มีตัวนับยอดแชร์ใน API)');
    } catch (error) {
      // ถ้า error.name ไม่เท่ากับ “AbortError” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error.name !== 'AbortError') button.title = uiText('แชร์ไม่สำเร็จ ลองอีกครั้ง');
    }
  });
}());
