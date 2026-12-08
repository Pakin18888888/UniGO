var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// สร้างปุ่มบันทึกแบบเดียวกันให้โพสต์ พอร์ต และข้อสอบ
window.createSavedButton = function (item) {
  // ค่าที่รับมา: item

  // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
  const button = document.createElement("button");
  // เปลี่ยนชนิดของ button เป็น “button”
  button.type = "button";
  // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
  button.className = "save-button";
  // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น “false”
  button.setAttribute("aria-pressed", "false");
  // เก็บ ค่าที่เลือกตามเงื่อนไข item.iconOnly เป็นจริงหรือมีค่า ไว้ใน icon
  const icon = item.iconOnly ? document.createElement("img") : null;
  // ถ้า icon เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (icon) {
    // เก็บ “” ไว้ใน icon.alt
    icon.alt = "";
    // เพิ่ม icon ลงใน button
    button.append(icon);
  }

  // โพสต์ใช้ไอคอนตามดีไซน์ ส่วนพอร์ตและข้อสอบยังใช้ข้อความ
  function showState(saved) {
    // ค่าที่รับมา: saved = สถานะบันทึกรายการ

    // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(saved)
    button.setAttribute("aria-pressed", String(saved));
    // ถ้า icon เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (icon) {
      // เก็บ ค่าที่เลือกตามเงื่อนไข item.type เท่ากับ “portfolio” ไว้ใน label
      const label = item.type === 'portfolio' ? 'พอร์ต' : item.type === 'exam' ? 'ข้อสอบ' : 'โพสต์';
      // กำหนดคุณสมบัติ “aria-label” ของ button เป็น saved ? uiFormat`ยกเลิกบันทึก${label}` : uiFormat`บันทึก${label}`
      button.setAttribute("aria-label", saved ? uiFormat`ยกเลิกบันทึก${label}` : uiFormat`บันทึก${label}`);
      // กำหนดลิงก์ของ icon เป็น ค่าที่เลือกตามเงื่อนไข saved เป็นจริงหรือมีค่า
      icon.src = saved ? "assets/icons/save-active.svg" : "assets/icons/save.svg";
    } else button.textContent = saved ? uiText("★ บันทึกแล้ว") : uiText("☆ บันทึก");
  }
  // เรียก showState() เพื่อโพสต์ใช้ไอคอนตามดีไซน์ ส่วนพอร์ตและข้อสอบยังใช้ข้อความ
  showState(false);

  // เมื่อยกเลิกบันทึกในหน้าโปรไฟล์ ให้ปุ่มของการ์ดที่เปิดอยู่เปลี่ยนตาม
  button.addEventListener('saved:sync', () => {
    // เรียก showState() เพื่อโพสต์ใช้ไอคอนตามดีไซน์ ส่วนพอร์ตและข้อสอบยังใช้ข้อความ
    showState(window.UniGoProfileStore.hasSavedItem(item.type, item.id));
  });

  // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
  window.UniGoSaved.has(item.type, item.id).then((saved) => {
    // เรียก showState() เพื่อโพสต์ใช้ไอคอนตามดีไซน์ ส่วนพอร์ตและข้อสอบยังใช้ข้อความ
    showState(saved);
  }).catch(() => {
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiText("บันทึกไม่ได้")
    button.setAttribute("aria-label", uiText("บันทึกไม่ได้"));
    // ถ้า icon เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!icon) button.textContent = uiText("บันทึกไม่ได้");
  });

  // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
  button.addEventListener("click", async () => {
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // เก็บ button.getAttribute("aria-pressed") === "true" ไว้ใน saved
      const saved = button.getAttribute("aria-pressed") === "true";
      // ถ้า saved เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (saved) await window.UniGoSaved.remove(item.type, item.id);
      else await window.UniGoSaved.save(item);
      // เรียก showState() เพื่อโพสต์ใช้ไอคอนตามดีไซน์ ส่วนพอร์ตและข้อสอบยังใช้ข้อความ
      showState(!saved);
    } catch {
      // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiText("บันทึกไม่สำเร็จ ลองใหม่")
      button.setAttribute("aria-label", uiText("บันทึกไม่สำเร็จ ลองใหม่"));
      // ถ้า icon เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!icon) button.textContent = uiText("ลองใหม่");
    }
    // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    button.disabled = false;
  });
  // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return button;
};

window.addEventListener('unigo-saved-items-change', () => {
  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll('.save-button')
  document.querySelectorAll('.save-button').forEach((button) => button.dispatchEvent(new Event('saved:sync')));
});
