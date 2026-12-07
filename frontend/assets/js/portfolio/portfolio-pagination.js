var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// แบ่งรายการพอร์ตเป็นหน้าละ 3 แถว ตามจำนวนคอลัมน์ของหน้าจอ
(function () {
  const navigation = document.querySelector('#portfolio-pagination');
  const mobile = window.matchMedia('(max-width: 760px)');
  const desktop = window.matchMedia('(min-width: 1101px)');
  let currentPage = 1;

  function pageSize() {
    const columns = mobile.matches ? 2 : (desktop.matches ? 4 : 3);
    return columns * 3;
  }

  // เปลี่ยนหน้าแล้วแจ้งให้ฟีดวาดเฉพาะการ์ดของหน้านั้น
  function changePage(page) {
    currentPage = page;
    document.dispatchEvent(new Event('portfolio:page-changed'));
    navigation.querySelector('.portfolio-page-number')?.focus();
    document.querySelector('#portfolio-cards').scrollIntoView({ block: 'start' });
  }

  function createButton(text, page, label, disabled = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.disabled = disabled;
    button.addEventListener('click', () => changePage(page));
    return button;
  }

  // แสดงเลขหน้าปัจจุบันตรงกลาง ลูกศรสีเทาจะถูกปิดการกดจริง
  function getPageItems(items) {
    const size = pageSize();
    const totalPages = Math.max(1, Math.ceil(items.length / size));
    currentPage = Math.min(currentPage, totalPages);
    navigation.replaceChildren();
    navigation.hidden = items.length < size;
    if (!navigation.hidden) {
      const number = document.createElement('span');
      number.className = 'portfolio-page-number';
      number.textContent = currentPage;
      number.tabIndex = -1;
      number.setAttribute('aria-current', 'page');
      number.setAttribute('aria-label', uiFormat`หน้า ${currentPage} จาก ${totalPages}`);
      navigation.append(
        createButton('◀', currentPage - 1, uiText('หน้าก่อนหน้า'), currentPage === 1),
        number,
        createButton('▶', currentPage + 1, uiText('หน้าถัดไป'), currentPage === totalPages)
      );
    }
    const start = (currentPage - 1) * size;
    return items.slice(start, start + size);
  }

  function reset() { currentPage = 1; }
  [mobile, desktop].forEach((query) => query.addEventListener('change', () => {
    reset();
    document.dispatchEvent(new Event('portfolio:page-changed'));
  }));
  window.UniGoPortfolio.pagination = { getPageItems, reset };
}());
