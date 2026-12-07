var uiText = window.UniGoPreferences?.t || (text => text);
// ย่อข้อความตาม 5 บรรทัดที่แสดงจริง จึงรองรับความกว้างจอที่ต่างกัน
(function () {
  function attach(content) {
    let expanded = false;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'post-text-toggle';
    button.hidden = true;
    button.setAttribute('aria-controls', content.id);

    // เปลี่ยนเฉพาะการแสดงผล ไม่ตัดหรือแก้ข้อความต้นฉบับ
    function showText() {
      content.classList.toggle('is-collapsed', !expanded);
      button.textContent = expanded ? uiText('แสดงน้อยลง') : uiText('แสดงเพิ่มเติม');
      button.setAttribute('aria-expanded', String(expanded));
    }

    // วัดหลังใส่การ์ดลงหน้า และวัดใหม่เมื่อจอหรือพื้นที่แสดงผลเปลี่ยน
    function measure() {
      if (!content.isConnected || content.clientWidth === 0) return;
      const lineHeight = parseFloat(getComputedStyle(content).lineHeight);
      button.hidden = content.scrollHeight <= lineHeight * 5 + 1;
      if (button.hidden) {
        expanded = false;
        showText();
      }
    }

    button.addEventListener('click', () => { expanded = !expanded; showText(); });
    button.addEventListener('post-text:measure', measure);
    content.after(button);
    showText();
    requestAnimationFrame(measure);
    return button;
  }

  function refresh(root = document) {
    root.querySelectorAll('.post-text-toggle').forEach(button => {
      button.dispatchEvent(new Event('post-text:measure'));
    });
  }

  window.UniGoPostText = { attach, refresh };
  window.addEventListener('resize', () => refresh());
  document.fonts?.ready.then(() => refresh());
}());
