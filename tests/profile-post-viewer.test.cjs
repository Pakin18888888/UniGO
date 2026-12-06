const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'frontend');

// DOM จำเป็นสำหรับทดสอบย้ายโพสต์เข้า/ออกตัวดูรูป โดยไม่เปิดเบราว์เซอร์
class Element {
  constructor(tag = 'div') { this.tag = tag; this.children = []; this.dataset = {}; this.listeners = {}; this.className = ''; }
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
  dispatchEvent(event) { event.target ||= this; (this.listeners[event.type] || []).forEach(handler => handler(event)); if (event.bubbles) this.parent?.dispatchEvent(event); }
}

test('เปิดรูปจากแท็บสื่อ ใช้รายละเอียดโพสต์เดิม เลื่อนภาพ ปิด และคืนโฟกัสได้', () => {
  const column = new Element();
  const hiddenPostsPanel = new Element(); hiddenPostsPanel.hidden = true;
  const post = new Element(); post.className = 'post profile-post'; post.dataset.postId = 'one';
  const comments = new Element(); comments.className = 'comments'; comments.hidden = true;
  const grid = new Element(); grid.className = 'post-image-grid';
  post.append(comments, grid); hiddenPostsPanel.append(post); column.append(hiddenPostsPanel);
  const thumbnail = new Element('button'); column.append(thumbnail);
  const document = new Element();
  const report = new Element(); report.hidden = true;
  document.querySelector = selector => selector === '#report-overlay' ? report : column;
  document.createElement = tag => new Element(tag);
  document.createComment = () => new Element('comment');
  const context = vm.createContext({ document, window: {}, currentPosts: [{ id: 'one', images: ['first.png', 'second.png'] }],
    postList: { querySelectorAll: () => [post] }, mediaList: new Element(),
    CustomEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/feed/post-detail.js'), 'utf8'), context);
  const source = fs.readFileSync(path.join(root, 'assets/js/profile.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('  function openMediaViewer('), source.indexOf('  // เปลี่ยนแท็บโปรไฟล์')), context);
  context.openMediaViewer({ sourcePostId: 'one', index: 1 }, thumbnail);
  const overlay = column.querySelector('.post-detail-overlay');
  assert.equal(overlay.hidden, false);
  assert.equal(post.parent, overlay, 'ตัวดูรูปต้องอยู่นอก panel โพสต์ที่ซ่อนอยู่');
  assert.equal(comments.hidden, false);
  assert.equal(post.querySelector('.post-detail-image').querySelector('img').src, 'second.png');
  const previous = post.querySelector('.post-detail-previous');
  previous.dispatchEvent({ type: 'click' });
  assert.equal(post.querySelector('.post-detail-image').querySelector('img').src, 'first.png');
  assert.equal(previous.hidden, true);
  overlay.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(overlay.hidden, true);
  assert.equal(post.parent, hiddenPostsPanel);
  assert.equal(comments.hidden, true);
  assert.equal(thumbnail.focused, true);
  context.openMediaViewer({ sourcePostId: 'one', index: 0 }, thumbnail);
  document.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(overlay.hidden, true);
});

test('แท็บสื่อแสดงรูปแรกต่อโพสต์ พร้อมจำนวนรูปที่เหลือและรูปครบชุดสำหรับตัวดูรูป', () => {
  const mediaList = new Element();
  mediaList.replaceChildren = (...items) => { mediaList.children = []; mediaList.append(...items); };
  const empty = new Element();
  const opened = [];
  const context = vm.createContext({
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
  const source = fs.readFileSync(path.join(root, 'assets/js/profile.js'), 'utf8');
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
  test(`เปิดโพสต์ที่บันทึก${images.length ? 'มีรูป' : 'ไม่มีรูป'}ด้วยการ์ดเต็ม และเก็บกวาดการ์ดชั่วคราวเมื่อปิด`, () => {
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
    const context = vm.createContext({
      document, window, postList, savedPostObjectUrls: [],
      revokeUrls() { cleaned = true; },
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
    const profile = fs.readFileSync(path.join(root, 'assets/js/profile.js'), 'utf8');
    vm.runInContext(profile.slice(profile.indexOf('  function openSavedPost('), profile.indexOf('  // ยกเลิกบันทึกแล้วโฟกัส')), context);
    context.openSavedPost({ id: 'saved', images }, opener);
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
