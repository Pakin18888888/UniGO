var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// สร้างปุ่มบันทึกแบบเดียวกันให้โพสต์ พอร์ต และข้อสอบ
window.createSavedButton = function (item) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "save-button";
  button.setAttribute("aria-pressed", "false");
  const icon = item.iconOnly ? document.createElement("img") : null;
  if (icon) {
    icon.alt = "";
    button.append(icon);
  }

  // โพสต์ใช้ไอคอนตามดีไซน์ ส่วนพอร์ตและข้อสอบยังใช้ข้อความ
  function showState(saved) {
    button.setAttribute("aria-pressed", String(saved));
    if (icon) {
      const label = item.type === 'portfolio' ? 'พอร์ต' : item.type === 'exam' ? 'ข้อสอบ' : 'โพสต์';
      button.setAttribute("aria-label", saved ? uiFormat`ยกเลิกบันทึก${label}` : uiFormat`บันทึก${label}`);
      icon.src = saved ? "assets/icons/save-active.svg" : "assets/icons/save.svg";
    } else button.textContent = saved ? uiText("★ บันทึกแล้ว") : uiText("☆ บันทึก");
  }
  showState(false);

  // เมื่อยกเลิกบันทึกในหน้าโปรไฟล์ ให้ปุ่มของการ์ดที่เปิดอยู่เปลี่ยนตาม
  button.addEventListener('saved:sync', () => {
    showState(window.UniGoProfileStore.hasSavedItem(item.type, item.id));
  });

  window.UniGoSaved.has(item.type, item.id).then((saved) => {
    showState(saved);
  }).catch(() => {
    button.disabled = true;
    button.setAttribute("aria-label", uiText("บันทึกไม่ได้"));
    if (!icon) button.textContent = uiText("บันทึกไม่ได้");
  });

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const saved = button.getAttribute("aria-pressed") === "true";
      if (saved) await window.UniGoSaved.remove(item.type, item.id);
      else await window.UniGoSaved.save(item);
      showState(!saved);
    } catch {
      button.setAttribute("aria-label", uiText("บันทึกไม่สำเร็จ ลองใหม่"));
      if (!icon) button.textContent = uiText("ลองใหม่");
    }
    button.disabled = false;
  });
  return button;
};

window.addEventListener('unigo-saved-items-change', () => {
  document.querySelectorAll('.save-button').forEach((button) => button.dispatchEvent(new Event('saved:sync')));
});
