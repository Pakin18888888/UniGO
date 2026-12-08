// ค้นหาและเลือกรูป GIF สำหรับแนบโพสต์
var uiText = window.UniGoPreferences?.t || (text => text);
// GIF search has no supported backend endpoint yet. Keep the existing panel as an explanation.
const gifPanel = document.querySelector('#gif-panel');
const gifQuery = document.querySelector('#gif-query');
const gifStatus = document.querySelector('#gif-status');
const gifButton = document.querySelector('#open-gif');
const searchButton = document.querySelector('#search-gif');
if (gifPanel && gifQuery && gifStatus && gifButton && searchButton) {
  gifQuery.disabled = true;
  searchButton.disabled = true;
  gifStatus.textContent = uiText('การค้นหา GIF ยังไม่มี API รองรับในขณะนี้');

  gifButton.addEventListener('click', () => {
    // ถ้า gifPanel.hidden มีค่าให้แสดง gifPanel ถ้าค่าว่างหรือ false ให้ซ่อน
    gifPanel.hidden = !gifPanel.hidden;
    // ถ้า gifPanel.hidden เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!gifPanel.hidden) gifStatus.focus?.();
  });
}
