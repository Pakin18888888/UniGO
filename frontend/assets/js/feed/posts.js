// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   syncComposerAccess, selectAttachment
// อ่านข้อมูลและเรียก API
//   loadFeed
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openComposer, closeComposer
// แสดงผลและสร้างส่วนหน้าจอ
//   renderAttachments

// โหลดฟีตและจัดการร่างโพสต์ที่กำลังเขียน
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
// เปิดให้โพสต์เมื่อยืนยันบัญชีแล้ว
function syncComposerAccess(account) {
  // ค่าที่รับมา: account = ข้อมูลบัญชีที่ระบบยืนยันแล้ว

  // เรียก Boolean() โดยส่ง account?.user?.id && window.UniGoProfileStore.isCurrentAccountVerified?.(account.user.id) แล้วเก็บผลไว้ใน authorizedIdentity
  const authorizedIdentity = Boolean(account?.user?.id
    && window.UniGoProfileStore.isCurrentAccountVerified?.(account.user.id));
  // ถ้า composerCard เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (composerCard) composerCard.hidden = !authorizedIdentity;
  // ถ้า composerTrigger เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (composerTrigger) composerTrigger.disabled = !authorizedIdentity;
}
syncComposerAccess(null);
Promise.resolve(window.UniGoAccountReady || null).then(syncComposerAccess).catch(() => syncComposerAccess(null));
window.addEventListener('unigo-account-state-change', (event) => {
  // ถ้า event.detail?.status เท่ากับ “authenticated” และ event.detail.user เป็นจริงหรือมีค่า และ event.detail.profile เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (event.detail?.status === 'authenticated' && event.detail.user && event.detail.profile) {
    // เรียก syncComposerAccess() เพื่อเปิดให้โพสต์เมื่อยืนยันบัญชีแล้ว
    syncComposerAccess({ user: event.detail.user, profile: event.detail.profile });
  } else {
    // เรียก syncComposerAccess() เพื่อเปิดให้โพสต์เมื่อยืนยันบัญชีแล้ว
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

// โหลดโพสต์ตามตัวกรองและต่อรายการเมื่อเปลี่ยนหน้า
async function loadFeed(reset) {
  // ค่าที่รับมา: reset

  // ถ้า feedLoading เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (feedLoading) {
    // ถ้า reset เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reset) { feedGeneration += 1; reloadAfterLoad = true; }
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ถ้า reset เป็นค่าว่างหรือ false และ feedHasMore เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!reset && !feedHasMore) return;
  // เก็บ ++feedGeneration ไว้ใน generation
  const generation = ++feedGeneration;
  // เก็บ true ไว้ใน feedLoading
  feedLoading = true;
  // ตั้ง moreFeedButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  moreFeedButton.disabled = true;
  // ใส่ เรียก uiText() โดยส่ง “กำลังโหลด…” เป็นข้อความที่แสดงใน moreFeedButton
  moreFeedButton.textContent = uiText('กำลังโหลด…');
  // ถ้า reset เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (reset) {
    // คงตัวดูรูปที่เปิดอยู่ไว้ระหว่างรีโหลดฟีด; ตัวดูรูปยังต้องอยู่ในลิสต์เพื่อรับ delegated events
    const detailOverlay = postsContainer.querySelector('.post-detail-overlay');
    // แทนเนื้อหาเดิมของ postsContainer ด้วย ...(detailOverlay ? [detailOverlay] : [])
    postsContainer.replaceChildren(...(detailOverlay ? [detailOverlay] : []));
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน window.UniGoPublicPosts
    window.UniGoPublicPosts = [];
    // เก็บ null ไว้ใน feedCursor
    feedCursor = null;
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดโพสต์…” เป็นข้อความที่แสดงใน document.querySelector('#posts-empty')
    document.querySelector('#posts-empty').textContent = uiText('กำลังโหลดโพสต์…');
    // ตั้ง document.querySelector('#posts-empty').hidden เป็น false เพื่อแสดงส่วนนี้
    document.querySelector('#posts-empty').hidden = false;
    // ตั้ง feedStatus.hidden เป็น true เพื่อซ่อนส่วนนี้
    feedStatus.hidden = true;
  }
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // รอเรียก window.UniGoSocialApi.listPosts() โดยส่ง { ...feedFilters, limit: 20, cursor: feedCursor } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
    const result = await window.UniGoSocialApi.listPosts({ ...feedFilters, limit: 20, cursor: feedCursor });
    // ถ้า generation ไม่เท่ากับ feedGeneration ให้จบฟังก์ชันตรงนี้
    if (generation !== feedGeneration) return;
    // ทำคำสั่งด้านในทีละรายการของ result.posts
    result.posts.forEach((post) => {
      // เรียก createPost() โดยส่ง post แล้วเก็บผลไว้ใน card
      const card = createPost(post);
      // เพิ่ม card ลงใน postsContainer
      postsContainer.append(card);
      // ถ้า Number(post.comments) มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
      if (Number(post.comments) > 0) window.UniGoShowCommentPreview?.(card);
    });
    // เก็บ ค่า result.nextCursor ไว้ใน feedCursor
    feedCursor = result.nextCursor;
    // เรียก Boolean() โดยส่ง result.hasMore && feedCursor แล้วเก็บผลไว้ใน feedHasMore
    feedHasMore = Boolean(result.hasMore && feedCursor);
    // ใส่ ค่าที่เลือกตามเงื่อนไข feedFilters.q เป็นจริงหรือมีค่า หรือ feedFilters.hashtag เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน document.querySelector('#posts-empty')
    document.querySelector('#posts-empty').textContent = feedFilters.q || feedFilters.hashtag
      ? uiText('ไม่พบโพสต์ที่ตรงกับตัวกรอง') : uiText('ยังไม่มีโพสต์ เริ่มแบ่งปันเรื่องราวของคุณได้เลย');
    // กำหนดว่าจะแสดงหรือซ่อน document.querySelector('#posts-empty') ตาม เรียก Boolean() โดยส่ง postsContainer.querySelector(':scope > .post')
    document.querySelector('#posts-empty').hidden = Boolean(postsContainer.querySelector(':scope > .post'));
    // ถ้า feedHasMore มีค่าให้แสดง moreFeedButton ถ้าค่าว่างหรือ false ให้ซ่อน
    moreFeedButton.hidden = !feedHasMore;
    // ตั้ง feedStatus.hidden เป็น true เพื่อซ่อนส่วนนี้
    feedStatus.hidden = true;
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('social:post-created'));
  } catch (error) {
    // ถ้า generation ไม่เท่ากับ feedGeneration ให้จบฟังก์ชันตรงนี้
    if (generation !== feedGeneration) return;
    // ใส่ ค่า error.message ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “โหลดโพสต์ไม่ได้ กรุณาลองใหม่” เป็นข้อความที่แสดงใน feedStatus
    feedStatus.textContent = error.message || uiText('โหลดโพสต์ไม่ได้ กรุณาลองใหม่');
    // ตั้ง feedStatus.hidden เป็น false เพื่อแสดงส่วนนี้
    feedStatus.hidden = false;
    // ถ้า reset เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reset) document.querySelector('#posts-empty').hidden = true;
    // ตั้ง moreFeedButton.hidden เป็น true เพื่อซ่อนส่วนนี้
    moreFeedButton.hidden = true;
  } finally {
    // เก็บ false ไว้ใน feedLoading
    feedLoading = false;
    // ตั้ง moreFeedButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    moreFeedButton.disabled = false;
    // ใส่ เรียก uiText() โดยส่ง “โหลดโพสต์เพิ่มเติม” เป็นข้อความที่แสดงใน moreFeedButton
    moreFeedButton.textContent = uiText('โหลดโพสต์เพิ่มเติม');
    // ถ้า reloadAfterLoad เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (reloadAfterLoad) {
      // เก็บ false ไว้ใน reloadAfterLoad
      reloadAfterLoad = false;
      // เรียก loadFeed() เพื่อโหลดโพสต์ตามตัวกรองและต่อรายการเมื่อเปลี่ยนหน้า
      loadFeed(true);
    }
  }
}
moreFeedButton.addEventListener('click', () => loadFeed(false));
const accountReady = Promise.resolve(window.UniGoAccountReady || null).catch(() => null);
window.UniGoFeedReady = isSearchPage && !isSearchPostList ? accountReady : accountReady.then(() => loadFeed(true));
// โหลดหน้าฟีตใหม่จากข้อมูลปัจจุบัน
window.UniGoReloadFeed = () => loadFeed(true);
// เปลี่ยนตัวกรองแล้วโหลดโพสต์ที่ตรงเงื่อนไข
window.UniGoSetFeedFilter = (next) => {
  // ค่าที่รับมา: next = คำสั่งไป middleware ถัดไป

  // ถ้า Object.prototype.hasOwnProperty.call(next, 'hashtag') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (Object.prototype.hasOwnProperty.call(next, 'hashtag')) feedFilters.hashtag = next.hashtag || undefined;
  // ถ้า Object.prototype.hasOwnProperty.call(next, 'q') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (Object.prototype.hasOwnProperty.call(next, 'q')) feedFilters.q = next.q || undefined;
  // ถ้า Object.prototype.hasOwnProperty.call(next, 'authorId') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (Object.prototype.hasOwnProperty.call(next, 'authorId')) feedFilters.authorId = next.authorId || undefined;
  // ส่ง เรียก loadFeed() เพื่อโหลดโพสต์ตามตัวกรองและต่อรายการเมื่อเปลี่ยนหน้า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return loadFeed(true);
};

// ล็อกหน้าด้านหลังทั้งตอนสร้างและแก้ไขโพสต์
function openComposer() {
  // เก็บ window.UniGoProfileStore.getVerifiedCurrentUserId?.() ไว้ใน userId
  const userId = window.UniGoProfileStore.getVerifiedCurrentUserId?.();
  // ถ้า userId เป็นค่าว่างหรือ false หรือ window.UniGoProfileStore.isCurrentAccountVerified?.(userId) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!userId || !window.UniGoProfileStore.isCurrentAccountVerified?.(userId)) return;
  // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
  overlay.hidden = false;
  // เพิ่มคลาส “post-composer-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
  document.documentElement.classList.add('post-composer-open');
  // ย้ายจุดกรอกหรือจุดกดไปที่ postText เพื่อให้ใช้งานต่อได้ทันที
  postText.focus();
}

// ปิดได้จากกากบาทหรือหลังบันทึกสำเร็จ และคืนโฟกัสไปยังปุ่มเขียนโพสต์
function closeComposer() {
  // ถ้า document.querySelector('#submit-post').disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (document.querySelector('#submit-post').disabled) return;
  // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
  overlay.hidden = true;
  // นำออกคลาส “post-composer-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
  document.documentElement.classList.remove('post-composer-open');
  // ถ้า editingPost เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (editingPost) {
    // เก็บ null ไว้ใน editingPost
    editingPost = null;
    // ล้างค่าที่กรอกในช่อง postText
    postText.value = '';
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน selectedImages
    selectedImages = [];
    // เรียก renderAttachments() เพื่อแสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
    renderAttachments();
  }
  // ใส่ เรียก uiText() โดยส่ง “โพสต์” เป็นข้อความที่แสดงใน document.querySelector('#submit-post')
  document.querySelector('#submit-post').textContent = uiText('โพสต์');
  // กำหนดคุณสมบัติ “aria-label” ของ overlay.querySelector('[role="dialog"]') เป็น uiText('สร้างโพสต์')
  overlay.querySelector('[role="dialog"]').setAttribute('aria-label', uiText('สร้างโพสต์'));
  // ย้ายจุดกรอกหรือจุดกดไปที่ document.querySelector('#open-composer') เพื่อให้ใช้งานต่อได้ทันที
  document.querySelector('#open-composer').focus();
}
// เติมข้อความและรูปเดิมลงในฟอร์ม โดยยังไม่เปลี่ยนโพสต์จนกดบันทึก
window.UniGoPostEditor = function (post) {
  // ค่าที่รับมา: post = ข้อมูลโพสต์

  // ถ้า window.UniGoPortfolio.isOwnPost(post) เป็นค่าว่างหรือ false หรือ readingImages เป็นจริงหรือมีค่า หรือ document.querySelector('#submit-post').disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (!window.UniGoPortfolio.isOwnPost(post) || readingImages || document.querySelector('#submit-post').disabled) return;
  // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
  document.dispatchEvent(new Event('post:close-detail'));
  // เก็บค่าจาก post ไว้ใน editingPost
  editingPost = post;
  // เติมค่าของช่อง postText ด้วย ค่า post.text
  postText.value = post.text;
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน selectedImages
  selectedImages = [...(post.images || (post.image ? [post.image] : []))];
  // เรียก renderAttachments() เพื่อแสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
  renderAttachments();
  // ตั้ง document.querySelector('#post-error').hidden เป็น true เพื่อซ่อนส่วนนี้
  document.querySelector('#post-error').hidden = true;
  // ใส่ เรียก uiText() โดยส่ง “บันทึกการแก้ไข” เป็นข้อความที่แสดงใน document.querySelector('#submit-post')
  document.querySelector('#submit-post').textContent = uiText('บันทึกการแก้ไข');
  // กำหนดคุณสมบัติ “aria-label” ของ overlay.querySelector('[role="dialog"]') เป็น uiText('แก้ไขโพสต์')
  overlay.querySelector('[role="dialog"]').setAttribute('aria-label', uiText('แก้ไขโพสต์'));
  // เรียก openComposer() เพื่อล็อกหน้าด้านหลังทั้งตอนสร้างและแก้ไขโพสต์
  openComposer();
};
document.querySelector('#open-composer').addEventListener('click', openComposer);
document.querySelector('#close-composer').addEventListener('click', closeComposer);

// แสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
function renderAttachments() {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#attachment-preview” จาก document แล้วเก็บไว้ใน preview
  const preview = document.querySelector('#attachment-preview');
  // ล้างเนื้อหาที่อยู่ภายใน preview
  preview.replaceChildren();
  // ทำคำสั่งด้านในทีละรายการของ selectedImages
  selectedImages.forEach((url, index) => {
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน item
    const item = document.createElement('div');
    // กำหนดคลาสให้ item เพื่อใช้จัดหน้าตาด้วย CSS
    item.className = 'attachment-item';
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement('img');
    // กำหนดลิงก์ของ image เป็น ค่าใน url
    image.src = url;
    // เก็บ uiFormat`รูปที่แนบ ${index + 1}` ไว้ใน image.alt
    image.alt = uiFormat`รูปที่แนบ ${index + 1}`;
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน remove
    const remove = document.createElement('button');
    // เปลี่ยนชนิดของ remove เป็น “button”
    remove.type = 'button';
    // ใส่ “×” เป็นข้อความที่แสดงใน remove
    remove.textContent = '×';
    // กำหนดคุณสมบัติ “aria-label” ของ remove เป็น uiFormat`ลบรูปที่ ${index + 1}`
    remove.setAttribute('aria-label', uiFormat`ลบรูปที่ ${index + 1}`);
    // เมื่อกดที่ remove ให้ทำคำสั่งในฟังก์ชันด้านใน
    remove.addEventListener('click', () => { selectedImages.splice(index, 1); renderAttachments(); });
    // เพิ่ม image, remove ลงใน item
    item.append(image, remove);
    // เพิ่ม item ลงใน preview
    preview.append(item);
  });
  // กำหนดว่าจะแสดงหรือซ่อน preview ตาม selectedImages.length === 0
  preview.hidden = selectedImages.length === 0;
}
// เพิ่มรูปที่เลือกเข้าในร่างโพสต์
function selectAttachment(url) {
  // ค่าที่รับมา: url = ที่อยู่ข้อมูล

  // เพิ่ม url ต่อท้ายรายการ selectedImages
  selectedImages.push(url);
  // เรียก renderAttachments() เพื่อแสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
  renderAttachments();
}
imageInput.addEventListener('change', async () => {
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน files
  const files = [...imageInput.files];
  // ถ้า files.length เป็นค่าว่างหรือ false หรือ readingImages เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (!files.length || readingImages) return;
  // ถ้า selectedImages.length + files.length มากกว่า 4 หรือ files.some((file) => file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp']. เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (selectedImages.length + files.length > 4 || files.some((file) => file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#post-error” จาก document แล้วเก็บไว้ใน error
    const error = document.querySelector('#post-error');
    // ใส่ เรียก uiText() โดยส่ง “โพสต์แนบรูปได้ไม่เกิน 4 รูป รูปละ 5 MB และรองรับ JPEG, PNG ห” เป็นข้อความที่แสดงใน error
    error.textContent = uiText('โพสต์แนบรูปได้ไม่เกิน 4 รูป รูปละ 5 MB และรองรับ JPEG, PNG หรือ WebP');
    // ตั้ง error.hidden เป็น false เพื่อแสดงส่วนนี้
    error.hidden = false;
    // ล้างค่าที่กรอกในช่อง imageInput
    imageInput.value = '';
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // เก็บ true ไว้ใน readingImages
  readingImages = true;
  // ตั้ง document.querySelector('#submit-post').disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  document.querySelector('#submit-post').disabled = true;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // รอรอชุดงานใน Promise ให้ทำงานครบก่อนทำต่อ แล้วเก็บผลไว้ใน images
    const images = await Promise.all(files.map((file) => new Promise((resolve, reject) => {
      // สร้าง FileReader ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน reader
      const reader = new FileReader();
      // อ่านข้อมูลที่โหลดเสร็จแล้วเพื่อแสดงผลต่อ
      reader.onload = () => resolve(reader.result);
      // กำหนดฟังก์ชันที่จะทำเมื่อเกิดเหตุการณ์ onerror ของ reader
      reader.onerror = reject;
      // เรียก reader.readAsDataURL() โดยส่ง file
      reader.readAsDataURL(file);
    })));
    // เพิ่ม ...images ต่อท้ายรายการ selectedImages
    selectedImages.push(...images);
    // เรียก renderAttachments() เพื่อแสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
    renderAttachments();
  } catch {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#post-error” จาก document แล้วเก็บไว้ใน error
    const error = document.querySelector('#post-error');
    // ใส่ เรียก uiText() โดยส่ง “อ่านรูปภาพไม่ได้ กรุณาลองเลือกใหม่” เป็นข้อความที่แสดงใน error
    error.textContent = uiText('อ่านรูปภาพไม่ได้ กรุณาลองเลือกใหม่');
    // ตั้ง error.hidden เป็น false เพื่อแสดงส่วนนี้
    error.hidden = false;
  } finally {
    // เก็บ false ไว้ใน readingImages
    readingImages = false;
    // ล้างค่าที่กรอกในช่อง imageInput
    imageInput.value = '';
    // ตั้ง document.querySelector('#submit-post').disabled เป็น false เพื่อให้กลับมาใช้งานได้
    document.querySelector('#submit-post').disabled = false;
  }
});

// เพิ่มโพสต์ใหม่ไว้บนสุดและดึง hashtag จากข้อความเป็นป้ายใต้โพสต์
document.querySelector('#submit-post').addEventListener('click', async () => {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#submit-post” จาก document แล้วเก็บไว้ใน submit
  const submit = document.querySelector('#submit-post');
  // ถ้า submit.disabled เป็นจริงหรือมีค่า หรือ readingImages เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
  if (submit.disabled || readingImages) return;
  // ตัดช่องว่างหน้าและหลังข้อความใน postText.value แล้วเก็บไว้ใน text
  const text = postText.value.trim();
  // ถ้า text เป็นค่าว่างหรือ false และ selectedImages.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!text && !selectedImages.length) { document.querySelector('#post-error').textContent = uiText('กรุณาเขียนข้อความหรือเพิ่มรูปภาพก่อนโพสต์'); document.querySelector('#post-error').hidden = false; return; }
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน tags
  const tags = [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((tag) => tag.slice(1)))];
  // เก็บ ค่า window.UniGoPortfolio.currentUser ไว้ใน user
  const user = window.UniGoPortfolio.currentUser;
  // ถ้า user.id เป็นค่าว่างหรือ false หรือ window.UniGoProfileStore.isCurrentAccountVerified?.(user.id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
  if (!user.id || !window.UniGoProfileStore.isCurrentAccountVerified?.(user.id)) {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#post-error” จาก document แล้วเก็บไว้ใน error
    const error = document.querySelector('#post-error');
    // ใส่ เรียก uiText() โดยส่ง “กรุณาเข้าสู่ระบบและยืนยันบัญชีก่อนโพสต์” เป็นข้อความที่แสดงใน error
    error.textContent = uiText('กรุณาเข้าสู่ระบบและยืนยันบัญชีก่อนโพสต์');
    // ตั้ง error.hidden เป็น false เพื่อแสดงส่วนนี้
    error.hidden = false;
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // เก็บค่าจาก editingPost ไว้ใน original
  const original = editingPost;
  // ถ้า original เป็นจริงหรือมีค่า และ window.UniGoPortfolio.isOwnPost(original) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (original && !window.UniGoPortfolio.isOwnPost(original)) return;
  // เก็บ ค่าที่เลือกตามเงื่อนไข original เป็นจริงหรือมีค่า ไว้ใน oldCard
  const oldCard = original ? document.getElementById(`post-${original.id}`) : null;
  // เก็บ ค่าที่เลือกตามเงื่อนไข original เป็นจริงหรือมีค่า ไว้ใน post
  let post = original
    ? { ...original, authorId: original.authorId || user.id, text, tags, images: [...selectedImages], updatedAt: new Date().toISOString(), likes: Number(oldCard?.dataset.likes ?? original.likes), comments: Number(oldCard?.dataset.comments ?? original.comments), shares: Number(oldCard?.dataset.shares ?? original.shares ?? 0) }
    : { id: crypto.randomUUID(), authorId: user.id, name: user.displayName, role: user.role, time: uiText('เมื่อสักครู่'), text, tags, likes: 0, comments: 0, images: [...selectedImages], createdAt: new Date().toISOString() };
  delete post.image;
  // ตั้ง submit.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  submit.disabled = true;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try { post = await window.UniGoPostStorage.save(post); }
  catch (error) {
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof window.UniGoSocialApi?.formatMutationError เท่ากับ “function” ไว้ใน formatError
    const formatError = typeof window.UniGoSocialApi?.formatMutationError === 'function'
      ? window.UniGoSocialApi.formatMutationError
      : (_error, fallback) => fallback;
    // ถ้า error.partialSave เป็นจริงหรือมีค่า และ error.persistedPost เป็นจริงหรือมีค่า และ oldCard เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error.partialSave && error.persistedPost && oldCard) {
      // เรียก createPost() โดยส่ง error.persistedPost แล้วเก็บผลไว้ใน persisted
      const persisted = createPost(error.persistedPost);
      // แทน oldCard ด้วย persisted ในตำแหน่งเดิม
      oldCard.replaceWith(persisted);
      // ใส่ uiFormat`ข้อความถูกบันทึกแล้ว แต่การอัปเดตสื่อไม่ครบ: ${formatError(error, uiText('ตรวจสอบสื่อแ เป็นข้อความที่แสดงใน document.querySelector('#post-error')
      document.querySelector('#post-error').textContent = uiFormat`ข้อความถูกบันทึกแล้ว แต่การอัปเดตสื่อไม่ครบ: ${formatError(error, uiText('ตรวจสอบสื่อแล้วลองอีกครั้ง'))}`;
    } else {
      // ใส่ เรียก formatError() โดยส่ง error, uiText('บันทึกโพสต์ไม่ได้ กรุณาลองใหม่') เป็นข้อความที่แสดงใน document.querySelector('#post-error')
      document.querySelector('#post-error').textContent = formatError(error, uiText('บันทึกโพสต์ไม่ได้ กรุณาลองใหม่'));
    }
    // ตั้ง document.querySelector('#post-error').hidden เป็น false เพื่อแสดงส่วนนี้
    document.querySelector('#post-error').hidden = false;
    // ตั้ง submit.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    submit.disabled = false;
    // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
    return;
  }
  // ตั้ง submit.disabled เป็น false เพื่อให้กลับมาใช้งานได้
  submit.disabled = false;
  // เรียก createPost() โดยส่ง post แล้วเก็บผลไว้ใน card
  const card = createPost(post);
  // ถ้า oldCard เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (oldCard) {
    // เก็บความคิดเห็นที่แสดงอยู่ไว้เมื่อเปลี่ยนข้อความหรือรูปของโพสต์
    card.querySelector('.comments').replaceWith(oldCard.querySelector('.comments'));
    // หาส่วนของหน้าเว็บที่ตรงกับ “.like-button” จาก oldCard แล้วเก็บไว้ใน oldLike
    const oldLike = oldCard.querySelector('.like-button');
    // แทน card.querySelector('.like-button') ด้วย oldLike ในตำแหน่งเดิม
    card.querySelector('.like-button').replaceWith(oldLike);
    // แทน oldCard ด้วย card ในตำแหน่งเดิม
    oldCard.replaceWith(card);
  } else postsContainer.prepend(card);
  // ตั้ง document.querySelector('#posts-empty').hidden เป็น true เพื่อซ่อนส่วนนี้
  document.querySelector('#posts-empty').hidden = true;
  // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
  document.dispatchEvent(new Event('social:post-created'));
  // ล้างค่าที่กรอกในช่อง postText
  postText.value = ''; selectedImages = []; imageInput.value = '';
  // เรียก renderAttachments() เพื่อแสดงภาพตัวอย่างและให้ลบภาพที่ไม่ต้องการได้ทีละภาพ
  renderAttachments();
  // ตั้ง document.querySelector('#post-error').hidden เป็น true เพื่อซ่อนส่วนนี้
  document.querySelector('#post-error').hidden = true;
  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('.post')
  document.querySelectorAll('.post').forEach((post) => { post.hidden = false; });
  // ตั้ง document.querySelector('#no-results').hidden เป็น true เพื่อซ่อนส่วนนี้
  document.querySelector('#no-results').hidden = true;
  // เรียก closeComposer() เพื่อปิดได้จากกากบาทหรือหลังบันทึกสำเร็จ และคืนโฟกัสไปยังปุ่มเขียนโพสต์
  closeComposer();
});
