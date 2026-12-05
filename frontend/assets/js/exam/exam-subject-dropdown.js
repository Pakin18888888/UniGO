// ใช้เมนูแบบ Portfolio แต่เก็บค่าที่เลือกใน select เดิมเพื่อกรองข้อสอบ
(function () {
  const select = document.querySelector('#exam-subject-select');
  const dropdown = document.querySelector('#exam-subject-dropdown');
  const summary = dropdown.querySelector('summary');
  const title = summary.querySelector('span');
  const list = dropdown.querySelector('.portfolio-dropdown-options');

  function updateSelection() {
    title.textContent = select.selectedOptions[0]?.textContent || 'เลือกวิชาสอบ';
    dropdown.classList.toggle('has-selection', Boolean(select.value));
    list.querySelectorAll('button').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
    });
  }

  // สร้างรายการใหม่เมื่อสลับ TGAT, TPAT หรือ A-Level และเมื่อโหลดข้อสอบเสร็จ
  function renderOptions() {
    dropdown.open = false;
    list.replaceChildren();
    Array.from(select.options).forEach((option) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.value = option.value;
      button.textContent = option.textContent;
      button.addEventListener('click', () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change'));
        dropdown.open = false;
        summary.focus();
      });
      list.append(button);
    });
    updateSelection();
  }
  select.addEventListener('exam:subjects-updated', renderOptions);
  select.addEventListener('change', updateSelection);
  document.addEventListener('click', (event) => {
    if (!dropdown.contains(event.target)) dropdown.open = false;
  });
  dropdown.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      dropdown.open = false;
      summary.focus();
    }
  });
  renderOptions();
}());
