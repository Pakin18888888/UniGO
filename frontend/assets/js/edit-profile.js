// จัดการ draft และรูป Blob สำหรับ Edit Profile แยกจาก Account Settings
(function () {
  const store = window.UniGoProfileStore;
  const profileApi = window.UniGoProfile;
  const dialog = document.querySelector('#edit-profile-dialog');
  const form = document.querySelector('#edit-profile-form');
  const nickname = document.querySelector('#edit-profile-nickname');
  const bio = document.querySelector('#edit-profile-bio');
  const status = document.querySelector('#edit-profile-status');
  const cancelButton = document.querySelector('#cancel-edit-profile');
  const imageInputs = {
    cover: document.querySelector('#edit-cover-file'),
    avatar: document.querySelector('#edit-avatar-file'),
  };
  const previews = {
    cover: document.querySelector('#edit-cover-preview'),
    avatar: document.querySelector('#edit-avatar-preview'),
  };
  const errors = {
    nickname: document.querySelector('#edit-profile-nickname-error'),
    bio: document.querySelector('#edit-profile-bio-error'),
  };
  const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
  const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  let committedAssets = { cover: null, avatar: null };
  let draftAssets = { cover: null, avatar: null };
  let draftUrls = { cover: '', avatar: '' };
  let draftExternalUrls = { cover: '', avatar: '' };
  const changedImages = new Set();
  let returnFocus = null;
  let isSaving = false;

  // คืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
  function revokeDraftUrl(kind) {
    if (draftUrls[kind]) URL.revokeObjectURL(draftUrls[kind]);
    draftUrls[kind] = '';
  }

  // แสดงภาพตัวอย่างจากรูปปัจจุบันหรือไฟล์ที่เพิ่งเลือก โดยไม่ครอปผิดขนาด
  function renderPreview(kind, blob, url = '') {
    const preview = previews[kind];
    const existingImage = preview.querySelector('img');
    if (existingImage) existingImage.remove();
    if (kind === 'avatar') {
      const fallbackName = nickname.value.trim() || window.UniGoPublicProfiles.getDisplayName(store.getState().profile);
      preview.textContent = fallbackName.charAt(0) || 'U';
    }
    if (!blob || !url) return;
    const image = document.createElement('img');
    image.src = url;
    if (kind === 'avatar') image.className = 'user-avatar-image';
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    if (kind === 'avatar') preview.textContent = '';
    preview.append(image);
  }

  // เติมข้อมูล committed ลงฟอร์มและ preview เมื่อเปิด modal ใหม่
  function fillDraft(state, assets) {
    nickname.value = store.getDisplayName(state.profile);
    bio.value = state.profile.bio || '';
    committedAssets = { cover: assets.cover || null, avatar: assets.avatar || null };
    draftAssets = { ...committedAssets };
    draftUrls = { cover: '', avatar: '' };
    draftExternalUrls = { cover: state.profile.coverUrl || '', avatar: state.profile.avatarUrl || '' };
    changedImages.clear();
    Object.keys(previews).forEach((kind) => {
      // URL ของบัญชีมีลำดับเดียวกับรูปที่แสดงบนหน้าโปรไฟล์
      if (draftExternalUrls[kind]) {
        renderPreview(kind, draftExternalUrls[kind], draftExternalUrls[kind]);
      } else if (draftAssets[kind]) {
        draftUrls[kind] = URL.createObjectURL(draftAssets[kind]);
        renderPreview(kind, draftAssets[kind], draftUrls[kind]);
      } else renderPreview(kind, null);
    });
    imageInputs.cover.value = '';
    imageInputs.avatar.value = '';
    clearErrors();
    updateBioCount();
    status.textContent = '';
  }

  // ล้าง error และ aria-invalid ของช่องแก้โปรไฟล์
  function clearErrors() {
    Object.entries(errors).forEach(([key, error]) => {
      error.textContent = '';
      error.hidden = true;
      (key === 'nickname' ? nickname : bio).removeAttribute('aria-invalid');
    });
  }

  // อัปเดตจำนวนตัวอักษรของ Bio
  function updateBioCount() {
    document.querySelector('#edit-profile-bio-count').textContent = `${bio.value.length}/200`;
  }

  // เปิดหน้าต่างได้เฉพาะเจ้าของโปรไฟล์และโหลดรูป committed จาก IndexedDB
  async function openEditProfile(opener = null) {
    if (!profileApi || !profileApi.isOwnProfile || profileApi.viewedUser.userId !== store.currentUserId || dialog.open) return;
    status.textContent = '';
    try {
      const [state, assets] = [store.getState(), await store.getProfileAssets(store.currentUserId)];
      fillDraft(state, assets);
      returnFocus = opener && document.contains(opener) ? opener : document.querySelector('#open-edit-profile');
      dialog.showModal();
      document.documentElement.classList.add('edit-profile-open');
      nickname.focus();
    } catch {
      profileApi.showStatus('อ่านรูปโปรไฟล์ไม่สำเร็จ กรุณาลองเปิดแก้ไขใหม่อีกครั้ง');
    }
  }

  // ตรวจชนิด ขนาด และการ decode รูปก่อนเปลี่ยน preview
  async function handleImageSelection(kind) {
    const file = imageInputs[kind].files && imageInputs[kind].files[0];
    imageInputs[kind].value = '';
    if (!file) return;
    if (!allowedImageTypes.has(file.type)) {
      status.textContent = 'เลือกรูป JPEG, PNG หรือ WebP เท่านั้น';
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      status.textContent = 'รูปต้องมีขนาดไม่เกิน 5 MB';
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error('ไฟล์นี้เปิดเป็นรูปไม่ได้');
      revokeDraftUrl(kind);
      draftAssets[kind] = file;
      draftExternalUrls[kind] = '';
      changedImages.add(kind);
      draftUrls[kind] = url;
      renderPreview(kind, file, url);
      status.textContent = '';
    } catch {
      URL.revokeObjectURL(url);
      status.textContent = 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปไฟล์อื่น';
    }
  }

  // ลบรูปจาก draft เท่านั้นจนกว่าจะกดบันทึก
  function removeDraftImage(kind) {
    revokeDraftUrl(kind);
    draftAssets[kind] = null;
    draftExternalUrls[kind] = '';
    changedImages.add(kind);
    renderPreview(kind, null);
    imageInputs[kind].value = '';
  }

  // ทิ้ง draft ปัจจุบันและล้าง Object URL ก่อนปิด modal
  function cancelEditProfile() {
    if (!dialog.open || isSaving) return;
    revokeDraftUrl('cover');
    revokeDraftUrl('avatar');
    draftAssets = { ...committedAssets };
    form.reset();
    clearErrors();
    status.textContent = '';
    dialog.close();
  }

  // ตรวจชื่อเล่นและ Bio ก่อนบันทึก
  function validateDraft() {
    clearErrors();
    const normalizedNickname = nickname.value.trim();
    let firstInvalid = null;
    if (!normalizedNickname) {
      errors.nickname.textContent = 'กรุณากรอกชื่อเล่น';
      errors.nickname.hidden = false;
      nickname.setAttribute('aria-invalid', 'true');
      firstInvalid = nickname;
    }
    if (bio.value.length > 200) {
      errors.bio.textContent = 'ข้อความแนะนำตัวต้องไม่เกิน 200 ตัวอักษร';
      errors.bio.hidden = false;
      bio.setAttribute('aria-invalid', 'true');
      firstInvalid ||= bio;
    }
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  // บันทึก profile text และรูป โดย rollback รูปหาก localStorage เขียนไม่สำเร็จ
  async function handleEditProfileSubmit(event) {
    event.preventDefault();
    if (isSaving || !validateDraft()) return;
    const current = store.getState();
    const next = {
      ...current,
      profile: { ...current.profile, nickname: nickname.value.trim(), bio: bio.value },
    };
    // เปลี่ยนหรือลบรูปแล้วจึงล้าง URL เก่า เพื่อไม่ให้ URL ทับรูปใหม่
    changedImages.forEach(kind => { next.profile[kind + 'Url'] = ''; });
    isSaving = true;
    const saveButton = form.querySelector('[type="submit"]');
    saveButton.disabled = true;
    cancelButton.disabled = true;
    status.textContent = 'กำลังบันทึกโปรไฟล์ในอุปกรณ์นี้…';
    try {
      await window.UniGoAccount.saveProfile(next, draftAssets);
      committedAssets = { ...draftAssets };
      profileApi.showStatus('บันทึกโปรไฟล์แล้ว');
      revokeDraftUrl('cover');
      revokeDraftUrl('avatar');
      dialog.close();
    } catch {
      status.textContent = 'บันทึกไม่สำเร็จ ข้อมูลและรูปตัวอย่างยังอยู่ กรุณาลองอีกครั้ง';
    } finally {
      isSaving = false;
      saveButton.disabled = false;
      cancelButton.disabled = false;
    }
  }

  // ปลดล็อกหน้าด้านหลังและคืน focus เมื่อยกเลิกหรือบันทึกสำเร็จ
  function handleDialogClose() {
    document.documentElement.classList.remove('edit-profile-open');
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  document.querySelector('#open-edit-profile').addEventListener('click', (event) => openEditProfile(event.currentTarget));
  document.querySelector('#choose-cover').addEventListener('click', () => imageInputs.cover.click());
  document.querySelector('#choose-avatar').addEventListener('click', () => imageInputs.avatar.click());
  document.querySelector('#remove-cover').addEventListener('click', () => removeDraftImage('cover'));
  document.querySelector('#remove-avatar').addEventListener('click', () => removeDraftImage('avatar'));
  imageInputs.cover.addEventListener('change', () => handleImageSelection('cover'));
  imageInputs.avatar.addEventListener('change', () => handleImageSelection('avatar'));
  nickname.addEventListener('input', () => {
    errors.nickname.hidden = true;
    nickname.removeAttribute('aria-invalid');
    if (!draftAssets.avatar && !draftExternalUrls.avatar) renderPreview('avatar', null);
  });
  bio.addEventListener('input', () => { updateBioCount(); errors.bio.hidden = true; bio.removeAttribute('aria-invalid'); });
  cancelButton.addEventListener('click', cancelEditProfile);
  // ไม่ปิดด้วย Escape หรือคลิกพื้นหลัง เพื่อให้ผู้ใช้เลือกยกเลิกหรือบันทึกเอง
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  dialog.addEventListener('close', handleDialogClose);
  form.addEventListener('submit', handleEditProfileSubmit);
}());
