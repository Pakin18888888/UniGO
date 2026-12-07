var uiText = window.UniGoPreferences?.t || (text => text);
// No recommendation endpoint exists yet; do not present an empty/demo list as recommendations.
(function () {
  const list = document.querySelector('#social-recommended-users');
  if (!list) return;
  list.replaceChildren();
  const empty = document.createElement('p');
  empty.className = 'panel-subtitle';
  empty.textContent = uiText('ยังไม่มี API สำหรับแนะนำสมาชิก');
  list.append(empty);
}());
