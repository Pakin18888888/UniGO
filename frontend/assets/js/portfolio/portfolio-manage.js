// เมนูในหน้าดูพอร์ต แสดงแก้ไข/ลบเฉพาะพอร์ตที่เราอัปโหลด
(function () {
  const viewer = document.querySelector('#portfolio-viewer');
  const area = document.createElement('div');
  area.className = 'portfolio-manage';
  area.hidden = true;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'portfolio-more-button';
  toggle.textContent = '•••';
  toggle.setAttribute('aria-label', 'จัดการพอร์ต');
  toggle.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'portfolio-manage-menu';
  menu.hidden = true;
  area.append(toggle, menu);
  viewer.append(area);
  let current = null;
  let deleting = false;

  function closeMenu() {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }
  function action(text, callback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', callback);
    menu.append(button);
  }
  action('แก้ไขพอร์ต', () => {
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || deleting) return;
    closeMenu();
    if (window.UniGoPortfolio.upload) window.UniGoPortfolio.upload.edit(current);
    else location.href = `Portfolio.html?edit=${encodeURIComponent(current.id)}`;
  });
  action('ลบพอร์ต', async () => {
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || deleting) return;
    if (!window.confirm('ต้องการลบพอร์ตนี้พร้อมรูปภาพหรือไม่?')) return;
    const portfolio = current;
    deleting = true;
    menu.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    try {
      await window.UniGoPortfolio.storage.remove(portfolio.id);
      window.UniGoSaved.remove('portfolio', portfolio.id).catch(() => {});
      if (current?.id === portfolio.id) window.UniGoPortfolio.viewer.close();
      document.dispatchEvent(new CustomEvent('portfolio:removed', { detail: portfolio }));
    } catch { window.alert('ลบพอร์ตไม่ได้ กรุณาลองอีกครั้ง'); }
    finally {
      deleting = false;
      menu.querySelectorAll('button').forEach((button) => { button.disabled = false; });
      closeMenu();
    }
  });
  document.addEventListener('portfolio:viewer-opened', (event) => {
    current = event.detail;
    area.hidden = !window.UniGoPortfolio.isOwnPortfolio(current);
    closeMenu();
  });
  document.addEventListener('portfolio:viewer-closed', () => { current = null; closeMenu(); });
  toggle.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    toggle.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', (event) => { if (!area.contains(event.target)) closeMenu(); });
  area.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || menu.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    toggle.focus();
  });
}());
