// ย้ายโพสต์ที่เลือกมาแสดงในหน้าต่างรายละเอียด และนำกลับที่เดิมเมื่อปิด
(function () {
  const posts = document.querySelector('#posts');
  const overlay = document.createElement('div');
  overlay.className = 'post-detail-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'รายละเอียดโพสต์');
  posts.append(overlay);
  let currentPost = null;
  let placeholder = null;
  let closeButton = null;
  let imageViewer = null;
  let imageGrid = null;
  let returnFocus = null;
  let commentsWereHidden = true;

  function closeDetail() {
    if (!currentPost) return;
    closeButton.remove();
    imageViewer.remove();
    imageGrid.hidden = false;
    currentPost.querySelector('.comments').hidden = commentsWereHidden;
    currentPost.classList.remove('post-detail-card');
    placeholder.replaceWith(currentPost);
    overlay.hidden = true;
    currentPost = null;
    if (returnFocus) returnFocus.focus();
  }
  document.addEventListener('post:close-detail', closeDetail);

  posts.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('.post-detail-close')) {
      closeDetail();
      return;
    }
  });

  // เปิดเฉพาะเมื่อกดรูป และแสดงรูปที่เลือกพร้อมปุ่มเลื่อนภาพ
  posts.addEventListener('post:open-image', (event) => {
    if (currentPost) return;
    const post = event.target.closest('.post');
    if (!post) return;
    returnFocus = event.target;
    const images = event.detail.images;
    let index = event.detail.index;
    currentPost = post;
    commentsWereHidden = post.querySelector('.comments').hidden;
    post.querySelector('.comments').hidden = false;
    placeholder = document.createComment('ตำแหน่งโพสต์');
    post.before(placeholder);
    closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'post-detail-close';
    closeButton.setAttribute('aria-label', 'ปิดรายละเอียดโพสต์');
    closeButton.textContent = '×';
    post.prepend(closeButton);
    imageGrid = post.querySelector('.post-image-grid');
    imageGrid.hidden = true;
    imageViewer = document.createElement('div');
    imageViewer.className = 'post-detail-image';
    const image = document.createElement('img');
    image.alt = 'รูปภาพในโพสต์';
    const previous = document.createElement('button');
    const next = document.createElement('button');
    previous.type = next.type = 'button';
    previous.className = 'post-detail-previous';
    next.className = 'post-detail-next';
    previous.setAttribute('aria-label', 'รูปก่อนหน้า');
    next.setAttribute('aria-label', 'รูปถัดไป');
    previous.textContent = '‹';
    next.textContent = '›';
    function showImage() {
      image.src = images[index];
      image.alt = `รูปภาพที่ ${index + 1} จาก ${images.length}`;
      previous.hidden = index === 0;
      next.hidden = index === images.length - 1;
    }
    previous.addEventListener('click', () => { index--; showImage(); });
    next.addEventListener('click', () => { index++; showImage(); });
    showImage();
    imageViewer.append(image, previous, next);
    post.append(imageViewer);
    post.classList.add('post-detail-card');
    overlay.append(post);
    overlay.hidden = false;
    closeButton.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && currentPost && document.querySelector('#report-overlay').hidden) closeDetail();
  });
}());
