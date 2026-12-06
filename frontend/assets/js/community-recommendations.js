// การ์ดสมาชิกแนะนำเหมือนกันทุกหน้า: รูป ชื่อ โรล และปุ่มติดตาม สูงสุดห้าคน
(function () {
  const list = document.querySelector('#social-recommended-users');
  if (!list) return;
  const profiles = window.UniGoPublicProfiles;
  const people = profiles.getSuggestions(5);
  list.replaceChildren();
  if (!people.length) {
    const empty = document.createElement('p');
    empty.className = 'panel-subtitle';
    empty.textContent = 'ยังไม่มีสมาชิกแนะนำ';
    list.append(empty);
  }
  people.forEach((person) => {
    const row = document.createElement('div');
    row.className = 'recommended-person';
    const avatarLink = document.createElement('a');
    avatarLink.className = 'avatar avatar-user';
    avatarLink.href = profiles.getProfileUrl(person.userId);
    avatarLink.setAttribute('aria-label', `โปรไฟล์ของ ${profiles.getDisplayName(person)}`);
    profiles.renderAvatar(avatarLink, person);
    const copy = document.createElement('a');
    copy.className = 'recommended-person-copy';
    copy.href = avatarLink.href;
    const name = document.createElement('strong');
    name.textContent = profiles.getDisplayName(person);
    if (person.role) {
      const role = document.createElement('span');
      role.className = 'post-role';
      role.dataset.role = person.role;
      role.textContent = person.role;
      name.append(' · ', role);
    }
    copy.append(name);
    row.append(avatarLink, copy, window.UniGoFollowing.createButton({
      id: person.userId, displayName: profiles.getDisplayName(person),
    }));
    list.append(row);
  });
}());
