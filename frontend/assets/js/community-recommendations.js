var uiText = window.UniGoPreferences?.t || (text => text);
(function () {
  const lists = Array.from(document.querySelectorAll('#social-recommended-users, #suggested-users, #profile-suggested-users'));
  if (!lists.length) return;
  let recommendationsPromise;
  function loadRecommendations() {
    if (!recommendationsPromise) {
      recommendationsPromise = window.UniGoApi.request('/api/v1/users/recommendations?limit=5').then(payload => {
        const users = payload?.data?.users;
        if (payload?.success !== true || !Array.isArray(users)) throw new Error('Invalid recommendations response');
        return users;
      }).catch(error => { recommendationsPromise = null; throw error; });
    }
    return recommendationsPromise;
  }
  function render(list, users) {
    list.replaceChildren();
    if (!users.length) {
      const empty = document.createElement('p');
      empty.className = 'panel-subtitle';
      empty.setAttribute('role', 'status');
      empty.textContent = uiText('ยังไม่มีสมาชิกแนะนำในขณะนี้');
      list.append(empty);
      return;
    }
    users.forEach(user => {
      const row = document.createElement('article');
      row.className = 'recommended-member';
      const link = document.createElement('a');
      link.href = window.UniGoPublicProfiles.getProfileUrl(String(user.id));
      link.className = 'recommended-member-link';
      if (user.avatarUrl) {
        const avatar = document.createElement('img');
        avatar.src = user.avatarUrl;
        avatar.alt = '';
        avatar.width = 40;
        avatar.height = 40;
        avatar.loading = 'lazy';
        link.append(avatar);
      }
      const identity = document.createElement('span');
      const display = document.createElement('strong');
      display.textContent = user.displayName || user.username;
      const username = document.createElement('small');
      username.textContent = '@' + user.username;
      identity.append(display, username);
      link.append(identity);
      row.append(link);
      if (window.UniGoFollowing?.createButton) row.append(window.UniGoFollowing.createButton({ id: String(user.id) }));
      list.append(row);
    });
  }
  lists.forEach(list => {
    if (list.dataset.recommendationsInitialized === 'true') return;
    list.dataset.recommendationsInitialized = 'true';
    const status = document.createElement('p');
    status.className = 'panel-subtitle';
    status.setAttribute('role', 'status');
    status.textContent = uiText('กำลังโหลดสมาชิกแนะนำ…');
    list.replaceChildren(status);
    loadRecommendations().then(users => render(list, users)).catch(error => {
      status.textContent = error?.status === 401 ? uiText('เข้าสู่ระบบเพื่อดูสมาชิกแนะนำ') : uiText('โหลดสมาชิกแนะนำไม่สำเร็จ');
    });
  });
}());
