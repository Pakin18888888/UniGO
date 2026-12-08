const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('ตัวอย่างรูปโปรไฟล์คงรูปไว้หลังเลือก และกลับเป็นอักษรย่อเมื่อลบ', () => {
  const avatar = {
    children: [],
    set textContent(value) { this.label = value; this.children = []; },
    querySelector() { return this.children[0]; },
    append(image) { image.parent = this; this.children.push(image); },
  };
  const context = vm.createContext({
    previews: { avatar }, nickname: { value: 'แจน' },
    store: { getState: () => ({ profile: {} }) },
    window: { UniGoPublicProfiles: { getDisplayName: () => 'ผู้ใช้' } },
    document: { createElement: () => ({ setAttribute() {}, remove() { this.parent.children = []; } }) },
  });
  const source = fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/profile/edit-profile.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('  function renderPreview('), source.indexOf('  // เติมข้อมูลจาก profile cache')), context);
  context.renderPreview('avatar', {}, 'blob:first');
  assert.equal(avatar.children.length, 1);
  assert.equal(avatar.children[0].src, 'blob:first');
  assert.equal(avatar.children[0].className, 'user-avatar-image');
  assert.equal(avatar.label, '');
  context.renderPreview('avatar', {}, 'blob:replacement');
  assert.equal(avatar.children.length, 1);
  assert.equal(avatar.children[0].src, 'blob:replacement');
  context.renderPreview('avatar', null);
  assert.equal(avatar.children.length, 0);
  assert.equal(avatar.label, 'แ');
});

test('เปิดตัวอย่างรูปโปรไฟล์และรูปปกที่ Backend รองรับโดยไม่สลับกัน', () => {
  function preview() {
    return { children: [], isConnected: true,
      set textContent(value) { this.label = value; this.children = []; },
      querySelector() { return this.children[0]; },
      append(image) { image.parent = this; this.children.push(image); } };
  }
  const avatar = preview();
  const cover = preview();
  const assets = { avatar: { name: 'local-avatar' }, cover: { name: 'local-cover' } };
  const state = { profile: { userId: 'me', nickname: 'แจน', avatarUrl: 'https://example.com/avatar.png', coverUrl: 'https://example.com/cover.png' } };
  const profile = { userId: 'me', age: 20, educationType: 'general', avatarUrl: state.profile.avatarUrl, coverUrl: state.profile.coverUrl, coverSupported: 1 };
  const noAvatarProfile = { userId: 'me', age: 20, educationType: 'general', coverSupported: true };
  const stateWithoutRemoteImages = { profile: { userId: 'me', nickname: 'แจน' } };
  const coverSupport = { textContent: '' };
  const context = vm.createContext({
    uiText: text => text,
    previews: { avatar, cover }, nickname: {}, bio: {}, status: {},
    age: { value: '' }, educationError: {}, educationPanels: { school: {}, university: {}, general: {} },
    imageInputs: { avatar: {}, cover: {} }, changedImages: new Set(),
    clearErrors() {}, updateBioCount() {},
    getEducationPayload: profile => ({ educationType: profile.educationType, age: Number(context.age.value) }),
    store: { currentUserId: 'me', getState: () => state, getDisplayName: profile => profile.nickname,
      getProfileAssets: async () => assets },
    URL: { createObjectURL: file => 'blob:' + file.name, revokeObjectURL() {} },
    window: { UniGoPublicProfiles: { getDisplayName: profile => profile.nickname } },
    document: { querySelector: selector => selector === '#edit-cover-support' ? coverSupport : cover,
      createElement: () => ({ setAttribute() {}, remove() { this.parent.children = []; } }) },
    profileCoverUrl: '', profileCoverLoad: 0,
  });
  const edit = fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/profile/edit-profile.js'), 'utf8');
  vm.runInContext(edit.slice(edit.indexOf('  function renderPreview('), edit.indexOf('  // ล้าง error')), context);
  context.fillDraft(state, profile, assets);
  assert.equal(avatar.children[0].src, state.profile.avatarUrl);
  assert.equal(cover.children[0].src, state.profile.coverUrl);
  assert.equal(context.draftUrls.avatar, '');
  assert.equal(context.draftUrls.cover, '');
  context.fillDraft(stateWithoutRemoteImages, noAvatarProfile, assets);
  assert.equal(avatar.children[0].src, 'blob:local-avatar');
  assert.equal(cover.children[0].src, 'blob:local-cover');
  const profileSource = fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/profile/profile.js'), 'utf8');
  vm.runInContext(profileSource.slice(profileSource.indexOf('  async function renderProfileCover('), profileSource.indexOf('  // ใช้การ์ดเดียวกับหน้าฟีด')), context);
  return (async () => {
    await context.renderProfileCover(state.profile);
    assert.equal(cover.children[0].src, state.profile.coverUrl);
    await context.renderProfileCover({ userId: 'me' });
    assert.equal(cover.children.length, 0);
  })();
});
