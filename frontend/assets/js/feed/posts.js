const postsContainer = document.querySelector('#posts');
const overlay = document.querySelector('#composer-overlay');
const postText = document.querySelector('#post-text');
const imageInput = document.querySelector('#image-input');
let selectedImages = [];
let readingImages = false;
let editingPost = null;
window.UniGoPublicPosts = [];

// โหลดเฉพาะโพสต์ที่ผู้ใช้กดเผยแพร่ ไม่มีการเติมโพสต์ตัวอย่าง
document.querySelector('#posts-empty').hidden = postsContainer.childElementCount > 0;
window.UniGoFeedReady = window.UniGoPostStorage.getAll().then((items) => {
  items.filter((item) => item.visibility !== 'private' && item.status !== 'draft' && !item.isDraft).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach((post) => postsContainer.prepend(createPost(post)));
  document.dispatchEvent(new Event('social:post-created'));
}).catch(() => {
  const empty = document.querySelector('#posts-empty');
  empty.textContent = 'โหลดโพสต์ไม่ได้ กรุณาลองใหม่';
  empty.hidden = false;
});

// ล็อกหน้าด้านหลังทั้งตอนสร้างและแก้ไขโพสต์
function openComposer() {
  overlay.hidden = false;
  document.documentElement.classList.add('post-composer-open');
  postText.focus();
}

// ปิดได้จากกากบาทหรือหลังบันทึกสำเร็จ และคืนโฟกัสไปยังปุ่มเขียนโพสต์
function closeComposer() {
  if (document.querySelector('#submit-post').disabled) return;
  overlay.hidden = true;
  document.documentElement.classList.remove('post-composer-open');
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
  openComposer();
};
document.querySelector('#open-composer').addEventListener('click', openComposer);
document.querySelector('#close-composer').addEventListener('click', closeComposer);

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
