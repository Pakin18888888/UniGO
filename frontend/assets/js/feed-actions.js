// ข้อมูลหัวข้อและสมาชิกเป็นตัวอย่าง จนกว่าจะเชื่อมข้อมูลจริงจากระบบ
const trendingTags = ['พอร์ตโฟลิโอ', 'ชีวิตมหาวิทยาลัย', 'เทคนิคการเรียน', 'การสอบเข้า'];
const tagsContainer = document.querySelector('#trending-tags');
trendingTags.forEach((tag) => { const button = document.createElement('button'); button.type = 'button'; button.textContent = `#${tag}`; tagsContainer.append(button); });
const users = [{ name: 'พิม อาร์.', username: 'pimlRearns' }, { name: 'พิม เค.', username: 'pimlearns' }, { name: 'ไบรท์', username: 'bright' }, { name: 'นีน่า', username: 'nina' }];
const usersContainer = document.querySelector('#suggested-users');
// สุ่มลำดับสมาชิกตัวอย่างทุกครั้งที่เปิดหน้า
users.sort(() => Math.random() - 0.5).forEach((user) => {
  const row = document.createElement('div'); row.className = 'suggestion';
  row.innerHTML = '<div class="avatar"></div><span><strong></strong><small></small></span><button type="button" class="follow-button" aria-pressed="false">ติดตาม</button>';
  row.querySelector('strong').textContent = user.name; row.querySelector('small').textContent = `@${user.username}`; usersContainer.append(row);
});
usersContainer.addEventListener('click', (event) => {
  const button = event.target.closest('.follow-button'); if (!button) return;
  const following = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(following)); button.textContent = following ? 'กำลังติดตาม' : 'ติดตาม';
});

// ค้นหาโพสต์จากข้อความ ชื่อ และ hashtag ในฟีดที่แสดงอยู่
const feedSearch = document.querySelector('#feed-search');
const bookmarkStatus = document.querySelector('#bookmark-status');
function filterPosts() {
  const query = feedSearch.value.trim().toLocaleLowerCase(); let count = 0;
  postsContainer.querySelectorAll('.post').forEach((post) => { const matches = post.textContent.toLocaleLowerCase().includes(query); post.hidden = !matches; if (matches) count++; });
  document.querySelector('#no-results').hidden = count > 0;
}
feedSearch.addEventListener('input', filterPosts);
document.addEventListener('click', (event) => {
  const tag = event.target.closest('.tag, #trending-tags button');
  if (tag) { feedSearch.value = tag.textContent; filterPosts(); }
});

// กดถูกใจ แสดงความคิดเห็น และคัดลอกลิงก์หน้าโพสต์ (ข้อมูลจำลองในหน้านี้)
postsContainer.addEventListener('click', async (event) => {
  const post = event.target.closest('.post'); if (!post) return;
  const bookmarkButton = event.target.closest('.saved-post-bookmark-button');
  if (bookmarkButton) {
    try {
      const saved = profileStore.toggleSavedItem('post', post.dataset.postId);
      bookmarkStatus.textContent = saved ? 'บันทึกโพสต์ไว้แล้ว' : 'ยกเลิกบันทึกโพสต์แล้ว';
    } catch {
      bookmarkStatus.textContent = 'บันทึกการเปลี่ยนแปลงไม่สำเร็จ กรุณาลองอีกครั้ง';
    }
    return;
  }
  if (event.target.closest('.like-button')) {
    const button = event.target.closest('.like-button'); const liked = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(liked)); button.textContent = `${liked ? '♥' : '♡'} ${Number(post.dataset.likes) + (liked ? 1 : 0)}`;
  }
  if (event.target.closest('.comment-toggle')) { const comments = post.querySelector('.comments'); comments.hidden = !comments.hidden; }
  if (event.target.closest('.share-button')) {
    try { await navigator.clipboard.writeText(location.href); event.target.textContent = 'คัดลอกแล้ว'; } catch { event.target.textContent = 'คัดลอก URL จากแถบที่อยู่'; }
  }
});
postsContainer.addEventListener('submit', (event) => {
  if (!event.target.matches('.comment-form')) return;
  event.preventDefault(); const input = event.target.querySelector('input'); const text = input.value.trim(); if (!text) return;
  const post = event.target.closest('.post'); const comment = document.createElement('p'); comment.textContent = `คุณ: ${text}`;
  post.querySelector('.comment-list').append(comment); post.dataset.comments = Number(post.dataset.comments) + 1;
  post.querySelector('.comment-toggle').textContent = `◌ ${post.dataset.comments}`; input.value = '';
});
