var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
const postsContainer = document.querySelector('#posts');
const overlay = document.querySelector('#composer-overlay');
const postText = document.querySelector('#post-text');
const imageInput = document.querySelector('#image-input');
let selectedImages = [];
let readingImages = false;
let editingPost = null;
window.UniGoPublicPosts = [];

// Keep public reading available, but hold the composer until the shared session/profile is verified.
const composerCard = document.querySelector('.compose');
const composerTrigger = document.querySelector('#open-composer');
function syncComposerAccess(account) {
  const authorizedIdentity = Boolean(account?.user?.id
    && window.UniGoProfileStore.isCurrentAccountVerified?.(account.user.id));
  if (composerCard) composerCard.hidden = !authorizedIdentity;
  if (composerTrigger) composerTrigger.disabled = !authorizedIdentity;
}
syncComposerAccess(null);
Promise.resolve(window.UniGoAccountReady || null).then(syncComposerAccess).catch(() => syncComposerAccess(null));
window.addEventListener('unigo-account-state-change', (event) => {
  if (event.detail?.status === 'authenticated' && event.detail.user && event.detail.profile) {
    syncComposerAccess({ user: event.detail.user, profile: event.detail.profile });
  } else {
    syncComposerAccess(null);
  }
});

// Feed and filters are read from the server; the cursor stays opaque to the page.
const feedQuery = new URLSearchParams(location.search);
const isSearchPage = /(^|\/)search\.html$/i.test(location.pathname);
const isSearchPostList = isSearchPage && feedQuery.get('type') === 'post' && !feedQuery.get('id');
const feedFilters = {
  hashtag: feedQuery.get('tag')?.replace(/^#/, ''),
  q: (!isSearchPage || isSearchPostList) ? (feedQuery.get('q') || undefined) : undefined,
  authorId: feedQuery.get('authorId') || undefined
};
let feedCursor = null;
let feedHasMore = false;
let feedLoading = false;
let feedGeneration = 0;
let reloadAfterLoad = false;
const feedStatus = document.createElement('p');
feedStatus.className = 'empty-state';
feedStatus.setAttribute('role', 'status');
feedStatus.hidden = true;
postsContainer.after(feedStatus);
const moreFeedButton = document.createElement('button');
moreFeedButton.type = 'button';
moreFeedButton.className = 'primary-button feed-load-more';
moreFeedButton.textContent = uiText('โหลดโพสต์เพิ่มเติม');
moreFeedButton.hidden = true;
feedStatus.after(moreFeedButton);

async function loadFeed(reset) {
  if (feedLoading) {
    if (reset) { feedGeneration += 1; reloadAfterLoad = true; }
    return;
  }
  if (!reset && !feedHasMore) return;
  const generation = ++feedGeneration;
  feedLoading = true;
  moreFeedButton.disabled = true;
  moreFeedButton.textContent = uiText('กำลังโหลด…');
  if (reset) {
    // คงตัวดูรูปที่เปิดอยู่ไว้ระหว่างรีโหลดฟีด; ตัวดูรูปยังต้องอยู่ในลิสต์เพื่อรับ delegated events
    const detailOverlay = postsContainer.querySelector('.post-detail-overlay');
    postsContainer.replaceChildren(...(detailOverlay ? [detailOverlay] : []));
    window.UniGoPublicPosts = [];
    feedCursor = null;
    document.querySelector('#posts-empty').textContent = uiText('กำลังโหลดโพสต์…');
    document.querySelector('#posts-empty').hidden = false;
    feedStatus.hidden = true;
  }
  try {
    const result = await window.UniGoSocialApi.listPosts({ ...feedFilters, limit: 20, cursor: feedCursor });
    if (generation !== feedGeneration) return;
    result.posts.forEach((post) => {
      const card = createPost(post);
      postsContainer.append(card);
      if (Number(post.comments) > 0) window.UniGoShowCommentPreview?.(card);
    });
    feedCursor = result.nextCursor;
    feedHasMore = Boolean(result.hasMore && feedCursor);
    document.querySelector('#posts-empty').textContent = feedFilters.q || feedFilters.hashtag
      ? uiText('ไม่พบโพสต์ที่ตรงกับตัวกรอง') : uiText('ยังไม่มีโพสต์ เริ่มแบ่งปันเรื่องราวของคุณได้เลย');
    document.querySelector('#posts-empty').hidden = Boolean(postsContainer.querySelector(':scope > .post'));
    moreFeedButton.hidden = !feedHasMore;
    feedStatus.hidden = true;
    document.dispatchEvent(new Event('social:post-created'));
  } catch (error) {
    if (generation !== feedGeneration) return;
    feedStatus.textContent = error.message || uiText('โหลดโพสต์ไม่ได้ กรุณาลองใหม่');
    feedStatus.hidden = false;
    if (reset) document.querySelector('#posts-empty').hidden = true;
    moreFeedButton.hidden = true;
  } finally {
    feedLoading = false;
    moreFeedButton.disabled = false;
    moreFeedButton.textContent = uiText('โหลดโพสต์เพิ่มเติม');
    if (reloadAfterLoad) {
      reloadAfterLoad = false;
      loadFeed(true);
    }
  }
}
moreFeedButton.addEventListener('click', () => loadFeed(false));
const accountReady = Promise.resolve(window.UniGoAccountReady || null).catch(() => null);
window.UniGoFeedReady = isSearchPage && !isSearchPostList ? accountReady : accountReady.then(() => loadFeed(true));
window.UniGoReloadFeed = () => loadFeed(true);
window.UniGoSetFeedFilter = (next) => {
  if (Object.prototype.hasOwnProperty.call(next, 'hashtag')) feedFilters.hashtag = next.hashtag || undefined;
  if (Object.prototype.hasOwnProperty.call(next, 'q')) feedFilters.q = next.q || undefined;
  if (Object.prototype.hasOwnProperty.call(next, 'authorId')) feedFilters.authorId = next.authorId || undefined;
  return loadFeed(true);
};

// ล็อกหน้าด้านหลังทั้งตอนสร้างและแก้ไขโพสต์
function openComposer() {
  const userId = window.UniGoProfileStore.getVerifiedCurrentUserId?.();
  if (!userId || !window.UniGoProfileStore.isCurrentAccountVerified?.(userId)) return;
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
  document.querySelector('#submit-post').textContent = uiText('โพสต์');
  overlay.querySelector('[role="dialog"]').setAttribute('aria-label', uiText('สร้างโพสต์'));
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
  document.querySelector('#submit-post').textContent = uiText('บันทึกการแก้ไข');
  overlay.querySelector('[role="dialog"]').setAttribute('aria-label', uiText('แก้ไขโพสต์'));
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
    image.alt = uiFormat`รูปที่แนบ ${index + 1}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', uiFormat`ลบรูปที่ ${index + 1}`);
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
  if (selectedImages.length + files.length > 4 || files.some((file) => file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    const error = document.querySelector('#post-error');
    error.textContent = uiText('โพสต์แนบรูปได้ไม่เกิน 4 รูป รูปละ 5 MB และรองรับ JPEG, PNG หรือ WebP');
    error.hidden = false;
    imageInput.value = '';
    return;
  }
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
    error.textContent = uiText('อ่านรูปภาพไม่ได้ กรุณาลองเลือกใหม่');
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
  if (!text && !selectedImages.length) { document.querySelector('#post-error').textContent = uiText('กรุณาเขียนข้อความหรือเพิ่มรูปภาพก่อนโพสต์'); document.querySelector('#post-error').hidden = false; return; }
  const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((tag) => tag.slice(1)))];
  const user = window.UniGoPortfolio.currentUser;
  if (!user.id || !window.UniGoProfileStore.isCurrentAccountVerified?.(user.id)) {
    const error = document.querySelector('#post-error');
    error.textContent = uiText('กรุณาเข้าสู่ระบบและยืนยันบัญชีก่อนโพสต์');
    error.hidden = false;
    return;
  }
  const original = editingPost;
  if (original && !window.UniGoPortfolio.isOwnPost(original)) return;
  const oldCard = original ? document.getElementById(`post-${original.id}`) : null;
  let post = original
    ? { ...original, authorId: original.authorId || user.id, text, tags, images: [...selectedImages], updatedAt: new Date().toISOString(), likes: Number(oldCard?.dataset.likes ?? original.likes), comments: Number(oldCard?.dataset.comments ?? original.comments), shares: Number(oldCard?.dataset.shares ?? original.shares ?? 0) }
    : { id: crypto.randomUUID(), authorId: user.id, name: user.displayName, role: user.role, time: uiText('เมื่อสักครู่'), text, tags, likes: 0, comments: 0, images: [...selectedImages], createdAt: new Date().toISOString() };
  delete post.image;
  submit.disabled = true;
  try { post = await window.UniGoPostStorage.save(post); }
  catch (error) {
    const formatError = typeof window.UniGoSocialApi?.formatMutationError === 'function'
      ? window.UniGoSocialApi.formatMutationError
      : (_error, fallback) => fallback;
    if (error.partialSave && error.persistedPost && oldCard) {
      const persisted = createPost(error.persistedPost);
      oldCard.replaceWith(persisted);
      document.querySelector('#post-error').textContent = uiFormat`ข้อความถูกบันทึกแล้ว แต่การอัปเดตสื่อไม่ครบ: ${formatError(error, uiText('ตรวจสอบสื่อแล้วลองอีกครั้ง'))}`;
    } else {
      document.querySelector('#post-error').textContent = formatError(error, uiText('บันทึกโพสต์ไม่ได้ กรุณาลองใหม่'));
    }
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
  document.querySelector('#post-error').hidden = true;
  document.querySelectorAll('.post').forEach((post) => { post.hidden = false; });
  document.querySelector('#no-results').hidden = true;
  closeComposer();
});
