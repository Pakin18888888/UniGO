const tagsContainer = document.querySelector('#trending-tags');
const feedPosts = document.querySelector('#posts');
const feedSearch = document.querySelector('#feed-search');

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

// ค้นหาเฉพาะโพสต์ที่มีอยู่ในฟีด
function filterPosts() {
  const query = feedSearch.value.trim().toLocaleLowerCase();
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
feedSearch.addEventListener('input', filterPosts);
document.addEventListener('click', (event) => {
  const tag = event.target.closest('.tag, #trending-tags button');
  if (tag) {
    feedSearch.value = tag.textContent;
    filterPosts();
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
    likeButton.textContent = `${liked ? '♥' : '♡'} ${Number(post.dataset.likes) + (liked ? 1 : 0)}`;
  }
  if (event.target.closest('.comment-toggle')) {
    const comments = post.querySelector('.comments');
    comments.hidden = !comments.hidden;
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
  const comment = document.createElement('p');
  comment.textContent = `คุณ: ${text}`;
  post.querySelector('.comment-list').append(comment);
  post.dataset.comments = Number(post.dataset.comments) + 1;
  post.querySelector('.comment-toggle').textContent = `◌ ${post.dataset.comments}`;
  input.value = '';
});
