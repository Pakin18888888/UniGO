// วาดโพสต์ตัวอย่างและโพสต์ที่สร้างไว้ในเครื่องสำหรับหน้า Feed
const profileStore = window.UniGoProfileStore;
const publicProfiles = window.UniGoPublicProfiles;
const samplePosts = profileStore.getDemoPosts();
const postsContainer = document.querySelector('#posts');
const overlay = document.querySelector('#composer-overlay');
const postText = document.querySelector('#post-text');
const imageInput = document.querySelector('#image-input');
const postError = document.querySelector('#post-error');
const submitPostButton = document.querySelector('#submit-post');
let selectedAttachment = null;
let isSavingPost = false;
const renderedObjectUrls = [];
let renderedPosts = [];

// แสดงข้อมูลสาธารณะของผู้เขียนจาก stable user ID
function getPostAuthor(post) {
  const profile = publicProfiles.getById(post.authorId) || {
    userId: post.authorId, nickname: post.name || '', username: post.username || '', role: post.role || '',
  };
  return { ...post, profile, name: publicProfiles.getDisplayName(profile), username: profile.username || post.username, role: profile.role || post.role };
}

// อัปเดตชื่อและ Avatar ของผู้เขียนจากข้อมูลปัจจุบันโดยไม่กระทบ Like
function syncPostAuthors() {
  postsContainer.querySelectorAll('.post').forEach((article) => {
    const post = renderedPosts.find((item) => item.id === article.dataset.postId);
    if (!post) return;
    const author = getPostAuthor(post);
    const avatar = article.querySelector('.post-avatar-link .avatar');
    const authorLink = article.querySelector('.post-author');
    if (author.profile.userId) {
      const href = publicProfiles.getProfileUrl(author.profile.userId);
      article.querySelector('.post-avatar-link').href = href;
      authorLink.href = href;
    }
    authorLink.textContent = `${author.name}  @${author.username || ''} ·`;
    article.querySelector('.post-role').textContent = author.role || '';
    if (avatar) publicProfiles.renderAvatar(avatar, author.profile);
  });
}

// อัปเดตปุ่ม bookmark จาก store โดยไม่แตะสถานะถูกใจ
function updatePostBookmarkButton(button, postId) {
  const saved = profileStore.hasSavedItem('post', postId);
  button.setAttribute('aria-pressed', String(saved));
  button.setAttribute('aria-label', `${saved ? 'ยกเลิกบันทึก' : 'บันทึก'}โพสต์`);
}

// ซิงก์ปุ่มโพสต์เมื่อรายการบันทึกเปลี่ยนจากแท็บอื่น
function syncPostBookmarks() {
  postsContainer.querySelectorAll('.saved-post-bookmark-button').forEach((button) => {
    const post = button.closest('.post');
    if (post) updatePostBookmarkButton(button, post.dataset.postId);
  });
}

// สร้างการ์ดโพสต์และเก็บไฟล์แนบเป็น Blob ในหน่วยความจำของหน้านี้
function createPost(post) {
  const author = getPostAuthor(post);
  const article = document.createElement('article');
  article.className = 'post card';
  article.dataset.postId = post.id || '';
  article.dataset.authorId = post.authorId || '';
  article.innerHTML = '<div class="post-header"><a class="post-avatar-link"><span class="avatar"></span></a><a class="post-author"></a><span class="post-role"></span><span class="post-time"></span></div><p class="post-content"></p><div class="tags"></div><div class="post-actions"><button class="like-button" type="button" aria-pressed="false"></button><button class="comment-toggle" type="button"></button><button class="share-button" type="button" aria-label="แชร์โพสต์">↗</button><button class="saved-post-bookmark-button" type="button" aria-pressed="false"><span class="saved-bookmark-icon" aria-hidden="true"></span></button></div><div class="comments" hidden><div class="comment-list"></div><form class="comment-form"><input aria-label="เขียนความคิดเห็น" placeholder="เขียนความคิดเห็น..." required><button class="primary-button" type="submit">ส่ง</button></form></div>';
  if (author.profile.userId) {
    const authorUrl = publicProfiles.getProfileUrl(author.profile.userId);
    article.querySelector('.post-avatar-link').href = authorUrl;
    article.querySelector('.post-author').href = authorUrl;
  } else {
    article.querySelector('.post-avatar-link').replaceWith(article.querySelector('.post-avatar-link').firstElementChild);
    article.querySelector('.post-author').replaceWith(Object.assign(document.createElement('span'), { className: 'post-author', textContent: `${author.name}  @${author.username || ''} ·` }));
  }
  article.querySelector('.post-author').textContent = `${author.name}  @${author.username || ''} ·`;
  article.querySelector('.post-role').textContent = author.role;
  article.querySelector('.post-role').dataset.role = author.role;
  article.querySelector('.post-time').textContent = post.time || 'เมื่อสักครู่';
  const avatar = article.querySelector('.post-avatar-link .avatar') || article.querySelector('.post-header > .avatar');
  if (post.authorId === profileStore.currentUserId) avatar.classList.add('avatar-user');
  avatar.setAttribute('aria-hidden', 'true');
  publicProfiles.renderAvatar(avatar, author.profile);

  const content = article.querySelector('.post-content');
  const lines = (post.text || '').split('\n');
  content.textContent = lines[0];
  if (lines.length > 1) {
    const description = document.createElement('span');
    description.className = 'post-description';
    description.textContent = lines.slice(1).join('\n');
    content.append(document.createElement('br'), description);
  }
  const imageUrl = post.imageBlob ? URL.createObjectURL(post.imageBlob) : post.image;
  if (post.imageBlob) renderedObjectUrls.push(imageUrl);
  if (imageUrl) {
    const image = document.createElement('img');
    image.className = 'post-media';
    image.src = imageUrl;
    image.alt = post.mediaKind === 'gif' ? 'GIF ในโพสต์' : 'รูปภาพในโพสต์';
    content.after(image);
  }
  article.querySelector('.like-button').textContent = `♡ ${post.likes || 0}`;
  article.querySelector('.comment-toggle').textContent = `◌ ${post.comments || 0}`;
  updatePostBookmarkButton(article.querySelector('.saved-post-bookmark-button'), post.id || '');
  article.dataset.likes = String(post.likes || 0);
  article.dataset.comments = String(post.comments || 0);
  (Array.isArray(post.tags) ? post.tags : []).forEach((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tag';
    button.textContent = `#${tag}`;
    article.querySelector('.tags').append(button);
  });
  return article;
}

// โหลดโพสต์จาก IndexedDB แล้วเรียงรวมกับข้อมูลตัวอย่างตามเวลา
async function renderInitialPosts() {
  try {
    const savedPosts = await profileStore.getCommunityPosts();
    const posts = [...samplePosts, ...savedPosts].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    renderedPosts = posts;
    posts.forEach((post) => postsContainer.append(createPost(post)));
  } catch {
    renderedPosts = samplePosts;
    samplePosts.forEach((post) => postsContainer.append(createPost(post)));
    postError.textContent = 'อ่านโพสต์ที่บันทึกไว้ในอุปกรณ์นี้ไม่สำเร็จ';
    postError.hidden = false;
  }
}
renderInitialPosts();
window.addEventListener('unigo-saved-items-change', syncPostBookmarks);
window.addEventListener('unigo-profile-state-change', syncPostAuthors);
window.addEventListener('storage', (event) => {
  if (event.key === 'unigo-profile-demo-v1') { syncPostBookmarks(); syncPostAuthors(); }
});

// เปิดหน้าต่างสร้างโพสต์และคืนโฟกัสเมื่อปิด
function closeComposer() {
  overlay.hidden = true;
  document.querySelector('#open-composer').focus();
}

// แสดงตัวอย่างรูปหรือ GIF ที่เลือกไว้ในหน้าต่างสร้างโพสต์
function selectAttachment(url, blob = null, mediaKind = 'image') {
  if (selectedAttachment && selectedAttachment.previewUrl) URL.revokeObjectURL(selectedAttachment.previewUrl);
  selectedAttachment = { url, blob, mediaKind, previewUrl: blob ? url : '' };
  document.querySelector('#preview-image').src = url;
  document.querySelector('#preview-image').alt = mediaKind === 'gif' ? 'ตัวอย่าง GIF ที่แนบ' : 'ตัวอย่างรูปที่แนบ';
  document.querySelector('#attachment-preview').hidden = false;
  document.querySelector('#post-error').hidden = true;
}

// บันทึกโพสต์พร้อม stable author ID และไฟล์ภาพใน IndexedDB ก่อนแสดงบน Feed
async function publishPost() {
  if (isSavingPost) return;
  const text = postText.value.trim();
  if (!text && !selectedAttachment) {
    postError.textContent = 'กรุณาเขียนข้อความหรือเพิ่มรูปภาพก่อนโพสต์';
    postError.hidden = false;
    return;
  }
  const profile = profileStore.getState().profile;
  const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((tag) => tag.slice(1)))];
  const post = {
    id: crypto.randomUUID(),
    authorId: profile.userId,
    name: `${profile.firstName} ${profile.lastName}`.trim(),
    username: profile.username,
    role: profile.role,
    time: 'เมื่อสักครู่',
    createdAt: new Date().toISOString(),
    text,
    tags,
    likes: 0,
    comments: 0,
    image: selectedAttachment && !selectedAttachment.blob ? selectedAttachment.url : '',
    imageBlob: selectedAttachment ? selectedAttachment.blob : null,
    mediaKind: selectedAttachment ? selectedAttachment.mediaKind : '',
  };
  isSavingPost = true;
  submitPostButton.disabled = true;
  postError.hidden = true;
  try {
    await profileStore.saveCommunityPost(post);
    renderedPosts = [post, ...renderedPosts];
    postsContainer.prepend(createPost(post));
    postText.value = '';
    imageInput.value = '';
    if (selectedAttachment && selectedAttachment.previewUrl) URL.revokeObjectURL(selectedAttachment.previewUrl);
    selectedAttachment = null;
    document.querySelector('#attachment-preview').hidden = true;
    document.querySelector('#gif-panel').hidden = true;
    document.querySelector('#feed-search').value = '';
    document.querySelectorAll('.post').forEach((item) => { item.hidden = false; });
    document.querySelector('#no-results').hidden = true;
    closeComposer();
  } catch {
    postError.textContent = 'บันทึกโพสต์ในอุปกรณ์นี้ไม่สำเร็จ ข้อมูลในฟอร์มยังอยู่';
    postError.hidden = false;
  } finally {
    isSavingPost = false;
    submitPostButton.disabled = false;
  }
}

// คืน URL ตัวอย่างของรูปที่สร้างจาก Blob เมื่อออกจาก Feed
function cleanUpRenderedUrls() {
  renderedObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  renderedObjectUrls.length = 0;
  if (selectedAttachment && selectedAttachment.previewUrl) URL.revokeObjectURL(selectedAttachment.previewUrl);
}

document.querySelector('#open-composer').addEventListener('click', () => { overlay.hidden = false; postText.focus(); });
document.querySelector('#close-composer').addEventListener('click', closeComposer);
overlay.addEventListener('click', (event) => { if (event.target === overlay) closeComposer(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !overlay.hidden) closeComposer(); });
document.querySelector('#remove-attachment').addEventListener('click', () => {
  if (selectedAttachment && selectedAttachment.previewUrl) URL.revokeObjectURL(selectedAttachment.previewUrl);
  selectedAttachment = null;
  imageInput.value = '';
  document.querySelector('#attachment-preview').hidden = true;
});
imageInput.addEventListener('change', () => {
  const file = imageInput.files[0];
  if (!file) return;
  selectAttachment(URL.createObjectURL(file), file, 'image');
});
submitPostButton.addEventListener('click', publishPost);
window.selectAttachment = selectAttachment;
window.addEventListener('pagehide', cleanUpRenderedUrls);
