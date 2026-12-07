var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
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
  let pageIndex = 0;
  const previous = document.querySelector('#portfolio-page-previous');
  const next = document.querySelector('#portfolio-page-next');
  const pageCount = document.querySelector('#portfolio-page-count');

  // แสดงเพียงหน้าที่เลือก เริ่มจากหน้าปกแล้วตามด้วยรูปภายในพอร์ต
  function showPage() {
    const image = document.createElement('img');
    image.src = objectUrls[pageIndex];
    image.alt = pageIndex === 0 ? uiText('หน้าปกพอร์ตโฟลิโอ') : uiFormat`พอร์ตโฟลิโอหน้า ${pageIndex + 1}`;
    imagesContainer.replaceChildren(image);
    pageCount.textContent = `${pageIndex + 1} / ${objectUrls.length}`;
    previous.disabled = pageIndex === 0;
    next.disabled = pageIndex === objectUrls.length - 1;
  }
  previous.addEventListener('click', () => { pageIndex--; showPage(); });
  next.addEventListener('click', () => { pageIndex++; showPage(); });

  function closeViewer() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('portfolio-modal-open');
    objectUrls.filter((url) => typeof url === 'string' && url.startsWith('blob:')).forEach(URL.revokeObjectURL);
    objectUrls = [];
    imagesContainer.replaceChildren();
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
    document.dispatchEvent(new Event('portfolio:viewer-closed'));
  }

  // เปิดพอร์ตเต็มรูปแบบ พร้อมข้อความเสริมและเนื้อหาที่เลื่อนได้ในหน้าต่าง
  function openViewer(portfolio, opener) {
    const options = window.UniGoPortfolio.options;
    const university = options.universities.find((item) => item.id === portfolio.universityId);
    const faculty = window.UniGoPortfolio.getFaculty(portfolio);
    returnFocus = opener || document.activeElement;
    title.textContent = portfolio.source === 'api' ? (portfolio.title || 'Portfolio') : (university ? university.name : uiText('พอร์ตโฟลิโอ'));
    category.textContent = portfolio.source === 'api' ? (portfolio.visibility === 'public' ? uiText('สาธารณะ') : uiText('ส่วนตัว')) : (faculty ? faculty.name : '');
    caption.textContent = portfolio.source === 'api' ? (portfolio.summary || '') : (portfolio.caption || '');
    caption.hidden = !caption.textContent;
    window.UniGoPortfolio.engagement.open(portfolio);
    imagesContainer.replaceChildren();
    objectUrls.filter((url) => typeof url === 'string' && url.startsWith('blob:')).forEach(URL.revokeObjectURL);
    objectUrls = [];
    const pages = [portfolio.cover, ...(portfolio.images || [])].filter(Boolean);
    objectUrls = pages.map((page) => page instanceof Blob ? URL.createObjectURL(page) : page);
    pageIndex = 0;
    showPage();
    overlay.hidden = false;
    document.body.classList.add('portfolio-modal-open');
    closeButton.focus();
    document.dispatchEvent(new CustomEvent('portfolio:viewer-opened', { detail: portfolio }));
  }

  closeButton.addEventListener('click', closeViewer);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeViewer(); });
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeViewer(); return; }
    const typing = event.target.matches('input, textarea');
    if (!typing && event.key === 'ArrowLeft' && pageIndex > 0) { pageIndex--; showPage(); }
    if (!typing && event.key === 'ArrowRight' && pageIndex < objectUrls.length - 1) { pageIndex++; showPage(); }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => !element.closest('[hidden]'));
    if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  window.UniGoPortfolio.viewer = { open: openViewer, close: closeViewer };
}());
