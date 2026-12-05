// จัดการฟอร์ม ตรวจไฟล์ แสดงตัวอย่าง และบันทึกพอร์ตลงเครื่องก่อนปิดหน้าต่าง
(function () {
  const overlay = document.querySelector('#portfolio-form-overlay');
  const form = document.querySelector('#portfolio-form');
  const openButton = document.querySelector('#open-portfolio-form');
  const closeButton = document.querySelector('#close-portfolio-form');
  const cancelButton = document.querySelector('#cancel-portfolio-form');
  const submitButton = document.querySelector('#submit-portfolio');
  const coverInput = document.querySelector('#portfolio-cover-input');
  const imagesInput = document.querySelector('#portfolio-images-input');
  const coverPreview = document.querySelector('#portfolio-cover-preview');
  const imagesPreview = document.querySelector('#portfolio-images-preview');
  const imagesDropzone = document.querySelector('#portfolio-images-dropzone');
  const universitySelect = document.querySelector('#portfolio-university');
  const facultySelect = document.querySelector('#portfolio-faculty');
  const status = document.querySelector('#portfolio-form-status');
  const options = window.UniGoPortfolio.options;
  window.UniGoPortfolio.fillSelect(universitySelect, options.universities, 'เลือกมหาวิทยาลัย');
  window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
  universitySelect.addEventListener('change', () => {
    window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
  });
  form.addEventListener('reset', () => {
    queueMicrotask(() => window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true));
  });
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const maxFileBytes = 8 * 1024 * 1024;
  const maxPortfolioImages = 12;
  const maxTotalBytes = 50 * 1024 * 1024;
  let coverFile = null;
  let imageFiles = [];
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
    if (!allowedTypes.has(file.type)) return 'รองรับเฉพาะไฟล์ JPEG, PNG หรือ WebP';
    if (file.size > maxFileBytes) return 'ไฟล์แต่ละรูปต้องมีขนาดไม่เกิน 8 MB';
    return '';
  }

  function selectedBytes() {
    return (coverFile ? coverFile.size : 0) + imageFiles.reduce((total, file) => total + file.size, 0);
  }

  function makePreview(file, onRemove, label) {
    const item = document.createElement('div');
    item.className = 'portfolio-preview-item';
    const image = document.createElement('img');
    image.src = URL.createObjectURL(file);
    image.alt = label;
    previewUrls.push(image.src);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'portfolio-preview-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `ลบ${label}`);
    remove.addEventListener('click', onRemove);
    item.append(image, remove);
    return item;
  }

  function renderPreviews() {
    clearPreviewUrls();
    coverPreview.replaceChildren();
    imagesPreview.replaceChildren();
    if (coverFile) coverPreview.append(makePreview(coverFile, () => {
      coverFile = null;
      coverInput.value = '';
      renderPreviews();
    }, 'หน้าปก'));
    imageFiles.forEach((file, index) => imagesPreview.append(makePreview(file, () => {
      imageFiles.splice(index, 1);
      renderPreviews();
    }, `รูปผลงานลำดับที่ ${index + 1}`)));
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
        problems.push(`เลือกได้ไม่เกิน ${maxPortfolioImages} รูปภายในพอร์ต`);
        return;
      }
      if (totalBytes + file.size > maxTotalBytes) {
        problems.push('ขนาดรูปทั้งหมดรวมหน้าปกต้องไม่เกิน 50 MB');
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
    document.querySelector('#portfolio-form-title').textContent = 'แชร์พอร์ตโฟลิโอของคุณ';
    submitButton.textContent = 'แชร์พอร์ต';
    coverFile = null;
    imageFiles = [];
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
  function editPortfolio(portfolio) {
    if (saving || !window.UniGoPortfolio.isOwnPortfolio(portfolio)) return;
    resetForm();
    editingPortfolio = portfolio;
    coverFile = portfolio.cover;
    imageFiles = [...(portfolio.images || [])];
    document.querySelector('#portfolio-caption').value = portfolio.caption || '';
    universitySelect.value = portfolio.universityId;
    window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
    facultySelect.value = window.UniGoPortfolio.getFaculty(portfolio)?.id || '';
    facultySelect.dispatchEvent(new Event('change'));
    universitySelect.dispatchEvent(new Event('change'));
    document.querySelector('#portfolio-form-title').textContent = 'แก้ไขพอร์ตโฟลิโอ';
    submitButton.textContent = 'บันทึกการแก้ไข';
    renderPreviews();
    window.UniGoPortfolio.viewer.close();
    openForm();
  }
  window.UniGoPortfolio.upload = { edit: editPortfolio };
  document.dispatchEvent(new Event('portfolio:upload-ready'));

  // เลือกหน้าปกได้ทั้งจากปุ่มเลือกไฟล์และการลากวาง
  function selectCover(file) {
    if (!file || saving) return;
    const error = isValidImage(file);
    if (error) {
      showStatus(`${file.name}: ${error}`, true);
      coverInput.value = '';
      return;
    }
    const imagesBytes = imageFiles.reduce((total, image) => total + image.size, 0);
    if (file.size + imagesBytes > maxTotalBytes) {
      showStatus('ขนาดรูปทั้งหมดรวมหน้าปกต้องไม่เกิน 50 MB', true);
      coverInput.value = '';
      return;
    }
    coverFile = file;
    showStatus('', false);
    renderPreviews();
  }
  coverInput.addEventListener('change', () => selectCover(coverInput.files[0]));
  const coverDropzone = document.querySelector('.portfolio-cover-drop');
  coverDropzone.addEventListener('dragover', (event) => event.preventDefault());
  coverDropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    if (event.dataTransfer.files.length !== 1) {
      showStatus('กรุณาเลือกหน้าปกครั้งละหนึ่งรูป', true);
      return;
    }
    selectCover(event.dataTransfer.files[0]);
  });
  imagesInput.addEventListener('change', () => {
    addPortfolioImages(imagesInput.files);
    imagesInput.value = '';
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
      element.disabled = value;
    });
    closeButton.disabled = value;
  }

  // บันทึกข้อมูลและ Blob ให้เสร็จก่อนเพิ่มการ์ดหรือปิดฟอร์ม
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    if (editingPortfolio && !window.UniGoPortfolio.isOwnPortfolio(editingPortfolio)) return;
    if (!coverFile) { showStatus('กรุณาเลือกรูปหน้าปกก่อนแชร์', true); coverInput.focus(); return; }
    if (!imageFiles.length) { showStatus('กรุณาเลือกรูปภายในพอร์ตอย่างน้อยหนึ่งรูป', true); imagesDropzone.focus(); return; }
    if (!universitySelect.value || !facultySelect.value) { showStatus('กรุณาเลือกมหาวิทยาลัยและคณะ', true); const missingSelect = !universitySelect.value ? universitySelect : facultySelect;
      overlay.querySelector(`[data-select="${missingSelect.id}"] summary`).focus(); return; }
    if (!window.UniGoPortfolio.getFaculties(universitySelect.value).some((faculty) => faculty.id === facultySelect.value)) {
      showStatus('กรุณาเลือกคณะที่ตรงกับมหาวิทยาลัย', true);
      return;
    }
    setSaving(true);
    showStatus('กำลังบันทึกพอร์ตในอุปกรณ์นี้…', false);
    try {
      const portfolio = {
        ...(editingPortfolio || {}),
        id: editingPortfolio ? editingPortfolio.id : crypto.randomUUID(),
        author: editingPortfolio?.author || { ...window.UniGoPortfolio.currentUser },
        caption: document.querySelector('#portfolio-caption').value.trim(),
        cover: coverFile,
        images: imageFiles.slice(),
        universityId: universitySelect.value,
        facultyId: facultySelect.value,
        createdAt: editingPortfolio ? editingPortfolio.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await window.UniGoPortfolio.storage.save(portfolio);

      window.UniGoPortfolio.feed.addPortfolio(portfolio);
      setSaving(false);
      closeForm(true);
    } catch (error) {
      setSaving(false);
      showStatus(`บันทึกพอร์ตไม่สำเร็จ ข้อมูลในฟอร์มยังอยู่ กรุณาตรวจพื้นที่ว่างแล้วลองอีกครั้ง${error && error.name === 'QuotaExceededError' ? ' (พื้นที่จัดเก็บในอุปกรณ์ไม่เพียงพอ)' : ''}`, true);
    }
  });
}());
