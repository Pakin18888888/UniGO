var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการ draft และรูป Blob สำหรับ Edit Profile แยกจาก Account Settings
(function () {
  const store = window.UniGoProfileStore;
  const profileApi = window.UniGoProfile;
  const dialog = document.querySelector('#edit-profile-dialog');
  const form = document.querySelector('#edit-profile-form');
  const nickname = document.querySelector('#edit-profile-nickname');
  const bio = document.querySelector('#edit-profile-bio');
  const status = document.querySelector('#edit-profile-status');
  const age = document.querySelector('#edit-profile-age');
  const educationError = document.querySelector('#edit-education-error');
  const educationPanels = {
    school: document.querySelector('#edit-school-education'),
    university: document.querySelector('#edit-university-education'),
    general: document.querySelector('#edit-general-education'),
  };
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
  let editingProfile = null;
  let initialEducation = null;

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

  // เติมข้อมูลจาก profile cache ที่เพิ่งยืนยันกับ Backend ลงฟอร์ม
  function fillDraft(state, profile, assets) {
    nickname.value = store.getDisplayName(state.profile);
    bio.value = state.profile.bio || '';
    age.value = profile.age ? String(profile.age) : '';
    editingProfile = profile;
    const coverControlsEnabled = profile.coverSupported === true || profile.coverSupported === 1;
    imageInputs.cover.disabled = !coverControlsEnabled;
    document.querySelector('#choose-cover').disabled = !coverControlsEnabled;
    document.querySelector('#remove-cover').disabled = !coverControlsEnabled;
    document.querySelector('#edit-cover-support').textContent = coverControlsEnabled
      ? uiText('รูปปกบันทึกในโปรไฟล์ของคุณแล้ว')
      : uiText('การบันทึกรูปปกต้องใช้การอัปเกรดฐานข้อมูล 026; ยังเลือกไฟล์ไม่ได้');
    educationError.textContent = '';
    educationError.hidden = true;
    Object.values(educationPanels).forEach(panel => { panel.hidden = true; });
    if (educationPanels[profile.educationType]) educationPanels[profile.educationType].hidden = false;
    document.querySelector('#edit-school-name').value = profile.schoolName || '';
    document.querySelector('#edit-grade-level').value = profile.gradeLevel || '';
    document.querySelector('#edit-university-name').value = profile.universityName || '';
    document.querySelector('#edit-university-year').value = profile.universityYear ? String(profile.universityYear) : '';
    document.querySelector('#edit-general-school').value = profile.schoolName || '';
    document.querySelector('#edit-general-status').value = profile.statusText || '';
    initialEducation = getEducationPayload(profile);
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

  // เปิดหน้าต่างได้เฉพาะเจ้าของโปรไฟล์ที่ยืนยันด้วย Session
  async function openEditProfile(opener = null) {
    if (!profileApi || dialog.open) return;
    status.textContent = '';
    try {
      await profileApi.ready;
      if (!profileApi.isOwnProfile || profileApi.viewedUser.userId !== store.currentUserId) return;
      const profile = await window.UniGoAuth.getMyProfile();
      const state = store.getState();
      fillDraft(state, profile, { avatar: null, cover: null });
      nickname.value = profile.displayName || store.getDisplayName(state.profile);
      bio.value = profile.bio || '';
      draftExternalUrls.avatar = profile.avatarUrl || '';
      if (draftExternalUrls.avatar) renderPreview('avatar', draftExternalUrls.avatar, draftExternalUrls.avatar);
      returnFocus = opener && document.contains(opener) ? opener : document.querySelector('#open-edit-profile');
      dialog.showModal();
      document.documentElement.classList.add('edit-profile-open');
      nickname.focus();
    } catch {
      profileApi.showStatus(uiText('อ่านรูปโปรไฟล์ไม่สำเร็จ กรุณาลองเปิดแก้ไขใหม่อีกครั้ง'));
    }
  }

  // ตรวจชนิด ขนาด และการ decode รูปก่อนเปลี่ยน preview
  async function handleImageSelection(kind) {
    const file = imageInputs[kind].files && imageInputs[kind].files[0];
    imageInputs[kind].value = '';
    if (!file) return;
    if (!allowedImageTypes.has(file.type)) {
      status.textContent = uiText('เลือกรูป JPEG, PNG หรือ WebP เท่านั้น');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      status.textContent = uiText('รูปต้องมีขนาดไม่เกิน 5 MB');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error(uiText('ไฟล์นี้เปิดเป็นรูปไม่ได้'));
      revokeDraftUrl(kind);
      draftAssets[kind] = file;
      draftExternalUrls[kind] = '';
      changedImages.add(kind);
      draftUrls[kind] = url;
      renderPreview(kind, file, url);
      status.textContent = '';
    } catch {
      URL.revokeObjectURL(url);
      status.textContent = uiText('เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปไฟล์อื่น');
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
      errors.nickname.textContent = uiText('กรุณากรอกชื่อเล่น');
      errors.nickname.hidden = false;
      nickname.setAttribute('aria-invalid', 'true');
      firstInvalid = nickname;
    }
    if (bio.value.length > 200) {
      errors.bio.textContent = uiText('ข้อความแนะนำตัวต้องไม่เกิน 200 ตัวอักษร');
      errors.bio.hidden = false;
      bio.setAttribute('aria-invalid', 'true');
      firstInvalid ||= bio;
    }
    const education = getEducationPayload(editingProfile || {});
    let educationMessage = '';
    if (!Number.isInteger(education?.age) || education.age < 13 || education.age > 120) {
      educationMessage = uiText('อายุต้องอยู่ระหว่าง 13 ถึง 120 ปี');
    } else if (education?.educationType === 'school' && (!education.schoolName || !education.gradeLevel)) {
      educationMessage = uiText('กรุณากรอกสถานศึกษาและระดับชั้น');
    } else if (education?.educationType === 'university' && (!education.universityName || !Number.isInteger(education.universityYear) || education.universityYear < 1 || education.universityYear > 10)) {
      educationMessage = uiText('กรุณากรอกมหาวิทยาลัยและชั้นปีระหว่าง 1 ถึง 10');
    } else if (!education) {
      educationMessage = uiText('ไม่พบประเภทการศึกษาที่ Backend รองรับ');
    }
    educationError.textContent = educationMessage;
    educationError.hidden = !educationMessage;
    if (educationMessage && !firstInvalid) firstInvalid = age;
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  function getEducationPayload(profile) {
    const payload = { educationType: profile.educationType, age: Number(age.value) };
    if (profile.educationType === 'school') {
      payload.schoolName = document.querySelector('#edit-school-name').value.trim();
      payload.gradeLevel = document.querySelector('#edit-grade-level').value.trim();
    } else if (profile.educationType === 'university') {
      payload.universityName = document.querySelector('#edit-university-name').value.trim();
      payload.universityYear = Number(document.querySelector('#edit-university-year').value);
    } else if (profile.educationType === 'general') {
      const schoolName = document.querySelector('#edit-general-school').value.trim();
      if (schoolName) payload.schoolName = schoolName;
    } else return null;
    return payload;
  }

  // บันทึกเฉพาะฟิลด์และ Avatar ที่ Backend รองรับ
  async function handleEditProfileSubmit(event) {
    event.preventDefault();
    if (isSaving || !validateDraft()) return;
    isSaving = true;
    const saveButton = form.querySelector('[type="submit"]');
    saveButton.disabled = true;
    cancelButton.disabled = true;
    status.textContent = uiText('กำลังบันทึกโปรไฟล์…');
    try {
      const education = getEducationPayload(editingProfile || {});
      await window.UniGoAuth.updateMyProfile({
        displayName: nickname.value.trim(),
        bio: bio.value.trim() || null,
        ...(education?.educationType === 'general'
          ? { statusText: document.querySelector('#edit-general-status').value.trim() || null }
          : {}),
      });
      if (JSON.stringify(education) !== JSON.stringify(initialEducation)) {
        const updated = await window.UniGoAuth.completeOnboarding(education);
        editingProfile = updated.profile;
        initialEducation = getEducationPayload(editingProfile);
      }
      if (changedImages.has('avatar')) {
        if (draftAssets.avatar instanceof Blob) await window.UniGoAuth.uploadAvatar(draftAssets.avatar);
        else await window.UniGoAuth.deleteAvatar();
      }
      if (changedImages.has('cover')) {
        if (editingProfile?.coverSupported !== true && editingProfile?.coverSupported !== 1) throw new Error(uiText('การบันทึกรูปปกต้องใช้การอัปเกรดฐานข้อมูล 026'));
        if (draftAssets.cover instanceof Blob) await window.UniGoAuth.uploadProfileCover(draftAssets.cover);
        else await window.UniGoAuth.deleteProfileCover();
      }
      await window.UniGoAuth.getMyProfile();
      profileApi.showStatus(uiText('บันทึกโปรไฟล์แล้ว'));
      revokeDraftUrl('cover');
      revokeDraftUrl('avatar');
      dialog.close();
    } catch {
      status.textContent = uiText('บันทึกไม่สำเร็จ ข้อมูลและรูปตัวอย่างยังอยู่ กรุณาลองอีกครั้ง');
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
