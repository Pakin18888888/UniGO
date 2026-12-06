// ติดตามได้ทันที เก็บรายการในเครื่อง และไม่แสดงบัญชีตัวอย่างเก่าที่เคยติดตาม
(function () {
  const key = `unigo-following-${window.UniGoProfileStore.currentUserId}`;
  function getIds() {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value.filter((id) => typeof id === 'string' && !id.startsWith('demo-')) : [];
    } catch { return []; }
  }
  function has(id) { return getIds().includes(id); }
  function set(id, followed) {
    if (!id || id.startsWith('demo-') || id === window.UniGoPortfolio?.currentUser.id) return;
    const ids = new Set(getIds());
    if (followed) ids.add(id); else ids.delete(id);
    localStorage.setItem(key, JSON.stringify([...ids]));
    document.dispatchEvent(new Event('following:changed'));
  }
  function updateButtons() {
    document.querySelectorAll('[data-follow-user]').forEach((button) => {
      const followed = has(button.dataset.followUser);
      button.textContent = followed ? 'กำลังติดตาม' : 'ติดตาม';
      button.setAttribute('aria-pressed', String(followed));
      button.setAttribute('aria-label', `${followed ? 'เลิกติดตาม' : 'ติดตาม'} ${button.dataset.followName}`);
    });
  }
  function createButton(person) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'follow-button';
    button.dataset.followUser = person.id;
    button.dataset.followName = person.displayName;
    button.textContent = has(person.id) ? 'กำลังติดตาม' : 'ติดตาม';
    button.setAttribute('aria-pressed', String(has(person.id)));
    button.setAttribute('aria-label', `${has(person.id) ? 'เลิกติดตาม' : 'ติดตาม'} ${person.displayName}`);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      try { set(person.id, !has(person.id)); }
      catch { button.textContent = 'ลองใหม่'; }
    });
    return button;
  }
  document.addEventListener('following:changed', updateButtons);
  window.addEventListener('storage', (event) => { if (event.key === key) document.dispatchEvent(new Event('following:changed')); });
  window.UniGoFollowing = { getIds, has, set, createButton };
}());
