var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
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
  toggle.setAttribute('aria-label', uiText('จัดการพอร์ต'));
  toggle.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'portfolio-manage-menu';
  menu.hidden = true;
  area.append(toggle, menu);
  viewer.append(area);
  let current = null;
  let deleting = false;
  let restoring = false;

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
    return button;
  }
  const editAction = action(uiText('แก้ไขพอร์ต'), () => {
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || deleting) return;
    closeMenu();
    if (window.UniGoPortfolio.upload) window.UniGoPortfolio.upload.edit(current);
    else location.href = `Portfolio.html?edit=${encodeURIComponent(current.id)}`;
  });
  const deleteAction = action(uiText('ลบพอร์ต'), async () => {
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || deleting) return;
    if (!window.confirm(uiText('ต้องการลบพอร์ตนี้พร้อมรูปภาพหรือไม่?'))) return;
    const portfolio = current;
    deleting = true;
    menu.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    try {
      await window.UniGoPortfolio.storage.remove(portfolio.id);
      window.UniGoSaved.remove('portfolio', portfolio.id).catch(() => {});
      if (current?.id === portfolio.id) window.UniGoPortfolio.viewer.close();
      document.dispatchEvent(new CustomEvent('portfolio:removed', { detail: portfolio }));
    } catch { window.alert(uiText('ลบพอร์ตไม่ได้ กรุณาลองอีกครั้ง')); }
    finally {
      deleting = false;
      menu.querySelectorAll('button').forEach((button) => { button.disabled = false; });
      closeMenu();
    }
  });
  const restoreAction = action(uiText('กู้คืนพอร์ต'), async () => {
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || !current?.deletedAt || restoring) return;
    restoring = true;
    restoreAction.disabled = true;
    try {
      await window.UniGoPortfolio.storage.restore();
      document.dispatchEvent(new Event('portfolio:changed'));
      window.UniGoPortfolio.viewer.close();
    } catch (error) {
      window.alert(error.message || uiText('กู้คืนพอร์ตไม่ได้ กรุณาลองอีกครั้ง'));
    } finally {
      restoring = false;
      restoreAction.disabled = false;
    }
  });
  const deletedItems = document.createElement('div');
  deletedItems.className = 'portfolio-manage-deleted-items';
  menu.append(deletedItems);
  const reportAction = action(uiText('รายงานพอร์ต'), () => {});
  reportAction.disabled = true;
  reportAction.title = uiText('ระบบรายงานพอร์ตยังไม่พร้อมใช้งาน');
  document.addEventListener('portfolio:viewer-opened', (event) => {
    current = event.detail;
    const own = window.UniGoPortfolio.isOwnPortfolio(current);
    area.hidden = false;
    reportAction.hidden = own;
    editAction.hidden = !own || Boolean(current?.deletedAt);
    deleteAction.hidden = !own || Boolean(current?.deletedAt);
    restoreAction.hidden = !own || !current?.deletedAt;
    deletedItems.replaceChildren();
    if (own && !current?.deletedAt) {
      (current?.deletedItems || []).forEach((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = uiFormat`กู้คืนรูป: ${item.title || uiText('ผลงาน')}`;
        button.addEventListener('click', async () => {
          if (restoring || !window.UniGoPortfolio.isOwnPortfolio(current)) return;
          restoring = true;
          button.disabled = true;
          try {
            await window.UniGoPortfolio.storage.restoreItem(item.id);
            document.dispatchEvent(new Event('portfolio:changed'));
            window.UniGoPortfolio.viewer.close();
          } catch (error) {
            window.alert(error.message || uiText('กู้คืนรูปไม่ได้ กรุณาลองอีกครั้ง'));
          } finally {
            restoring = false;
            button.disabled = false;
          }
        });
        deletedItems.append(button);
      });
    }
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
