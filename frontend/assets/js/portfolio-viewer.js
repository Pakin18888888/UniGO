// สร้างหน้าต่างรายละเอียดที่อ่านรูปตามลำดับและคืนโฟกัสเมื่อปิด
(function () {
  const overlay = document.querySelector('#portfolio-viewer-overlay');
  const dialog = document.querySelector('#portfolio-viewer');
  const closeButton = document.querySelector('#close-portfolio-viewer');
  const title = document.querySelector('#portfolio-viewer-title');
  const category = document.querySelector('#portfolio-viewer-category');
  const caption = document.querySelector('#portfolio-viewer-caption');
  const imagesContainer = document.querySelector('#portfolio-viewer-images');
  let returnFocus = null;
  let objectUrls = [];

  function closeViewer() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('portfolio-modal-open');
    objectUrls.forEach(URL.revokeObjectURL);
    objectUrls = [];
    imagesContainer.replaceChildren();
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  // เปิดพอร์ตเต็มรูปแบบ พร้อมข้อความเสริมและเนื้อหาที่เลื่อนได้ในหน้าต่าง
  function openViewer(portfolio, opener) {
    const options = window.UniGoPortfolio.options;
    const university = options.universities.find((item) => item.id === portfolio.universityId);
    const faculty = options.faculties.find((item) => item.id === portfolio.facultyId);
    returnFocus = opener || document.activeElement;
    title.textContent = university ? university.name : 'พอร์ตโฟลิโอ';
    category.textContent = faculty ? faculty.name : '';
    caption.textContent = portfolio.caption || '';
    caption.hidden = !portfolio.caption;
    imagesContainer.replaceChildren();
    objectUrls.forEach(URL.revokeObjectURL);
    objectUrls = [];
    (portfolio.images || []).forEach((blob, index) => {
      const figure = document.createElement('figure');
      const image = document.createElement('img');
      image.src = URL.createObjectURL(blob);
      objectUrls.push(image.src);
      image.alt = `รูปผลงานลำดับที่ ${index + 1}`;
      figure.append(image);
      imagesContainer.append(figure);
    });
    overlay.hidden = false;
    document.body.classList.add('portfolio-modal-open');
    closeButton.focus();
  }

  closeButton.addEventListener('click', closeViewer);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeViewer(); });
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeViewer(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  window.UniGoPortfolio.viewer = { open: openViewer };
}());
