var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// เมนูในหน้าดูพอร์ต แสดงแก้ไข/ลบเฉพาะพอร์ตที่เราอัปโหลด
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-viewer” จาก document แล้วเก็บไว้ใน viewer
  const viewer = document.querySelector('#portfolio-viewer');
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน area
  const area = document.createElement('div');
  // กำหนดคลาสให้ area เพื่อใช้จัดหน้าตาด้วย CSS
  area.className = 'portfolio-manage';
  // ตั้ง area.hidden เป็น true เพื่อซ่อนส่วนนี้
  area.hidden = true;
  // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน toggle
  const toggle = document.createElement('button');
  // เปลี่ยนชนิดของ toggle เป็น “button”
  toggle.type = 'button';
  // กำหนดคลาสให้ toggle เพื่อใช้จัดหน้าตาด้วย CSS
  toggle.className = 'portfolio-more-button';
  // ใส่ “•••” เป็นข้อความที่แสดงใน toggle
  toggle.textContent = '•••';
  // กำหนดคุณสมบัติ “aria-label” ของ toggle เป็น uiText('จัดการพอร์ต')
  toggle.setAttribute('aria-label', uiText('จัดการพอร์ต'));
  // กำหนดคุณสมบัติ “aria-expanded” ของ toggle เป็น “false”
  toggle.setAttribute('aria-expanded', 'false');
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน menu
  const menu = document.createElement('div');
  // กำหนดคลาสให้ menu เพื่อใช้จัดหน้าตาด้วย CSS
  menu.className = 'portfolio-manage-menu';
  // ตั้ง menu.hidden เป็น true เพื่อซ่อนส่วนนี้
  menu.hidden = true;
  // เพิ่ม toggle, menu ลงใน area
  area.append(toggle, menu);
  // เพิ่ม area ลงใน viewer
  viewer.append(area);
  // เก็บ null ไว้ใน current
  let current = null;
  // เก็บ false ไว้ใน deleting
  let deleting = false;
  // เก็บ false ไว้ใน restoring
  let restoring = false;

  // ปิดเมนูตัวเลือกที่กำลังเปิด
  function closeMenu() {
    // ตั้ง menu.hidden เป็น true เพื่อซ่อนส่วนนี้
    menu.hidden = true;
    // กำหนดคุณสมบัติ “aria-expanded” ของ toggle เป็น “false”
    toggle.setAttribute('aria-expanded', 'false');
  }
  // สร้างปุ่มเมนูพร้อมการทำงานเมื่อเลือก
  function action(text, callback) {
    // ค่าที่รับมา: text = ข้อความที่ต้องแสดงหรือบันทึก / callback = ฟังก์ชันที่จะเรียกต่อ

    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
    const button = document.createElement('button');
    // เปลี่ยนชนิดของ button เป็น “button”
    button.type = 'button';
    // นำค่า text ไปแสดงเป็นข้อความใน button
    button.textContent = text;
    // เมื่อกดที่ button ให้เรียก callback() ต่อ
    button.addEventListener('click', callback);
    // เพิ่ม button ลงใน menu
    menu.append(button);
    // ส่งค่าใน button กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return button;
  }
  // เรียก action() เพื่อสร้างปุ่มเมนูพร้อมการทำงานเมื่อเลือก แล้วเก็บผลไว้ใน editAction
  const editAction = action(uiText('แก้ไขพอร์ต'), () => {
    // ถ้า window.UniGoPortfolio.isOwnPortfolio(current) เป็นค่าว่างหรือ false หรือ deleting เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || deleting) return;
    // เรียก closeMenu() เพื่อปิดเมนูตัวเลือกที่กำลังเปิด
    closeMenu();
    // ถ้า window.UniGoPortfolio.upload เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (window.UniGoPortfolio.upload) window.UniGoPortfolio.upload.edit(current);
    else location.href = `Portfolio.html?edit=${encodeURIComponent(current.id)}`;
  });
  // เรียก action() เพื่อสร้างปุ่มเมนูพร้อมการทำงานเมื่อเลือก แล้วเก็บผลไว้ใน deleteAction
  const deleteAction = action(uiText('ลบพอร์ต'), async () => {
    // ถ้า window.UniGoPortfolio.isOwnPortfolio(current) เป็นค่าว่างหรือ false หรือ deleting เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || deleting) return;
    // ถ้า window.confirm(uiText('ต้องการลบพอร์ตนี้พร้อมรูปภาพหรือไม่?')) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!window.confirm(uiText('ต้องการลบพอร์ตนี้พร้อมรูปภาพหรือไม่?'))) return;
    // เก็บค่าจาก current ไว้ใน portfolio
    const portfolio = current;
    // เก็บ true ไว้ใน deleting
    deleting = true;
    // ทำคำสั่งด้านในทีละรายการของ menu.querySelectorAll('button')
    menu.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoPortfolio.storage.remove() โดยส่ง portfolio.id และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoPortfolio.storage.remove(portfolio.id);
      // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
      window.UniGoSaved.remove('portfolio', portfolio.id).catch(() => {});
      // ถ้า current?.id เท่ากับ portfolio.id ให้ทำคำสั่งในเงื่อนไขนี้
      if (current?.id === portfolio.id) window.UniGoPortfolio.viewer.close();
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
      document.dispatchEvent(new CustomEvent('portfolio:removed', { detail: portfolio }));
    } catch { window.alert(uiText('ลบพอร์ตไม่ได้ กรุณาลองอีกครั้ง')); }
    finally {
      // เก็บ false ไว้ใน deleting
      deleting = false;
      // ทำคำสั่งด้านในทีละรายการของ menu.querySelectorAll('button')
      menu.querySelectorAll('button').forEach((button) => { button.disabled = false; });
      // เรียก closeMenu() เพื่อปิดเมนูตัวเลือกที่กำลังเปิด
      closeMenu();
    }
  });
  // เรียก action() เพื่อสร้างปุ่มเมนูพร้อมการทำงานเมื่อเลือก แล้วเก็บผลไว้ใน restoreAction
  const restoreAction = action(uiText('กู้คืนพอร์ต'), async () => {
    // ถ้า window.UniGoPortfolio.isOwnPortfolio(current) เป็นค่าว่างหรือ false หรือ current?.deletedAt เป็นค่าว่างหรือ false หรือ restoring เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (!window.UniGoPortfolio.isOwnPortfolio(current) || !current?.deletedAt || restoring) return;
    // เก็บ true ไว้ใน restoring
    restoring = true;
    // ตั้ง restoreAction.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    restoreAction.disabled = true;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
      // เรียก window.UniGoPortfolio.storage.restore() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await window.UniGoPortfolio.storage.restore();
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
      document.dispatchEvent(new Event('portfolio:changed'));
      // ปิดหน้าต่างหรือการเชื่อมต่อ window.UniGoPortfolio.viewer
      window.UniGoPortfolio.viewer.close();
    } catch (error) {
      // เรียก window.alert() โดยส่ง error.message || uiText('กู้คืนพอร์ตไม่ได้ กรุณาลองอีกครั้ง')
      window.alert(error.message || uiText('กู้คืนพอร์ตไม่ได้ กรุณาลองอีกครั้ง'));
    } finally {
      // เก็บ false ไว้ใน restoring
      restoring = false;
      // ตั้ง restoreAction.disabled เป็น false เพื่อให้กลับมาใช้งานได้
      restoreAction.disabled = false;
    }
  });
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน deletedItems
  const deletedItems = document.createElement('div');
  // กำหนดคลาสให้ deletedItems เพื่อใช้จัดหน้าตาด้วย CSS
  deletedItems.className = 'portfolio-manage-deleted-items';
  // เพิ่ม deletedItems ลงใน menu
  menu.append(deletedItems);
  // เรียก action() เพื่อสร้างปุ่มเมนูพร้อมการทำงานเมื่อเลือก แล้วเก็บผลไว้ใน reportAction
  const reportAction = action(uiText('รายงานพอร์ต'), () => {});
  // ตั้ง reportAction.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
  reportAction.disabled = true;
  // เรียก uiText() โดยส่ง “ระบบรายงานพอร์ตยังไม่พร้อมใช้งาน” แล้วเก็บผลไว้ใน reportAction.title
  reportAction.title = uiText('ระบบรายงานพอร์ตยังไม่พร้อมใช้งาน');
  // เมื่อเกิดเหตุการณ์ portfolio:viewer-openedที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('portfolio:viewer-opened', (event) => {
    // เก็บ ค่า event.detail ไว้ใน current
    current = event.detail;
    // เรียก window.UniGoPortfolio.isOwnPortfolio() โดยส่ง current แล้วเก็บผลไว้ใน own
    const own = window.UniGoPortfolio.isOwnPortfolio(current);
    // ตั้ง area.hidden เป็น false เพื่อแสดงส่วนนี้
    area.hidden = false;
    // กำหนดว่าจะแสดงหรือซ่อน reportAction ตาม ค่าใน own
    reportAction.hidden = own;
    // ถ้า own ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Boolean() โดยส่ง current?.deletedAt มีค่าให้แสดง editAction ถ้าค่าว่างหรือ false ให้ซ่อน
    editAction.hidden = !own || Boolean(current?.deletedAt);
    // ถ้า own ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Boolean() โดยส่ง current?.deletedAt มีค่าให้แสดง deleteAction ถ้าค่าว่างหรือ false ให้ซ่อน
    deleteAction.hidden = !own || Boolean(current?.deletedAt);
    // ถ้า own ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ current?.deletedAt มีค่าให้แสดง restoreAction ถ้าค่าว่างหรือ false ให้ซ่อน
    restoreAction.hidden = !own || !current?.deletedAt;
    // ล้างเนื้อหาที่อยู่ภายใน deletedItems
    deletedItems.replaceChildren();
    // ถ้า own เป็นจริงหรือมีค่า และ current?.deletedAt เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (own && !current?.deletedAt) {
      // ทำคำสั่งด้านในทีละรายการของ current?.deletedItems || []
      (current?.deletedItems || []).forEach((item) => {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
        const button = document.createElement('button');
        // เปลี่ยนชนิดของ button เป็น “button”
        button.type = 'button';
        // ใส่ uiFormat`กู้คืนรูป: ${item.title || uiText('ผลงาน')}` เป็นข้อความที่แสดงใน button
        button.textContent = uiFormat`กู้คืนรูป: ${item.title || uiText('ผลงาน')}`;
        // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
        button.addEventListener('click', async () => {
          // ถ้า restoring เป็นจริงหรือมีค่า หรือ window.UniGoPortfolio.isOwnPortfolio(current) เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
          if (restoring || !window.UniGoPortfolio.isOwnPortfolio(current)) return;
          // เก็บ true ไว้ใน restoring
          restoring = true;
          // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
          button.disabled = true;
          // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
          try {
            // เรียก window.UniGoPortfolio.storage.restoreItem() โดยส่ง item.id และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await window.UniGoPortfolio.storage.restoreItem(item.id);
            // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก document ทำงานต่อ
            document.dispatchEvent(new Event('portfolio:changed'));
            // ปิดหน้าต่างหรือการเชื่อมต่อ window.UniGoPortfolio.viewer
            window.UniGoPortfolio.viewer.close();
          } catch (error) {
            // เรียก window.alert() โดยส่ง error.message || uiText('กู้คืนรูปไม่ได้ กรุณาลองอีกครั้ง')
            window.alert(error.message || uiText('กู้คืนรูปไม่ได้ กรุณาลองอีกครั้ง'));
          } finally {
            // เก็บ false ไว้ใน restoring
            restoring = false;
            // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
            button.disabled = false;
          }
        });
        // เพิ่ม button ลงใน deletedItems
        deletedItems.append(button);
      });
    }
    // เรียก closeMenu() เพื่อปิดเมนูตัวเลือกที่กำลังเปิด
    closeMenu();
  });
  // เมื่อเกิดเหตุการณ์ portfolio:viewer-closedที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('portfolio:viewer-closed', () => { current = null; closeMenu(); });
  // เมื่อกดที่ toggle ให้ทำคำสั่งในฟังก์ชันด้านใน
  toggle.addEventListener('click', () => {
    // ถ้า menu.hidden มีค่าให้แสดง menu ถ้าค่าว่างหรือ false ให้ซ่อน
    menu.hidden = !menu.hidden;
    // กำหนดคุณสมบัติ “aria-expanded” ของ toggle เป็น String(!menu.hidden)
    toggle.setAttribute('aria-expanded', String(!menu.hidden));
  });
  // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('click', (event) => { if (!area.contains(event.target)) closeMenu(); });
  // เมื่อกดแป้นพิมพ์ที่ area ให้ทำคำสั่งในฟังก์ชันด้านใน
  area.addEventListener('keydown', (event) => {
    // ถ้า event.key ไม่เท่ากับ “Escape” หรือ menu.hidden เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (event.key !== 'Escape' || menu.hidden) return;
    // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
    event.preventDefault();
    // หยุดเหตุการณ์ไม่ให้ส่งต่อไปยังองค์ประกอบแม่
    event.stopPropagation();
    // เรียก closeMenu() เพื่อปิดเมนูตัวเลือกที่กำลังเปิด
    closeMenu();
    // ย้ายจุดกรอกหรือจุดกดไปที่ toggle เพื่อให้ใช้งานต่อได้ทันที
    toggle.focus();
  });
}());
