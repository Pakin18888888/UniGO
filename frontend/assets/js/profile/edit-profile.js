// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   revokeDraftUrl, fillDraft, clearErrors
// แสดงผลและสร้างส่วนหน้าจอ
//   renderPreview, updateBioCount
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openEditProfile, handleImageSelection, handleEditProfileSubmit, handleDialogClose
// บันทึกและเปลี่ยนข้อมูล
//   removeDraftImage
// ตรวจข้อมูลและสิทธิ์
//   cancelEditProfile, validateDraft
// อ่านข้อมูลและเรียก API
//   getEducationPayload

var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการ draft และรูป Blob สำหรับ Edit Profile แยกจาก Account Settings
(function () {
  // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
  const store = window.UniGoProfileStore;
  // เก็บ ค่า window.UniGoProfile ไว้ใน profileApi
  const profileApi = window.UniGoProfile;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-profile-dialog” จาก document แล้วเก็บไว้ใน dialog
  const dialog = document.querySelector('#edit-profile-dialog');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-profile-form” จาก document แล้วเก็บไว้ใน form
  const form = document.querySelector('#edit-profile-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-profile-nickname” จาก document แล้วเก็บไว้ใน nickname
  const nickname = document.querySelector('#edit-profile-nickname');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-profile-bio” จาก document แล้วเก็บไว้ใน bio
  const bio = document.querySelector('#edit-profile-bio');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-profile-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#edit-profile-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-profile-age” จาก document แล้วเก็บไว้ใน age
  const age = document.querySelector('#edit-profile-age');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#edit-education-error” จาก document แล้วเก็บไว้ใน educationError
  const educationError = document.querySelector('#edit-education-error');
  // เก็บ ออบเจ็กต์ที่รวม school, university, general ไว้ใน educationPanels
  const educationPanels = {
    school: document.querySelector('#edit-school-education'),
    university: document.querySelector('#edit-university-education'),
    general: document.querySelector('#edit-general-education'),
  };
  // หาส่วนของหน้าเว็บที่ตรงกับ “#cancel-edit-profile” จาก document แล้วเก็บไว้ใน cancelButton
  const cancelButton = document.querySelector('#cancel-edit-profile');
  // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน imageInputs
  const imageInputs = {
    cover: document.querySelector('#edit-cover-file'),
    avatar: document.querySelector('#edit-avatar-file'),
  };
  // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน previews
  const previews = {
    cover: document.querySelector('#edit-cover-preview'),
    avatar: document.querySelector('#edit-avatar-preview'),
  };
  // เก็บ ออบเจ็กต์ที่รวม nickname, bio ไว้ใน errors
  const errors = {
    nickname: document.querySelector('#edit-profile-nickname-error'),
    bio: document.querySelector('#edit-profile-bio-error'),
  };
  // เก็บ 5 * 1024 * 1024 ไว้ใน MAX_IMAGE_SIZE
  const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
  // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowedImageTypes
  const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน committedAssets
  let committedAssets = { cover: null, avatar: null };
  // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน draftAssets
  let draftAssets = { cover: null, avatar: null };
  // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน draftUrls
  let draftUrls = { cover: '', avatar: '' };
  // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน draftExternalUrls
  let draftExternalUrls = { cover: '', avatar: '' };
  // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน changedImages
  const changedImages = new Set();
  // เก็บ null ไว้ใน returnFocus
  let returnFocus = null;
  // เก็บ false ไว้ใน isSaving
  let isSaving = false;
  // เก็บ null ไว้ใน editingProfile
  let editingProfile = null;
  // เก็บ null ไว้ใน initialEducation
  let initialEducation = null;

  // คืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
  function revokeDraftUrl(kind) {
    // ค่าที่รับมา: kind

    // ถ้า draftUrls[kind] เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (draftUrls[kind]) URL.revokeObjectURL(draftUrls[kind]);
    // เก็บ “” ไว้ใน draftUrls[kind]
    draftUrls[kind] = '';
  }

  // แสดงภาพตัวอย่างจากรูปปัจจุบันหรือไฟล์ที่เพิ่งเลือก โดยไม่ครอปผิดขนาด
  function renderPreview(kind, blob, url = '') {
    // ค่าที่รับมา: kind / blob / url = ที่อยู่ข้อมูล

    // เก็บ ค่า previews[kind] ไว้ใน preview
    const preview = previews[kind];
    // หาส่วนของหน้าเว็บที่ตรงกับ “img” จาก preview แล้วเก็บไว้ใน existingImage
    const existingImage = preview.querySelector('img');
    // ถ้า existingImage เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (existingImage) existingImage.remove();
    // ถ้า kind เท่ากับ “avatar” ให้ทำคำสั่งในเงื่อนไขนี้
    if (kind === 'avatar') {
      // ตัดช่องว่างหน้าและหลังข้อความใน nickname.value ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก window.UniGoPublicProfiles.getDisplayName() โดยส่ง store.getState().profile แล้วเก็บไว้ใน fallbackName
      const fallbackName = nickname.value.trim() || window.UniGoPublicProfiles.getDisplayName(store.getState().profile);
      // ใส่ เรียก fallbackName.charAt() โดยส่ง 0 ถ้าเป็นค่าว่างหรือ false จึงใช้ “U” เป็นข้อความที่แสดงใน preview
      preview.textContent = fallbackName.charAt(0) || 'U';
    }
    // ถ้า blob เป็นค่าว่างหรือ false หรือ url เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!blob || !url) return;
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement('img');
    // กำหนดลิงก์ของ image เป็น ค่าใน url
    image.src = url;
    // ถ้า kind เท่ากับ “avatar” ให้ทำคำสั่งในเงื่อนไขนี้
    if (kind === 'avatar') image.className = 'user-avatar-image';
    // เก็บ “” ไว้ใน image.alt
    image.alt = '';
    // กำหนดคุณสมบัติ “aria-hidden” ของ image เป็น “true”
    image.setAttribute('aria-hidden', 'true');
    // ถ้า kind เท่ากับ “avatar” ให้ทำคำสั่งในเงื่อนไขนี้
    if (kind === 'avatar') preview.textContent = '';
    // เพิ่ม image ลงใน preview
    preview.append(image);
  }

  // เติมข้อมูลจาก profile cache ที่เพิ่งยืนยันกับ Backend ลงฟอร์ม
  function fillDraft(state, profile, assets) {
    // ค่าที่รับมา: state = สถานะปัจจุบัน / profile = ข้อมูลโปรไฟล์ / assets

    // เติมค่าของช่อง nickname ด้วย เรียก store.getDisplayName() โดยส่ง state.profile
    nickname.value = store.getDisplayName(state.profile);
    // เติมค่าของช่อง bio ด้วย ค่า state.profile.bio ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    bio.value = state.profile.bio || '';
    // เติมค่าของช่อง age ด้วย ค่าที่เลือกตามเงื่อนไข profile.age เป็นจริงหรือมีค่า
    age.value = profile.age ? String(profile.age) : '';
    // เก็บค่าจาก profile ไว้ใน editingProfile
    editingProfile = profile;
    // เก็บ profile.coverSupported === true ถ้าเป็นค่าว่างหรือ false จึงใช้ profile.coverSupported === 1 ไว้ใน coverControlsEnabled
    const coverControlsEnabled = profile.coverSupported === true || profile.coverSupported === 1;
    // เปิดหรือปิด imageInputs.cover ตาม ค่าตรงข้ามของ coverControlsEnabled
    imageInputs.cover.disabled = !coverControlsEnabled;
    // เปิดหรือปิด document.querySelector('#choose-cover') ตาม ค่าตรงข้ามของ coverControlsEnabled
    document.querySelector('#choose-cover').disabled = !coverControlsEnabled;
    // เปิดหรือปิด document.querySelector('#remove-cover') ตาม ค่าตรงข้ามของ coverControlsEnabled
    document.querySelector('#remove-cover').disabled = !coverControlsEnabled;
    // ใส่ ค่าที่เลือกตามเงื่อนไข coverControlsEnabled เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน document.querySelector('#edit-cover-support')
    document.querySelector('#edit-cover-support').textContent = coverControlsEnabled
      ? uiText('รูปปกบันทึกในโปรไฟล์ของคุณแล้ว')
      : uiText('การบันทึกรูปปกต้องใช้การอัปเกรดฐานข้อมูล 026; ยังเลือกไฟล์ไม่ได้');
    // ล้างข้อความที่แสดงใน educationError
    educationError.textContent = '';
    // ตั้ง educationError.hidden เป็น true เพื่อซ่อนส่วนนี้
    educationError.hidden = true;
    // ทำคำสั่งด้านในทีละรายการของ Object.values(educationPanels)
    Object.values(educationPanels).forEach(panel => { panel.hidden = true; });
    // ถ้า educationPanels[profile.educationType] เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (educationPanels[profile.educationType]) educationPanels[profile.educationType].hidden = false;
    // เติมค่าของช่อง document.querySelector('#edit-school-name') ด้วย ค่า profile.schoolName ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#edit-school-name').value = profile.schoolName || '';
    // เติมค่าของช่อง document.querySelector('#edit-grade-level') ด้วย ค่า profile.gradeLevel ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#edit-grade-level').value = profile.gradeLevel || '';
    // เติมค่าของช่อง document.querySelector('#edit-university-name') ด้วย ค่า profile.universityName ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#edit-university-name').value = profile.universityName || '';
    // เติมค่าของช่อง document.querySelector('#edit-university-year') ด้วย ค่าที่เลือกตามเงื่อนไข profile.universityYear เป็นจริงหรือมีค่า
    document.querySelector('#edit-university-year').value = profile.universityYear ? String(profile.universityYear) : '';
    // เติมค่าของช่อง document.querySelector('#edit-general-school') ด้วย ค่า profile.schoolName ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#edit-general-school').value = profile.schoolName || '';
    // เติมค่าของช่อง document.querySelector('#edit-general-status') ด้วย ค่า profile.statusText ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#edit-general-status').value = profile.statusText || '';
    // เรียก getEducationPayload() เพื่อจัดข้อมูลการศึกษาให้อยู่ในรูปแบบที่ API รับ แล้วเก็บผลไว้ใน initialEducation
    initialEducation = getEducationPayload(profile);
    // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน committedAssets
    committedAssets = { cover: assets.cover || null, avatar: assets.avatar || null };
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน draftAssets
    draftAssets = { ...committedAssets };
    // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน draftUrls
    draftUrls = { cover: '', avatar: '' };
    // เก็บ ออบเจ็กต์ที่รวม cover, avatar ไว้ใน draftExternalUrls
    draftExternalUrls = { cover: state.profile.coverUrl || '', avatar: state.profile.avatarUrl || '' };
    // เรียก changedImages.clear()
    changedImages.clear();
    // ทำคำสั่งด้านในทีละรายการของ Object.keys(previews)
    Object.keys(previews).forEach((kind) => {
      // URL ของบัญชีมีลำดับเดียวกับรูปที่แสดงบนหน้าโปรไฟล์
      if (draftExternalUrls[kind]) {
        // เรียก renderPreview() เพื่อแสดงภาพตัวอย่างจากรูปปัจจุบันหรือไฟล์ที่เพิ่งเลือก โดยไม่ครอปผิดขนาด
        renderPreview(kind, draftExternalUrls[kind], draftExternalUrls[kind]);
      } else if (draftAssets[kind]) {
        // สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง แล้วเก็บไว้ใน draftUrls[kind]
        draftUrls[kind] = URL.createObjectURL(draftAssets[kind]);
        // เรียก renderPreview() เพื่อแสดงภาพตัวอย่างจากรูปปัจจุบันหรือไฟล์ที่เพิ่งเลือก โดยไม่ครอปผิดขนาด
        renderPreview(kind, draftAssets[kind], draftUrls[kind]);
      } else renderPreview(kind, null);
    });
    // ล้างค่าที่กรอกในช่อง imageInputs.cover
    imageInputs.cover.value = '';
    // ล้างค่าที่กรอกในช่อง imageInputs.avatar
    imageInputs.avatar.value = '';
    // เรียก clearErrors() เพื่อล้าง error และ aria-invalid ของช่องแก้โปรไฟล์
    clearErrors();
    // เรียก updateBioCount() เพื่ออัปเดตจำนวนตัวอักษรของ Bio
    updateBioCount();
    // ล้างข้อความที่แสดงใน status
    status.textContent = '';
  }

  // ล้าง error และ aria-invalid ของช่องแก้โปรไฟล์
  function clearErrors() {
    // ทำคำสั่งด้านในทีละรายการของ Object.entries(errors)
    Object.entries(errors).forEach(([key, error]) => {
      // ล้างข้อความที่แสดงใน error
      error.textContent = '';
      // ตั้ง error.hidden เป็น true เพื่อซ่อนส่วนนี้
      error.hidden = true;
      // เอาคุณสมบัติ “aria-invalid” ออกจาก key === 'nickname' ? nickname : bio
      (key === 'nickname' ? nickname : bio).removeAttribute('aria-invalid');
    });
  }

  // อัปเดตจำนวนตัวอักษรของ Bio
  function updateBioCount() {
    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน document.querySelector('#edit-profile-bio-count')
    document.querySelector('#edit-profile-bio-count').textContent = `${bio.value.length}/200`;
  }

  // เปิดหน้าต่างได้เฉพาะเจ้าของโปรไฟล์ที่ยืนยันด้วย Session
  async function openEditProfile(opener = null) {
    // ค่าที่รับมา: opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // ถ้า profileApi เป็นค่าว่างหรือ false หรือ dialog.open เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!profileApi || dialog.open) return;
    // ล้างข้อความที่แสดงใน status
    status.textContent = '';
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // ค่า profileApi.ready ก่อนทำคำสั่งถัดไป
      await profileApi.ready;
      // ถ้า profileApi.isOwnProfile เป็นค่าว่างหรือ false หรือ profileApi.viewedUser.userId ไม่เท่ากับ store.currentUserId ให้จบฟังก์ชันตรงนี้
      if (!profileApi.isOwnProfile || profileApi.viewedUser.userId !== store.currentUserId) return;
      // รอเรียก window.UniGoAuth.getMyProfile() และรอให้เสร็จ แล้วเก็บผลไว้ใน profile
      const profile = await window.UniGoAuth.getMyProfile();
      // เรียก store.getState() เพื่ออ่านสถานะล่าสุด แล้วเก็บผลไว้ใน state
      const state = store.getState();
      // เรียก fillDraft() เพื่อเติมข้อมูลจาก profile cache ที่เพิ่งยืนยันกับ Backend ลงฟอร์ม
      fillDraft(state, profile, { avatar: null, cover: null });
      // เติมค่าของช่อง nickname ด้วย ค่า profile.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก store.getDisplayName() โดยส่ง state.profile
      nickname.value = profile.displayName || store.getDisplayName(state.profile);
      // เติมค่าของช่อง bio ด้วย ค่า profile.bio ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
      bio.value = profile.bio || '';
      // เก็บ ค่า profile.avatarUrl ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน draftExternalUrls.avatar
      draftExternalUrls.avatar = profile.avatarUrl || '';
      // ถ้า draftExternalUrls.avatar เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (draftExternalUrls.avatar) renderPreview('avatar', draftExternalUrls.avatar, draftExternalUrls.avatar);
      // เก็บ ค่าที่เลือกตามเงื่อนไข opener เป็นจริงหรือมีค่า และ document.contains(opener) เป็นจริงหรือมีค่า ไว้ใน returnFocus
      returnFocus = opener && document.contains(opener) ? opener : document.querySelector('#open-edit-profile');
      // เปิด dialog เป็นหน้าต่างที่อยู่เหนือหน้าปัจจุบัน
      dialog.showModal();
      // เพิ่มคลาส “edit-profile-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
      document.documentElement.classList.add('edit-profile-open');
      // ย้ายจุดกรอกหรือจุดกดไปที่ nickname เพื่อให้ใช้งานต่อได้ทันที
      nickname.focus();
    } catch {
      // เรียก profileApi.showStatus() โดยส่ง uiText('อ่านรูปโปรไฟล์ไม่สำเร็จ กรุณาลองเปิดแก้ไขใหม่อีกครั้ง')
      profileApi.showStatus(uiText('อ่านรูปโปรไฟล์ไม่สำเร็จ กรุณาลองเปิดแก้ไขใหม่อีกครั้ง'));
    }
  }

  // ตรวจชนิด ขนาด และการ decode รูปก่อนเปลี่ยน preview
  async function handleImageSelection(kind) {
    // ค่าที่รับมา: kind

    // เก็บ ผลตรวจเงื่อนไข imageInputs[kind].files เป็นจริงหรือมีค่า และ imageInputs[kind].files[0] เป็นจริงหรือมีค่า ไว้ใน file
    const file = imageInputs[kind].files && imageInputs[kind].files[0];
    // ล้างค่าที่กรอกในช่อง imageInputs[kind]
    imageInputs[kind].value = '';
    // ถ้า file เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!file) return;
    // ถ้า allowedImageTypes.has(file.type) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!allowedImageTypes.has(file.type)) {
      // ใส่ เรียก uiText() โดยส่ง “เลือกรูป JPEG, PNG หรือ WebP เท่านั้น” เป็นข้อความที่แสดงใน status
      status.textContent = uiText('เลือกรูป JPEG, PNG หรือ WebP เท่านั้น');
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า file.size มากกว่า MAX_IMAGE_SIZE ให้ทำคำสั่งในเงื่อนไขนี้
    if (file.size > MAX_IMAGE_SIZE) {
      // ใส่ เรียก uiText() โดยส่ง “รูปต้องมีขนาดไม่เกิน 5 MB” เป็นข้อความที่แสดงใน status
      status.textContent = uiText('รูปต้องมีขนาดไม่เกิน 5 MB');
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง แล้วเก็บไว้ใน url
    const url = URL.createObjectURL(file);
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // สร้าง Image ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน image
      const image = new Image();
      // กำหนดลิงก์ของ image เป็น ค่าใน url
      image.src = url;
      // เรียก image.decode() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await image.decode();
      // ถ้า image.naturalWidth เป็นค่าว่างหรือ false หรือ image.naturalHeight เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (!image.naturalWidth || !image.naturalHeight) throw new Error(uiText('ไฟล์นี้เปิดเป็นรูปไม่ได้'));
      // เรียก revokeDraftUrl() เพื่อคืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
      revokeDraftUrl(kind);
      // เก็บค่าจาก file ไว้ใน draftAssets[kind]
      draftAssets[kind] = file;
      // เก็บ “” ไว้ใน draftExternalUrls[kind]
      draftExternalUrls[kind] = '';
      // เรียก changedImages.add() โดยส่ง kind
      changedImages.add(kind);
      // เก็บค่าจาก url ไว้ใน draftUrls[kind]
      draftUrls[kind] = url;
      // เรียก renderPreview() เพื่อแสดงภาพตัวอย่างจากรูปปัจจุบันหรือไฟล์ที่เพิ่งเลือก โดยไม่ครอปผิดขนาด
      renderPreview(kind, file, url);
      // ล้างข้อความที่แสดงใน status
      status.textContent = '';
    } catch {
      // คืนหน่วยความจำของรูปชั่วคราวที่ไม่ได้ใช้แล้ว
      URL.revokeObjectURL(url);
      // ใส่ เรียก uiText() โดยส่ง “เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปไฟล์อื่น” เป็นข้อความที่แสดงใน status
      status.textContent = uiText('เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปไฟล์อื่น');
    }
  }

  // ลบรูปจาก draft เท่านั้นจนกว่าจะกดบันทึก
  function removeDraftImage(kind) {
    // ค่าที่รับมา: kind

    // เรียก revokeDraftUrl() เพื่อคืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
    revokeDraftUrl(kind);
    // เก็บ null ไว้ใน draftAssets[kind]
    draftAssets[kind] = null;
    // เก็บ “” ไว้ใน draftExternalUrls[kind]
    draftExternalUrls[kind] = '';
    // เรียก changedImages.add() โดยส่ง kind
    changedImages.add(kind);
    // เรียก renderPreview() เพื่อแสดงภาพตัวอย่างจากรูปปัจจุบันหรือไฟล์ที่เพิ่งเลือก โดยไม่ครอปผิดขนาด
    renderPreview(kind, null);
    // ล้างค่าที่กรอกในช่อง imageInputs[kind]
    imageInputs[kind].value = '';
  }

  // ทิ้ง draft ปัจจุบันและล้าง Object URL ก่อนปิด modal
  function cancelEditProfile() {
    // ถ้า dialog.open เป็นค่าว่างหรือ false หรือ isSaving เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!dialog.open || isSaving) return;
    // เรียก revokeDraftUrl() เพื่อคืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
    revokeDraftUrl('cover');
    // เรียก revokeDraftUrl() เพื่อคืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
    revokeDraftUrl('avatar');
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน draftAssets
    draftAssets = { ...committedAssets };
    // เรียก form.reset()
    form.reset();
    // เรียก clearErrors() เพื่อล้าง error และ aria-invalid ของช่องแก้โปรไฟล์
    clearErrors();
    // ล้างข้อความที่แสดงใน status
    status.textContent = '';
    // ปิดหน้าต่างหรือการเชื่อมต่อ dialog
    dialog.close();
  }

  // ตรวจชื่อเล่นและ Bio ก่อนบันทึก
  function validateDraft() {
    // เรียก clearErrors() เพื่อล้าง error และ aria-invalid ของช่องแก้โปรไฟล์
    clearErrors();
    // ตัดช่องว่างหน้าและหลังข้อความใน nickname.value แล้วเก็บไว้ใน normalizedNickname
    const normalizedNickname = nickname.value.trim();
    // เก็บ null ไว้ใน firstInvalid
    let firstInvalid = null;
    // ถ้า normalizedNickname เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!normalizedNickname) {
      // ใส่ เรียก uiText() โดยส่ง “กรุณากรอกชื่อเล่น” เป็นข้อความที่แสดงใน errors.nickname
      errors.nickname.textContent = uiText('กรุณากรอกชื่อเล่น');
      // ตั้ง errors.nickname.hidden เป็น false เพื่อแสดงส่วนนี้
      errors.nickname.hidden = false;
      // กำหนดคุณสมบัติ “aria-invalid” ของ nickname เป็น “true”
      nickname.setAttribute('aria-invalid', 'true');
      // เก็บค่าจาก nickname ไว้ใน firstInvalid
      firstInvalid = nickname;
    }
    // ถ้า bio.value.length มากกว่า 200 ให้ทำคำสั่งในเงื่อนไขนี้
    if (bio.value.length > 200) {
      // ใส่ เรียก uiText() โดยส่ง “ข้อความแนะนำตัวต้องไม่เกิน 200 ตัวอักษร” เป็นข้อความที่แสดงใน errors.bio
      errors.bio.textContent = uiText('ข้อความแนะนำตัวต้องไม่เกิน 200 ตัวอักษร');
      // ตั้ง errors.bio.hidden เป็น false เพื่อแสดงส่วนนี้
      errors.bio.hidden = false;
      // กำหนดคุณสมบัติ “aria-invalid” ของ bio เป็น “true”
      bio.setAttribute('aria-invalid', 'true');
      // ปรับค่า firstInvalid ด้วย ||= ค่าใน bio
      firstInvalid ||= bio;
    }
    // เรียก getEducationPayload() เพื่อจัดข้อมูลการศึกษาให้อยู่ในรูปแบบที่ API รับ แล้วเก็บผลไว้ใน education
    const education = getEducationPayload(editingProfile || {});
    // เก็บ “” ไว้ใน educationMessage
    let educationMessage = '';
    // ถ้า Number.isInteger(education?.age) เป็นค่าว่างหรือ false หรือ education.age น้อยกว่า 13 หรือ education.age มากกว่า 120 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Number.isInteger(education?.age) || education.age < 13 || education.age > 120) {
      // เรียก uiText() โดยส่ง “อายุต้องอยู่ระหว่าง 13 ถึง 120 ปี” แล้วเก็บผลไว้ใน educationMessage
      educationMessage = uiText('อายุต้องอยู่ระหว่าง 13 ถึง 120 ปี');
    } else if (education?.educationType === 'school' && (!education.schoolName || !education.gradeLevel)) {
      // เรียก uiText() โดยส่ง “กรุณากรอกสถานศึกษาและระดับชั้น” แล้วเก็บผลไว้ใน educationMessage
      educationMessage = uiText('กรุณากรอกสถานศึกษาและระดับชั้น');
    } else if (education?.educationType === 'university' && (!education.universityName || !Number.isInteger(education.universityYear) || education.universityYear < 1 || education.universityYear > 10)) {
      // เรียก uiText() โดยส่ง “กรุณากรอกมหาวิทยาลัยและชั้นปีระหว่าง 1 ถึง 10” แล้วเก็บผลไว้ใน educationMessage
      educationMessage = uiText('กรุณากรอกมหาวิทยาลัยและชั้นปีระหว่าง 1 ถึง 10');
    } else if (!education) {
      // เรียก uiText() โดยส่ง “ไม่พบประเภทการศึกษาที่ Backend รองรับ” แล้วเก็บผลไว้ใน educationMessage
      educationMessage = uiText('ไม่พบประเภทการศึกษาที่ Backend รองรับ');
    }
    // นำค่า educationMessage ไปแสดงเป็นข้อความใน educationError
    educationError.textContent = educationMessage;
    // ถ้า educationMessage มีค่าให้แสดง educationError ถ้าค่าว่างหรือ false ให้ซ่อน
    educationError.hidden = !educationMessage;
    // ถ้า educationMessage เป็นจริงหรือมีค่า และ firstInvalid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (educationMessage && !firstInvalid) firstInvalid = age;
    // ถ้า firstInvalid เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (firstInvalid) firstInvalid.focus();
    // ส่ง ค่าตรงข้ามของ firstInvalid กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return !firstInvalid;
  }

  // จัดข้อมูลการศึกษาให้อยู่ในรูปแบบที่ API รับ
  function getEducationPayload(profile) {
    // ค่าที่รับมา: profile = ข้อมูลโปรไฟล์

    // เก็บ ออบเจ็กต์ที่รวม educationType, age ไว้ใน payload
    const payload = { educationType: profile.educationType, age: Number(age.value) };
    // ถ้า profile.educationType เท่ากับ “school” ให้ทำคำสั่งในเงื่อนไขนี้
    if (profile.educationType === 'school') {
      // ตัดช่องว่างหน้าและหลังข้อความใน document.querySelector('#edit-school-name').value แล้วเก็บไว้ใน payload.schoolName
      payload.schoolName = document.querySelector('#edit-school-name').value.trim();
      // ตัดช่องว่างหน้าและหลังข้อความใน document.querySelector('#edit-grade-level').value แล้วเก็บไว้ใน payload.gradeLevel
      payload.gradeLevel = document.querySelector('#edit-grade-level').value.trim();
    } else if (profile.educationType === 'university') {
      // ตัดช่องว่างหน้าและหลังข้อความใน document.querySelector('#edit-university-name').value แล้วเก็บไว้ใน payload.universityName
      payload.universityName = document.querySelector('#edit-university-name').value.trim();
      // เรียก Number() โดยส่ง document.querySelector('#edit-university-year').value แล้วเก็บผลไว้ใน payload.universityYear
      payload.universityYear = Number(document.querySelector('#edit-university-year').value);
    } else if (profile.educationType === 'general') {
      // ตัดช่องว่างหน้าและหลังข้อความใน document.querySelector('#edit-general-school').value แล้วเก็บไว้ใน schoolName
      const schoolName = document.querySelector('#edit-general-school').value.trim();
      // ถ้า schoolName เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (schoolName) payload.schoolName = schoolName;
    } else return null;
    // ส่งค่าใน payload กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return payload;
  }

  // บันทึกเฉพาะฟิลด์และ Avatar ที่ Backend รองรับ
  async function handleEditProfileSubmit(event) {
    // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ

    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ถ้า isSaving เป็นจริงหรือมีค่า หรือ validateDraft() เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (isSaving || !validateDraft()) return;
    // เก็บ true ไว้ใน isSaving
    isSaving = true;
    // หาส่วนของหน้าเว็บที่ตรงกับ “[type="submit"]” จาก form แล้วเก็บไว้ใน saveButton
    const saveButton = form.querySelector('[type="submit"]');
    // ตั้ง saveButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    saveButton.disabled = true;
    // ตั้ง cancelButton.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    cancelButton.disabled = true;
    // ใส่ เรียก uiText() โดยส่ง “กำลังบันทึกโปรไฟล์…” เป็นข้อความที่แสดงใน status
    status.textContent = uiText('กำลังบันทึกโปรไฟล์…');
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก getEducationPayload() เพื่อจัดข้อมูลการศึกษาให้อยู่ในรูปแบบที่ API รับ แล้วเก็บผลไว้ใน education
      const education = getEducationPayload(editingProfile || {});
      // เรียก window.UniGoAuth.updateMyProfile() โดยส่ง { displayName: nickname.value.trim(), bio: bio.value.trim() || null, ...(education?.educationTy และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAuth.updateMyProfile({
        displayName: nickname.value.trim(),
        bio: bio.value.trim() || null,
        ...(education?.educationType === 'general'
          ? { statusText: document.querySelector('#edit-general-status').value.trim() || null }
          : {}),
      });
      // ถ้า JSON.stringify(education) ไม่เท่ากับ JSON.stringify(initialEducation) ให้ทำคำสั่งในเงื่อนไขนี้
      if (JSON.stringify(education) !== JSON.stringify(initialEducation)) {
        // รอเรียก window.UniGoAuth.completeOnboarding() โดยส่ง education และรอให้เสร็จ แล้วเก็บผลไว้ใน updated
        const updated = await window.UniGoAuth.completeOnboarding(education);
        // เก็บ ค่า updated.profile ไว้ใน editingProfile
        editingProfile = updated.profile;
        // เรียก getEducationPayload() เพื่อจัดข้อมูลการศึกษาให้อยู่ในรูปแบบที่ API รับ แล้วเก็บผลไว้ใน initialEducation
        initialEducation = getEducationPayload(editingProfile);
      }
      // ถ้า changedImages.has('avatar') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (changedImages.has('avatar')) {
        // ถ้า draftAssets.avatar เป็นข้อมูลชนิด Blob ให้ทำคำสั่งในเงื่อนไขนี้
        if (draftAssets.avatar instanceof Blob) await window.UniGoAuth.uploadAvatar(draftAssets.avatar);
        else await window.UniGoAuth.deleteAvatar();
      }
      // ถ้า changedImages.has('cover') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (changedImages.has('cover')) {
        // ถ้า editingProfile?.coverSupported ไม่เท่ากับ true และ editingProfile?.coverSupported ไม่เท่ากับ 1 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (editingProfile?.coverSupported !== true && editingProfile?.coverSupported !== 1) throw new Error(uiText('การบันทึกรูปปกต้องใช้การอัปเกรดฐานข้อมูล 026'));
        // ถ้า draftAssets.cover เป็นข้อมูลชนิด Blob ให้ทำคำสั่งในเงื่อนไขนี้
        if (draftAssets.cover instanceof Blob) await window.UniGoAuth.uploadProfileCover(draftAssets.cover);
        else await window.UniGoAuth.deleteProfileCover();
      }
      // เรียก window.UniGoAuth.getMyProfile() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoAuth.getMyProfile();
      // เรียก profileApi.showStatus() โดยส่ง uiText('บันทึกโปรไฟล์แล้ว')
      profileApi.showStatus(uiText('บันทึกโปรไฟล์แล้ว'));
      // เรียก revokeDraftUrl() เพื่อคืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
      revokeDraftUrl('cover');
      // เรียก revokeDraftUrl() เพื่อคืน Object URL ของ preview เมื่อผู้ใช้เปลี่ยนรูปหรือละทิ้ง draft
      revokeDraftUrl('avatar');
      // ปิดหน้าต่างหรือการเชื่อมต่อ dialog
      dialog.close();
    } catch {
      // ใส่ เรียก uiText() โดยส่ง “บันทึกไม่สำเร็จ ข้อมูลและรูปตัวอย่างยังอยู่ กรุณาลองอีกครั้ง” เป็นข้อความที่แสดงใน status
      status.textContent = uiText('บันทึกไม่สำเร็จ ข้อมูลและรูปตัวอย่างยังอยู่ กรุณาลองอีกครั้ง');
    } finally {
      // เก็บ false ไว้ใน isSaving
      isSaving = false;
      // ตั้ง saveButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      saveButton.disabled = false;
      // ตั้ง cancelButton.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      cancelButton.disabled = false;
    }
  }

  // ปลดล็อกหน้าด้านหลังและคืน focus เมื่อยกเลิกหรือบันทึกสำเร็จ
  function handleDialogClose() {
    // นำออกคลาส “edit-profile-open” ของ document.documentElement เพื่ออัปเดตหน้าตาหรือสถานะ
    document.documentElement.classList.remove('edit-profile-open');
    // ถ้า returnFocus เป็นจริงหรือมีค่า และ document.contains(returnFocus) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    // เก็บ null ไว้ใน returnFocus
    returnFocus = null;
  }

  // เมื่อกดที่ document.querySelector('#open-edit-profile') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#open-edit-profile').addEventListener('click', (event) => openEditProfile(event.currentTarget));
  // เมื่อกดที่ document.querySelector('#choose-cover') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#choose-cover').addEventListener('click', () => imageInputs.cover.click());
  // เมื่อกดที่ document.querySelector('#choose-avatar') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#choose-avatar').addEventListener('click', () => imageInputs.avatar.click());
  // เมื่อกดที่ document.querySelector('#remove-cover') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#remove-cover').addEventListener('click', () => removeDraftImage('cover'));
  // เมื่อกดที่ document.querySelector('#remove-avatar') ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.querySelector('#remove-avatar').addEventListener('click', () => removeDraftImage('avatar'));
  // เมื่อเปลี่ยนค่าที่ imageInputs.cover ให้ทำคำสั่งในฟังก์ชันด้านใน
  imageInputs.cover.addEventListener('change', () => handleImageSelection('cover'));
  // เมื่อเปลี่ยนค่าที่ imageInputs.avatar ให้ทำคำสั่งในฟังก์ชันด้านใน
  imageInputs.avatar.addEventListener('change', () => handleImageSelection('avatar'));
  // เมื่อพิมพ์แก้ข้อมูลที่ nickname ให้ทำคำสั่งในฟังก์ชันด้านใน
  nickname.addEventListener('input', () => {
    // ตั้ง errors.nickname.hidden เป็น true เพื่อซ่อนส่วนนี้
    errors.nickname.hidden = true;
    // เอาคุณสมบัติ “aria-invalid” ออกจาก nickname
    nickname.removeAttribute('aria-invalid');
    // ถ้า draftAssets.avatar เป็นค่าว่างหรือ false และ draftExternalUrls.avatar เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!draftAssets.avatar && !draftExternalUrls.avatar) renderPreview('avatar', null);
  });
  // เมื่อพิมพ์แก้ข้อมูลที่ bio ให้ทำคำสั่งในฟังก์ชันด้านใน
  bio.addEventListener('input', () => { updateBioCount(); errors.bio.hidden = true; bio.removeAttribute('aria-invalid'); });
  // เมื่อกดที่ cancelButton ให้เรียก cancelEditProfile() ต่อ
  cancelButton.addEventListener('click', cancelEditProfile);
  // ไม่ปิดด้วย Escape หรือคลิกพื้นหลัง เพื่อให้ผู้ใช้เลือกยกเลิกหรือบันทึกเอง
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  // เมื่อปิดหน้าต่างที่ dialog ให้เรียก handleDialogClose() ต่อ
  dialog.addEventListener('close', handleDialogClose);
  // เมื่อส่งฟอร์มที่ form ให้เรียก handleEditProfileSubmit() ต่อ
  form.addEventListener('submit', handleEditProfileSubmit);
}());
