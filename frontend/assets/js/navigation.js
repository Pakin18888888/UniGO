// เปิดและปิดเมนูตั้งค่าที่ด้านล่างของแถบนำทาง
const menuToggle = document.querySelector('#menu-toggle');
const settingsMenu = document.querySelector('#settings-menu');
menuToggle.addEventListener('click', () => {
  settingsMenu.hidden = !settingsMenu.hidden;
  menuToggle.setAttribute('aria-expanded', String(!settingsMenu.hidden));
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.menu-area')) {
    settingsMenu.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
  }
});
