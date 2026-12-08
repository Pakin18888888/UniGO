const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'frontend');

// DOM จำเป็นสำหรับทดสอบย้ายโพสต์เข้า/ออกตัวดูรูป โดยไม่เปิดเบราว์เซอร์
class Element {
  constructor(tag = 'div') { this.tag = tag; this.children = []; this.dataset = {}; this.listeners = {}; this.className = ''; this.style = {}; }
  get documentElement() { return this; }
  get isConnected() { return Boolean(this.parent); }
  getBoundingClientRect() { return { height: 420 }; }
  get classList() {
    return { contains: name => this.className.split(' ').includes(name),
      add: name => { this.className += ' ' + name; },
      remove: name => { this.className = this.className.split(' ').filter(item => item !== name).join(' '); } };
  }
  setAttribute() {}
  focus() { this.focused = true; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; }
  append(...nodes) { nodes.forEach(node => { node.remove(); node.parent = this; this.children.push(node); }); }
  prepend(node) { this.append(node); this.children.unshift(this.children.pop()); }
  before(node) { const parent = this.parent; node.remove(); parent.children.splice(parent.children.indexOf(this), 0, node); node.parent = parent; }
  replaceWith(node) { this.before(node); this.remove(); }
  closest(selector) { return this.classList.contains(selector.slice(1)) ? this : this.parent?.closest(selector); }
  querySelectorAll(selector) {
    return this.children.flatMap(child => [...((selector === 'img' ? child.tag === 'img' : child.classList.contains(selector.slice(1))) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  addEventListener(name, handler) { (this.listeners[name] ||= []).push(handler); }
  dispatchEvent(event) {
    event.target ||= this;
    const pending = (this.listeners[event.type] || []).map(handler => handler(event));
    if (event.bubbles && this.parent) pending.push(this.parent.dispatchEvent(event));
    return Promise.all(pending);
  }
}

test('เปิดรูปจากแท็บสื่อ ใช้รายละเอียดโพสต์เดิม เลื่อนภาพ ปิด และคืนโฟกัสได้', async () => {
  const column = new Element();
  const hiddenPostsPanel = new Element(); hiddenPostsPanel.hidden = true;
  const post = new Element(); post.className = 'post profile-post'; post.dataset.postId = 'one'; post.dataset.id = 'one';
  const comments = new Element(); comments.className = 'comments'; comments.hidden = true;
  const grid = new Element(); grid.className = 'post-image-grid';
  post.append(comments, grid); hiddenPostsPanel.append(post); column.append(hiddenPostsPanel);
  const thumbnail = new Element('button'); column.append(thumbnail);
  let displayedPost = post;
  let displayedComments = comments;
  const document = new Element();
  const report = new Element(); report.hidden = true;
  document.querySelector = selector => selector === '#report-overlay' ? report : column;
  document.createElement = tag => new Element(tag);
  document.createComment = () => new Element('comment');
  const context = vm.createContext({ uiText: text => text, uiFormat: (parts, ...values) => String.raw({raw:parts}, ...values), document,
    window: { UniGoSocialApi: { getPost: async id => ({ id, images: ['first.png', 'second.png'], content: '', author: { id: '1' }, media: [] }) } },
    currentPosts: [{ id: 'one', images: ['first.png', 'second.png'] }],
    postList: { querySelectorAll: () => [displayedPost] }, mediaList: new Element(),
    createPost: apiPost => {
      displayedPost = new Element(); displayedPost.className = 'post profile-post';
      displayedPost.dataset.id = apiPost.id; displayedPost.dataset.postId = apiPost.id;
      displayedComments = new Element(); displayedComments.className = 'comments'; displayedComments.hidden = true;
      const grid = new Element(); grid.className = 'post-image-grid';
      displayedPost.append(displayedComments, grid);
      return displayedPost;
    },
    CustomEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/feed/post-detail.js'), 'utf8'), context);
  const source = fs.readFileSync(path.join(root, 'assets/js/profile/profile.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('  function openMediaViewer('), source.indexOf('  // เปลี่ยนแท็บโปรไฟล์')), context);
  await context.openMediaViewer({ sourcePostId: 'one', index: 1 }, thumbnail);
  const overlay = column.querySelector('.post-detail-overlay');
  assert.equal(overlay.hidden, false);
  assert.equal(displayedPost.parent, overlay, 'ตัวดูรูปต้องอยู่นอก panel โพสต์ที่ซ่อนอยู่');
  assert.equal(displayedComments.hidden, false);
  assert.equal(displayedPost.querySelector('.post-detail-image').querySelector('img').src, 'second.png');
  const previous = displayedPost.querySelector('.post-detail-previous');
  previous.dispatchEvent({ type: 'click' });
  assert.equal(displayedPost.querySelector('.post-detail-image').querySelector('img').src, 'first.png');
  assert.equal(previous.hidden, true);
  assert.equal(document.classList.contains('post-detail-open'), true);
  assert.equal(column.querySelector('.post-detail-placeholder').style.height, '420px');
  overlay.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(overlay.hidden, false, 'คลิกพื้นหลังต้องไม่ปิด');
  displayedPost.querySelector('.post-detail-close').dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(overlay.hidden, true);
  assert.equal(displayedPost.parent, hiddenPostsPanel);
  assert.equal(displayedComments.hidden, true);
  assert.equal(thumbnail.focused, true);
  await context.openMediaViewer({ sourcePostId: 'one', index: 0 }, thumbnail);
  document.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
  assert.equal(overlay.hidden, false, 'Escape ต้องไม่ปิด');
  displayedPost.querySelector('.post-detail-close').dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(document.classList.contains('post-detail-open'), false);
  assert.equal(overlay.hidden, true);
});

test('แท็บสื่อแสดงรูปแรกต่อโพสต์ พร้อมจำนวนรูปที่เหลือและรูปครบชุดสำหรับตัวดูรูป', () => {
  const mediaList = new Element();
  mediaList.replaceChildren = (...items) => { mediaList.children = []; mediaList.append(...items); };
  const empty = new Element();
  const opened = [];
  const context = vm.createContext({ uiText: text => text, uiFormat: (parts, ...values) => String.raw({raw:parts}, ...values),
    currentPosts: [
      { id: 'album', authorId: 'me', images: ['a.png', 'b.png', 'c.png', 'd.png'] },
      { id: 'single', authorId: 'me', images: ['single.png'] },
      { id: 'text', authorId: 'me', images: [] },
      { id: 'other', authorId: 'other', images: ['other.png'] },
    ],
    viewedUser: { userId: 'me' }, isOwnProfile: true,
    publicProfiles: { getDisplayName: () => 'แจน' }, mediaList, mediaImageUrls: [], Blob,
    revokeUrls() {},
    document: { createElement: tag => new Element(tag), querySelector: () => empty },
    openMediaViewer: (item, opener) => opened.push({ item, opener }),
  });
  const source = fs.readFileSync(path.join(root, 'assets/js/profile/profile.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('  function renderProfileMedia('), source.indexOf('  // เปิดรูปในโพสต์ต้นทาง')), context);
  context.renderProfileMedia();
  assert.equal(mediaList.children.length, 2);
  const [album, single] = mediaList.children;
  assert.equal(album.querySelector('img').src, 'a.png');
  assert.equal(album.querySelector('.profile-media-count').textContent, '+3');
  assert.equal(single.querySelector('img').src, 'single.png');
  assert.equal(single.querySelector('.profile-media-count'), null);
  album.dispatchEvent({ type: 'click' });
  assert.equal(opened[0].item.index, 0);
  assert.deepEqual(Array.from(opened[0].item.images), ['a.png', 'b.png', 'c.png', 'd.png']);
  assert.equal(opened[0].opener, album);
  assert.equal(empty.hidden, true);
});

for (const images of [[], ['first.png', 'second.png']]) {
  test(`เปิดโพสต์ที่บันทึก${images.length ? 'มีรูป' : 'ไม่มีรูป'}ด้วยการ์ดเต็ม และเก็บกวาดการ์ดชั่วคราวเมื่อปิด`, async () => {
    const column = new Element();
    const postList = new Element(); column.append(postList);
    const opener = new Element('button'); column.append(opener);
    const document = new Element();
    document.createElement = tag => new Element(tag);
    document.createComment = () => new Element('comment');
    const report = new Element(); report.hidden = true;
    document.querySelector = selector => selector === '#report-overlay' ? report : column;
    const window = { UniGoPublicPosts: [] };
    let createdCard;
    let cleaned = false;
    const context = vm.createContext({ uiText: text => text, uiFormat: (parts, ...values) => String.raw({raw:parts}, ...values),
      document, window, postList, savedPostObjectUrls: [],
      revokeUrls() { cleaned = true; },
      createPost(post) {
        createdCard = new Element(); createdCard.className = 'post profile-post';
        createdCard.dataset.id = post.id; createdCard.dataset.postId = post.id;
        const comments = new Element(); comments.className = 'comments'; comments.hidden = true;
        createdCard.append(comments);
        if (images.length) { const grid = new Element(); grid.className = 'post-image-grid'; createdCard.append(grid); }
        return createdCard;
      },
      createProfilePost(post) {
        createdCard = new Element(); createdCard.className = 'post profile-post';
        const comments = new Element(); comments.className = 'comments'; comments.hidden = true;
        createdCard.append(comments);
        if (images.length) { const grid = new Element(); grid.className = 'post-image-grid'; createdCard.append(grid); }
        window.UniGoPublicPosts.push(post);
        return createdCard;
      },
      Event: class { constructor(type) { this.type = type; } },
      CustomEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
    });
    vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/feed/post-detail.js'), 'utf8'), context);
    const profile = fs.readFileSync(path.join(root, 'assets/js/profile/profile.js'), 'utf8');
    vm.runInContext(profile.slice(profile.indexOf('  function openSavedPost('), profile.indexOf('  // ยกเลิกบันทึกแล้วโฟกัส')), context);
    window.UniGoSocialApi = { getPost: async id => ({ id, images, content: '', author: { id: '1' }, media: [] }) };
    await context.openSavedPost({ id: 'saved', images }, opener);
    const overlay = column.querySelector('.post-detail-overlay');
    assert.equal(overlay.hidden, false);
    assert.equal(createdCard.parent, overlay);
    assert.equal(createdCard.classList.contains(images.length ? 'post-detail-card' : 'post-text-detail-card'), true);
    if (images.length) assert.equal(createdCard.querySelector('.post-detail-image').querySelector('img').src, 'first.png');
    else assert.equal(createdCard.querySelector('.post-detail-image'), null);
    const staging = column.children.find(child => child.hidden === true);
    createdCard.querySelector('.post-detail-close').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(overlay.hidden, true);
    assert.equal(staging.parent, null);
    assert.equal(cleaned, true);
    assert.equal(opener.focused, true);
  });
}

function createProfilePostEditorHarness({ save, reload }) {
  const editor = new Element('dialog');
  editor.showModal = () => { editor.open = true; };
  editor.close = () => { editor.open = false; };
  const editForm = new Element('form');
  const editText = new Element('textarea'); editText.value = '';
  const editError = new Element('p'); editError.hidden = true;
  const submit = new Element('button'); submit.disabled = false;
  editForm.querySelector = selector => selector === '[type="submit"]' ? submit : null;
  const close = new Element('button');
  const profileStatus = new Element('p');
  const elements = new Map([
    ['#profile-post-editor', editor], ['#profile-post-edit-form', editForm],
    ['#profile-post-edit-text', editText], ['#profile-post-edit-error', editError],
    ['#close-profile-post-editor', close], ['#profile-status', profileStatus]
  ]);
  const document = new Element('document');
  document.querySelector = selector => elements.get(selector) || null;
  const dispatchedEvents = [];
  const dispatch = document.dispatchEvent.bind(document);
  document.dispatchEvent = event => { dispatchedEvents.push(event.type); return dispatch(event); };
  const savedPost = { id: '39', authorId: '7', text: 'saved text', images: ['/uploads/post.webp'], media: [{ id: '5', url: '/uploads/post.webp' }] };
  const window = {
    UniGoPortfolio: { isOwnPost: post => post?.authorId === '7' },
    UniGoPostStorage: { save },
    UniGoSocialApi: { formatMutationError: (_error, fallback) => fallback }
  };
  const currentPosts = [{ id: '39', authorId: '7', text: 'old text', images: ['/uploads/post.webp'], media: [{ id: '5', url: '/uploads/post.webp' }] }];
  const context = vm.createContext({ uiText: text => text, uiFormat: (parts, ...values) => String.raw({raw:parts}, ...values),
    document, window, currentPosts, profileStatus, postsReadFailed: false,
    renderProfilePosts() {}, renderProfileMedia() {}, loadProfileContent: reload,
    Event: class { constructor(type) { this.type = type; } },
    Set, Date, console
  });
  const source = fs.readFileSync(path.join(root, 'assets/js/profile/profile.js'), 'utf8');
  const start = source.indexOf("  const editor = document.querySelector('#profile-post-editor');");
  const end = source.indexOf('  Object.defineProperties(profileApi', start);
  assert(start >= 0 && end > start, 'Profile edit handler block must exist.');
  vm.runInContext(source.slice(start, end), context);
  context.window.UniGoPostEditor(currentPosts[0]);
  editText.value = ' saved text #tag ';
  return { context, editor, editForm, editText, editError, submit, profileStatus, currentPosts, savedPost, document, dispatchedEvents };
}

test('Profile edit treats PATCH as saved when the follow-up render fails', async () => {
  const saved = [];
  let reloads = 0;
  const h = createProfilePostEditorHarness({
    save: async post => { saved.push(post); return { ...post, id: '39' }; },
    reload: async () => { reloads += 1; throw new Error('render failed'); }
  });
  await h.editForm.dispatchEvent({ type: 'submit', preventDefault() {} });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, '39');
  assert.deepEqual(Array.from(saved[0].images), ['/uploads/post.webp']);
  assert.equal(reloads, 1);
  assert.equal(h.editor.open, false);
  assert.equal(h.editError.hidden, true);
  assert.match(h.profileStatus.textContent, /บันทึกโพสต์แล้ว/);
  assert.equal(h.submit.disabled, false);
  assert.equal((h.document.listeners['social:post-created'] || []).length, 1, 'The handler must not dispatch a second refresh event after directly reloading.');
  assert(!h.dispatchedEvents.includes('social:post-created'));
});

test('Profile edit reports a partial media/verification failure as an already saved post', async () => {
  const persisted = { id: '39', authorId: '7', text: 'saved text', images: ['/uploads/post.webp'], media: [{ id: '5', url: '/uploads/post.webp' }] };
  const h = createProfilePostEditorHarness({
    save: async () => { const error = new Error('media verification failed'); error.partialSave = true; error.persistedPost = persisted; throw error; },
    reload: async () => {}
  });
  await h.editForm.dispatchEvent({ type: 'submit', preventDefault() {} });
  assert.equal(h.editor.open, false);
  assert.equal(h.context.currentPosts[0].text, 'saved text');
  assert.match(h.profileStatus.textContent, /บันทึกข้อความโพสต์แล้ว/);
  assert.equal(h.editError.hidden, true);
  assert.equal(h.submit.disabled, false);
});

test('Profile edit keeps the editor open when the PATCH itself fails', async () => {
  let reloads = 0;
  const h = createProfilePostEditorHarness({
    save: async () => { const error = new Error('forbidden'); error.status = 403; throw error; },
    reload: async () => { reloads += 1; }
  });
  await h.editForm.dispatchEvent({ type: 'submit', preventDefault() {} });
  assert.equal(h.editor.open, true);
  assert.equal(h.editError.hidden, false);
  assert.match(h.editError.textContent, /บันทึกโพสต์ไม่สำเร็จ/);
  assert.equal(reloads, 0);
  assert.equal(h.submit.disabled, false);
});

test('Profile post editor overrides the later two-column profile form styles', () => {
  const css = fs.readFileSync(path.join(root, 'assets/css/peak-pages.css'), 'utf8');
  assert.match(css, /#profile-post-editor \.profile-post-edit-content\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /#profile-post-editor \.profile-post-edit-content\s*>\s*#profile-post-edit-text[\s\S]*?width:\s*100%/);
  assert.match(css, /#profile-post-editor \.profile-post-edit-content\s*>\s*label[\s\S]*?text-align:\s*left/);
});
