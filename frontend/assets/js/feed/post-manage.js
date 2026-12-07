var uiText = window.UniGoPreferences?.t || (text => text);
// เมนูจัดการโพสต์ของเรา: แก้ไขผ่านฟอร์มเดิม หรือลบหลังยืนยัน
(function () {
  const posts = document.querySelector('#posts, .profile-column');
  let deleting = false;
  posts.addEventListener('click', async (event) => {
    const button = event.target.closest('.post-edit-button, .post-delete-button');
    if (!button || deleting) return;
    const card = button.closest('.post');
    const post = window.UniGoPublicPosts.find((item) => item.id === card.dataset.id);
    if (!window.UniGoPortfolio.isOwnPost(post)) return;
    card.querySelector('.post-more-menu').hidden = true;
    card.querySelector('.post-more-button').setAttribute('aria-expanded', 'false');
    if (button.classList.contains('post-edit-button')) {
      window.UniGoPostEditor(post);
      return;
    }
    if (!window.confirm(uiText('ต้องการลบโพสต์นี้หรือไม่?'))) return;
    deleting = true;
    try {
      await window.UniGoPostStorage.remove(post.id);
      window.UniGoSaved.remove('post', post.id).catch(() => {});
      document.dispatchEvent(new Event('post:close-detail'));
      card.remove();
      window.UniGoPublicPosts = window.UniGoPublicPosts.filter((item) => item.id !== post.id);
      document.querySelector('#posts-empty, #profile-posts-empty').hidden = window.UniGoPublicPosts.length > 0;
      document.dispatchEvent(new Event('social:post-created'));
    } catch { window.alert(uiText('ลบโพสต์ไม่ได้ กรุณาลองอีกครั้ง')); }
    finally { deleting = false; }
  });
}());
