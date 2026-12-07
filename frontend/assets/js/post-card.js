var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
// การ์ดโพสต์กลาง ใช้ร่วมกันในฟีด ผลค้นหา และโปรไฟล์
window.UniGoPublicPosts = window.UniGoPublicPosts || [];

// สร้างการ์ดโพสต์ด้วย textContent เพื่อแสดงข้อความโดยไม่ตีความเป็น HTML
function createPost(post) {
  const article = document.createElement('article');
  article.className = 'post card';
  article.dataset.id = post.id;
  article.id = `post-${post.id}`;
  article.innerHTML = '<div class="post-header"><span class="avatar avatar-user"></span><span class="post-author"></span><span class="post-time"></span><div class="post-more"><button class="post-more-button" type="button" aria-label="ตัวเลือกโพสต์" aria-expanded="false">•••</button><div class="post-more-menu" hidden><button class="post-report-button" type="button">รายงานปัญหา</button></div></div></div><p class="post-content"></p><div class="tags"></div><div class="post-actions"><button class="like-button" type="button" aria-label="ถูกใจโพสต์" aria-pressed="false"><img src="assets/icons/heart.svg" alt=""><span class="like-count"></span></button><button class="comment-toggle" type="button" aria-label="ดูความคิดเห็น"><img src="assets/icons/comment.svg" alt=""><span class="comment-count"></span></button><button class="share-button" type="button" aria-label="แชร์โพสต์"><img src="assets/icons/share.svg" alt=""><span class="share-count"></span></button></div><div class="comments" hidden><div class="comment-list"></div><form class="comment-form"><input aria-label="เขียนความคิดเห็น" placeholder="เขียนความคิดเห็น..." required><button class="primary-button" type="submit">ส่ง</button></form></div>';
  const author = article.querySelector('.post-author');
  const currentUser = window.UniGoPortfolio.currentUser;
  const isOwnPost = window.UniGoPortfolio.isOwnPost(post);
  author.textContent = isOwnPost ? currentUser.displayName : post.name;
  window.UniGoPublicProfiles.renderAvatar(article.querySelector('.avatar'), {
    ...(isOwnPost ? currentUser : post),
    userId: isOwnPost ? currentUser.id : post.authorId,
    displayName: isOwnPost ? currentUser.displayName : post.name,
  });
  // Post APIs intentionally expose public profile fields only, not authorization roles.
  article.querySelector('.post-time').textContent = post.time;
  if (window.UniGoPortfolio.isOwnPost(post)) {
    const menu = article.querySelector('.post-more-menu');
    menu.replaceChildren();
    [['post-edit-button', 'แก้ไขโพสต์'], ['post-delete-button', 'ลบโพสต์']].forEach(([className, text]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = text;
      menu.append(button);
    });
  }
  const content = article.querySelector('.post-content');
  content.id = `post-text-${post.id}`;
  const lines = (post.text || '').split('\n');
  content.textContent = lines[0];
  if (lines.length > 1) {
    const description = document.createElement('span');
    description.className = 'post-description';
    description.textContent = lines.slice(1).join('\n');
    content.append(document.createElement('br'), description);
  }
  article.querySelector('.like-count').textContent = post.likes;
  article.querySelector('.comment-count').textContent = post.comments;
  article.querySelector('.share-count').hidden = true;
  article.dataset.likes = post.likes;
  article.dataset.comments = post.comments;
  article.dataset.shareText = post.text;
  if (typeof post.isLikedByMe === 'boolean') {
    const likeButton = article.querySelector('.like-button');
    likeButton.setAttribute('aria-pressed', String(post.isLikedByMe));
    likeButton.querySelector('img').src = post.isLikedByMe ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
  }
  const images = post.images || (post.image ? [post.image] : []);
  if (images.length) {
    article.classList.add('post-with-images');
    const grid = document.createElement('div');
    grid.className = `post-image-grid image-count-${Math.min(images.length, 4)}`;
    images.slice(0, 4).forEach((url, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'post-image';
      button.setAttribute('aria-label', uiFormat`ดูรูปภาพที่ ${index + 1} จาก ${images.length} รูป`);
      const image = document.createElement('img');
      image.src = url;
      image.alt = '';
      button.append(image);
      if (index === 3 && images.length > 4) {
        const extra = document.createElement('span');
        extra.className = 'post-image-extra';
        extra.textContent = `+${images.length - 4}`;
        button.append(extra);
      }
      button.addEventListener('click', () => {
        button.dispatchEvent(new CustomEvent('post:open-image', { bubbles: true, detail: { images, index } }));
      });
      grid.append(button);
    });
    content.after(grid);
  }
  (post.tags || []).forEach((tag) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'tag'; button.textContent = `#${tag}`;
    article.querySelector('.tags').append(button);
  });
  article.querySelector('.post-actions').append(window.createSavedButton({
    type: 'post', id: post.id, title: post.text.slice(0, 80),
    detail: post.text, image: images[0] || null, demo: Boolean(post.demo), iconOnly: true
  }));
  const existing = window.UniGoPublicPosts.findIndex((item) => item.id === post.id);
  if (existing >= 0) window.UniGoPublicPosts[existing] = post;
  else window.UniGoPublicPosts.push(post);
  window.UniGoPostText.attach(content);
  return article;
}
