var uiText = window.UniGoPreferences?.t || (text => text);
// ย่อข้อความตาม 5 บรรทัดที่แสดงจริง จึงรองรับความกว้างจอที่ต่างกัน
(function () {
  // เพิ่มปุ่มแสดงเพิ่มเติมให้ข้อความที่ยาวเกิน
  function attach(content) {
    // ค่าที่รับมา: content

    // วัดจากความสูงที่แสดงจริง จึงรองรับทั้งข้อความหลายบรรทัดและข้อความยาวที่ไม่มีช่องว่าง

    let expanded = false;
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
    button.className = 'post-text-toggle';
    // ตั้ง button.hidden เป็น true เพื่อซ่อนส่วนนี้
    button.hidden = true;
    // กำหนดคุณสมบัติ “aria-controls” ของ button เป็น content.id
    button.setAttribute('aria-controls', content.id);

    // เปลี่ยนเฉพาะการแสดงผล ไม่ตัดหรือแก้ข้อความต้นฉบับ
    function showText() {
      // สลับคลาส “is-collapsed” ของ content เพื่ออัปเดตหน้าตาหรือสถานะ
      content.classList.toggle('is-collapsed', !expanded);
      // ใส่ ค่าที่เลือกตามเงื่อนไข expanded เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน button
      button.textContent = expanded ? uiText('แสดงน้อยลง') : uiText('แสดงเพิ่มเติม');
      // กำหนดคุณสมบัติ “aria-expanded” ของ button เป็น String(expanded)
      button.setAttribute('aria-expanded', String(expanded));
    }

    // วัดหลังใส่การ์ดลงหน้า และวัดใหม่เมื่อจอหรือพื้นที่แสดงผลเปลี่ยน
    function measure() {
      // ถ้า content.isConnected เป็นค่าว่างหรือ false หรือ content.clientWidth เท่ากับ 0 ให้จบฟังก์ชันตรงนี้
      if (!content.isConnected || content.clientWidth === 0) return;
      // เรียก parseFloat() โดยส่ง getComputedStyle(content).lineHeight แล้วเก็บผลไว้ใน lineHeight
      const lineHeight = parseFloat(getComputedStyle(content).lineHeight);
      // กำหนดว่าจะแสดงหรือซ่อน button ตาม content.scrollHeight <= lineHeight * 5 + 1
      button.hidden = content.scrollHeight <= lineHeight * 5 + 1;
      // ถ้า button.hidden เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (button.hidden) {
        // เก็บ false ไว้ใน expanded
        expanded = false;
        // เรียก showText() เพื่อเปลี่ยนเฉพาะการแสดงผล ไม่ตัดหรือแก้ข้อความต้นฉบับ
        showText();
      }
    }

    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', () => { expanded = !expanded; showText(); });
    // เมื่อเกิดเหตุการณ์ post-text:measureที่ button ให้เรียก measure() ต่อ
    button.addEventListener('post-text:measure', measure);
    // เรียก content.after() โดยส่ง button
    content.after(button);
    // เรียก showText() เพื่อเปลี่ยนเฉพาะการแสดงผล ไม่ตัดหรือแก้ข้อความต้นฉบับ
    showText();
    // เรียก requestAnimationFrame() โดยส่ง measure
    requestAnimationFrame(measure);
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }

  // คำนวณการแสดงข้อความใหม่หลังเลเอาต์เปลี่ยน
  function refresh(root = document) {
    // ค่าที่รับมา: root = จุดเริ่มค้นหาองค์ประกอบ

    // ทำคำสั่งด้านในทีละรายการของ root.querySelectorAll('.post-text-toggle')
    root.querySelectorAll('.post-text-toggle').forEach(button => {
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก button ทำงานต่อ
      button.dispatchEvent(new Event('post-text:measure'));
    });
  }

  // เก็บ ออบเจ็กต์ที่รวม attach, refresh ไว้ใน window.UniGoPostText
  window.UniGoPostText = { attach, refresh };
  // เมื่อเปลี่ยนขนาดจอที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('resize', () => refresh());
  document.fonts?.ready.then(() => refresh());
}());
