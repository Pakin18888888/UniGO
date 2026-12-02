const postsContainer = document.querySelector('#posts');
const overlay = document.querySelector('#composer-overlay');
const postText = document.querySelector('#post-text');
const imageInput = document.querySelector('#image-input');
let selectedImage = '';

// สร้างการ์ดโพสต์ด้วย textContent เพื่อแสดงข้อความโดยไม่ตีความเป็น HTML
function createPost(post) {
  const article = document.createElement('article');
  article.className = 'post card';
  article.innerHTML = '<div class="post-header"><span class="avatar avatar-user"></span><span class="post-author"></span><span class="post-time"></span></div><p class="post-content"></p><div class="tags"></div><div class="post-actions"><button class="like-button" type="button" aria-pressed="false"></button><button class="comment-toggle" type="button"></button></div><div class="comments" hidden><div class="comment-list"></div><form class="comment-form"><input aria-label="เขียนความคิดเห็น" placeholder="เขียนความคิดเห็น..." required><button class="primary-button" type="submit">ส่ง</button></form></div>';
  article.querySelector('.post-author').textContent = post.name;
  article.querySelector('.post-time').textContent = post.time;
  const content = article.querySelector('.post-content');
  const lines = post.text.split('\n');
  content.textContent = lines[0];
  if (lines.length > 1) {
    const description = document.createElement('span');
    description.className = 'post-description';
    description.textContent = lines.slice(1).join('\n');
    content.append(document.createElement('br'), description);
  }
  article.querySelector('.like-button').textContent = `♡ ${post.likes}`;
  article.querySelector('.comment-toggle').textContent = `◌ ${post.comments}`;
  article.dataset.likes = post.likes;
  article.dataset.comments = post.comments;
  if (post.image) {
    const image = document.createElement('img');
    image.className = 'post-media'; image.src = post.image; image.alt = 'รูปภาพในโพสต์';
    article.querySelector('.post-content').after(image);
  }
  post.tags.forEach((tag) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'tag'; button.textContent = `#${tag}`;
    article.querySelector('.tags').append(button);
  });
  return article;
}

// เปิดหน้าต่างสร้างโพสต์และคืนโฟกัสเมื่อปิด
function closeComposer() { overlay.hidden = true; document.querySelector('#open-composer').focus(); }
document.querySelector('#open-composer').addEventListener('click', () => { overlay.hidden = false; postText.focus(); });
document.querySelector('#close-composer').addEventListener('click', closeComposer);
overlay.addEventListener('click', (event) => { if (event.target === overlay) closeComposer(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !overlay.hidden) closeComposer(); });

// แสดงตัวอย่างรูปภาพหรือ GIF ที่เลือกไว้ก่อนโพสต์
function selectAttachment(url) {
  selectedImage = url;
  document.querySelector('#preview-image').src = url;
  document.querySelector('#attachment-preview').hidden = false;
}
document.querySelector('#remove-attachment').addEventListener('click', () => { selectedImage = ''; imageInput.value = ''; document.querySelector('#attachment-preview').hidden = true; });
imageInput.addEventListener('change', () => {
  const file = imageInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => selectAttachment(reader.result);
  reader.readAsDataURL(file);
});

// เพิ่มโพสต์ใหม่ไว้บนสุดและดึง hashtag จากข้อความเป็นป้ายใต้โพสต์
document.querySelector('#submit-post').addEventListener('click', () => {
  const text = postText.value.trim();
  if (!text && !selectedImage) { document.querySelector('#post-error').hidden = false; return; }
  const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((tag) => tag.slice(1)))];
  postsContainer.prepend(createPost({ name: 'คุณ', time: 'เมื่อสักครู่', text, tags, likes: 0, comments: 0, image: selectedImage }));
  document.querySelector('#posts-empty').hidden = true;
  document.dispatchEvent(new Event('social:post-created'));
  postText.value = ''; selectedImage = ''; imageInput.value = '';
  document.querySelector('#attachment-preview').hidden = true;
  document.querySelector('#gif-panel').hidden = true;
  document.querySelector('#post-error').hidden = true;
  document.querySelector('#feed-search').value = '';
  document.querySelectorAll('.post').forEach((post) => { post.hidden = false; });
  document.querySelector('#no-results').hidden = true;
  closeComposer();
});
