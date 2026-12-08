// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   hasPortfolioImage, isValidImage
// แสดงผลและสร้างส่วนหน้าจอ
//   updateSubmitButton, showStatus, showFieldError, makePreview
//   renderCoverPreview, renderPreviews
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   clearPreviewUrls, selectedBytes, resetForm, editPortfolio
// บันทึกและเปลี่ยนข้อมูล
//   addPortfolioImages, setSaving
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   closeForm, openForm

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// จัดการฟอร์มไฟล์ผลงานและบันทึก Portfolio ผ่าน API
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-form-overlay” จาก document แล้วเก็บไว้ใน overlay
  const overlay = document.querySelector('#portfolio-form-overlay');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-form” จาก document แล้วเก็บไว้ใน form
  const form = document.querySelector('#portfolio-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#open-portfolio-form” จาก document แล้วเก็บไว้ใน openButton
  const openButton = document.querySelector('#open-portfolio-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#cancel-portfolio-form” จาก document แล้วเก็บไว้ใน cancelButton
  const cancelButton = document.querySelector('#cancel-portfolio-form');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#submit-portfolio” จาก document แล้วเก็บไว้ใน submitButton
  const submitButton = document.querySelector('#submit-portfolio');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-images-input” จาก document แล้วเก็บไว้ใน imagesInput
  const imagesInput = document.querySelector('#portfolio-images-input');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-images-preview” จาก document แล้วเก็บไว้ใน imagesPreview
  const imagesPreview = document.querySelector('#portfolio-images-preview');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-images-dropzone” จาก document แล้วเก็บไว้ใน imagesDropzone
  const imagesDropzone = document.querySelector('#portfolio-images-dropzone');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-university” จาก document แล้วเก็บไว้ใน universitySelect
  const universitySelect = document.querySelector('#portfolio-university');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-faculty” จาก document แล้วเก็บไว้ใน facultySelect
  const facultySelect = document.querySelector('#portfolio-faculty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-form-status” จาก document แล้วเก็บไว้ใน status
  const status = document.querySelector('#portfolio-form-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-category-fieldset” จาก document แล้วเก็บไว้ใน categoryFieldset
  const categoryFieldset = document.querySelector('#portfolio-category-fieldset');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-category-status” จาก document แล้วเก็บไว้ใน categoryStatus
  const categoryStatus = document.querySelector('#portfolio-category-status');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-cover-capability” จาก document แล้วเก็บไว้ใน coverStatus
  const coverStatus = document.querySelector('#portfolio-cover-capability');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-cover-input” จาก document แล้วเก็บไว้ใน coverInput
  const coverInput = document.querySelector('#portfolio-cover-input');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-cover-preview” จาก document แล้วเก็บไว้ใน coverPreview
  const coverPreview = document.querySelector('#portfolio-cover-preview');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-cover-remove” จาก document แล้วเก็บไว้ใน coverRemoveButton
  const coverRemoveButton = document.querySelector('#portfolio-cover-remove');
  // เก็บ false ไว้ใน targetUniversityEnabled
  let targetUniversityEnabled = false;
  // เก็บ false ไว้ใน separateCoverEnabled
  let separateCoverEnabled = false;
  // ตั้ง coverInput.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  coverInput.disabled = true;
  // เก็บ null ไว้ใน coverFile
  let coverFile = null;
  // เก็บ false ไว้ใน removeCover
  let removeCover = false;
  // เก็บ “” ไว้ใน coverPreviewUrl
  let coverPreviewUrl = '';
  // เรียก Promise.all([ window.UniGoPortfolio.catalogReady, window.UniGoApi.request('/api/v1/portfolios/c.catch() โดยส่ง () => { categoryStatus.hidden = false; categoryStatus.textContent = uiText('โหลดข้อมูลมหาวิทยาล แล้วเก็บผลไว้ใน capabilitiesReady
  const capabilitiesReady = Promise.all([
    window.UniGoPortfolio.catalogReady,
    window.UniGoApi.request('/api/v1/portfolios/capabilities')
  ]).then(([, payload]) => {
    // ถ้า payload?.success เป็นค่าว่างหรือ false หรือ typeof payload.data?.targetUniversity ไม่เท่ากับ “boolean” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!payload?.success || typeof payload.data?.targetUniversity !== 'boolean') throw new Error('capability response unavailable');
    // เรียก window.UniGoPortfolio.fillSelect() โดยส่ง universitySelect, window.UniGoPortfolio.options.universities, uiText('เลือกมหาวิทยาลัย')
    window.UniGoPortfolio.fillSelect(universitySelect, window.UniGoPortfolio.options.universities, uiText('เลือกมหาวิทยาลัย'));
    // เรียก window.UniGoPortfolio.updateFacultySelect() โดยส่ง facultySelect, universitySelect.value, true
    window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
    // เก็บ ค่า payload.data.targetUniversity ไว้ใน targetUniversityEnabled
    targetUniversityEnabled = payload.data.targetUniversity;
    // เก็บ ค่า payload.data.separateCover ไว้ใน separateCoverEnabled
    separateCoverEnabled = payload.data.separateCover;
    // เก็บ ค่า payload.data ไว้ใน window.UniGoPortfolio.capabilities
    window.UniGoPortfolio.capabilities = payload.data;
    // เปิดหรือปิด categoryFieldset ตาม ค่าตรงข้ามของ targetUniversityEnabled
    categoryFieldset.disabled = !targetUniversityEnabled;
    // กำหนดว่าจะแสดงหรือซ่อน categoryStatus ตาม ค่าใน targetUniversityEnabled
    categoryStatus.hidden = targetUniversityEnabled;
    // ใส่ ค่าที่เลือกตามเงื่อนไข targetUniversityEnabled เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน categoryStatus
    categoryStatus.textContent = targetUniversityEnabled
      ? uiText('เลือกมหาวิทยาลัยที่ยื่นพอร์ต (จำเป็น) และคณะ (ไม่บังคับ)')
      : uiText('ต้องอัปเกรดฐานข้อมูลก่อนบันทึกมหาวิทยาลัยและคณะของพอร์ต');
    // เปิดหรือปิด coverInput ตาม ค่าตรงข้ามของ separateCoverEnabled
    coverInput.disabled = !separateCoverEnabled;
    coverInput.previousElementSibling?.setAttribute('aria-disabled', String(!separateCoverEnabled));
    // สลับคลาส “is-disabled” ของ coverStatus เพื่ออัปเดตหน้าตาหรือสถานะ
    coverStatus.classList.toggle('is-disabled', !separateCoverEnabled);
    // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-cover-status” จาก document แล้วเก็บไว้ใน coverMessage
    const coverMessage = document.querySelector('#portfolio-cover-status');
    // กำหนดว่าจะแสดงหรือซ่อน coverMessage ตาม ค่าใน separateCoverEnabled
    coverMessage.hidden = separateCoverEnabled;
    // ใส่ ค่าที่เลือกตามเงื่อนไข separateCoverEnabled เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน coverMessage
    coverMessage.textContent = separateCoverEnabled
      ? uiText('รูปหน้าปกถูกจัดเก็บแยกจากรายการผลงาน')
      : uiText('ใช้รูปผลงานรายการแรกเป็นหน้าปกระหว่างรอการอัปเกรดฐานข้อมูล');
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  }).catch(() => {
    // ตั้ง categoryStatus.hidden เป็น false เพื่อแสดงส่วนนี้
    categoryStatus.hidden = false;
    // ใส่ เรียก uiText() โดยส่ง “โหลดข้อมูลมหาวิทยาลัยหรือสถานะฐานข้อมูลไม่สำเร็จ” เป็นข้อความที่แสดงใน categoryStatus
    categoryStatus.textContent = uiText('โหลดข้อมูลมหาวิทยาลัยหรือสถานะฐานข้อมูลไม่สำเร็จ');
    // ตั้ง coverInput.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    coverInput.disabled = true;
  });
  // เมื่อเปลี่ยนค่าที่ universitySelect ให้ทำคำสั่งในฟังก์ชันด้านใน
  universitySelect.addEventListener('change', () => {
    // เรียก window.UniGoPortfolio.updateFacultySelect() โดยส่ง facultySelect, universitySelect.value, true
    window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true);
    // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
    showFieldError(universitySelect, universitySelect.value ? '' : uiText('กรุณาเลือกมหาวิทยาลัย'));
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  });
  // เมื่อเกิดเหตุการณ์ resetที่ form ให้ทำคำสั่งในฟังก์ชันด้านใน
  form.addEventListener('reset', () => {
    // เรียก queueMicrotask() โดยส่ง () => window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true)
    queueMicrotask(() => window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true));
  });
  // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowedTypes
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  // เก็บ 5 * 1024 * 1024 ไว้ใน maxFileBytes
  const maxFileBytes = 5 * 1024 * 1024;
  // เก็บ 12 ไว้ใน maxPortfolioImages
  const maxPortfolioImages = 12;
  // เก็บ 50 * 1024 * 1024 ไว้ใน maxTotalBytes
  const maxTotalBytes = 50 * 1024 * 1024;
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน imageFiles
  let imageFiles = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน pendingItemIds
  let pendingItemIds = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน previewUrls
  let previewUrls = [];
  // เก็บ null ไว้ใน opener
  let opener = null;
  // เก็บ false ไว้ใน saving
  let saving = false;
  // เก็บ null ไว้ใน editingPortfolio
  let editingPortfolio = null;

  // เช็กว่าพอร์ตมีรูปหน้าปกหรือรูปผลงานแล้ว
  function hasPortfolioImage() {
    // ส่ง imageFiles.length > 0 ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Boolean() โดยส่ง coverFile ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Boolean() โดยส่ง editingPortfolio?.coverUrl && !removeCover กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return imageFiles.length > 0 || Boolean(coverFile)
      || Boolean(editingPortfolio?.coverUrl && !removeCover);
  }

  // เปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
  function updateSubmitButton() {
    // ตัดช่องว่างหน้าและหลังข้อความใน titleInput.value แล้วเก็บไว้ใน title
    const title = titleInput.value.trim();
    submitButton.disabled = saving || !targetUniversityEnabled || !title
      || Array.from(title).length > 150 || !universitySelect.value || !hasPortfolioImage();
  }

  // ล้าง URL ของรูปตัวอย่างก่อนวาดใหม่ เพื่อคืนหน่วยความจำเมื่อเอารูปออก
  function clearPreviewUrls() {
    // ทำคำสั่งด้านในทีละรายการของ previewUrls
    previewUrls.forEach(URL.revokeObjectURL);
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน previewUrls
    previewUrls = [];
  }

  // แสดงข้อความแจ้งผลให้ผู้ใช้เห็น
  function showStatus(message, isError) {
    // ค่าที่รับมา: message = ข้อความที่จะใช้แจ้งผล / isError = ระบุว่าเป็นข้อผิดพลาดหรือข้อความทั่วไป

    // นำค่า message ไปแสดงเป็นข้อความใน status
    status.textContent = message;
    // ถ้า message มีค่าให้แสดง status ถ้าค่าว่างหรือ false ให้ซ่อน
    status.hidden = !message;
    // สลับคลาส “is-error” ของ status เพื่ออัปเดตหน้าตาหรือสถานะ
    status.classList.toggle('is-error', Boolean(isError));
  }

  // แจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
  function showFieldError(input, message) {
    // ค่าที่รับมา: input = ช่องกรอกที่จะตรวจ / message = ข้อความที่จะใช้แจ้งผล

    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน errorId
    const errorId = `${input.id}-error`;
    // หาส่วนของหน้าเว็บที่ตรงกับ errorId จาก document แล้วเก็บไว้ใน error
    let error = document.getElementById(errorId);
    // เก็บ ค่าที่เลือกตามเงื่อนไข input.type เท่ากับ “file” ไว้ใน field
    const field = input.type === 'file' ? form.querySelector(`label[for="${input.id}"]`)
      : input === universitySelect ? form.querySelector('[data-select="portfolio-university"]') : input;
    // ถ้า error เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!error) {
      // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน error
      error = document.createElement('p');
      // เก็บค่าจาก errorId ไว้ใน error.id
      error.id = errorId;
      // กำหนดคลาสให้ error เพื่อใช้จัดหน้าตาด้วย CSS
      error.className = 'portfolio-field-error';
      // กำหนดคุณสมบัติ “role” ของ error เป็น “alert”
      error.setAttribute('role', 'alert');
      // เรียก field.insertAdjacentElement() โดยส่ง “afterend”, error
      field.insertAdjacentElement('afterend', error);
    }
    // นำค่า message ไปแสดงเป็นข้อความใน error
    error.textContent = message;
    // ถ้า message มีค่าให้แสดง error ถ้าค่าว่างหรือ false ให้ซ่อน
    error.hidden = !message;
    // สลับคลาส “is-invalid” ของ field เพื่ออัปเดตหน้าตาหรือสถานะ
    field.classList.toggle('is-invalid', Boolean(message));
    // ถ้า message เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (message) {
      // กำหนดคุณสมบัติ “aria-invalid” ของ input เป็น “true”
      input.setAttribute('aria-invalid', 'true');
      // กำหนดคุณสมบัติ “aria-describedby” ของ input เป็น errorId
      input.setAttribute('aria-describedby', errorId);
    } else {
      // เอาคุณสมบัติ “aria-invalid” ออกจาก input
      input.removeAttribute('aria-invalid');
      // เอาคุณสมบัติ “aria-describedby” ออกจาก input
      input.removeAttribute('aria-describedby');
    }
  }

  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-caption” จาก document แล้วเก็บไว้ใน titleInput
  const titleInput = document.querySelector('#portfolio-caption');
  // เมื่อพิมพ์แก้ข้อมูลที่ titleInput ให้ทำคำสั่งในฟังก์ชันด้านใน
  titleInput.addEventListener('input', () => {
    // ถ้า titleInput.value.trim() เป็นจริงหรือมีค่า และ Array.from(titleInput.value.trim()).length ไม่เกิน 150 ให้ทำคำสั่งในเงื่อนไขนี้
    if (titleInput.value.trim() && Array.from(titleInput.value.trim()).length <= 150) {
      // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
      showFieldError(titleInput, '');
    }
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  });

  // ตรวจประเภทและขนาดของรูปก่อนรับไฟล์
  function isValidImage(file) {
    // ค่าที่รับมา: file = ไฟล์ที่เลือก

    // ถ้า allowedTypes.has(file.type) เป็นค่าว่างหรือ false ให้ส่ง uiText('รองรับเฉพาะไฟล์ JPEG, PNG หรือ WebP') กลับไปทันที
    if (!allowedTypes.has(file.type)) return uiText('รองรับเฉพาะไฟล์ JPEG, PNG หรือ WebP');
    // ถ้า file.size มากกว่า maxFileBytes ให้ส่ง uiText('ไฟล์แต่ละรูปต้องมีขนาดไม่เกิน 5 MB ตาม API') กลับไปทันที
    if (file.size > maxFileBytes) return uiText('ไฟล์แต่ละรูปต้องมีขนาดไม่เกิน 5 MB ตาม API');
    // ส่ง “” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return '';
  }

  // รวมขนาดไฟล์รูปที่เลือกไว้
  function selectedBytes() {
    // อ่านขนาดไฟล์ โดยไม่นับรูปที่เป็นลิงก์เดิม
    const size = (file) => file instanceof Blob ? file.size : 0;
    // ส่ง นำค่าจากแต่ละรายการใน imageFiles มารวมเป็นผลเดียว กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return imageFiles.reduce((total, file) => total + size(file), 0);
  }

  // สร้างภาพย่อพร้อมปุ่มลบและปรับลำดับ
  function makePreview(file, index, label) {
    // ค่าที่รับมา: file = ไฟล์ที่เลือก / index = ลำดับรายการ / label = ข้อความหัวข้อ

    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน item
    const item = document.createElement('div');
    // กำหนดคลาสให้ item เพื่อใช้จัดหน้าตาด้วย CSS
    item.className = 'portfolio-preview-item';
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement('img');
    // กำหนดลิงก์ของ image เป็น ค่าที่เลือกตามเงื่อนไข file เป็นข้อมูลชนิด Blob
    image.src = file instanceof Blob ? URL.createObjectURL(file) : file;
    // เก็บค่าจาก label ไว้ใน image.alt
    image.alt = label;
    // ถ้า file เป็นข้อมูลชนิด Blob ให้ทำคำสั่งในเงื่อนไขนี้
    if (file instanceof Blob) previewUrls.push(image.src);
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน remove
    const remove = document.createElement('button');
    // เปลี่ยนชนิดของ remove เป็น “button”
    remove.type = 'button';
    // กำหนดคลาสให้ remove เพื่อใช้จัดหน้าตาด้วย CSS
    remove.className = 'portfolio-preview-remove';
    // ใส่ “×” เป็นข้อความที่แสดงใน remove
    remove.textContent = '×';
    // กำหนดคุณสมบัติ “aria-label” ของ remove เป็น uiFormat`ลบ${label}`
    remove.setAttribute('aria-label', uiFormat`ลบ${label}`);
    // เมื่อกดที่ remove ให้ทำคำสั่งในฟังก์ชันด้านใน
    remove.addEventListener('click', () => { imageFiles.splice(index, 1); renderPreviews(); });
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน order
    const order = document.createElement('div');
    // กำหนดคลาสให้ order เพื่อใช้จัดหน้าตาด้วย CSS
    order.className = 'portfolio-preview-order';
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน up
    const up = document.createElement('button');
    // เปลี่ยนชนิดของ up เป็น “button”
    up.type = 'button';
    // ใส่ “↑” เป็นข้อความที่แสดงใน up
    up.textContent = '↑';
    // เปิดหรือปิด up ตาม index === 0
    up.disabled = index === 0;
    // กำหนดคุณสมบัติ “aria-label” ของ up เป็น uiFormat`เลื่อน${label}ขึ้น`
    up.setAttribute('aria-label', uiFormat`เลื่อน${label}ขึ้น`);
    // เมื่อกดที่ up ให้ทำคำสั่งในฟังก์ชันด้านใน
    up.addEventListener('click', () => {
      // ถ้า index น้อยกว่า 1 ให้จบฟังก์ชันตรงนี้
      if (index < 1) return;
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน [imageFiles[index - 1], imageFiles[index]]
      [imageFiles[index - 1], imageFiles[index]] = [imageFiles[index], imageFiles[index - 1]];
      // เรียก renderPreviews() เพื่อวาดภาพย่อของรูปผลงานที่เลือกทั้งหมด
      renderPreviews();
    });
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน down
    const down = document.createElement('button');
    // เปลี่ยนชนิดของ down เป็น “button”
    down.type = 'button';
    // ใส่ “↓” เป็นข้อความที่แสดงใน down
    down.textContent = '↓';
    // เปิดหรือปิด down ตาม index >= imageFiles.length - 1
    down.disabled = index >= imageFiles.length - 1;
    // กำหนดคุณสมบัติ “aria-label” ของ down เป็น uiFormat`เลื่อน${label}ลง`
    down.setAttribute('aria-label', uiFormat`เลื่อน${label}ลง`);
    // เมื่อกดที่ down ให้ทำคำสั่งในฟังก์ชันด้านใน
    down.addEventListener('click', () => {
      // ถ้า index ไม่น้อยกว่า imageFiles.length - 1 ให้จบฟังก์ชันตรงนี้
      if (index >= imageFiles.length - 1) return;
      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน [imageFiles[index], imageFiles[index + 1]]
      [imageFiles[index], imageFiles[index + 1]] = [imageFiles[index + 1], imageFiles[index]];
      // เรียก renderPreviews() เพื่อวาดภาพย่อของรูปผลงานที่เลือกทั้งหมด
      renderPreviews();
    });
    // เพิ่ม up, down ลงใน order
    order.append(up, down);
    // เพิ่ม image, remove, order ลงใน item
    item.append(image, remove, order);
    // ส่งค่าใน item กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return item;
  }

  // แสดงหน้าปกเป็นภาพย่อพร้อมปุ่มลบเหมือนรูปผลงาน
  function renderCoverPreview(image, canRemove) {
    // ค่าที่รับมา: image = รูปที่จะใช้ / canRemove

    // ตั้ง coverPreview.hidden เป็น false เพื่อแสดงส่วนนี้
    coverPreview.hidden = false;
    // ถ้า canRemove มีค่าให้แสดง coverRemoveButton ถ้าค่าว่างหรือ false ให้ซ่อน
    coverRemoveButton.hidden = !canRemove;
    // แทนเนื้อหาเดิมของ coverPreview ด้วย image, coverRemoveButton
    coverPreview.replaceChildren(image, coverRemoveButton);
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  }

  // วาดภาพย่อของรูปผลงานที่เลือกทั้งหมด
  function renderPreviews() {
    // เรียก clearPreviewUrls() เพื่อล้าง URL ของรูปตัวอย่างก่อนวาดใหม่ เพื่อคืนหน่วยความจำเมื่อเอารูปออก
    clearPreviewUrls();
    // ล้างเนื้อหาที่อยู่ภายใน imagesPreview
    imagesPreview.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ imageFiles
    imageFiles.forEach((file, index) => imagesPreview.append(makePreview(file, index, uiFormat`รูปผลงานลำดับที่ ${index + 1}`)));
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  }

  // รับรูปจาก input หรือพื้นที่ลากวาง พร้อมใช้กฎไฟล์เดียวกันทั้งสองทาง
  function addPortfolioImages(files) {
    // ค่าที่รับมา: files = ไฟล์ที่เลือกทั้งหมด

    // รับได้ทั้งเลือกไฟล์และลากวาง จึงตรวจประเภท ขนาด และจำนวนด้วยกฎชุดเดียวกัน

    if (saving) return;
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน accepted
    const accepted = [];
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน problems
    const problems = [];
    // เรียก selectedBytes() เพื่อรวมขนาดไฟล์รูปที่เลือกไว้ แล้วเก็บผลไว้ใน totalBytes
    let totalBytes = selectedBytes();
    // ทำคำสั่งด้านในทีละรายการของ Array.from(files)
    Array.from(files).forEach((file) => {
      // เรียก isValidImage() เพื่อตรวจประเภทและขนาดของรูปก่อนรับไฟล์ แล้วเก็บผลไว้ใน error
      const error = isValidImage(file);
      // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (error) { problems.push(`${file.name}: ${error}`); return; }
      // ถ้า imageFiles.length + accepted.length ไม่น้อยกว่า maxPortfolioImages ให้ทำคำสั่งในเงื่อนไขนี้
      if (imageFiles.length + accepted.length >= maxPortfolioImages) {
        // เพิ่ม uiFormat`เลือกได้ไม่เกิน ${maxPortfolioImages} รูปภายในพอร์ต` ต่อท้ายรายการ problems
        problems.push(uiFormat`เลือกได้ไม่เกิน ${maxPortfolioImages} รูปภายในพอร์ต`);
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // ถ้า totalBytes + file.size มากกว่า maxTotalBytes ให้ทำคำสั่งในเงื่อนไขนี้
      if (totalBytes + file.size > maxTotalBytes) {
        // เพิ่ม uiText('ขนาดรูปผลงานทั้งหมดต้องไม่เกิน 50 MB') ต่อท้ายรายการ problems
        problems.push(uiText('ขนาดรูปผลงานทั้งหมดต้องไม่เกิน 50 MB'));
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // เพิ่ม file ต่อท้ายรายการ accepted
      accepted.push(file);
      // ปรับค่า totalBytes ด้วย += ค่า file.size
      totalBytes += file.size;
    });
    // เพิ่ม ...accepted ต่อท้ายรายการ imageFiles
    imageFiles.push(...accepted);
    // เรียก renderPreviews() เพื่อวาดภาพย่อของรูปผลงานที่เลือกทั้งหมด
    renderPreviews();
    // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
    showFieldError(imagesInput, problems.join(' · '));
  }

  // ปิดฟอร์มและล้างร่างเมื่อระบุให้รีเซ็ต
  function closeForm(shouldReset) {
    // ค่าที่รับมา: shouldReset

    // ถ้า saving เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (saving) return;
    // ทำคำสั่งด้านในทีละรายการของ overlay.querySelectorAll('.portfolio-dropdown')
    overlay.querySelectorAll('.portfolio-dropdown').forEach((dropdown) => { dropdown.open = false; });
    // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
    overlay.hidden = true;
    // นำออกคลาส “portfolio-modal-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.remove('portfolio-modal-open');
    // ถ้า shouldReset เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (shouldReset) resetForm();
    // ถ้า opener เป็นจริงหรือมีค่า และ document.contains(opener) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (opener && document.contains(opener)) opener.focus();
    // เก็บ null ไว้ใน opener
    opener = null;
  }

  // คืนค่าฟอร์มและล้างไฟล์ชั่วคราว
  function resetForm() {
    // ล้างเฉพาะข้อมูลร่างในหน้าต่างนี้ ไม่ลบพอร์ตที่บันทึกไปแล้ว

    form.reset();
    // ทำคำสั่งด้านในทีละรายการของ [titleInput, universitySelect, coverInput, imagesInput]
    [titleInput, universitySelect, coverInput, imagesInput].forEach((input) => showFieldError(input, ''));
    // เก็บ null ไว้ใน editingPortfolio
    editingPortfolio = null;
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน pendingItemIds
    pendingItemIds = [];
    // ใส่ เรียก uiText() โดยส่ง “แชร์พอร์ตโฟลิโอของคุณ” เป็นข้อความที่แสดงใน document.querySelector('#portfolio-form-title')
    document.querySelector('#portfolio-form-title').textContent = uiText('แชร์พอร์ตโฟลิโอของคุณ');
    // ใส่ เรียก uiText() โดยส่ง “แชร์พอร์ต” เป็นข้อความที่แสดงใน submitButton
    submitButton.textContent = uiText('แชร์พอร์ต');
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน imageFiles
    imageFiles = [];
    // เก็บ null ไว้ใน coverFile
    coverFile = null;
    // เก็บ false ไว้ใน removeCover
    removeCover = false;
    // ล้างค่าที่กรอกในช่อง coverInput
    coverInput.value = '';
    // ถ้า coverPreviewUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    // เก็บ “” ไว้ใน coverPreviewUrl
    coverPreviewUrl = '';
    // ล้างเนื้อหาที่อยู่ภายใน coverPreview
    coverPreview.replaceChildren();
    // ตั้ง coverPreview.hidden เป็น true เพื่อซ่อนส่วนนี้
    coverPreview.hidden = true;
    // ตั้ง coverRemoveButton.hidden เป็น true เพื่อซ่อนส่วนนี้
    coverRemoveButton.hidden = true;
    // เรียก showStatus() เพื่อแสดงข้อความแจ้งผลให้ผู้ใช้เห็น
    showStatus('', false);
    // เรียก renderPreviews() เพื่อวาดภาพย่อของรูปผลงานที่เลือกทั้งหมด
    renderPreviews();
  }

  // เปิดฟอร์มแชร์พอร์ตและล็อกพื้นหลัง
  function openForm() {
    // เก็บ ค่า document.activeElement ไว้ใน opener
    opener = document.activeElement;
    // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.hidden = false;
    // เพิ่มคลาส “portfolio-modal-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.add('portfolio-modal-open');
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
    // ย้ายจุดกรอกหรือจุดกดไปที่ document.querySelector('#portfolio-caption') เพื่อให้ใช้งานต่อได้ทันที
    document.querySelector('#portfolio-caption').focus();
  }
  // เปิดฟอร์มเดิมพร้อมข้อมูลและไฟล์รูป โดยรักษา id และวันสร้างเดิม
  async function editPortfolio(portfolio) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต

    // รอข้อมูลตัวเลือกให้พร้อมก่อนเติมคณะ และใช้ id เดิมเพื่อให้เป็นการแก้พอร์ต ไม่ใช่สร้างพอร์ตใหม่

    await capabilitiesReady;
    // ถ้า saving เป็นจริงหรือมีค่า หรือ window.UniGoPortfolio.isOwnPortfolio(portfolio) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (saving || !window.UniGoPortfolio.isOwnPortfolio(portfolio)) return;
    // เรียก resetForm() เพื่อคืนค่าฟอร์มและล้างไฟล์ชั่วคราว
    resetForm();
    // เก็บค่าจาก portfolio ไว้ใน editingPortfolio
    editingPortfolio = portfolio;
    // เก็บ เรียงลำดับ (portfolio.items || []).filter((item) => !item.deletedAt) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน activeItems
    const activeItems = (portfolio.items || []).filter((item) => !item.deletedAt)
      .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder) || String(a.id).localeCompare(String(b.id)));
    // เก็บ ค่าที่เลือกตามเงื่อนไข activeItems.length เป็นจริงหรือมีค่า ไว้ใน imageFiles
    imageFiles = activeItems.length
      ? activeItems.map((item) => item.imageUrl).filter(Boolean)
      : [...(portfolio.cover ? [portfolio.cover] : []), ...(portfolio.images || [])];
    // แปลงแต่ละรายการใน activeItems.filter((item) => !item.imageUrl) แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน pendingItemIds
    pendingItemIds = activeItems.filter((item) => !item.imageUrl).map((item) => String(item.id));
    // เติมค่าของช่อง document.querySelector('#portfolio-caption') ด้วย ค่า portfolio.caption ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#portfolio-caption').value = portfolio.caption || '';
    // เติมค่าของช่อง document.querySelector('#portfolio-summary') ด้วย ค่า portfolio.summary ถ้าเป็นค่าว่างหรือ false จึงใช้ “”
    document.querySelector('#portfolio-summary').value = portfolio.summary || '';
    // เก็บ ค่า portfolio.coverUrl ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าที่เลือกตามเงื่อนไข separateCoverEnabled เป็นค่าว่างหรือ false ไว้ใน existingCover
    const existingCover = portfolio.coverUrl || (!separateCoverEnabled ? portfolio.cover : null);
    // ถ้า existingCover เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (existingCover) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดลิงก์ของ image เป็น ค่าใน existingCover
      image.src = existingCover;
      // เรียก uiText() โดยส่ง “หน้าปกพอร์ตปัจจุบัน” แล้วเก็บผลไว้ใน image.alt
      image.alt = uiText('หน้าปกพอร์ตปัจจุบัน');
      // เรียก renderCoverPreview() เพื่อแสดงหน้าปกเป็นภาพย่อพร้อมปุ่มลบเหมือนรูปผลงาน
      renderCoverPreview(image, separateCoverEnabled && Boolean(portfolio.coverUrl));
    }
    // ถ้า targetUniversityEnabled เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (targetUniversityEnabled) {
      // เติมค่าของช่อง universitySelect ด้วย ค่าที่เลือกตามเงื่อนไข portfolio.universityId เป็นจริงหรือมีค่า
      universitySelect.value = portfolio.universityId ? String(portfolio.universityId) : '';
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก universitySelect ทำงานต่อ
      universitySelect.dispatchEvent(new Event('change'));
      // เรียก window.UniGoPortfolio.updateFacultySelect() โดยส่ง facultySelect, universitySelect.value, true
      window.UniGoPortfolio.updateFacultySelect(facultySelect, universitySelect.value, true, portfolio.facultyId);
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก facultySelect ทำงานต่อ
      facultySelect.dispatchEvent(new Event('change'));
    }
    // ใส่ เรียก uiText() โดยส่ง “แก้ไขพอร์ตโฟลิโอ” เป็นข้อความที่แสดงใน document.querySelector('#portfolio-form-title')
    document.querySelector('#portfolio-form-title').textContent = uiText('แก้ไขพอร์ตโฟลิโอ');
    // ใส่ เรียก uiText() โดยส่ง “บันทึกการแก้ไข” เป็นข้อความที่แสดงใน submitButton
    submitButton.textContent = uiText('บันทึกการแก้ไข');
    // เรียก renderPreviews() เพื่อวาดภาพย่อของรูปผลงานที่เลือกทั้งหมด
    renderPreviews();
    // ปิดหน้าต่างหรือการเชื่อมต่อ window.UniGoPortfolio.viewer
    window.UniGoPortfolio.viewer.close();
    // เรียก openForm() เพื่อเปิดฟอร์มแชร์พอร์ตและล็อกพื้นหลัง
    openForm();
  }
  // เก็บ ออบเจ็กต์ที่รวม edit ไว้ใน window.UniGoPortfolio.upload
  window.UniGoPortfolio.upload = { edit: editPortfolio };
  // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
  document.dispatchEvent(new Event('portfolio:upload-ready'));

  // เมื่อเปลี่ยนค่าที่ imagesInput ให้ทำคำสั่งในฟังก์ชันด้านใน
  imagesInput.addEventListener('change', () => {
    // เรียก addPortfolioImages() เพื่อรับรูปจาก input หรือพื้นที่ลากวาง พร้อมใช้กฎไฟล์เดียวกันทั้งสองทาง
    addPortfolioImages(imagesInput.files);
    // ล้างค่าที่กรอกในช่อง imagesInput
    imagesInput.value = '';
  });
  // เมื่อเปลี่ยนค่าที่ coverInput ให้ทำคำสั่งในฟังก์ชันด้านใน
  coverInput.addEventListener('change', () => {
    // เก็บ coverInput.files?.[0] ไว้ใน file
    const file = coverInput.files?.[0];
    // ล้างค่าที่กรอกในช่อง coverInput
    coverInput.value = '';
    // ถ้า file เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!file) return;
    // เรียก isValidImage() เพื่อตรวจประเภทและขนาดของรูปก่อนรับไฟล์ แล้วเก็บผลไว้ใน issue
    const issue = isValidImage(file);
    // ถ้า issue เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (issue) { showFieldError(coverInput, issue); return; }
    // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
    showFieldError(coverInput, '');
    // เก็บค่าจาก file ไว้ใน coverFile
    coverFile = file;
    // เก็บ false ไว้ใน removeCover
    removeCover = false;
    // ถ้า coverPreviewUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    // สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง แล้วเก็บไว้ใน coverPreviewUrl
    coverPreviewUrl = URL.createObjectURL(file);
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement('img');
    // กำหนดลิงก์ของ image เป็น ค่าใน coverPreviewUrl
    image.src = coverPreviewUrl;
    // เรียก uiText() โดยส่ง “ตัวอย่างหน้าปกพอร์ต” แล้วเก็บผลไว้ใน image.alt
    image.alt = uiText('ตัวอย่างหน้าปกพอร์ต');
    // เรียก renderCoverPreview() เพื่อแสดงหน้าปกเป็นภาพย่อพร้อมปุ่มลบเหมือนรูปผลงาน
    renderCoverPreview(image, true);
  });
  // เมื่อกดที่ coverRemoveButton ให้ทำคำสั่งในฟังก์ชันด้านใน
  coverRemoveButton.addEventListener('click', () => {
    // เก็บ null ไว้ใน coverFile
    coverFile = null;
    // เรียก Boolean() โดยส่ง editingPortfolio?.coverUrl แล้วเก็บผลไว้ใน removeCover
    removeCover = Boolean(editingPortfolio?.coverUrl);
    // ถ้า coverPreviewUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    // เก็บ “” ไว้ใน coverPreviewUrl
    coverPreviewUrl = '';
    // ล้างเนื้อหาที่อยู่ภายใน coverPreview
    coverPreview.replaceChildren();
    // ตั้ง coverPreview.hidden เป็น true เพื่อซ่อนส่วนนี้
    coverPreview.hidden = true;
    // ตั้ง coverRemoveButton.hidden เป็น true เพื่อซ่อนส่วนนี้
    coverRemoveButton.hidden = true;
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  });
  // ทำคำสั่งด้านในทีละรายการของ ['dragenter', 'dragover']
  ['dragenter', 'dragover'].forEach((type) => imagesDropzone.addEventListener(type, (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เพิ่มคลาส “is-dragging” ของ imagesDropzone เพื่ออัปเดตหน้าตาหรือสถานะ
    imagesDropzone.classList.add('is-dragging');
  }));
  // ทำคำสั่งด้านในทีละรายการของ ['dragleave', 'drop']
  ['dragleave', 'drop'].forEach((type) => imagesDropzone.addEventListener(type, (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // นำออกคลาส “is-dragging” ของ imagesDropzone เพื่ออัปเดตหน้าตาหรือสถานะ
    imagesDropzone.classList.remove('is-dragging');
  }));
  // เมื่อเกิดเหตุการณ์ dropที่ imagesDropzone ให้ทำคำสั่งในฟังก์ชันด้านใน
  imagesDropzone.addEventListener('drop', (event) => addPortfolioImages(event.dataTransfer.files));
  // เก็บ ค่า coverInput.previousElementSibling ไว้ใน coverDropzone
  const coverDropzone = coverInput.previousElementSibling;
  // ทำคำสั่งด้านในทีละรายการของ ['dragenter', 'dragover']
  ['dragenter', 'dragover'].forEach((type) => coverDropzone?.addEventListener(type, (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // เพิ่มคลาส “is-dragging” ของ coverDropzone เพื่ออัปเดตหน้าตาหรือสถานะ
    coverDropzone.classList.add('is-dragging');
  }));
  // ทำคำสั่งด้านในทีละรายการของ ['dragleave', 'drop']
  ['dragleave', 'drop'].forEach((type) => coverDropzone?.addEventListener(type, (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // นำออกคลาส “is-dragging” ของ coverDropzone เพื่ออัปเดตหน้าตาหรือสถานะ
    coverDropzone.classList.remove('is-dragging');
  }));
  coverDropzone?.addEventListener('drop', (event) => {
    // เก็บ event.dataTransfer?.files?.[0] ไว้ใน file
    const file = event.dataTransfer?.files?.[0];
    // ถ้า file เป็นค่าว่างหรือ false หรือ saving เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!file || saving) return;
    // เรียก isValidImage() เพื่อตรวจประเภทและขนาดของรูปก่อนรับไฟล์ แล้วเก็บผลไว้ใน issue
    const issue = isValidImage(file);
    // ถ้า issue เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (issue) { showFieldError(coverInput, issue); return; }
    // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
    showFieldError(coverInput, '');
    // เก็บค่าจาก file ไว้ใน coverFile
    coverFile = file;
    // เก็บ false ไว้ใน removeCover
    removeCover = false;
    // ถ้า coverPreviewUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    // สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง แล้วเก็บไว้ใน coverPreviewUrl
    coverPreviewUrl = URL.createObjectURL(file);
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement('img');
    // กำหนดลิงก์ของ image เป็น ค่าใน coverPreviewUrl
    image.src = coverPreviewUrl;
    // เรียก uiText() โดยส่ง “ตัวอย่างหน้าปกพอร์ต” แล้วเก็บผลไว้ใน image.alt
    image.alt = uiText('ตัวอย่างหน้าปกพอร์ต');
    // เรียก renderCoverPreview() เพื่อแสดงหน้าปกเป็นภาพย่อพร้อมปุ่มลบเหมือนรูปผลงาน
    renderCoverPreview(image, true);
  });
  // เมื่อกดแป้นพิมพ์ที่ imagesDropzone ให้ทำคำสั่งในฟังก์ชันด้านใน
  imagesDropzone.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Enter” หรือ event.key เท่ากับ “ ” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); imagesInput.click(); }
  });
  // เมื่อกดที่ openButton ให้ทำคำสั่งในฟังก์ชันด้านใน
  openButton.addEventListener('click', () => {
    // ถ้า editingPortfolio เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (editingPortfolio) resetForm();
    // เรียก openForm() เพื่อเปิดฟอร์มแชร์พอร์ตและล็อกพื้นหลัง
    openForm();
  });
  // เมื่อกดที่ cancelButton ให้ทำคำสั่งในฟังก์ชันด้านใน
  cancelButton.addEventListener('click', () => closeForm(true));
  // เมื่อกดแป้นพิมพ์ที่ overlay ให้ทำคำสั่งในฟังก์ชันด้านใน
  overlay.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { event.preventDefault(); return; }
    // ถ้า event.key ไม่เท่ากับ “Tab” ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'Tab') return;
    // หาส่วนของหน้าเว็บที่ตรงกับ “[role="dialog"]” จาก overlay แล้วเก็บไว้ใน dialog
    const dialog = overlay.querySelector('[role="dialog"]');
    // คัดรายการใน Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([ ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน focusable
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => !element.hidden);
    // ถ้า focusable.length เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!focusable.length) return;
    // ถ้า event.shiftKey เป็นจริงหรือมีค่า และ document.activeElement เท่ากับ focusable[0] ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus(); }
    else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus(); }
  });

  // ล็อกฟอร์มระหว่างบันทึก และเปิดให้แก้ไขต่อเมื่อบันทึกเสร็จ
  function setSaving(value) {
    // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

    // ป้องกันกดซ้ำระหว่างส่งไฟล์ เมื่อจบงานค่อยคืนสถานะช่องตามความพร้อมจริงของระบบ

    saving = value;
    // ทำคำสั่งด้านในทีละรายการของ form.querySelectorAll('input, select, textarea, button')
    form.querySelectorAll('input, select, textarea, button').forEach((element) => {
      // ถ้า element.closest('.portfolio-category-fieldset') เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!element.closest('.portfolio-category-fieldset')) element.disabled = value;
    });
    // ถ้า value เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!value) {
      // เปิดหรือปิด coverInput ตาม ค่าตรงข้ามของ separateCoverEnabled
      coverInput.disabled = !separateCoverEnabled;
      // เปิดหรือปิด facultySelect ตาม ค่าตรงข้ามของ universitySelect.value
      facultySelect.disabled = !universitySelect.value;
    }
    // เรียก updateSubmitButton() เพื่อเปิดปุ่มแชร์เมื่อข้อมูลจำเป็นครบ และระบบพร้อมบันทึกมหาวิทยาลัย
    updateSubmitButton();
  }

  // บันทึกข้อมูลและ Blob ให้เสร็จก่อนเพิ่มการ์ดหรือปิดฟอร์ม
  form.addEventListener('submit', async (event) => {
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // ถ้า saving เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (saving) return;
    // ถ้า editingPortfolio เป็นจริงหรือมีค่า และ window.UniGoPortfolio.isOwnPortfolio(editingPortfolio) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (editingPortfolio && !window.UniGoPortfolio.isOwnPortfolio(editingPortfolio)) return;
    // ตัดช่องว่างหน้าและหลังข้อความใน document.querySelector('#portfolio-caption').value แล้วเก็บไว้ใน title
    const title = document.querySelector('#portfolio-caption').value.trim();
    // เก็บ ค่าที่เลือกตามเงื่อนไข title เป็นค่าว่างหรือ false ไว้ใน titleError
    const titleError = !title ? uiText('กรุณาระบุชื่อพอร์ต')
      : Array.from(title).length > 150 ? uiText('ชื่อพอร์ตต้องไม่เกิน 150 ตัวอักษร') : '';
    // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
    showFieldError(titleInput, titleError);
    // ถ้า titleError เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (titleError) { showStatus('', false); titleInput.focus(); return; }
    // ถ้า targetUniversityEnabled เป็นค่าว่างหรือ false หรือ universitySelect.value เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!targetUniversityEnabled || !universitySelect.value) {
      // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
      showFieldError(universitySelect, uiText('กรุณาเลือกมหาวิทยาลัย'));
      // ย้ายจุดกรอกหรือจุดกดไปที่ form.querySelector('[data-select="portfolio-university"] summary') เพื่อให้ใช้งานต่อได้ทันที
      form.querySelector('[data-select="portfolio-university"] summary').focus();
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า hasPortfolioImage() เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!hasPortfolioImage()) {
      // เรียก showFieldError() เพื่อแจ้งข้อผิดพลาดใต้ช่องที่ต้องแก้ และเชื่อมข้อความให้โปรแกรมอ่านหน้าจอ
      showFieldError(imagesInput, uiText('กรุณาเพิ่มรูปหน้าปกหรือรูปผลงานอย่างน้อย 1 รูป'));
      // ย้ายจุดกรอกหรือจุดกดไปที่ imagesDropzone เพื่อให้ใช้งานต่อได้ทันที
      imagesDropzone.focus();
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เรียก setSaving() เพื่อล็อกฟอร์มระหว่างบันทึก และเปิดให้แก้ไขต่อเมื่อบันทึกเสร็จ
    setSaving(true);
    // เรียก showStatus() เพื่อแสดงข้อความแจ้งผลให้ผู้ใช้เห็น
    showStatus(uiText('กำลังบันทึกพอร์ตใน UniGO!…'), false);
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ ออบเจ็กต์ที่รวม id, author, caption, summary, visibility, cover และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน portfolio
      const portfolio = {
        ...(editingPortfolio || {}),
        id: editingPortfolio?.id,
        author: editingPortfolio?.author || { ...window.UniGoPortfolio.currentUser },
        caption: title,
        summary: document.querySelector('#portfolio-summary').value.trim(),
        visibility: 'public',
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
      // เรียก window.UniGoPortfolio.storage.save() โดยส่ง portfolio และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoPortfolio.storage.save(portfolio);
      // เรียก window.UniGoPortfolio.feed.reload() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoPortfolio.feed.reload();
      // เรียก setSaving() เพื่อล็อกฟอร์มระหว่างบันทึก และเปิดให้แก้ไขต่อเมื่อบันทึกเสร็จ
      setSaving(false);
      // เรียก closeForm() เพื่อปิดฟอร์มและล้างร่างเมื่อระบุให้รีเซ็ต
      closeForm(true);
    } catch (error) {
      // เรียก setSaving() เพื่อล็อกฟอร์มระหว่างบันทึก และเปิดให้แก้ไขต่อเมื่อบันทึกเสร็จ
      setSaving(false);
      // เรียก showStatus() เพื่อแสดงข้อความแจ้งผลให้ผู้ใช้เห็น
      showStatus(window.UniGoPortfolio.storage.formatError(error, uiText('บันทึกพอร์ตไม่สำเร็จ ข้อมูลในฟอร์มยังอยู่ กรุณาลองใหม่')), true);
    }
  });
}());
