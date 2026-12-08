// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   pageSize, reset
// บันทึกและเปลี่ยนข้อมูล
//   changePage
// แสดงผลและสร้างส่วนหน้าจอ
//   createButton
// อ่านข้อมูลและเรียก API
//   getPageItems

var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// แบ่งรายการพอร์ตเป็นหน้าละ 3 แถว ตามจำนวนคอลัมน์ของหน้าจอ
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-pagination” จาก document แล้วเก็บไว้ใน navigation
  const navigation = document.querySelector('#portfolio-pagination');
  // เรียก window.matchMedia() โดยส่ง “(max-width: 760px)” แล้วเก็บผลไว้ใน mobile
  const mobile = window.matchMedia('(max-width: 760px)');
  // เรียก window.matchMedia() โดยส่ง “(min-width: 1101px)” แล้วเก็บผลไว้ใน desktop
  const desktop = window.matchMedia('(min-width: 1101px)');
  // เก็บ 1 ไว้ใน currentPage
  let currentPage = 1;

  // คำนวณจำนวนรายการต่อหน้าจากขนาดจอ
  function pageSize() {
    // เก็บ ค่าที่เลือกตามเงื่อนไข mobile.matches เป็นจริงหรือมีค่า ไว้ใน columns
    const columns = mobile.matches ? 2 : (desktop.matches ? 4 : 3);
    // ส่ง columns * 3 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return columns * 3;
  }

  // เปลี่ยนหน้าแล้วแจ้งให้ฟีดวาดเฉพาะการ์ดของหน้านั้น
  function changePage(page) {
    // ค่าที่รับมา: page = หมายเลขหน้า

    // เก็บค่าจาก page ไว้ใน currentPage
    currentPage = page;
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('portfolio:page-changed'));
    navigation.querySelector('.portfolio-page-number')?.focus();
    // เรียก document.querySelector('#portfolio-cards').scrollIntoView() โดยส่ง { block: 'start' }
    document.querySelector('#portfolio-cards').scrollIntoView({ block: 'start' });
  }

  // สร้างปุ่มและผูกการทำงานของรายการนั้น
  function createButton(text, page, label, disabled = false) {
    // ค่าที่รับมา: text = ข้อความที่ต้องแสดงหรือบันทึก / page = หมายเลขหน้า / label = ข้อความหัวข้อ / disabled

    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // นำค่า text ไปแสดงเป็นข้อความใน button
    button.textContent = text;
    // กำหนดคุณสมบัติ “aria-label” ของ button เป็น label
    button.setAttribute('aria-label', label);
    // เปิดหรือปิด button ตาม ค่าใน disabled
    button.disabled = disabled;
    // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
    button.addEventListener('click', () => changePage(page));
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }

  // แสดงเลขหน้าปัจจุบันตรงกลาง ลูกศรสีเทาจะถูกปิดการกดจริง
  function getPageItems(items) {
    // ค่าที่รับมา: items

    // เรียก pageSize() เพื่อคำนวณจำนวนรายการต่อหน้าจากขนาดจอ แล้วเก็บผลไว้ใน size
    const size = pageSize();
    // เรียก Math.max() โดยส่ง 1, Math.ceil(items.length / size) แล้วเก็บผลไว้ใน totalPages
    const totalPages = Math.max(1, Math.ceil(items.length / size));
    // เรียก Math.min() โดยส่ง currentPage, totalPages แล้วเก็บผลไว้ใน currentPage
    currentPage = Math.min(currentPage, totalPages);
    // ล้างเนื้อหาที่อยู่ภายใน navigation
    navigation.replaceChildren();
    // กำหนดว่าจะแสดงหรือซ่อน navigation ตาม items.length < size
    navigation.hidden = items.length < size;
    // ถ้า navigation.hidden เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!navigation.hidden) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน number
      const number = document.createElement('span');
      // กำหนดคลาสให้ number เพื่อใช้จัดหน้าตาด้วย CSS
      number.className = 'portfolio-page-number';
      // นำค่า currentPage ไปแสดงเป็นข้อความใน number
      number.textContent = currentPage;
      // เก็บ -1 ไว้ใน number.tabIndex
      number.tabIndex = -1;
      // กำหนดคุณสมบัติ “aria-current” ของ number เป็น “page”
      number.setAttribute('aria-current', 'page');
      // กำหนดคุณสมบัติ “aria-label” ของ number เป็น uiFormat`หน้า ${currentPage} จาก ${totalPages}`
      number.setAttribute('aria-label', uiFormat`หน้า ${currentPage} จาก ${totalPages}`);
      // เพิ่ม createButton('◀', currentPage - 1, uiText('หน้าก่อนหน้า'), currentPage === 1), number, createButton('▶', currentPage + 1, uiText('หน้าถัดไป'), currentPage === totalPages) ลงใน navigation
      navigation.append(
        createButton('◀', currentPage - 1, uiText('หน้าก่อนหน้า'), currentPage === 1),
        number,
        createButton('▶', currentPage + 1, uiText('หน้าถัดไป'), currentPage === totalPages)
      );
    }
    // เก็บ (currentPage - 1) * size ไว้ใน start
    const start = (currentPage - 1) * size;
    // ส่ง คัดลอกข้อมูลบางช่วงจาก items โดยไม่ลบต้นฉบับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return items.slice(start, start + size);
  }

  // คืนสถานะเริ่มต้นของส่วนนี้
  function reset() { currentPage = 1; }
  // ทำคำสั่งด้านในทีละรายการของ [mobile, desktop]
  [mobile, desktop].forEach((query) => query.addEventListener('change', () => {
    // เรียก reset() เพื่อคืนสถานะเริ่มต้นของส่วนนี้
    reset();
    // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
    document.dispatchEvent(new Event('portfolio:page-changed'));
  }));
  // เก็บ ออบเจ็กต์ที่รวม getPageItems, reset ไว้ใน window.UniGoPortfolio.pagination
  window.UniGoPortfolio.pagination = { getPageItems, reset };
}());
