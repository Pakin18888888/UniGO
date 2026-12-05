// แสดงสมาชิกตัวอย่างให้ลองติดตาม และใช้รายชื่อเดียวกับหน้าเพิ่มแชท
(function () {
  const list = document.querySelector('#social-recommended-users');
  if (!list) return;
  // จำกัดสมาชิกแนะนำให้แสดงสูงสุด 5 คน
  window.UniGoDemo.people.slice(0, 5).forEach((person) => {
    const row = document.createElement('div');
    row.className = 'recommended-person';
    const avatar = document.createElement('span');
    avatar.className = 'avatar avatar-user';
    avatar.textContent = Array.from(person.displayName)[0];
    const copy = document.createElement('div');
    copy.className = 'recommended-person-copy';
    const name = document.createElement('strong');
    name.textContent = person.displayName;
    const role = document.createElement('span');
    role.className = 'post-role';
    role.dataset.role = person.role;
    role.textContent = person.role;
    name.append(' · ', role);
    copy.append(name);
    row.append(avatar, copy, window.UniGoFollowing.createButton(person));
    list.append(row);
  });
}());
