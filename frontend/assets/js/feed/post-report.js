// เปิดเมนูสามจุดและเก็บเหตุผลที่แจ้งปัญหาไว้ในเบราว์เซอร์จนกว่าจะมี Backend
(function () {
  const posts = document.querySelector('#posts, .profile-column');
  const overlay = document.querySelector('#report-overlay');
  const form = document.querySelector('#report-form');
  const status = document.querySelector('#report-status');
  let selectedPost = null;
  let lastButton = null;

  // ปิดเมนูของโพสต์อื่นเมื่อเปิดเมนูใหม่หรือคลิกด้านนอก
  function closeMenus() {
    posts.querySelectorAll('.post-more-menu').forEach((menu) => { menu.hidden = true; });
    posts.querySelectorAll('.post-more-button').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  }

  function closeReport() {
    overlay.hidden = true;
    selectedPost = null;
    if (lastButton) lastButton.focus();
  }

  posts.addEventListener('click', (event) => {
    const more = event.target.closest('.post-more-button');
    if (more) {
      const menu = more.nextElementSibling;
      const willOpen = menu.hidden;
      closeMenus();
      menu.hidden = !willOpen;
      more.setAttribute('aria-expanded', String(willOpen));
      return;
    }
    const report = event.target.closest('.post-report-button');
    if (!report) return;
    selectedPost = report.closest('.post');
    lastButton = selectedPost.querySelector('.post-more-button');
    closeMenus();
    form.reset();
    form.hidden = false;
    status.hidden = true;
    overlay.hidden = false;
    form.querySelector('input[name="reason"]').focus();
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.post-more')) closeMenus();
  });
  document.querySelector('#close-report').addEventListener('click', closeReport);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeReport(); });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!overlay.hidden) closeReport();
    else closeMenus();
  });

  // บันทึกคำรายงานเฉพาะในเครื่อง ไม่แสดงว่าส่งให้ทีมงานแล้ว
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!selectedPost) return;
    const data = new FormData(form);
    const report = {
      postId: selectedPost.dataset.id,
      reason: data.get('reason'),
      detail: String(data.get('detail') || '').trim(),
      createdAt: new Date().toISOString()
    };
    try {
      const reports = JSON.parse(localStorage.getItem('unigo-post-reports') || '[]');
      reports.push(report);
      localStorage.setItem('unigo-post-reports', JSON.stringify(reports));
      form.hidden = true;
      status.textContent = 'บันทึกคำรายงานในเบราว์เซอร์แล้ว ยังไม่ได้ส่งถึงทีมงาน';
    } catch {
      status.textContent = 'บันทึกคำรายงานไม่ได้ กรุณาลองอีกครั้ง';
    }
    status.hidden = false;
  });
}());
