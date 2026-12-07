var uiText = window.UniGoPreferences?.t || (text => text);
// ใช้เมนูรูปแบบเดียวกันทั้งตัวกรองและฟอร์มแชร์ โดยเก็บค่าไว้ใน select เดิม
(function () {
  const dropdowns = document.querySelectorAll('.portfolio-dropdown');

  dropdowns.forEach((dropdown) => {
    const select = document.getElementById(dropdown.dataset.select);
    const summary = dropdown.querySelector('summary');
    const title = summary.querySelector('span');
    const list = dropdown.querySelector('.portfolio-dropdown-options');

    // อัปเดตชื่อบนปุ่มและเครื่องหมายว่ารายการใดถูกเลือก
    function updateSelection() {
      const selectedLabel = select.selectedOptions[0]?.textContent || '';
      const isMobileUniversityFilter = dropdown.dataset.select === 'portfolio-filter-university'
        && window.matchMedia?.('(max-width: 760px)')?.matches && Boolean(select.value);
      const university = isMobileUniversityFilter
        ? window.UniGoPortfolio?.options?.universities?.find(item => String(item.id) === select.value)
        : null;
      title.textContent = university?.shortName?.replace(/[.．]/g, '').trim() || selectedLabel;
      summary.setAttribute('aria-label', selectedLabel);
      summary.setAttribute('aria-disabled', String(select.disabled));
      if (select.disabled) dropdown.open = false;
      dropdown.classList.toggle('has-selection', Boolean(select.value));
      list.querySelectorAll('button').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
      });
    }

    // วาดเมนูใหม่เมื่อรายการคณะเปลี่ยนตามมหาวิทยาลัย
    function renderOptions() {
      list.replaceChildren();
      Array.from(select.options).forEach((option) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = option.value || select.required ? option.textContent : uiText('ทั้งหมด');
        button.dataset.value = option.value;
        button.addEventListener('click', () => {
          if (select.disabled) return;
          select.value = option.value;
          select.dispatchEvent(new Event('change'));
          dropdown.open = false;
          summary.focus();
        });
        list.append(button);
      });
      updateSelection();
    }
    renderOptions();
    select.addEventListener('portfolio:options-updated', renderOptions);

    select.addEventListener('change', updateSelection);
    window.matchMedia?.('(max-width: 760px)')?.addEventListener?.('change', updateSelection);
    document.querySelector('#portfolio-filter-all').addEventListener('click', () => {
      if (select.form) return;
      updateSelection();
      dropdown.open = false;
    });

    // เมื่อยกเลิกหรือแชร์สำเร็จ ให้ชื่อบนเมนูกลับไปตรงกับค่าในฟอร์ม
    if (select.form) {
      select.form.addEventListener('reset', () => {
        dropdown.open = false;
        queueMicrotask(updateSelection);
      });
    }
    summary.addEventListener('click', (event) => {
      if (select.disabled) event.preventDefault();
    });

    // เปิดได้ครั้งละหนึ่งเมนู และปิดเมื่อคลิกนอกเมนูหรือกด Escape
    dropdown.addEventListener('toggle', () => {
      if (!dropdown.open) return;
      dropdowns.forEach((other) => { if (other !== dropdown) other.open = false; });
    });
    dropdown.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && dropdown.open) {
        event.preventDefault();
        event.stopPropagation();
        dropdown.open = false;
        summary.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (!dropdown.contains(event.target)) dropdown.open = false;
    });
    updateSelection();
  });
}());
