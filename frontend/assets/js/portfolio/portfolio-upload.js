var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการฟอร์มไฟล์ผลงานและบันทึก Portfolio ผ่าน API
(function () {
  const overlay = document.querySelector('#portfolio-form-overlay');
  const form = document.querySelector('#portfolio-form');
  const openButton = document.querySelector('#open-portfolio-form');
  const closeButton = document.querySelector('#close-portfolio-form');
  const cancelButton = document.querySelector('#cancel-portfolio-form');
  const submitButton = document.querySelector('#submit-portfolio');
  const imagesInput = document.querySelector('#portfolio-images-input');
  const imagesPreview = document.querySelector('#portfolio-images-preview');
  const imagesDropzone = document.querySelector('#portfolio-images-dropzone');
  const universitySelect = document.querySelector('#portfolio-university');
  const facultySelect = document.querySelector('#portfolio-faculty');
  const status = document.querySelector('#portfolio-form-status');
  const categoryFieldset = document.querySelector('#portfolio-category-fieldset');
  const categoryStatus = document.querySelector('#portfolio-category-status');
  const coverStatus = document.querySelector('#portfolio-cover-capability');
  const coverInput = document.querySelector('#portfolio-cover-input');
  const coverPreview = document.querySelector('#portfolio-cover-preview');
  const coverRemoveButton = document.querySelector('#portfolio-cover-remove');
  let targetUniversityEnabled = false;
  let separateCoverEnabled = false;
  coverInput.disabled = true;
  let coverFile = null;
  let removeCover = false;
  let coverPreviewUrl = '';
  const capabilitiesReady = Promise.all([
    window.UniGoPortfolio.catalogReady,
    window.UniGoApi.request('/api/v1/portfolios/capabilities')
  ]).then(([, payload]) => {
    if (!payload?.success || typeof payload.data?.targetUniversity !== 'boolean') throw new Error('capability response unavailable');
    window.UniGoPortfolio.fillSelect(universitySelect, window.UniGoPortfolio.options.universities, uiText('ไม่ระบุมหาวิทยาลัย'));
    window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
    targetUniversityEnabled = payload.data.targetUniversity;
    separateCoverEnabled = payload.data.separateCover;
    window.UniGoPortfolio.capabilities = payload.data;
    categoryFieldset.disabled = !targetUniversityEnabled;
    categoryStatus.textContent = targetUniversityEnabled
      ? uiText('เลือกมหาวิทยาลัยและคณะจากข้อมูลจริงของระบบได้ (ไม่บังคับ)')
      : uiText('ต้องอัปเกรดฐานข้อมูลก่อนบันทึกมหาวิทยาลัยและคณะของพอร์ต');
    coverInput.disabled = !separateCoverEnabled;
    coverInput.previousElementSibling?.setAttribute('aria-disabled', String(!separateCoverEnabled));
    coverStatus.classList.toggle('is-disabled', !separateCoverEnabled);
    coverStatus.querySelector('span').textContent = separateCoverEnabled
      ? uiText('รูปหน้าปกถูกจัดเก็บแยกจากรายการผลงาน')
      : uiText('ใช้รูปผลงานรายการแรกเป็นหน้าปกระหว่างรอการอัปเกรดฐานข้อมูล');
  }).catch(() => {
    categoryStatus.textContent = uiText('โหลดข้อมูลมหาวิทยาลัยหรือสถานะฐานข้อมูลไม่สำเร็จ');
    coverInput.disabled = true;
  });
  universitySelect.addEventListener('change', () => {
    window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
  });
  form.addEventListener('reset', () => {
    queueMicrotask(() => window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true));
  });
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const maxFileBytes = 5 * 1024 * 1024;
  const maxPortfolioImages = 12;
  const maxTotalBytes = 50 * 1024 * 1024;
  let imageFiles = [];
  let pendingItemIds = [];
  let previewUrls = [];
  let opener = null;
  let saving = false;
  let editingPortfolio = null;

  // ล้าง URL ของรูปตัวอย่างก่อนวาดใหม่ เพื่อคืนหน่วยความจำเมื่อเอารูปออก
  function clearPreviewUrls() {
    previewUrls.forEach(URL.revokeObjectURL);
    previewUrls = [];
  }

  function showStatus(message, isError) {
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle('is-error', Boolean(isError));
  }

  function isValidImage(file) {
    if (!allowedTypes.has(file.type)) return uiText('รองรับเฉพาะไฟล์ JPEG, PNG หรือ WebP');
    if (file.size > maxFileBytes) return uiText('ไฟล์แต่ละรูปต้องมีขนาดไม่เกิน 5 MB ตาม API');
    return '';
  }

  function selectedBytes() {
    const size = (file) => file instanceof Blob ? file.size : 0;
    return imageFiles.reduce((total, file) => total + size(file), 0);
  }

  function makePreview(file, index, label) {
    const item = document.createElement('div');
    item.className = 'portfolio-preview-item';
    const image = document.createElement('img');
    image.src = file instanceof Blob ? URL.createObjectURL(file) : file;
    image.alt = label;
    if (file instanceof Blob) previewUrls.push(image.src);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'portfolio-preview-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', uiFormat`ลบ${label}`);
    remove.addEventListener('click', () => { imageFiles.splice(index, 1); renderPreviews(); });
    const order = document.createElement('div');
    order.className = 'portfolio-preview-order';
    const up = document.createElement('button');
    up.type = 'button';
    up.textContent = '↑';
    up.disabled = index === 0;
    up.setAttribute('aria-label', uiFormat`เลื่อน${label}ขึ้น`);
    up.addEventListener('click', () => {
      if (index < 1) return;
      [imageFiles[index - 1], imageFiles[index]] = [imageFiles[index], imageFiles[index - 1]];
      renderPreviews();
    });
    const down = document.createElement('button');
    down.type = 'button';
    down.textContent = '↓';
    down.disabled = index >= imageFiles.length - 1;
    down.setAttribute('aria-label', uiFormat`เลื่อน${label}ลง`);
    down.addEventListener('click', () => {
      if (index >= imageFiles.length - 1) return;
      [imageFiles[index], imageFiles[index + 1]] = [imageFiles[index + 1], imageFiles[index]];
      renderPreviews();
    });
    order.append(up, down);
    item.append(image, remove, order);
    return item;
  }

  function renderPreviews() {
    clearPreviewUrls();
    imagesPreview.replaceChildren();
    imageFiles.forEach((file, index) => imagesPreview.append(makePreview(file, index, uiFormat`รูปผลงานลำดับที่ ${index + 1}`)));
  }

  // รับรูปจาก input หรือพื้นที่ลากวาง พร้อมใช้กฎไฟล์เดียวกันทั้งสองทาง
  function addPortfolioImages(files) {
    if (saving) return;
    const accepted = [];
    const problems = [];
    let totalBytes = selectedBytes();
    Array.from(files).forEach((file) => {
      const error = isValidImage(file);
      if (error) { problems.push(`${file.name}: ${error}`); return; }
      if (imageFiles.length + accepted.length >= maxPortfolioImages) {
        problems.push(uiFormat`เลือกได้ไม่เกิน ${maxPortfolioImages} รูปภายในพอร์ต`);
        return;
      }
      if (totalBytes + file.size > maxTotalBytes) {
        problems.push(uiText('ขนาดรูปผลงานทั้งหมดต้องไม่เกิน 50 MB'));
        return;
      }
      accepted.push(file);
      totalBytes += file.size;
    });
    imageFiles.push(...accepted);
    renderPreviews();
    showStatus(problems.join(' · '), problems.length > 0);
  }

  function closeForm(shouldReset) {
    if (saving) return;
    overlay.querySelectorAll('.portfolio-dropdown').forEach((dropdown) => { dropdown.open = false; });
    overlay.hidden = true;
    document.body.classList.remove('portfolio-modal-open');
    if (shouldReset) resetForm();
    if (opener && document.contains(opener)) opener.focus();
    opener = null;
  }

  function resetForm() {
    form.reset();
    editingPortfolio = null;
    pendingItemIds = [];
    document.querySelector('#portfolio-form-title').textContent = uiText('แชร์พอร์ตโฟลิโอของคุณ');
    submitButton.textContent = uiText('แชร์พอร์ต');
    imageFiles = [];
    coverFile = null;
    removeCover = false;
    coverInput.value = '';
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    coverPreviewUrl = '';
    coverPreview.replaceChildren();
    coverRemoveButton.hidden = true;
    showStatus('', false);
    renderPreviews();
  }

  function openForm() {
    opener = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('portfolio-modal-open');
    document.querySelector('#portfolio-caption').focus();
  }
  // เปิดฟอร์มเดิมพร้อมข้อมูลและไฟล์รูป โดยรักษา id และวันสร้างเดิม
  async function editPortfolio(portfolio) {
    await capabilitiesReady;
    if (saving || !window.UniGoPortfolio.isOwnPortfolio(portfolio)) return;
    resetForm();
    editingPortfolio = portfolio;
    const activeItems = (portfolio.items || []).filter((item) => !item.deletedAt)
      .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder) || String(a.id).localeCompare(String(b.id)));
    imageFiles = activeItems.length
      ? activeItems.map((item) => item.imageUrl).filter(Boolean)
      : [...(portfolio.cover ? [portfolio.cover] : []), ...(portfolio.images || [])];
    pendingItemIds = activeItems.filter((item) => !item.imageUrl).map((item) => String(item.id));
    document.querySelector('#portfolio-caption').value = portfolio.caption || '';
    document.querySelector('#portfolio-summary').value = portfolio.summary || '';
    document.querySelector('#portfolio-visibility').value = portfolio.visibility || 'private';
    const existingCover = portfolio.coverUrl || (!separateCoverEnabled ? portfolio.cover : null);
    if (existingCover) {
      const image = document.createElement('img');
      image.src = existingCover;
      image.alt = uiText('หน้าปกพอร์ตปัจจุบัน');
      coverPreview.replaceChildren(image);
      coverRemoveButton.hidden = !separateCoverEnabled || !portfolio.coverUrl;
    }
    if (targetUniversityEnabled) {
      universitySelect.value = portfolio.universityId ? String(portfolio.universityId) : '';
      universitySelect.dispatchEvent(new Event('change'));
      window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true, portfolio.facultyId);
      facultySelect.dispatchEvent(new Event('change'));
    }
    document.querySelector('#portfolio-form-title').textContent = uiText('แก้ไขพอร์ตโฟลิโอ');
    submitButton.textContent = uiText('บันทึกการแก้ไข');
    renderPreviews();
    window.UniGoPortfolio.viewer.close();
    openForm();
  }
  window.UniGoPortfolio.upload = { edit: editPortfolio };
  document.dispatchEvent(new Event('portfolio:upload-ready'));

  imagesInput.addEventListener('change', () => {
    addPortfolioImages(imagesInput.files);
    imagesInput.value = '';
  });
  coverInput.addEventListener('change', () => {
    const file = coverInput.files?.[0];
    coverInput.value = '';
    if (!file) return;
    const issue = isValidImage(file);
    if (issue) { showStatus(issue, true); return; }
    coverFile = file;
    removeCover = false;
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    coverPreviewUrl = URL.createObjectURL(file);
    const image = document.createElement('img');
    image.src = coverPreviewUrl;
    image.alt = uiText('ตัวอย่างหน้าปกพอร์ต');
    coverPreview.replaceChildren(image);
    coverRemoveButton.hidden = false;
  });
  coverRemoveButton.addEventListener('click', () => {
    coverFile = null;
    removeCover = Boolean(editingPortfolio?.coverUrl);
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    coverPreviewUrl = '';
    coverPreview.replaceChildren();
    coverRemoveButton.hidden = true;
  });
  ['dragenter', 'dragover'].forEach((type) => imagesDropzone.addEventListener(type, (event) => {
    event.preventDefault();
    imagesDropzone.classList.add('is-dragging');
  }));
  ['dragleave', 'drop'].forEach((type) => imagesDropzone.addEventListener(type, (event) => {
    event.preventDefault();
    imagesDropzone.classList.remove('is-dragging');
  }));
  imagesDropzone.addEventListener('drop', (event) => addPortfolioImages(event.dataTransfer.files));
  const coverDropzone = coverInput.previousElementSibling;
  ['dragenter', 'dragover'].forEach((type) => coverDropzone?.addEventListener(type, (event) => {
    event.preventDefault();
    coverDropzone.classList.add('is-dragging');
  }));
  ['dragleave', 'drop'].forEach((type) => coverDropzone?.addEventListener(type, (event) => {
    event.preventDefault();
    coverDropzone.classList.remove('is-dragging');
  }));
  coverDropzone?.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file || saving) return;
    const issue = isValidImage(file);
    if (issue) { showStatus(issue, true); return; }
    coverFile = file;
    removeCover = false;
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    coverPreviewUrl = URL.createObjectURL(file);
    const image = document.createElement('img');
    image.src = coverPreviewUrl;
    image.alt = uiText('ตัวอย่างหน้าปกพอร์ต');
    coverPreview.replaceChildren(image);
    coverRemoveButton.hidden = false;
  });
  imagesDropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); imagesInput.click(); }
  });
  openButton.addEventListener('click', () => {
    if (editingPortfolio) resetForm();
    openForm();
  });
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeForm(false);
  });
  closeButton.addEventListener('click', () => closeForm(false));
  cancelButton.addEventListener('click', () => closeForm(true));
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeForm(false); return; }
    if (event.key !== 'Tab') return;
    const dialog = overlay.querySelector('[role="dialog"]');
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => !element.hidden);
    if (!focusable.length) return;
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus(); }
    else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus(); }
  });

  // ล็อกฟอร์มระหว่างบันทึก และเปิดให้แก้ไขต่อเมื่อบันทึกเสร็จ
  function setSaving(value) {
    saving = value;
    form.querySelectorAll('input, select, textarea, button').forEach((element) => {
      if (!element.closest('.portfolio-category-fieldset')) element.disabled = value;
    });
    if (!value) {
      coverInput.disabled = !separateCoverEnabled;
      facultySelect.disabled = !universitySelect.value;
    }
    closeButton.disabled = value;
  }

  // บันทึกข้อมูลและ Blob ให้เสร็จก่อนเพิ่มการ์ดหรือปิดฟอร์ม
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    if (editingPortfolio && !window.UniGoPortfolio.isOwnPortfolio(editingPortfolio)) return;
    const title = document.querySelector('#portfolio-caption').value.trim();
    if (!title) { showStatus(uiText('กรุณาระบุชื่อพอร์ต'), true); document.querySelector('#portfolio-caption').focus(); return; }
    if (Array.from(title).length > 150) { showStatus(uiText('ชื่อพอร์ตต้องไม่เกิน 150 ตัวอักษรตาม API'), true); return; }
    setSaving(true);
    showStatus(uiText('กำลังบันทึกพอร์ตใน UniGO!…'), false);
    try {
      const portfolio = {
        ...(editingPortfolio || {}),
        id: editingPortfolio?.id,
        author: editingPortfolio?.author || { ...window.UniGoPortfolio.currentUser },
        caption: title,
        summary: document.querySelector('#portfolio-summary').value.trim(),
        visibility: document.querySelector('#portfolio-visibility').value,
        ...(targetUniversityEnabled ? {
          universityId: universitySelect.value || null,
          facultyId: facultySelect.value || null
        } : {}),
        ...(separateCoverEnabled ? { coverFile, removeCover } : {}),
        cover: null,
        pendingItemIds: pendingItemIds.slice(),
        images: imageFiles.slice(),
        createdAt: editingPortfolio ? editingPortfolio.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await window.UniGoPortfolio.storage.save(portfolio);
      await window.UniGoPortfolio.feed.reload();
      setSaving(false);
      closeForm(true);
    } catch (error) {
      setSaving(false);
      showStatus(window.UniGoPortfolio.storage.formatError(error, uiText('บันทึกพอร์ตไม่สำเร็จ ข้อมูลในฟอร์มยังอยู่ กรุณาลองใหม่')), true);
    }
  });
}());
