// เตรียมปุ่มถูกใจพอร์ตตามความสามารถที่ระบบรองรับ
var uiText = window.UniGoPreferences?.t || (text => text);
// Portfolio likes have no backend endpoint. Keep the shared card contract without fake local persistence.
(function () {
  // สร้างปุ่มและผูกการทำงานของรายการนั้น
  function createButton(portfolio) {
    // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต

    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
    button.className = 'portfolio-card-like';
    // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    button.disabled = true;
    // เรียก uiText() โดยส่ง “Portfolio Like API ยังไม่รองรับ” แล้วเก็บผลไว้ใน button.title
    button.title = uiText('Portfolio Like API ยังไม่รองรับ');
    // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiText('ถูกใจพอร์ต — API ยังไม่รองรับ')
    button.setAttribute('aria-label', uiText('ถูกใจพอร์ต — API ยังไม่รองรับ'));
    // เรียก String() โดยส่ง portfolio.id แล้วเก็บผลไว้ใน button.dataset.portfolioLike
    button.dataset.portfolioLike = String(portfolio.id);
    // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน icon
    const icon = document.createElement('img');
    // กำหนดลิงก์ของ icon เป็น “assets/icons/heart.svg”
    icon.src = 'assets/icons/heart.svg';
    // เก็บ “” ไว้ใน icon.alt
    icon.alt = '';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน count
    const count = document.createElement('span');
    // ใส่ “—” เป็นข้อความที่แสดงใน count
    count.textContent = '—';
    // เพิ่ม icon, count ลงใน button
    button.append(icon, count);
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }
  // เรียก Object.freeze() โดยส่ง { createButton } แล้วเก็บผลไว้ใน window.UniGoPortfolio.likes
  window.UniGoPortfolio.likes = Object.freeze({ createButton });
}());
