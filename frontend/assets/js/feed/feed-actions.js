(function () {
  'use strict';
  var uiText = window.UniGoPreferences?.t || (text => text);
  const feedPosts = document.querySelector('#posts');
  if (!feedPosts) return;

  function message(post, text) {
    let status = post.querySelector('[data-feed-action-status]');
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
      avatarUrl: comment.author.avatarUrl || ''
    }, comment.content, comment.createdAt);
    row.dataset.commentId = comment.id;
    const verifiedProfile = window.UniGoProfileStore.getVerifiedCurrentProfile();
    const currentId = verifiedProfile?.userId || '';
    if (currentId && currentId === comment.author.id) {
      const controls = document.createElement('div');
      controls.className = 'comment-owner-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.dataset.commentAction = 'edit';
      edit.textContent = uiText('แก้ไข');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.commentAction = 'delete';
      remove.textContent = uiText('ลบ');
      controls.append(edit, remove);
      row.querySelector('.comment-body').append(controls);
    }
    return row;
  }

  async function loadComments(post, cursor) {
    const panel = post.querySelector('.comments');
    const list = panel.querySelector('.comment-list');
    const result = await window.UniGoSocialApi.listComments(post.dataset.id, { limit: 20, cursor });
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
        more.textContent = uiText('โหลดความคิดเห็นเพิ่มเติม');
        list.after(more);
        more.addEventListener('click', async () => {
          more.disabled = true;
          try { await loadComments(post, panel.dataset.cursor); }
          catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้')); }
          finally { more.disabled = false; }
        });
      }
      more.hidden = false;
    } else if (more) more.hidden = true;
    syncCounters(post, { commentCount: Number(post.dataset.comments) });
  }

  feedPosts.addEventListener('click', async (event) => {
    const post = event.target.closest('.post');
    if (!post) return;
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
      panel.hidden = !panel.hidden;
      toggle.querySelector('img').src = panel.hidden ? 'assets/icons/comment.svg' : 'assets/icons/comment-active.svg';
      if (!panel.hidden && panel.dataset.loaded !== 'true') {
        try { await loadComments(post); }
        catch (error) { message(post, error.message || uiText('โหลดความคิดเห็นไม่ได้ กรุณาลองใหม่')); }
      }
      return;
    }
    const commentAction = event.target.closest('[data-comment-action]');
    if (commentAction) {
      const row = commentAction.closest('[data-comment-id]');
      const id = row?.dataset.commentId;
      if (!id) return;
      const action = commentAction.dataset.commentAction;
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
      input.value = '';
      message(post, uiText('ส่งความคิดเห็นแล้ว'));
    } catch (error) {
      message(post, error.message || uiText('ส่งความคิดเห็นไม่ได้ กรุณาลองใหม่'));
    } finally { submit.disabled = false; }
  });
}());
