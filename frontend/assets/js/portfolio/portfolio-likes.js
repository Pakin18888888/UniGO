// ใช้สถานะถูกใจเดียวกันบนการ์ดและหน้าดูพอร์ต เก็บการกดของผู้ใช้ไว้ในเครื่อง
(function () {
  const key = `unigo-portfolio-likes-${window.UniGoProfileStore.currentUserId}`;
  function ids() {
    try { const value = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value.filter((id) => typeof id === 'string' && !id.startsWith('demo-')) : []; }
    catch { return []; }
  }
  function has(id) { return ids().includes(id); }
  function count(portfolio) { return Math.max(0, Number(portfolio.likeCount || 0)) + (has(portfolio.id) ? 1 : 0); }
  function toggle(id) {
    const liked = new Set(ids());
    if (liked.has(id)) liked.delete(id); else liked.add(id);
    localStorage.setItem(key, JSON.stringify([...liked]));
    document.dispatchEvent(new Event('portfolio:like-changed'));
  }
  function update(button) {
    const liked = has(button.dataset.portfolioLike);
    button.setAttribute('aria-pressed', String(liked));
    button.setAttribute('aria-label', liked ? 'ยกเลิกถูกใจพอร์ต' : 'ถูกใจพอร์ต');
    button.querySelector('img').src = `assets/icons/heart${liked ? '-active' : ''}.svg`;
    button.querySelector('span').textContent = Number(button.dataset.baseLikes) + (liked ? 1 : 0);
  }
  function createButton(portfolio) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'portfolio-card-like';
    button.dataset.portfolioLike = portfolio.id;
    button.dataset.baseLikes = Math.max(0, Number(portfolio.likeCount || 0));
    const icon = document.createElement('img');
    icon.alt = '';
    button.append(icon, document.createElement('span'));
    update(button);
    button.addEventListener('click', () => {
      try { toggle(portfolio.id); }
      catch { button.setAttribute('aria-label', 'บันทึกถูกใจไม่ได้ กรุณาลองใหม่'); }
    });
    return button;
  }
  document.addEventListener('portfolio:like-changed', () => document.querySelectorAll('[data-portfolio-like]').forEach(update));
  window.addEventListener('storage', (event) => { if (event.key === key) document.dispatchEvent(new Event('portfolio:like-changed')); });
  window.UniGoPortfolio.likes = { has, count, toggle, createButton };
}());
