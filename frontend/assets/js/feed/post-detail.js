var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// ย้ายโพสต์ที่เลือกมาแสดงในหน้าต่างรายละเอียด และนำกลับที่เดิมเมื่อปิด
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#posts, .profile-column” จาก document แล้วเก็บไว้ใน posts
  const posts = document.querySelector('#posts, .profile-column');
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน overlay
  const overlay = document.createElement('div');
  // กำหนดคลาสให้ overlay เพื่อใช้จัดหน้าตาด้วย CSS
  overlay.className = 'post-detail-overlay';
  // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
  overlay.hidden = true;
  // กำหนดคุณสมบัติ “role” ของ overlay เป็น “dialog”
  overlay.setAttribute('role', 'dialog');
  // กำหนดคุณสมบัติ “aria-modal” ของ overlay เป็น “true”
  overlay.setAttribute('aria-modal', 'true');
  // กำหนดคุณสมบัติ “aria-label” ของ overlay เป็น uiText('รายละเอียดโพสต์')
  overlay.setAttribute('aria-label', uiText('รายละเอียดโพสต์'));
  // เพิ่ม overlay ลงใน posts
  posts.append(overlay);
  // เก็บ null ไว้ใน currentPost
  let currentPost = null;
  // เก็บ null ไว้ใน placeholder
  let placeholder = null;
  // เก็บ null ไว้ใน closeButton
  let closeButton = null;
  // เก็บ null ไว้ใน imageViewer
  let imageViewer = null;
  // เก็บ null ไว้ใน imageGrid
  let imageGrid = null;
  // เก็บ null ไว้ใน returnFocus
  let returnFocus = null;
  // เก็บ true ไว้ใน commentsWereHidden
  let commentsWereHidden = true;
  // เก็บ null ไว้ใน onClose
  let onClose = null;
  // เก็บ false ไว้ใน opening
  let opening = false;

  // ปิดหน้าต่างและคืนรายการไปยังตำแหน่งเดิม
  function closeDetail() {
    // นำการ์ดกลับตำแหน่งเดิมก่อนคืนโฟกัส เพื่อให้ผู้ใช้กลับมาดูโพสต์ต่อได้

    if (!currentPost) return;
    // นำ closeButton ออกจากองค์ประกอบแม่หรือรายการเดิม
    closeButton.remove();
    imageViewer?.remove();
    // ถ้า imageGrid เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (imageGrid) imageGrid.hidden = false;
    // กำหนดว่าจะแสดงหรือซ่อน currentPost.querySelector('.comments') ตาม ค่าใน commentsWereHidden
    currentPost.querySelector('.comments').hidden = commentsWereHidden;
    // นำออกคลาส “post-detail-card” ของ currentPost เพื่ออัปเดตหน้าตาหรือสถานะ
    currentPost.classList.remove('post-detail-card');
    // นำออกคลาส “post-text-detail-card” ของ currentPost เพื่ออัปเดตหน้าตาหรือสถานะ
    currentPost.classList.remove('post-text-detail-card');
    window.UniGoShowCommentPreview?.(currentPost);
    // ถ้า placeholder.parentNode เป็นจริงหรือมีค่า หรือ placeholder.parent เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (placeholder.parentNode || placeholder.parent) placeholder.replaceWith(currentPost);
    else currentPost.remove();
    // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
    overlay.hidden = true;
    // นำออกคลาส “post-detail-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
    document.documentElement.classList.remove('post-detail-open');
    window.UniGoPostText?.refresh(currentPost);
    // เก็บ null ไว้ใน currentPost
    currentPost = null;
    // เก็บค่าจาก onClose ไว้ใน cleanUp
    const cleanUp = onClose;
    // เก็บ null ไว้ใน onClose
    onClose = null;
    // ถ้า cleanUp เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (cleanUp) cleanUp();
    // ถ้า returnFocus?.isConnected เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }
  // เมื่อเกิดเหตุการณ์ post:close-detailที่ document ให้เรียก closeDetail() ต่อ
  document.addEventListener('post:close-detail', closeDetail);

  // เมื่อกดที่ posts ให้ทำคำสั่งในฟังก์ชันด้านใน
  posts.addEventListener('click', (event) => {
    // ถ้า event.target.closest('.post-detail-close') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.target.closest('.post-detail-close')) {
      // เรียก closeDetail() เพื่อปิดหน้าต่างและคืนรายการไปยังตำแหน่งเดิม
      closeDetail();
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
  });

  // มีรูปใช้ตัวดูภาพพร้อมโพสต์ ไม่มีรูปแสดงการ์ดโพสต์เต็มในหน้าต่าง
  async function openDetail(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // โหลดข้อมูลล่าสุดก่อนย้ายการ์ดเข้าหน้าต่าง และเก็บพื้นที่เดิมไว้ไม่ให้ฟีตด้านหลังขยับ

    if (currentPost || opening) return;
    // เรียก event.target.closest() โดยส่ง “.post” แล้วเก็บผลไว้ใน post
    let post = event.target.closest('.post');
    // ถ้า post เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!post) return;
    // เก็บ ค่า post.getBoundingClientRect().height ไว้ใน postHeight
    const postHeight = post.getBoundingClientRect().height;
    // เก็บ ค่า post.dataset.id ไว้ใน requestedId
    const requestedId = post.dataset.id;
    // เก็บ true ไว้ใน opening
    opening = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก window.UniGoSocialApi.getPost() โดยส่ง requestedId และรอให้เสร็จ แล้วเก็บผลไว้ใน confirmed
      const confirmed = await window.UniGoSocialApi.getPost(requestedId);
      // เรียก createPost() โดยส่ง confirmed แล้วเก็บผลไว้ใน freshCard
      const freshCard = createPost(confirmed);
      // แทน post ด้วย freshCard ในตำแหน่งเดิม
      post.replaceWith(freshCard);
      // เก็บค่าจาก freshCard ไว้ใน post
      post = freshCard;
    } catch (error) {
      // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน status
      const status = document.createElement('p');
      // กำหนดคลาสให้ status เพื่อใช้จัดหน้าตาด้วย CSS
      status.className = 'feed-action-status';
      // กำหนดคุณสมบัติ “role” ของ status เป็น “status”
      status.setAttribute('role', 'status');
      // ใส่ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “โหลดรายละเอียดโพสต์ไม่ได้” เป็นข้อความที่แสดงใน status
      status.textContent = error.message || uiText('โหลดรายละเอียดโพสต์ไม่ได้');
      // เพิ่ม status ลงใน post
      post.append(status);
      // เก็บ false ไว้ใน opening
      opening = false;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ ค่า event.detail.opener ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า event.target ไว้ใน returnFocus
    returnFocus = event.detail.opener || event.target;
    // เก็บ ค่า event.detail.images ถ้าเป็นค่าว่างหรือ false จึงใช้ รายการว่างสำหรับเก็บข้อมูล ไว้ใน images
    const images = event.detail.images || [];
    // เก็บ ค่า event.detail.index ถ้าเป็นค่าว่างหรือ false จึงใช้ 0 ไว้ใน index
    let index = event.detail.index || 0;
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof event.detail.onClose เท่ากับ “function” ไว้ใน onClose
    onClose = typeof event.detail.onClose === 'function' ? event.detail.onClose : null;
    // เก็บค่าจาก post ไว้ใน currentPost
    currentPost = post;
    // เก็บ สถานะซ่อนของ post.querySelector('.comments') ไว้ใน commentsWereHidden
    commentsWereHidden = post.querySelector('.comments').hidden;
    // ตั้ง post.querySelector('.comments').hidden เป็น false เพื่อแสดงส่วนนี้
    post.querySelector('.comments').hidden = false;
    // คงพื้นที่เดิมของโพสต์ เพื่อไม่ให้โพสต์ด้านล่างเลื่อนขึ้นเมื่อย้ายเข้าป๊อปอัป
    placeholder = document.createElement('div');
    // กำหนดคลาสให้ placeholder เพื่อใช้จัดหน้าตาด้วย CSS
    placeholder.className = 'post-detail-placeholder';
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน placeholder.style.height
    placeholder.style.height = `${postHeight}px`;
    // กำหนดคุณสมบัติ “aria-hidden” ของ placeholder เป็น “true”
    placeholder.setAttribute('aria-hidden', 'true');
    // เรียก post.before() โดยส่ง placeholder
    post.before(placeholder);
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน closeButton
    closeButton = document.createElement('button');
    // เปลี่ยนชนิดของ closeButton เป็น “button”
    closeButton.type = 'button';
    // กำหนดคลาสให้ closeButton เพื่อใช้จัดหน้าตาด้วย CSS
    closeButton.className = 'post-detail-close';
    // กำหนดคุณสมบัติ “aria-label” ของ closeButton เป็น uiText('ปิดรายละเอียดโพสต์')
    closeButton.setAttribute('aria-label', uiText('ปิดรายละเอียดโพสต์'));
    // ใส่ “×” เป็นข้อความที่แสดงใน closeButton
    closeButton.textContent = '×';
    // แทรกไว้ด้านหน้า closeButton ลงใน post
    post.prepend(closeButton);
    // หาส่วนของหน้าเว็บที่ตรงกับ “.post-image-grid” จาก post แล้วเก็บไว้ใน imageGrid
    imageGrid = post.querySelector('.post-image-grid');
    // เก็บ null ไว้ใน imageViewer
    imageViewer = null;
    // ถ้า images.length เป็นจริงหรือมีค่า และ imageGrid เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (images.length && imageGrid) {
      // ตั้ง imageGrid.hidden เป็น true เพื่อซ่อนส่วนนี้
      imageGrid.hidden = true;
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน imageViewer
      imageViewer = document.createElement('div');
      // กำหนดคลาสให้ imageViewer เพื่อใช้จัดหน้าตาด้วย CSS
      imageViewer.className = 'post-detail-image';
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // เรียก uiText() โดยส่ง “รูปภาพในโพสต์” แล้วเก็บผลไว้ใน image.alt
      image.alt = uiText('รูปภาพในโพสต์');
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน previous
      const previous = document.createElement('button');
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน next
      const next = document.createElement('button');
      // เปลี่ยนชนิดของ previous เป็น next.type = 'button'
      previous.type = next.type = 'button';
      // กำหนดคลาสให้ previous เพื่อใช้จัดหน้าตาด้วย CSS
      previous.className = 'post-detail-previous';
      // กำหนดคลาสให้ next เพื่อใช้จัดหน้าตาด้วย CSS
      next.className = 'post-detail-next';
      // กำหนดคุณสมบัติ “aria-label” ของ previous เป็น uiText('รูปก่อนหน้า')
      previous.setAttribute('aria-label', uiText('รูปก่อนหน้า'));
      // กำหนดคุณสมบัติ “aria-label” ของ next เป็น uiText('รูปถัดไป')
      next.setAttribute('aria-label', uiText('รูปถัดไป'));
      // ใส่ “‹” เป็นข้อความที่แสดงใน previous
      previous.textContent = '‹';
      // ใส่ “›” เป็นข้อความที่แสดงใน next
      next.textContent = '›';
      // เปลี่ยนภาพและสถานะลูกศรตามรูปที่กำลังดู
      function showImage() {
        // กำหนดลิงก์ของ image เป็น ค่า images[index]
        image.src = images[index];
        // เก็บ uiFormat`รูปภาพที่ ${index + 1} จาก ${images.length}` ไว้ใน image.alt
        image.alt = uiFormat`รูปภาพที่ ${index + 1} จาก ${images.length}`;
        // กำหนดว่าจะแสดงหรือซ่อน previous ตาม index === 0
        previous.hidden = index === 0;
        // กำหนดว่าจะแสดงหรือซ่อน next ตาม index === images.length - 1
        next.hidden = index === images.length - 1;
      }
      // เมื่อกดที่ previous ให้ทำคำสั่งในฟังก์ชันด้านใน
      previous.addEventListener('click', () => { index--; showImage(); });
      // เมื่อกดที่ next ให้ทำคำสั่งในฟังก์ชันด้านใน
      next.addEventListener('click', () => { index++; showImage(); });
      // เรียก showImage() เพื่อเปลี่ยนภาพและสถานะลูกศรตามรูปที่กำลังดู
      showImage();
      // เพิ่ม image, previous, next ลงใน imageViewer
      imageViewer.append(image, previous, next);
      // เพิ่ม imageViewer ลงใน post
      post.append(imageViewer);
      // เพิ่มคลาส “post-detail-card” ของ post เพื่ออัปเดตหน้าตาหรือสถานะ
      post.classList.add('post-detail-card');
    } else {
      // เพิ่มคลาส “post-text-detail-card” ของ post เพื่ออัปเดตหน้าตาหรือสถานะ
      post.classList.add('post-text-detail-card');
    }
    // เพิ่ม post ลงใน overlay
    overlay.append(post);
    // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.hidden = false;
    // เก็บ false ไว้ใน opening
    opening = false;
    // เพิ่มคลาส “post-detail-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
    document.documentElement.classList.add('post-detail-open');
    // ถ้า window.UniGoShowAllComments เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (window.UniGoShowAllComments) window.UniGoShowAllComments(post);
    window.UniGoPostText?.refresh(post);
    // ย้ายจุดกรอกหรือจุดกดไปที่ closeButton เพื่อให้ใช้งานต่อได้ทันที
    closeButton.focus({ preventScroll: true });
  }
  // เมื่อเกิดเหตุการณ์ post:open-imageที่ posts ให้เรียก openDetail() ต่อ
  posts.addEventListener('post:open-image', openDetail);
  // เมื่อเกิดเหตุการณ์ post:openที่ posts ให้เรียก openDetail() ต่อ
  posts.addEventListener('post:open', openDetail);
  // เมื่อกดแป้นพิมพ์ที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” และ currentPost เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape' && currentPost) event.preventDefault();
  });
}());
