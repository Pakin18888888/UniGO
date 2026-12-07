var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// ย้ายโพสต์ที่เลือกมาแสดงในหน้าต่างรายละเอียด และนำกลับที่เดิมเมื่อปิด
(function () {
  const posts = document.querySelector('#posts, .profile-column');
  const overlay = document.createElement('div');
  overlay.className = 'post-detail-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', uiText('รายละเอียดโพสต์'));
  posts.append(overlay);
  let currentPost = null;
  let placeholder = null;
  let closeButton = null;
  let imageViewer = null;
  let imageGrid = null;
  let returnFocus = null;
  let commentsWereHidden = true;
  let onClose = null;
  let opening = false;

  function closeDetail() {
    if (!currentPost) return;
    closeButton.remove();
    imageViewer?.remove();
    if (imageGrid) imageGrid.hidden = false;
    currentPost.querySelector('.comments').hidden = commentsWereHidden;
    currentPost.classList.remove('post-detail-card');
    currentPost.classList.remove('post-text-detail-card');
    window.UniGoShowCommentPreview?.(currentPost);
    if (placeholder.parentNode || placeholder.parent) placeholder.replaceWith(currentPost);
    else currentPost.remove();
    overlay.hidden = true;
    document.documentElement.classList.remove('post-detail-open');
    window.UniGoPostText?.refresh(currentPost);
    currentPost = null;
    const cleanUp = onClose;
    onClose = null;
    if (cleanUp) cleanUp();
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }
  document.addEventListener('post:close-detail', closeDetail);

  posts.addEventListener('click', (event) => {
    if (event.target.closest('.post-detail-close')) {
      closeDetail();
      return;
    }
  });

  // มีรูปใช้ตัวดูภาพพร้อมโพสต์ ไม่มีรูปแสดงการ์ดโพสต์เต็มในหน้าต่าง
  async function openDetail(event) {
    if (currentPost || opening) return;
    let post = event.target.closest('.post');
    if (!post) return;
    const postHeight = post.getBoundingClientRect().height;
    const requestedId = post.dataset.id;
    opening = true;
    try {
      const confirmed = await window.UniGoSocialApi.getPost(requestedId);
      const freshCard = createPost(confirmed);
      post.replaceWith(freshCard);
      post = freshCard;
    } catch (error) {
      const status = document.createElement('p');
      status.className = 'feed-action-status';
      status.setAttribute('role', 'status');
      status.textContent = error.message || uiText('โหลดรายละเอียดโพสต์ไม่ได้');
      post.append(status);
      opening = false;
      return;
    }
    returnFocus = event.detail.opener || event.target;
    const images = event.detail.images || [];
    let index = event.detail.index || 0;
    onClose = typeof event.detail.onClose === 'function' ? event.detail.onClose : null;
    currentPost = post;
    commentsWereHidden = post.querySelector('.comments').hidden;
    post.querySelector('.comments').hidden = false;
    // คงพื้นที่เดิมของโพสต์ เพื่อไม่ให้โพสต์ด้านล่างเลื่อนขึ้นเมื่อย้ายเข้าป๊อปอัป
    placeholder = document.createElement('div');
    placeholder.className = 'post-detail-placeholder';
    placeholder.style.height = `${postHeight}px`;
    placeholder.setAttribute('aria-hidden', 'true');
    post.before(placeholder);
    closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'post-detail-close';
    closeButton.setAttribute('aria-label', uiText('ปิดรายละเอียดโพสต์'));
    closeButton.textContent = '×';
    post.prepend(closeButton);
    imageGrid = post.querySelector('.post-image-grid');
    imageViewer = null;
    if (images.length && imageGrid) {
      imageGrid.hidden = true;
      imageViewer = document.createElement('div');
      imageViewer.className = 'post-detail-image';
      const image = document.createElement('img');
      image.alt = uiText('รูปภาพในโพสต์');
      const previous = document.createElement('button');
      const next = document.createElement('button');
      previous.type = next.type = 'button';
      previous.className = 'post-detail-previous';
      next.className = 'post-detail-next';
      previous.setAttribute('aria-label', uiText('รูปก่อนหน้า'));
      next.setAttribute('aria-label', uiText('รูปถัดไป'));
      previous.textContent = '‹';
      next.textContent = '›';
      function showImage() {
        image.src = images[index];
        image.alt = uiFormat`รูปภาพที่ ${index + 1} จาก ${images.length}`;
        previous.hidden = index === 0;
        next.hidden = index === images.length - 1;
      }
      previous.addEventListener('click', () => { index--; showImage(); });
      next.addEventListener('click', () => { index++; showImage(); });
      showImage();
      imageViewer.append(image, previous, next);
      post.append(imageViewer);
      post.classList.add('post-detail-card');
    } else {
      post.classList.add('post-text-detail-card');
    }
    overlay.append(post);
    overlay.hidden = false;
    opening = false;
    document.documentElement.classList.add('post-detail-open');
    if (window.UniGoShowAllComments) window.UniGoShowAllComments(post);
    window.UniGoPostText?.refresh(post);
    closeButton.focus({ preventScroll: true });
  }
  posts.addEventListener('post:open-image', openDetail);
  posts.addEventListener('post:open', openDetail);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && currentPost) event.preventDefault();
  });
}());
