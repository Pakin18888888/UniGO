var uiText = window.UniGoPreferences?.t || (text => text);
// ใช้เมนูรูปแบบเดียวกันทั้งตัวกรองและฟอร์มแชร์ โดยเก็บค่าไว้ใน select เดิม
(function () {
  // หาส่วนของหน้าเว็บทั้งหมดที่ตรงกับ “.portfolio-dropdown” จาก document แล้วเก็บไว้ใน dropdowns
  const dropdowns = document.querySelectorAll('.portfolio-dropdown');

  // ทำคำสั่งด้านในทีละรายการของ dropdowns
  dropdowns.forEach((dropdown) => {
    // หาส่วนของหน้าเว็บที่ตรงกับ dropdown.dataset.select จาก document แล้วเก็บไว้ใน select
    const select = document.getElementById(dropdown.dataset.select);
    // หาส่วนของหน้าเว็บที่ตรงกับ “summary” จาก dropdown แล้วเก็บไว้ใน summary
    const summary = dropdown.querySelector('summary');
    // หาส่วนของหน้าเว็บที่ตรงกับ “span” จาก summary แล้วเก็บไว้ใน title
    const title = summary.querySelector('span');
    // หาส่วนของหน้าเว็บที่ตรงกับ “.portfolio-dropdown-options” จาก dropdown แล้วเก็บไว้ใน list
    const list = dropdown.querySelector('.portfolio-dropdown-options');

    // อัปเดตชื่อบนปุ่มและเครื่องหมายว่ารายการใดถูกเลือก
    function updateSelection() {
      // เก็บ select.selectedOptions[0]?.textContent ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไว้ใน selectedLabel
      const selectedLabel = select.selectedOptions[0]?.textContent || '';
      // เก็บ ผลตรวจเงื่อนไข dropdown.dataset.select เท่ากับ “portfolio-filter-university” และ window.matchMedia?.('(max-width: 760px)')?.matches เป็นจริงหรือมีค่า และ Boolean(select.value) เป็นจริงหรือมีค่า ไว้ใน isMobileUniversityFilter
      const isMobileUniversityFilter = dropdown.dataset.select === 'portfolio-filter-university'
        && window.matchMedia?.('(max-width: 760px)')?.matches && Boolean(select.value);
      // เก็บ ค่าที่เลือกตามเงื่อนไข isMobileUniversityFilter เป็นจริงหรือมีค่า ไว้ใน university
      const university = isMobileUniversityFilter
        ? window.UniGoPortfolio?.options?.universities?.find(item => String(item.id) === select.value)
        : null;
      // ใส่ university?.shortName?.replace(/[.．]/g, '').trim() ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าใน selectedLabel เป็นข้อความที่แสดงใน title
      title.textContent = university?.shortName?.replace(/[.．]/g, '').trim() || selectedLabel;
      // กำหนดคุณสมบัติ “aria-label” ของ summary เป็น selectedLabel
      summary.setAttribute('aria-label', selectedLabel);
      // กำหนดคุณสมบัติ “aria-disabled” ของ summary เป็น String(select.disabled)
      summary.setAttribute('aria-disabled', String(select.disabled));
      // ถ้า select.disabled เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (select.disabled) dropdown.open = false;
      // สลับคลาส “has-selection” ของ dropdown เพื่ออัปเดตหน้าตาหรือสถานะ
      dropdown.classList.toggle('has-selection', Boolean(select.value));
      // ทำคำสั่งด้านในทีละรายการของ list.querySelectorAll('button')
      list.querySelectorAll('button').forEach((button) => {
        // กำหนดคุณสมบัติ “aria-pressed” ของ button เป็น String(button.dataset.value === select.value)
        button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
      });
    }

    // วาดเมนูใหม่เมื่อรายการคณะเปลี่ยนตามมหาวิทยาลัย
    function renderOptions() {
      // ล้างเนื้อหาที่อยู่ภายใน list
      list.replaceChildren();
      // ทำคำสั่งด้านในทีละรายการของ Array.from(select.options)
      Array.from(select.options).forEach((option) => {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
        const button = document.createElement('button');
        // เปลี่ยนชนิดของ button เป็น “button”
        button.type = 'button';
        // ใส่ ค่าที่เลือกตามเงื่อนไข option.value เป็นจริงหรือมีค่า หรือ select.required เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน button
        button.textContent = option.value || select.required ? option.textContent : uiText('ทั้งหมด');
        // เติมค่าของช่อง button.dataset ด้วย ค่าที่กรอกจาก option
        button.dataset.value = option.value;
        // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
        button.addEventListener('click', () => {
          // ถ้า select.disabled เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
          if (select.disabled) return;
          // เติมค่าของช่อง select ด้วย ค่าที่กรอกจาก option
          select.value = option.value;
          // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก select ทำงานต่อ
          select.dispatchEvent(new Event('change'));
          // เก็บ false ไว้ใน dropdown.open
          dropdown.open = false;
          // ย้ายจุดกรอกหรือจุดกดไปที่ summary เพื่อให้ใช้งานต่อได้ทันที
          summary.focus();
        });
        // เพิ่ม button ลงใน list
        list.append(button);
      });
      // เรียก updateSelection() เพื่ออัปเดตชื่อบนปุ่มและเครื่องหมายว่ารายการใดถูกเลือก
      updateSelection();
    }
    // เรียก renderOptions() เพื่อวาดเมนูใหม่เมื่อรายการคณะเปลี่ยนตามมหาวิทยาลัย
    renderOptions();
    // เมื่อเกิดเหตุการณ์ portfolio:options-updatedที่ select ให้เรียก renderOptions() ต่อ
    select.addEventListener('portfolio:options-updated', renderOptions);

    // เมื่อเปลี่ยนค่าที่ select ให้เรียก updateSelection() ต่อ
    select.addEventListener('change', updateSelection);
    window.matchMedia?.('(max-width: 760px)')?.addEventListener?.('change', updateSelection);
    // เมื่อกดที่ document.querySelector('#portfolio-filter-all') ให้ทำคำสั่งในฟังก์ชันด้านใน
    document.querySelector('#portfolio-filter-all').addEventListener('click', () => {
      // ถ้า select.form เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
      if (select.form) return;
      // เรียก updateSelection() เพื่ออัปเดตชื่อบนปุ่มและเครื่องหมายว่ารายการใดถูกเลือก
      updateSelection();
      // เก็บ false ไว้ใน dropdown.open
      dropdown.open = false;
    });

    // เมื่อยกเลิกหรือแชร์สำเร็จ ให้ชื่อบนเมนูกลับไปตรงกับค่าในฟอร์ม
    if (select.form) {
      // เมื่อเกิดเหตุการณ์ resetที่ select.form ให้ทำคำสั่งในฟังก์ชันด้านใน
      select.form.addEventListener('reset', () => {
        // เก็บ false ไว้ใน dropdown.open
        dropdown.open = false;
        // เรียก queueMicrotask() โดยส่ง updateSelection
        queueMicrotask(updateSelection);
      });
    }
    // เมื่อกดที่ summary ให้ทำคำสั่งในฟังก์ชันด้านใน
    summary.addEventListener('click', (event) => {
      // ถ้า select.disabled เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (select.disabled) event.preventDefault();
    });

    // เปิดได้ครั้งละหนึ่งเมนู และปิดเมื่อคลิกนอกเมนูหรือกด Escape
    dropdown.addEventListener('toggle', () => {
      // ถ้า dropdown.open เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!dropdown.open) return;
      // ทำคำสั่งด้านในทีละรายการของ dropdowns
      dropdowns.forEach((other) => { if (other !== dropdown) other.open = false; });
    });
    // เมื่อกดแป้นพิมพ์ที่ dropdown ให้ทำคำสั่งในฟังก์ชันด้านใน
    dropdown.addEventListener('keydown', (event) => {
      // ถ้า event.key เท่ากับ “Escape” และ dropdown.open เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (event.key === 'Escape' && dropdown.open) {
        // หยุดพฤติกรรมปกติของเบราว์เซอร์ เช่น ส่งฟอร์มแล้วโหลดหน้าใหม่
        event.preventDefault();
        // หยุดเหตุการณ์ไม่ให้ส่งต่อไปยังองค์ประกอบแม่
        event.stopPropagation();
        // เก็บ false ไว้ใน dropdown.open
        dropdown.open = false;
        // ย้ายจุดกรอกหรือจุดกดไปที่ summary เพื่อให้ใช้งานต่อได้ทันที
        summary.focus();
      }
    });
    // เมื่อกดที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
    document.addEventListener('click', (event) => {
      // ถ้า dropdown.contains(event.target) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!dropdown.contains(event.target)) dropdown.open = false;
    });
    // เรียก updateSelection() เพื่ออัปเดตชื่อบนปุ่มและเครื่องหมายว่ารายการใดถูกเลือก
    updateSelection();
  });
}());
