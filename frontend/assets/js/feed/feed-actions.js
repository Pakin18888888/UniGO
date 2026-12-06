const feedPosts = document.querySelector('#posts');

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
  window.UniGoPostText.refresh(feedPosts);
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
  const comment = window.UniGoPublicProfiles.createComment(window.UniGoProfileStore.getState().profile, text);
  post.querySelector('.comment-list').append(comment);
  post.dataset.comments = Number(post.dataset.comments) + 1;
  post.querySelector('.comment-count').textContent = post.dataset.comments;
  input.value = '';
});
