const postsContainer = document.querySelector('#posts');
const overlay = document.querySelector('#composer-overlay');
const postText = document.querySelector('#post-text');
const imageInput = document.querySelector('#image-input');
let selectedImages = [];
let readingImages = false;
let editingPost = null;
window.UniGoPublicPosts = [];

// สร้างการ์ดโพสต์ด้วย textContent เพื่อแสดงข้อความโดยไม่ตีความเป็น HTML
function createPost(post) {
  const article = document.createElement('article');
  article.className = 'post card';
  article.dataset.id = post.id;
  article.id = `post-${post.id}`;
  article.innerHTML = '<div class="post-header"><span class="avatar avatar-user"></span><span class="post-author"></span><span class="post-time"></span><div class="post-more"><button class="post-more-button" type="button" aria-label="ตัวเลือกโพสต์" aria-expanded="false">•••</button><div class="post-more-menu" hidden><button class="post-report-button" type="button">รายงานปัญหา</button></div></div></div><p class="post-content"></p><div class="tags"></div><div class="post-actions"><button class="like-button" type="button" aria-label="ถูกใจโพสต์" aria-pressed="false"><img src="assets/icons/heart.svg" alt=""><span class="like-count"></span></button><button class="comment-toggle" type="button" aria-label="ดูความคิดเห็น"><img src="assets/icons/comment.svg" alt=""><span class="comment-count"></span></button><button class="share-button" type="button" aria-label="แชร์โพสต์"><img src="assets/icons/share.svg" alt=""><span class="share-count"></span></button></div><div class="comments" hidden><div class="comment-list"></div><form class="comment-form"><input aria-label="เขียนความคิดเห็น" placeholder="เขียนความคิดเห็น..." required><button class="primary-button" type="submit">ส่ง</button></form></div>';
  const author = article.querySelector('.post-author');
  const currentUser = window.UniGoPortfolio.currentUser;
  const isOwnPost = post.name === 'คุณ';
  author.textContent = isOwnPost ? currentUser.displayName : post.name;
  // ชื่อและโรลอยู่ด้วยกัน โดยสีอ้างอิงจากโรลของเจ้าของโพสต์
  const authorRole = post.role || (isOwnPost ? currentUser.role : '');
  if (authorRole) {
    const role = document.createElement('span');
    role.className = 'post-role';
    role.dataset.role = authorRole;
    role.textContent = authorRole;
    author.append(' · ', role);
  }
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
  if (post.demo) {
    article.querySelector('.avatar').classList.remove('avatar-user');
    const badge = document.createElement('span');
    badge.className = 'demo-badge';
    badge.textContent = 'ตัวอย่าง';
    article.querySelector('.post-more').before(badge);
  }
  const content = article.querySelector('.post-content');
  const lines = post.text.split('\n');
  content.textContent = lines[0];
  if (lines.length > 1) {
    const description = document.createElement('span');
    description.className = 'post-description';
    description.textContent = lines.slice(1).join('\n');
    content.append(document.createElement('br'), description);
  }
  article.querySelector('.like-count').textContent = post.likes;
  article.querySelector('.comment-count').textContent = post.comments;
  article.querySelector('.share-count').textContent = post.shares || 0;
  article.dataset.likes = post.likes;
  article.dataset.comments = post.comments;
  article.dataset.shares = post.shares || 0;
  article.dataset.shareText = post.text;
  const images = post.images || (post.image ? [post.image] : []);
  if (images.length) {
    article.classList.add('post-with-images');
    const grid = document.createElement('div');
    grid.className = `post-image-grid image-count-${Math.min(images.length, 4)}`;
    images.slice(0, 4).forEach((url, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'post-image';
      button.setAttribute('aria-label', `ดูรูปภาพที่ ${index + 1} จาก ${images.length} รูป`);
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
  post.tags.forEach((tag) => {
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
  return article;
}

// แสดงโพสต์เดโมที่แยกจากโพสต์ที่ผู้ใช้กดเผยแพร่
window.UniGoDemo.posts.forEach((post) => postsContainer.append(createPost(post)));
document.querySelector('#posts-empty').hidden = postsContainer.childElementCount > 0;
window.UniGoFeedReady = window.UniGoPostStorage.getAll().then((items) => {
  items.filter((item) => item.visibility !== 'private' && item.status !== 'draft' && !item.isDraft).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach((post) => postsContainer.prepend(createPost(post)));
  document.dispatchEvent(new Event('social:post-created'));
}).catch(() => {});

// เปิดหน้าต่างสร้างโพสต์และคืนโฟกัสเมื่อปิด
function closeComposer() {
  if (document.querySelector('#submit-post').disabled) return;
  overlay.hidden = true;
  if (editingPost) {
    editingPost = null;
    postText.value = '';
    selectedImages = [];
    renderAttachments();
  }
  document.querySelector('#submit-post').textContent = 'โพสต์';
  overlay.querySelector('[role="dialog"]').setAttribute('aria-label', 'สร้างโพสต์');
  document.querySelector('#open-composer').focus();
}
// เติมข้อความและรูปเดิมลงในฟอร์ม โดยยังไม่เปลี่ยนโพสต์จนกดบันทึก
window.UniGoPostEditor = function (post) {
  if (!window.UniGoPortfolio.isOwnPost(post) || readingImages || document.querySelector('#submit-post').disabled) return;
  document.dispatchEvent(new Event('post:close-detail'));
  editingPost = post;
  postText.value = post.text;
  selectedImages = [...(post.images || (post.image ? [post.image] : []))];
  renderAttachments();
  document.querySelector('#post-error').hidden = true;
  document.querySelector('#submit-post').textContent = 'บันทึกการแก้ไข';
  overlay.querySelector('[role="dialog"]').setAttribute('aria-label', 'แก้ไขโพสต์');
  overlay.hidden = false;
  postText.focus();
};
document.querySelector('#open-composer').addEventListener('click', () => { overlay.hidden = false; postText.focus(); });
document.querySelector('#close-composer').addEventListener('click', closeComposer);
overlay.addEventListener('click', (event) => { if (event.target === overlay) closeComposer(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !overlay.hidden) closeComposer(); });

// แสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
function renderAttachments() {
  const preview = document.querySelector('#attachment-preview');
  preview.replaceChildren();
  selectedImages.forEach((url, index) => {
    const item = document.createElement('div');
    item.className = 'attachment-item';
    const image = document.createElement('img');
    image.src = url;
    image.alt = `รูปที่แนบ ${index + 1}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `ลบรูปที่ ${index + 1}`);
    remove.addEventListener('click', () => { selectedImages.splice(index, 1); renderAttachments(); });
    item.append(image, remove);
    preview.append(item);
  });
  preview.hidden = selectedImages.length === 0;
}
function selectAttachment(url) {
  selectedImages.push(url);
  renderAttachments();
}
imageInput.addEventListener('change', async () => {
  const files = [...imageInput.files];
  if (!files.length || readingImages) return;
  readingImages = true;
  document.querySelector('#submit-post').disabled = true;
  try {
    const images = await Promise.all(files.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    })));
    selectedImages.push(...images);
    renderAttachments();
  } catch {
    const error = document.querySelector('#post-error');
    error.textContent = 'อ่านรูปภาพไม่ได้ กรุณาลองเลือกใหม่';
    error.hidden = false;
  } finally {
    readingImages = false;
    imageInput.value = '';
    document.querySelector('#submit-post').disabled = false;
  }
});

// เพิ่มโพสต์ใหม่ไว้บนสุดและดึง hashtag จากข้อความเป็นป้ายใต้โพสต์
document.querySelector('#submit-post').addEventListener('click', async () => {
  const submit = document.querySelector('#submit-post');
  if (submit.disabled || readingImages) return;
  const text = postText.value.trim();
  if (!text && !selectedImages.length) { document.querySelector('#post-error').textContent = 'กรุณาเขียนข้อความหรือเพิ่มรูปภาพก่อนโพสต์'; document.querySelector('#post-error').hidden = false; return; }
  const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((tag) => tag.slice(1)))];
  const user = window.UniGoPortfolio.currentUser;
  const original = editingPost;
  if (original && !window.UniGoPortfolio.isOwnPost(original)) return;
  const oldCard = original ? document.getElementById(`post-${original.id}`) : null;
  const post = original
    ? { ...original, authorId: original.authorId || user.id, text, tags, images: [...selectedImages], updatedAt: new Date().toISOString(), likes: Number(oldCard?.dataset.likes ?? original.likes), comments: Number(oldCard?.dataset.comments ?? original.comments), shares: Number(oldCard?.dataset.shares ?? original.shares ?? 0) }
    : { id: crypto.randomUUID(), authorId: user.id, name: user.displayName, role: user.role, time: 'เมื่อสักครู่', text, tags, likes: 0, comments: 0, images: [...selectedImages], createdAt: new Date().toISOString() };
  delete post.image;
  submit.disabled = true;
  try { await window.UniGoPostStorage.save(post); }
  catch {
    document.querySelector('#post-error').textContent = 'บันทึกโพสต์ไม่ได้ กรุณาตรวจพื้นที่ว่างแล้วลองใหม่';
    document.querySelector('#post-error').hidden = false;
    submit.disabled = false;
    return;
  }
  submit.disabled = false;
  const card = createPost(post);
  if (oldCard) {
    // เก็บความคิดเห็นที่แสดงอยู่ไว้เมื่อเปลี่ยนข้อความหรือรูปของโพสต์
    card.querySelector('.comments').replaceWith(oldCard.querySelector('.comments'));
    const oldLike = oldCard.querySelector('.like-button');
    card.querySelector('.like-button').replaceWith(oldLike);
    oldCard.replaceWith(card);
  } else postsContainer.prepend(card);
  document.querySelector('#posts-empty').hidden = true;
  document.dispatchEvent(new Event('social:post-created'));
  postText.value = ''; selectedImages = []; imageInput.value = '';
  renderAttachments();
  document.querySelector('#gif-panel').hidden = true;
  document.querySelector('#post-error').hidden = true;
  document.querySelectorAll('.post').forEach((post) => { post.hidden = false; });
  document.querySelector('#no-results').hidden = true;
  closeComposer();
});
