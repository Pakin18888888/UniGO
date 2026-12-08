var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// สร้างหน้าต่างรายละเอียดที่อ่านรูปตามลำดับและคืนโฟกัสเมื่อปิด
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer-overlay” จาก document แล้วเก็บไว้ใน overlay
  const overlay = document.querySelector('#portfolio-viewer-overlay');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer” จาก document แล้วเก็บไว้ใน dialog
  const dialog = document.querySelector('#portfolio-viewer');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#close-portfolio-viewer” จาก document แล้วเก็บไว้ใน closeButton
  const closeButton = document.querySelector('#close-portfolio-viewer');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer-title” จาก document แล้วเก็บไว้ใน title
  const title = document.querySelector('#portfolio-viewer-title');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer-category” จาก document แล้วเก็บไว้ใน category
  const category = document.querySelector('#portfolio-viewer-category');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer-caption” จาก document แล้วเก็บไว้ใน caption
  const caption = document.querySelector('#portfolio-viewer-caption');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer-images” จาก document แล้วเก็บไว้ใน imagesContainer
  const imagesContainer = document.querySelector('#portfolio-viewer-images');
  // เก็บ null ไว้ใน returnFocus
  let returnFocus = null;
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน objectUrls
  let objectUrls = [];
  // เก็บ 0 ไว้ใน pageIndex
  let pageIndex = 0;
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-page-previous” จาก document แล้วเก็บไว้ใน previous
  const previous = document.querySelector('#portfolio-page-previous');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-page-next” จาก document แล้วเก็บไว้ใน next
  const next = document.querySelector('#portfolio-page-next');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-page-count” จาก document แล้วเก็บไว้ใน pageCount
  const pageCount = document.querySelector('#portfolio-page-count');

  // แสดงเพียงหน้าที่เลือก เริ่มจากหน้าปกแล้วตามด้วยรูปภายในพอร์ต
  function showPage() {
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
    const image = document.createElement('img');
    // กำหนดลิงก์ของ image เป็น ค่า objectUrls[pageIndex]
    image.src = objectUrls[pageIndex];
    // เก็บ ค่าที่เลือกตามเงื่อนไข pageIndex เท่ากับ 0 ไว้ใน image.alt
    image.alt = pageIndex === 0 ? uiText('หน้าปกพอร์ตโฟลิโอ') : uiFormat`พอร์ตโฟลิโอหน้า ${pageIndex + 1}`;
    // แทนเนื้อหาเดิมของ imagesContainer ด้วย image
    imagesContainer.replaceChildren(image);
    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน pageCount
    pageCount.textContent = `${pageIndex + 1} / ${objectUrls.length}`;
    // เปิดหรือปิด previous ตาม pageIndex === 0
    previous.disabled = pageIndex === 0;
    // เปิดหรือปิด next ตาม pageIndex === objectUrls.length - 1
    next.disabled = pageIndex === objectUrls.length - 1;
  }
  // เมื่อกดที่ previous ให้ทำคำสั่งในฟังก์ชันด้านใน
  previous.addEventListener('click', () => { pageIndex--; showPage(); });
  // เมื่อกดที่ next ให้ทำคำสั่งในฟังก์ชันด้านใน
  next.addEventListener('click', () => { pageIndex++; showPage(); });

  // ปิดตัวดูพอร์ตและคืนลิงก์รูปชั่วคราว
  function closeViewer() {
    // ถ้า overlay.hidden เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (overlay.hidden) return;
    // ตั้ง overlay.hidden เป็น true เพื่อซ่อนส่วนนี้
    overlay.hidden = true;
    // นำออกคลาส “portfolio-modal-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.remove('portfolio-modal-open');
    // ทำคำสั่งด้านในทีละรายการของ objectUrls.filter((url) => typeof url === 'string' && url.startsWith('blob:'))
    objectUrls.filter((url) => typeof url === 'string' && url.startsWith('blob:')).forEach(URL.revokeObjectURL);
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน objectUrls
    objectUrls = [];
    // ล้างเนื้อหาที่อยู่ภายใน imagesContainer
    imagesContainer.replaceChildren();
    // ถ้า returnFocus เป็นจริงหรือมีค่า และ document.contains(returnFocus) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    // เก็บ null ไว้ใน returnFocus
    returnFocus = null;
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('portfolio:viewer-closed'));
  }

  // เปิดพอร์ตเต็มรูปแบบ พร้อมข้อความเสริมและเนื้อหาที่เลื่อนได้ในหน้าต่าง
  function openViewer(portfolio, opener) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต / opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

    // เก็บ ค่า window.UniGoPortfolio.options ไว้ใน options
    const options = window.UniGoPortfolio.options;
    // หาตัวแรกใน options.universities ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน university
    const university = options.universities.find((item) => item.id === portfolio.universityId);
    // เรียก window.UniGoPortfolio.getFaculty() โดยส่ง portfolio แล้วเก็บผลไว้ใน faculty
    const faculty = window.UniGoPortfolio.getFaculty(portfolio);
    // เก็บค่าจาก opener ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า document.activeElement ไว้ใน returnFocus
    returnFocus = opener || document.activeElement;
    // ใส่ ค่าที่เลือกตามเงื่อนไข portfolio.source เท่ากับ “api” เป็นข้อความที่แสดงใน title
    title.textContent = portfolio.source === 'api' ? (portfolio.title || 'Portfolio') : (university ? university.name : uiText('พอร์ตโฟลิโอ'));
    // ใส่ ค่าที่เลือกตามเงื่อนไข portfolio.source เท่ากับ “api” เป็นข้อความที่แสดงใน category
    category.textContent = portfolio.source === 'api' ? '' : (faculty ? faculty.name : '');
    // ถ้า category.textContent มีค่าให้แสดง category ถ้าค่าว่างหรือ false ให้ซ่อน
    category.hidden = !category.textContent;
    // ใส่ ค่าที่เลือกตามเงื่อนไข portfolio.source เท่ากับ “api” เป็นข้อความที่แสดงใน caption
    caption.textContent = portfolio.source === 'api' ? (portfolio.summary || '') : (portfolio.caption || '');
    // ถ้า caption.textContent มีค่าให้แสดง caption ถ้าค่าว่างหรือ false ให้ซ่อน
    caption.hidden = !caption.textContent;
    // เรียก window.UniGoPortfolio.engagement.open() โดยส่ง portfolio
    window.UniGoPortfolio.engagement.open(portfolio);
    // ล้างเนื้อหาที่อยู่ภายใน imagesContainer
    imagesContainer.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ objectUrls.filter((url) => typeof url === 'string' && url.startsWith('blob:'))
    objectUrls.filter((url) => typeof url === 'string' && url.startsWith('blob:')).forEach(URL.revokeObjectURL);
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน objectUrls
    objectUrls = [];
    // คัดรายการใน [portfolio.cover, ...(portfolio.images || [])] ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน pages
    const pages = [portfolio.cover, ...(portfolio.images || [])].filter(Boolean);
    // แปลงแต่ละรายการใน pages แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน objectUrls
    objectUrls = pages.map((page) => page instanceof Blob ? URL.createObjectURL(page) : page);
    // เก็บ 0 ไว้ใน pageIndex
    pageIndex = 0;
    // เรียก showPage() เพื่อแสดงเพียงหน้าที่เลือก เริ่มจากหน้าปกแล้วตามด้วยรูปภายในพอร์ต
    showPage();
    // ตั้ง overlay.hidden เป็น false เพื่อแสดงส่วนนี้
    overlay.hidden = false;
    // เพิ่มคลาส “portfolio-modal-open” ของ document.body เพื่ออัปเดตหน้าตาหรือสถานะ
    document.body.classList.add('portfolio-modal-open');
    // ย้ายจุดกรอกหรือจุดกดไปที่ closeButton เพื่อให้ใช้งานต่อได้ทันที
    closeButton.focus();
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new CustomEvent('portfolio:viewer-opened', { detail: portfolio }));
  }

  // เมื่อกดที่ closeButton ให้เรียก closeViewer() ต่อ
  closeButton.addEventListener('click', closeViewer);
  // เมื่อกดที่ overlay ให้ทำคำสั่งในฟังก์ชันด้านใน
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeViewer(); });
  // เมื่อกดแป้นพิมพ์ที่ overlay ให้ทำคำสั่งในฟังก์ชันด้านใน
  overlay.addEventListener('keydown', (event) => {
    // ถ้า event.key เท่ากับ “Escape” ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.key === 'Escape') { event.preventDefault(); closeViewer(); return; }
    // เรียก event.target.matches() โดยส่ง “input, textarea” แล้วเก็บผลไว้ใน typing
    const typing = event.target.matches('input, textarea');
    // ถ้า typing เป็นค่าว่างหรือ false และ event.key เท่ากับ “ArrowLeft” และ pageIndex มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!typing && event.key === 'ArrowLeft' && pageIndex > 0) { pageIndex--; showPage(); }
    // ถ้า typing เป็นค่าว่างหรือ false และ event.key เท่ากับ “ArrowRight” และ pageIndex น้อยกว่า objectUrls.length - 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!typing && event.key === 'ArrowRight' && pageIndex < objectUrls.length - 1) { pageIndex++; showPage(); }
    // ถ้า event.key ไม่เท่ากับ “Tab” ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'Tab') return;
    // คัดรายการใน Array.from(dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), sel ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน focusable
    const focusable = Array.from(dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((element) => !element.closest('[hidden]'));
    // ถ้า focusable.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
    // เก็บ ค่า focusable[0] ไว้ใน first
    const first = focusable[0];
    // เก็บ ค่า focusable[focusable.length - 1] ไว้ใน last
    const last = focusable[focusable.length - 1];
    // ถ้า event.shiftKey เป็นจริงหรือมีค่า และ document.activeElement เท่ากับ first ให้ทำคำสั่งในเงื่อนไขนี้
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  // เก็บ ออบเจ็กต์ที่รวม open, close ไว้ใน window.UniGoPortfolio.viewer
  window.UniGoPortfolio.viewer = { open: openViewer, close: closeViewer };
}());
