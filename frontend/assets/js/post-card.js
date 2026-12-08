var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
// การ์ดโพสต์กลาง ใช้ร่วมกันในฟีด ผลค้นหา และโปรไฟล์
window.UniGoPublicPosts = window.UniGoPublicPosts || [];

// คำนวณเวลาผ่านไปสำหรับแสดงบนโพสต์
function formatPostAge(createdAt, now = Date.now()) {
  // ค่าที่รับมา: createdAt / now

  // เก็บ now - new Date(createdAt).getTime() ไว้ใน elapsed
  const elapsed = now - new Date(createdAt).getTime();
  // ถ้า Number.isFinite(elapsed) เป็นค่าว่างหรือ false ให้ส่ง '' กลับไปทันที
  if (!Number.isFinite(elapsed)) return '';
  // ถ้า elapsed น้อยกว่า 60000 ให้ส่ง 'เมื่อสักครู่' กลับไปทันที
  if (elapsed < 60000) return 'เมื่อสักครู่';
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน units
  const units = [[31536000000, 'ปี'], [2592000000, 'เดือน'], [86400000, 'วัน'], [3600000, 'ชั่วโมง'], [60000, 'นาที']];
  // หาตัวแรกใน units ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน [duration, label]
  const [duration, label] = units.find(([duration]) => elapsed >= duration);
  // เรียก Math.floor() โดยส่ง elapsed / duration แล้วเก็บผลไว้ใน count
  const count = Math.floor(elapsed / duration);
  // ส่ง ค่าที่เลือกตามเงื่อนไข label เท่ากับ “วัน” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return label === 'วัน' ? `เมื่อ ${count} วันที่แล้ว` : `เมื่อ ${count} ${label}ก่อน`;
}
window.UniGoFormatPostAge = formatPostAge;

// ปรับเวลาโพสต์ให้อ่านง่ายและเก็บเวลาเต็มไว้ตอนชี้เมาส์
function updatePostTime(element) {
  // ค่าที่รับมา: element = องค์ประกอบบนหน้าที่จะใช้

  // เก็บ ค่า element.dataset.createdAt ไว้ใน createdAt
  const createdAt = element.dataset.createdAt;
  // เรียก formatPostAge() เพื่อคำนวณเวลาผ่านไปสำหรับแสดงบนโพสต์ แล้วเก็บผลไว้ใน relative
  const relative = formatPostAge(createdAt);
  // ถ้า relative เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (relative) element.textContent = relative;
}

if (typeof window.setInterval === 'function') {
  window.setInterval(() => document.querySelectorAll('.post-time[data-created-at], .comment-time[data-created-at]').forEach(updatePostTime), 60000);
}

// สร้างการ์ดโพสต์ด้วย textContent เพื่อแสดงข้อความโดยไม่ตีความเป็น HTML
function createPost(post) {
  // ค่าที่รับมา: post = ข้อมูลโพสต์

  // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน article
  const article = document.createElement('article');
  // กำหนดคลาสให้ article เพื่อใช้จัดหน้าตาด้วย CSS
  article.className = 'post card';
  // เก็บ ค่า post.id ไว้ใน article.dataset.id
  article.dataset.id = post.id;
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน article.id
  article.id = `post-${post.id}`;
  // ใส่โครงสร้าง HTML ที่เตรียมไว้ลงใน article
  article.innerHTML = '<div class="post-header"><span class="avatar avatar-user"></span><span class="post-author"></span><span class="post-time"></span><div class="post-more"><button class="post-more-button" type="button" aria-label="ตัวเลือกโพสต์" aria-expanded="false">•••</button><div class="post-more-menu" hidden><button class="post-report-button" type="button">รายงานปัญหา</button></div></div></div><p class="post-content"></p><div class="tags"></div><div class="post-actions"><button class="like-button" type="button" aria-label="ถูกใจโพสต์" aria-pressed="false"><img src="assets/icons/heart.svg" alt=""><span class="like-count"></span></button><button class="comment-toggle" type="button" aria-label="ดูความคิดเห็น"><img src="assets/icons/comment.svg" alt=""><span class="comment-count"></span></button><button class="share-button" type="button" aria-label="แชร์โพสต์"><img src="assets/icons/share.svg" alt=""><span class="share-count"></span></button></div><div class="comments" hidden><div class="comment-list"></div><form class="comment-form"><input aria-label="เขียนความคิดเห็น" placeholder="เขียนความคิดเห็น..." required><button class="primary-button" type="submit">ส่ง</button></form></div>';
  // ถ้า Number(post.comments) > 0 มีค่าให้แสดง article.querySelector('.comments') ถ้าค่าว่างหรือ false ให้ซ่อน
  article.querySelector('.comments').hidden = !(Number(post.comments) > 0);
  // ตั้ง article.querySelector('.comment-form').hidden เป็น true เพื่อซ่อนส่วนนี้
  article.querySelector('.comment-form').hidden = true;
  // กำหนดลิงก์ของ article.querySelector('.comment-toggle img') เป็น ค่าที่เลือกตามเงื่อนไข post.isCommentedByMe เป็นจริงหรือมีค่า
  article.querySelector('.comment-toggle img').src = post.isCommentedByMe ? 'assets/icons/comment-active.svg' : 'assets/icons/comment.svg';
  // เรียก String() โดยส่ง post.isCommentedByMe === true แล้วเก็บผลไว้ใน article.dataset.commentedByMe
  article.dataset.commentedByMe = String(post.isCommentedByMe === true);
  // หาส่วนของหน้าเว็บที่ตรงกับ “.post-author” จาก article แล้วเก็บไว้ใน author
  const author = article.querySelector('.post-author');
  // เก็บ ค่า window.UniGoPortfolio.currentUser ไว้ใน currentUser
  const currentUser = window.UniGoPortfolio.currentUser;
  // เรียก window.UniGoPortfolio.isOwnPost() โดยส่ง post แล้วเก็บผลไว้ใน isOwnPost
  const isOwnPost = window.UniGoPortfolio.isOwnPost(post);
  // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน authorLine
  const authorLine = document.createElement('span');
  // กำหนดคลาสให้ authorLine เพื่อใช้จัดหน้าตาด้วย CSS
  authorLine.className = 'post-author-line';
  // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน displayName
  const displayName = document.createElement('strong');
  // ใส่ ค่าที่เลือกตามเงื่อนไข isOwnPost เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน displayName
  displayName.textContent = isOwnPost ? currentUser.displayName : post.name;
  // เพิ่ม displayName ลงใน authorLine
  authorLine.append(displayName);
  // เก็บ ค่าที่เลือกตามเงื่อนไข isOwnPost เป็นจริงหรือมีค่า ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า post.educationType ไว้ใน educationType
  const educationType = (isOwnPost ? currentUser.educationType : post.educationType) || post.educationType;
  // เก็บ ค่า { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[educationType] ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า post.role ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน roleName
  const roleName = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' }[educationType] || post.role || '';
  // ถ้า roleName เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (roleName) {
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน role
    const role = document.createElement('span');
    // กำหนดคลาสให้ role เพื่อใช้จัดหน้าตาด้วย CSS
    role.className = 'post-role';
    // เก็บค่าจาก roleName ไว้ใน role.dataset.role
    role.dataset.role = roleName;
    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน role
    role.textContent = ` - ${roleName}`;
    // เพิ่ม role ลงใน authorLine
    authorLine.append(role);
  }
  // เพิ่ม authorLine ลงใน author
  author.append(authorLine);
  // เก็บ ค่าที่เลือกตามเงื่อนไข isOwnPost เป็นจริงหรือมีค่า ไว้ใน username
  const username = isOwnPost ? currentUser.username || post.username : post.username;
  // ถ้า username เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (username) {
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน handle
    const handle = document.createElement('span');
    // กำหนดคลาสให้ handle เพื่อใช้จัดหน้าตาด้วย CSS
    handle.className = 'post-username';
    // ใส่ '@' + username เป็นข้อความที่แสดงใน handle
    handle.textContent = '@' + username;
    // เพิ่ม handle ลงใน author
    author.append(handle);
  }
  // เรียก window.UniGoPublicProfiles.renderAvatar() โดยส่ง article.querySelector('.avatar'), { ...(isOwnPost ? currentUser : post), userId: isOwnPost ? currentUser.id : post.authorId, disp
  window.UniGoPublicProfiles.renderAvatar(article.querySelector('.avatar'), {
    ...(isOwnPost ? currentUser : post),
    userId: isOwnPost ? currentUser.id : post.authorId,
    displayName: isOwnPost ? currentUser.displayName : post.name,
  });
  // Post APIs intentionally expose public profile fields only, not authorization roles.
  // หาส่วนของหน้าเว็บที่ตรงกับ “.post-time” จาก article แล้วเก็บไว้ใน time
  const time = article.querySelector('.post-time');
  // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน createdAt
  const createdAt = new Date(post.createdAt || '');
  // ถ้า Number.isNaN(createdAt.getTime()) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!Number.isNaN(createdAt.getTime())) {
    // เรียก createdAt.toISOString() แล้วเก็บผลไว้ใน time.dataset.createdAt
    time.dataset.createdAt = createdAt.toISOString();
    // เรียก createdAt.toLocaleString() โดยส่ง window.UniGoPreferences?.locale || 'th-TH', { dateStyle: 'long', timeStyle: 'medium' } แล้วเก็บผลไว้ใน time.title
    time.title = createdAt.toLocaleString(window.UniGoPreferences?.locale || 'th-TH', { dateStyle: 'long', timeStyle: 'medium' });
    // เรียก updatePostTime() เพื่อปรับเวลาโพสต์ให้อ่านง่ายและเก็บเวลาเต็มไว้ตอนชี้เมาส์
    updatePostTime(time);
  } else {
    // ใส่ ค่า post.time ถ้าเป็นค่าว่างหรือ false จึงใช้ “” เป็นข้อความที่แสดงใน time
    time.textContent = post.time || '';
  }
  // ถ้า window.UniGoPortfolio.isOwnPost(post) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (window.UniGoPortfolio.isOwnPost(post)) {
    // หาส่วนของหน้าเว็บที่ตรงกับ “.post-more-menu” จาก article แล้วเก็บไว้ใน menu
    const menu = article.querySelector('.post-more-menu');
    // ล้างเนื้อหาที่อยู่ภายใน menu
    menu.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ [['post-edit-button', 'แก้ไขโพสต์'], ['post-delete-button', 'ลบโพสต์']]
    [['post-edit-button', 'แก้ไขโพสต์'], ['post-delete-button', 'ลบโพสต์']].forEach(([className, text]) => {
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button';
      // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
      button.className = className;
      // นำค่า text ไปแสดงเป็นข้อความใน button
      button.textContent = text;
      // เพิ่ม button ลงใน menu
      menu.append(button);
    });
  }
  // หาส่วนของหน้าเว็บที่ตรงกับ “.post-content” จาก article แล้วเก็บไว้ใน content
  const content = article.querySelector('.post-content');
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน content.id
  content.id = `post-text-${post.id}`;
  // เก็บ แยกข้อความใน post.text || '' เป็นรายการย่อยด้วย “ ” ไว้ใน lines
  const lines = (post.text || '').split('\n');
  // ใส่ ค่า lines[0] เป็นข้อความที่แสดงใน content
  content.textContent = lines[0];
  // ถ้า lines.length มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
  if (lines.length > 1) {
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน description
    const description = document.createElement('span');
    // กำหนดคลาสให้ description เพื่อใช้จัดหน้าตาด้วย CSS
    description.className = 'post-description';
    // ใส่ รวมข้อความใน lines.slice(1) โดยคั่นด้วย “ ” เป็นข้อความที่แสดงใน description
    description.textContent = lines.slice(1).join('\n');
    // เพิ่ม document.createElement('br'), description ลงใน content
    content.append(document.createElement('br'), description);
  }
  // ใส่ ค่า post.likes เป็นข้อความที่แสดงใน article.querySelector('.like-count')
  article.querySelector('.like-count').textContent = post.likes;
  // ใส่ ค่า post.comments เป็นข้อความที่แสดงใน article.querySelector('.comment-count')
  article.querySelector('.comment-count').textContent = post.comments;
  // ตั้ง article.querySelector('.share-count').hidden เป็น true เพื่อซ่อนส่วนนี้
  article.querySelector('.share-count').hidden = true;
  // เก็บ ค่า post.likes ไว้ใน article.dataset.likes
  article.dataset.likes = post.likes;
  // เก็บ ค่า post.comments ไว้ใน article.dataset.comments
  article.dataset.comments = post.comments;
  // เก็บ ค่า post.text ไว้ใน article.dataset.shareText
  article.dataset.shareText = post.text;
  // ถ้า typeof post.isLikedByMe เท่ากับ “boolean” ให้ทำคำสั่งในเงื่อนไขนี้
  if (typeof post.isLikedByMe === 'boolean') {
    // หาส่วนของหน้าเว็บที่ตรงกับ “.like-button” จาก article แล้วเก็บไว้ใน likeButton
    const likeButton = article.querySelector('.like-button');
    // กำหนดคุณสมบัติ “aria-pressed” ของ likeButton เป็น String(post.isLikedByMe)
    likeButton.setAttribute('aria-pressed', String(post.isLikedByMe));
    // กำหนดลิงก์ของ likeButton.querySelector('img') เป็น ค่าที่เลือกตามเงื่อนไข post.isLikedByMe เป็นจริงหรือมีค่า
    likeButton.querySelector('img').src = post.isLikedByMe ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
  }
  // เก็บ ค่า post.images ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าที่เลือกตามเงื่อนไข post.image เป็นจริงหรือมีค่า ไว้ใน images
  const images = post.images || (post.image ? [post.image] : []);
  // ถ้า images.length เป็นจริงหรือมีค่า และ String(post.text || '').trim() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (images.length && !String(post.text || '').trim()) article.classList.add('post-image-only');
  // ถ้า images.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (images.length) {
    // เพิ่มคลาส “post-with-images” ของ article เพื่ออัปเดตหน้าตาหรือสถานะ
    article.classList.add('post-with-images');
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน grid
    const grid = document.createElement('div');
    // กำหนดคลาสให้ grid เพื่อใช้จัดหน้าตาด้วย CSS
    grid.className = `post-image-grid image-count-${Math.min(images.length, 4)}`;
    // ทำคำสั่งด้านในทีละรายการของ images.slice(0, 4)
    images.slice(0, 4).forEach((url, index) => {
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button';
      // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
      button.className = 'post-image';
      // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiFormat`ดูรูปภาพที่ ${index + 1} จาก ${images.length} รูป`
      button.setAttribute('aria-label', uiFormat`ดูรูปภาพที่ ${index + 1} จาก ${images.length} รูป`);
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น ค่าใน url
      image.src = url;
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // เพิ่ม image ลงใน button
      button.append(image);
      // ถ้า index เท่ากับ 3 และ images.length มากกว่า 4 ให้ทำคำสั่งในเงื่อนไขนี้
      if (index === 3 && images.length > 4) {
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน extra
        const extra = document.createElement('span');
        // กำหนดคลาสให้ extra เพื่อใช้จัดหน้าตาด้วย CSS
        extra.className = 'post-image-extra';
        // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน extra
        extra.textContent = `+${images.length - 4}`;
        // เพิ่ม extra ลงใน button
        button.append(extra);
      }
      // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
      button.addEventListener('click', () => {
        // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก button ทำงานต่อ
        button.dispatchEvent(new CustomEvent('post:open-image', { bubbles: true, detail: { images, index } }));
      });
      // เพิ่ม button ลงใน grid
      grid.append(button);
    });
    // เรียก content.after() โดยส่ง grid
    content.after(grid);
  }
  // ทำคำสั่งด้านในทีละรายการของ post.tags || []
  (post.tags || []).forEach((tag) => {
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button'); button.type = 'button'; button.className = 'tag'; button.textContent = `#${tag}`;
    // เพิ่ม button ลงใน article.querySelector('.tags')
    article.querySelector('.tags').append(button);
  });
  // เพิ่ม window.createSavedButton({ type: 'post', id: post.id, title: post.text.slice(0, 80), detail: po ลงใน article.querySelector('.post-actions')
  article.querySelector('.post-actions').append(window.createSavedButton({
    type: 'post', id: post.id, title: post.text.slice(0, 80),
    detail: post.text, image: images[0] || null, demo: Boolean(post.demo), iconOnly: true
  }));
  // หาตำแหน่งรายการที่ตรงเงื่อนไขใน window.UniGoPublicPosts แล้วเก็บไว้ใน existing
  const existing = window.UniGoPublicPosts.findIndex((item) => item.id === post.id);
  // ถ้า existing ไม่น้อยกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (existing >= 0) window.UniGoPublicPosts[existing] = post;
  else window.UniGoPublicPosts.push(post);
  // เรียก window.UniGoPostText.attach() โดยส่ง content
  window.UniGoPostText.attach(content);
  // ส่งค่าใน article กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return article;
}
