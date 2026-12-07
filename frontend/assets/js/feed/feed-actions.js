(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);
  const feedPosts = document.querySelector('#posts');
  if (!feedPosts) return;

  function message(post, text) {
    let status = post.querySelector('[data-feed-action-status]');
    if (!text) { status?.remove(); return; }
    if (!status) {
      status = document.createElement('p');
      status.dataset.feedActionStatus = 'true';
      status.className = 'feed-action-status';
      status.setAttribute('role', 'status');
      post.append(status);
    }
    status.textContent = text;
  }

  function syncCounters(post, values) {
    if (typeof values.likeCount === 'number') {
      post.dataset.likes = String(values.likeCount);
      post.querySelector('.like-count').textContent = String(values.likeCount);
    }
    if (typeof values.commentCount === 'number') {
      post.dataset.comments = String(values.commentCount);
      post.querySelector('.comment-count').textContent = String(values.commentCount);
    }
    const model = window.UniGoPublicPosts.find((item) => item.id === post.dataset.id);
    if (model) {
      if (typeof values.likeCount === 'number') model.likes = values.likeCount;
      if (typeof values.commentCount === 'number') model.comments = values.commentCount;
      if (typeof values.isLikedByMe === 'boolean') model.isLikedByMe = values.isLikedByMe;
      if (typeof values.isCommentedByMe === 'boolean') model.isCommentedByMe = values.isCommentedByMe;
    }
  }

  document.addEventListener('click', (event) => {
    const tag = event.target.closest('.tag, #trending-tags button');
    if (!tag) return;
    const value = tag.dataset.hashtag || tag.textContent.replace(/^#/, '').trim();
    if (!value || !window.UniGoSetFeedFilter) return;
    const url = new URL(location.href);
    url.searchParams.set('tag', value);
    url.searchParams.delete('q');
    history.replaceState(null, '', url);
    window.UniGoSetFeedFilter({ hashtag: value, q: '' });
  });

  function renderComment(comment, post) {
    const row = window.UniGoPublicProfiles.createComment({
      userId: comment.author.id,
      username: comment.author.username,
      displayName: comment.author.displayName,
      avatarUrl: comment.author.avatarUrl || '',
      educationType: comment.author.educationType || ''
    }, comment.content, comment.createdAt);
    row.dataset.commentId = comment.id;
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    const currentId = verifiedProfile?.userId || '';
    const ownComment = currentId && currentId === comment.author.id;
    if (currentId) {
      const controls = document.createElement('div');
      controls.className = 'comment-more';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'comment-more-button';
      toggle.setAttribute('aria-label', uiText('ตัวเลือกความคิดเห็น'));
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = '•••';
      const menu = document.createElement('div');
      menu.className = 'comment-more-menu';
      menu.hidden = true;
      (ownComment ? [['edit', 'แก้ไข'], ['delete', 'ลบ']] : [['report', 'รายงาน']]).forEach(([action, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.commentAction = action;
        button.textContent = uiText(label);
        menu.append(button);
      });
      controls.append(toggle, menu);
      row.append(controls);
    }
    return row;
  }

  async function loadComments(post, cursor, limit = 3) {
    const panel = post.querySelector('.comments');
    const list = panel.querySelector('.comment-list');
    const requestVersion = cursor ? panel.dataset.requestVersion : String(Number(panel.dataset.requestVersion || 0) + 1);
    if (!cursor) panel.dataset.requestVersion = requestVersion;
    const result = await window.UniGoSocialApi.listComments(post.dataset.id, { limit, cursor });
    if (!post.isConnected || panel.dataset.requestVersion !== requestVersion) return;
    if (!cursor) list.replaceChildren();
    result.comments.forEach((item) => list.append(renderComment(item, post)));
    panel.dataset.loaded = 'true';
    panel.dataset.cursor = result.nextCursor || '';
    panel.dataset.hasMore = String(Boolean(result.hasMore));
    let more = panel.querySelector('[data-comment-more]');
    if (result.hasMore && result.nextCursor) {
      if (!more) {
        more = document.createElement('button');
        more.type = 'button';
        more.dataset.commentMore = 'true';
        more.className = 'comment-load-more';
        more.textContent = uiText('ดูความคิดเห็นเพิ่มเติม');
        list.after(more);
        more.addEventListener('click', async () => {
          more.disabled = true;
          try { await loadComments(post, panel.dataset.cursor, 20); }
          catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้')); }
          finally { more.disabled = false; }
        });
      }
      more.hidden = false;
    } else if (more) more.hidden = true;
    syncCounters(post, { commentCount: Number(post.dataset.comments) });
  }

  window.UniGoShowCommentPreview = async (post) => {
    const panel = post.querySelector('.comments');
    panel.hidden = Number(post.dataset.comments) === 0;
    panel.querySelector('.comment-form').hidden = true;
    if (panel.hidden) return;
    try { await loadComments(post, null, 3); }
    catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
  };

  window.UniGoShowAllComments = async (post) => {
    const panel = post.querySelector('.comments');
    panel.hidden = false;
    panel.querySelector('.comment-form').hidden = false;
    try { await loadComments(post, null, 20); }
    catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
  };

  feedPosts.addEventListener('click', async (event) => {
    const post = event.target.closest('.post');
    if (!post) return;
    const commentMore = event.target.closest('.comment-more-button');
    if (commentMore) {
      const menu = commentMore.nextElementSibling;
      const open = menu.hidden;
      feedPosts.querySelectorAll('.comment-more-menu').forEach((item) => { item.hidden = true; });
      feedPosts.querySelectorAll('.comment-more-button').forEach((item) => item.setAttribute('aria-expanded', 'false'));
      menu.hidden = !open;
      commentMore.setAttribute('aria-expanded', String(open));
      return;
    }
    const likeButton = event.target.closest('.like-button');
    if (likeButton) {
      if (likeButton.disabled) return;
      const desired = likeButton.getAttribute('aria-pressed') !== 'true';
      likeButton.disabled = true;
      try {
        const result = await window.UniGoSocialApi.setLike(post.dataset.id, desired);
        likeButton.setAttribute('aria-pressed', String(result.isLikedByMe));
        likeButton.querySelector('img').src = result.isLikedByMe ? 'assets/icons/heart-active.svg' : 'assets/icons/heart.svg';
        syncCounters(post, result);
        message(post, '');
      } catch (error) {
        message(post, error.message || uiText('บันทึกการถูกใจไม่ได้ กรุณาลองใหม่'));
      } finally { likeButton.disabled = false; }
      return;
    }
    const toggle = event.target.closest('.comment-toggle');
    if (toggle) {
      const panel = post.querySelector('.comments');
      panel.hidden = false;
      panel.querySelector('.comment-form').hidden = false;
      if (panel.dataset.loaded !== 'true') {
        try { await loadComments(post, null, post.classList.contains('post-detail-card') ? 20 : 3); }
        catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
      }
      panel.querySelector('.comment-form input').focus();
      return;
    }
    const commentAction = event.target.closest('[data-comment-action]');
    if (commentAction) {
      const row = commentAction.closest('[data-comment-id]');
      const id = row?.dataset.commentId;
      if (!id) return;
      const action = commentAction.dataset.commentAction;
      row.querySelector('.comment-more-menu').hidden = true;
      row.querySelector('.comment-more-button').setAttribute('aria-expanded', 'false');
      if (action === 'report') {
        document.dispatchEvent(new CustomEvent('comment:report', { detail: { post, commentId: id, content: row.querySelector('.comment-body p')?.textContent || '' } }));
        return;
      }
      commentAction.disabled = true;
      try {
        if (action === 'edit') {
          const content = window.prompt(uiText('แก้ไขความคิดเห็น'), row.querySelector('.comment-body p')?.textContent || '');
          if (content === null) return;
          const updated = await window.UniGoSocialApi.updateComment(id, content);
          row.querySelector('.comment-body p').textContent = updated.content;
        } else if (action === 'delete' && window.confirm(uiText('ลบความคิดเห็นนี้หรือไม่?'))) {
          await window.UniGoSocialApi.removeComment(id);
          row.remove();
          syncCounters(post, { commentCount: Math.max(0, Number(post.dataset.comments) - 1) });
          try {
            const updatedPost = await window.UniGoSocialApi.getPost(post.dataset.id);
            post.dataset.commentedByMe = String(updatedPost.isCommentedByMe === true);
            post.querySelector('.comment-toggle img').src = updatedPost.isCommentedByMe ? 'assets/icons/comment-active.svg' : 'assets/icons/comment.svg';
            syncCounters(post, { isCommentedByMe: updatedPost.isCommentedByMe });
          } catch { /* The comment was deleted; the next feed refresh will update the icon. */ }
          if (!post.classList.contains('post-detail-card')) window.UniGoShowCommentPreview(post);
        }
      } catch (error) { message(post, error.message || uiText('บันทึกความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
      finally { commentAction.disabled = false; }
    }
  });

  feedPosts.addEventListener('submit', async (event) => {
    if (!event.target.matches('.comment-form')) return;
    event.preventDefault();
    const form = event.target;
    const input = form.querySelector('input');
    const content = input.value.trim();
    const post = form.closest('.post');
    const submit = form.querySelector('[type="submit"]');
    if (!content || submit.disabled) return;
    submit.disabled = true;
    try {
      const comment = await window.UniGoSocialApi.createComment(post.dataset.id, content);
      const list = post.querySelector('.comment-list');
      list.append(renderComment(comment, post));
      syncCounters(post, { commentCount: Number(post.dataset.comments) + 1 });
      post.querySelector('.comment-toggle img').src = 'assets/icons/comment-active.svg';
      post.dataset.commentedByMe = 'true';
      syncCounters(post, { isCommentedByMe: true });
      input.value = '';
      message(post, '');
      if (!post.classList.contains('post-detail-card')) window.UniGoShowCommentPreview(post);
    } catch (error) {
      message(post, error.message || uiText('ส่งความคิดเห็นไม่ได้ กรุณาลองใหม่'));
    } finally { submit.disabled = false; }
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('.comment-more')) return;
    feedPosts.querySelectorAll('.comment-more-menu').forEach((menu) => { menu.hidden = true; });
    feedPosts.querySelectorAll('.comment-more-button').forEach((button) => button.setAttribute('aria-expanded', 'false'));
  });
}());
