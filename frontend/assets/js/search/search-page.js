(async function () {
  'use strict';
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  var uiText = window.UniGoPreferences?.t || (text => text);
  const params = new URLSearchParams(location.search);
  const query = (params.get('q') || '').trim();
  const id = params.get('id');
  const hashtagName = params.get('name');
  const requestedType = params.get('type') || 'all';
  const type = Object.prototype.hasOwnProperty.call(window.UniGoSearch.types, requestedType) || requestedType === 'all' ? requestedType : 'all';
  const description = document.querySelector('#search-page-description');
  const posts = document.querySelector('#posts');
  const portfolioResults = document.querySelector('#search-portfolio-results');
  const other = document.querySelector('#search-other-results');
  const categories = document.querySelector('#search-page-categories');
  const pagination = document.createElement('div');
  pagination.className = 'search-page-pagination';
  other.after(pagination);
  document.querySelector('#global-search-input').value = query;
  let paginationState = {};

  Object.entries({ all: uiText('ทั้งหมด'), ...window.UniGoSearch.types }).forEach(([key, label]) => {
    const link = document.createElement('a');
    link.className = 'search-page-category';
    link.href = 'Search.html?q=' + encodeURIComponent(query) + '&type=' + encodeURIComponent(key);
    link.textContent = label;
    if (key === type) link.setAttribute('aria-current', 'page');
    categories.append(link);
  });

  function show(text) { description.textContent = text; }
  function hideNonPosts() { posts.hidden = true; portfolioResults.hidden = true; }
  function appendItems(items) {
    items.forEach((item) => {
      const row = resultLink(item.href, item.title, item.detail, item.type);
      if (item.type === 'people' && item.person?.avatarUrl) {
        const avatar = document.createElement('img');
        avatar.className = 'search-result-avatar';
        avatar.src = item.person.avatarUrl;
        avatar.alt = '';
        row.prepend(avatar);
      }
      other.append(row);
    });
  }
  function renderPagination(pageInfo) {
    paginationState = { ...paginationState, ...(pageInfo || {}) };
    pagination.replaceChildren();
    Object.entries(paginationState).forEach(([kind, page]) => {
      if (!page?.hasMore || !page.nextCursor) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'primary-button';
      const labels = { people: uiText('สมาชิก'), post: uiText('โพสต์'), hashtag: uiText('แฮชแท็ก'), portfolio: uiText('พอร์ต'), exam: uiText('ข้อสอบ'), university: uiText('มหาวิทยาลัย') };
      button.textContent = uiText('โหลด') + (labels[kind] || uiText('ผลลัพธ์เพิ่มเติม'));
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          const next = await window.UniGoSearch.search(query, kind, { [kind]: page.nextCursor });
          appendItems(next.items);
          renderPagination(next.pagination);
        } catch (error) {
          show(error.message || uiText('โหลดผลลัพธ์เพิ่มเติมไม่ได้'));
          button.disabled = false;
        }
      });
      pagination.append(button);
    });
  }
  function resultLink(href, title, detail, kind) {
    const row = document.createElement(href ? 'a' : 'article');
    row.className = 'search-page-result card';
    if (href) row.href = href;
    const heading = document.createElement('h2');
    heading.textContent = title;
    const copy = document.createElement('p');
    copy.textContent = detail || '';
    row.append(heading, copy);
    if (kind) {
      const label = document.createElement('small');
      label.textContent = window.UniGoSearch.types[kind];
      row.append(label);
    }
    return row;
  }

  try {
    await (window.UniGoAccountReady || Promise.resolve(null)).catch(() => null);
    if (type === 'post' && id) {
      hideNonPosts();
      document.querySelector('#posts-empty').hidden = true;
      document.querySelector('#no-results').hidden = true;
      const post = await window.UniGoSocialApi.getPost(id);
      posts.replaceChildren(createPost(post));
      posts.hidden = false;
      show(uiText('โพสต์จาก API'));
      return;
    }

    hideNonPosts();
    posts.replaceChildren();
    if (type === 'hashtag' && hashtagName) {
      const hashtag = await window.UniGoSocialApi.getHashtag(hashtagName);
      other.hidden = false;
      other.replaceChildren(resultLink(
        'Social%20Community.html?tag=' + encodeURIComponent(hashtag.name),
        '#' + hashtag.name,
        uiFormat`${Number(hashtag.postCount) || 0} โพสต์ · แสดงโพสต์ที่มีแฮชแท็กนี้`,
        'hashtag'
      ));
      show(uiText('รายละเอียดแฮชแท็กจาก API'));
      return;
    }
    if (!query) {
      show(uiText('กรอกคำค้นเพื่อค้นหาสมาชิก โพสต์ แฮชแท็ก พอร์ต ข้อสอบ หรือมหาวิทยาลัย'));
      return;
    }
    const result = await window.UniGoSearch.search(query, type);
    other.hidden = false;
    other.replaceChildren();
    paginationState = {};
    appendItems(result.items);
    renderPagination(result.pagination);
    show(result.items.length ? (window.UniGoPreferences?.locale === 'en-GB' ? result.items.length + ' results' : 'พบ ' + result.items.length + ' รายการจาก API') : uiText('ไม่พบผลการค้นหา'));
  } catch (error) {
    if (type !== 'post') other.hidden = false;
    show(error.message || uiText('โหลดผลค้นหาไม่ได้ กรุณาลองใหม่'));
  }
}());
