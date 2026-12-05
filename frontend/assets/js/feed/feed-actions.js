const tagsContainer = document.querySelector('#trending-tags');
const feedPosts = document.querySelector('#posts');

// นับแท็กจากโพสต์ที่ผู้ใช้กดโพสต์แล้วเท่านั้น
function updateTrendingTags() {
  const counts = new Map();
  feedPosts.querySelectorAll('.tag').forEach((tag) => {
    const name = tag.textContent;
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  tagsContainer.replaceChildren();
  [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([name]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    tagsContainer.append(button);
  });
  document.querySelector('#tags-empty').hidden = counts.size > 0;
}
document.addEventListener('social:post-created', updateTrendingTags);
updateTrendingTags();
const feedParams = new URLSearchParams(location.search);
if (feedParams.has('tag')) {
  filterPosts(feedParams.get('tag'));
}
if (feedParams.has('post')) {
  const target = document.getElementById(`post-${feedParams.get('post')}`);
  if (target) { target.classList.add('search-highlight'); target.scrollIntoView({ block: 'center' }); }
}

// ค้นหาเฉพาะโพสต์ที่มีอยู่ในฟีด
function filterPosts(value) {
  const query = value.trim().toLocaleLowerCase();
  let count = 0;
  feedPosts.querySelectorAll('.post').forEach((post) => {
    const matches = post.textContent.toLocaleLowerCase().includes(query);
    post.hidden = !matches;
    if (matches) count++;
  });
  const hasPosts = feedPosts.childElementCount > 0;
  document.querySelector('#posts-empty').hidden = hasPosts || Boolean(query);
  document.querySelector('#no-results').hidden = !query || count > 0;
}
document.addEventListener('click', (event) => {
  const tag = event.target.closest('.tag, #trending-tags button');
  if (tag) {
    filterPosts(tag.textContent);
  }
});

// ถูกใจและแสดงความคิดเห็นในโพสต์ที่ผู้ใช้สร้างในหน้านี้
feedPosts.addEventListener('click', (event) => {
  const post = event.target.closest('.post');
  if (!post) return;
  const likeButton = event.target.closest('.like-button');
  if (likeButton) {
    const liked = likeButton.getAttribute('aria-pressed') !== 'true';
    likeButton.setAttribute('aria-pressed', String(liked));
    likeButton.querySelector('img').src = liked ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
    likeButton.querySelector('.like-count').textContent = Number(post.dataset.likes) + (liked ? 1 : 0);
  }
  if (event.target.closest('.comment-toggle')) {
    const comments = post.querySelector('.comments');
    comments.hidden = !comments.hidden;
    post.querySelector('.comment-toggle img').src = comments.hidden ? 'assets/icons/comment.svg' : 'assets/icons/comment-active.svg';
  }
});

// เพิ่มความคิดเห็นที่ผู้ใช้พิมพ์เองลงใต้โพสต์
feedPosts.addEventListener('submit', (event) => {
  if (!event.target.matches('.comment-form')) return;
  event.preventDefault();
  const input = event.target.querySelector('input');
  const text = input.value.trim();
  if (!text) return;
  const post = event.target.closest('.post');
  // ใช้รูปโปรไฟล์เดียวกับผู้ใช้ในช่องสร้างโพสต์ และแสดงเวลาที่ส่ง
  const comment = document.createElement('div');
  comment.className = 'comment-item';
  const avatar = document.querySelector('.compose .avatar-user').cloneNode(true);
  avatar.classList.add('comment-avatar');
  avatar.setAttribute('aria-hidden', 'true');
  const body = document.createElement('div');
  body.className = 'comment-body';
  const heading = document.createElement('div');
  heading.className = 'comment-heading';
  const name = document.createElement('strong');
  name.textContent = 'คุณ';
  const time = document.createElement('time');
  const now = new Date();
  time.dateTime = now.toISOString();
  time.textContent = 'เมื่อสักครู่';
  time.title = now.toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  const message = document.createElement('p');
  message.textContent = text;
  heading.append(name, time);
  body.append(heading, message);
  comment.append(avatar, body);
  post.querySelector('.comment-list').append(comment);
  post.dataset.comments = Number(post.dataset.comments) + 1;
  post.querySelector('.comment-count').textContent = post.dataset.comments;
  input.value = '';
});
