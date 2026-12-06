// แชร์ข้อความโพสต์ด้วยระบบแชร์ของเครื่อง หรือคัดลอกข้อความเมื่อใช้ระบบแชร์ไม่ได้
(function () {
  const posts = document.querySelector('#posts, .profile-column');

  posts.addEventListener('click', async (event) => {
    const button = event.target.closest('.share-button');
    if (!button) return;
    const post = button.closest('.post');
    const text = post.dataset.shareText;
    const url = location.href.split('#')[0];

    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        button.title = 'คัดลอกข้อความโพสต์แล้ว';
      }
      post.dataset.shares = Number(post.dataset.shares) + 1;
      button.querySelector('.share-count').textContent = post.dataset.shares;
      button.querySelector('img').src = 'assets/icons/share-active.svg';
    } catch (error) {
      if (error.name !== 'AbortError') button.title = 'แชร์ไม่สำเร็จ ลองอีกครั้ง';
    }
  });
}());
