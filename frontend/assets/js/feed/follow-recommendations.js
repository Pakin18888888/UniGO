// แสดงสมาชิกจริงจากข้อมูลสาธารณะที่ระบบส่งมา หากยังไม่เชื่อมจะแสดงสถานะว่าง
(function () {
  const list = document.querySelector('#social-recommended-users');
  if (!list) return;
  // จำกัดสมาชิกแนะนำให้แสดงสูงสุด 5 คน
  const people = Array.isArray(window.UniGoPublicUsers) ? window.UniGoPublicUsers : [];
  const recommendations = people.filter((person) => person && !person.demo && !String(person.id).startsWith('demo-')).slice(0, 5);
  if (!recommendations.length) {
    const empty = document.createElement('p');
    empty.className = 'panel-subtitle';
    empty.textContent = 'ยังไม่มีสมาชิกแนะนำ';
    list.append(empty);
  }
  recommendations.forEach((person) => {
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
