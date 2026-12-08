var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// สร้างการ์ดพอร์ตแบบเดียวกันในหน้าพอร์ตและหน้าผลค้นหา
window.UniGoPortfolio.createCard = function (portfolio, objectUrls = []) {
  // ค่าที่รับมา: portfolio = ข้อมูลพอร์ต / objectUrls

  // ถ้า portfolio.source เท่ากับ “api” ให้ทำคำสั่งในเงื่อนไขนี้
  if (portfolio.source === 'api') {
    // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน card
    const card = document.createElement('article');
    // กำหนดคลาสให้ card เพื่อใช้จัดหน้าตาด้วย CSS
    card.className = 'portfolio-card portfolio-card-api';
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน openCover
    const openCover = document.createElement('button');
    // เปลี่ยนชนิดของ openCover เป็น “button”
    openCover.type = 'button';
    // กำหนดคลาสให้ openCover เพื่อใช้จัดหน้าตาด้วย CSS
    openCover.className = 'portfolio-open-cover';
    // กำหนดคุณสมบัติ “aria-label” ของ openCover เป็น uiText('เปิดพอร์ต') + ' ' + portfolio.title
    openCover.setAttribute('aria-label', uiText('เปิดพอร์ต') + ' ' + portfolio.title);
    // ถ้า portfolio.cover เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (portfolio.cover) {
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
      const image = document.createElement('img');
      // กำหนดคลาสให้ image เพื่อใช้จัดหน้าตาด้วย CSS
      image.className = 'portfolio-card-cover';
      // กำหนดลิงก์ของ image เป็น ค่า portfolio.cover
      image.src = portfolio.cover;
      // เก็บ “” ไว้ใน image.alt
      image.alt = '';
      // เก็บ “lazy” ไว้ใน image.loading
      image.loading = 'lazy';
      // เพิ่ม image ลงใน openCover
      openCover.append(image);
    } else {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน placeholder
      const placeholder = document.createElement('span');
      // กำหนดคลาสให้ placeholder เพื่อใช้จัดหน้าตาด้วย CSS
      placeholder.className = 'portfolio-card-placeholder';
      // ใส่ ค่าที่เลือกตามเงื่อนไข portfolio.deletedAt เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน placeholder
      placeholder.textContent = portfolio.deletedAt ? uiText('พอร์ตถูกลบชั่วคราว') : uiText('ยังไม่มีรูปผลงาน');
      // เพิ่ม placeholder ลงใน openCover
      openCover.append(placeholder);
    }
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน details
    const details = document.createElement('span');
    // กำหนดคลาสให้ details เพื่อใช้จัดหน้าตาด้วย CSS
    details.className = 'portfolio-card-details';
    // เรียก window.UniGoPortfolio.getAuthor() โดยส่ง portfolio แล้วเก็บผลไว้ใน author
    const author = window.UniGoPortfolio.getAuthor(portfolio);
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน authorLine
    const authorLine = document.createElement('span');
    // กำหนดคลาสให้ authorLine เพื่อใช้จัดหน้าตาด้วย CSS
    authorLine.className = 'portfolio-card-author';
    // สร้างแท็ก “b” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน authorName
    const authorName = document.createElement('b');
    // ใส่ ค่า author.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า author.username ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “ผู้ใช้ UniGO” เป็นข้อความที่แสดงใน authorName
    authorName.textContent = author.displayName || author.username || uiText('ผู้ใช้ UniGO');
    // เพิ่ม authorName ลงใน authorLine
    authorLine.append(authorName);
    // เก็บ ออบเจ็กต์ที่รวม school, university, general ไว้ใน educationLabels
    const educationLabels = { school: 'นักเรียน', university: 'นักศึกษา', general: 'บุคคลทั่วไป' };
    // เก็บ ค่า educationLabels[author.educationType] ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า author.role ถ้าเป็นค่าว่างหรือ false จึงใช้ “บุคคลทั่วไป” ไว้ใน roleName
    const roleName = educationLabels[author.educationType] || author.role || 'บุคคลทั่วไป';
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน role
    const role = document.createElement('span');
    // กำหนดคลาสให้ role เพื่อใช้จัดหน้าตาด้วย CSS
    role.className = 'portfolio-author-role';
    // เก็บค่าจาก roleName ไว้ใน role.dataset.role
    role.dataset.role = roleName;
    // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน role
    role.textContent = ` · ${uiText(roleName)}`;
    // เพิ่ม role ลงใน authorLine
    authorLine.append(role);
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน username
    const username = document.createElement('span');
    // กำหนดคลาสให้ username เพื่อใช้จัดหน้าตาด้วย CSS
    username.className = 'portfolio-card-username';
    // ใส่ ค่าที่เลือกตามเงื่อนไข author.username เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน username
    username.textContent = author.username ? `@${author.username.replace(/^@/, '')}` : '';
    // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
    const title = document.createElement('strong');
    // กำหนดคลาสให้ title เพื่อใช้จัดหน้าตาด้วย CSS
    title.className = 'portfolio-card-faculty';
    // ใส่ ค่า portfolio.title ถ้าเป็นค่าว่างหรือ false จึงใช้ “Portfolio” เป็นข้อความที่แสดงใน title
    title.textContent = portfolio.title || 'Portfolio';
    // เก็บ ค่า window.UniGoPortfolio.options ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม universities, faculties ไว้ใน catalog
    const catalog = window.UniGoPortfolio.options || { universities: [], faculties: [] };
    // หาตัวแรกใน catalog.universities ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน university
    const university = catalog.universities.find((item) => item.id === String(portfolio.universityId || ''));
    // หาตัวแรกใน catalog.faculties ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน faculty
    const faculty = catalog.faculties.find((item) => item.id === String(portfolio.facultyId || ''));
    // เพิ่ม authorLine ลงใน details
    details.append(authorLine);
    // ถ้า username.textContent เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (username.textContent) details.append(username);
    // เพิ่ม title ลงใน details
    details.append(title);
    // ทำคำสั่งด้านในทีละรายการของ [faculty?.name, university?.name].filter(Boolean)
    [faculty?.name, university?.name].filter(Boolean).forEach((name) => {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน academic
      const academic = document.createElement('span');
      // กำหนดคลาสให้ academic เพื่อใช้จัดหน้าตาด้วย CSS
      academic.className = 'portfolio-card-academic';
      // นำค่า name ไปแสดงเป็นข้อความใน academic
      academic.textContent = name;
      // เพิ่ม academic ลงใน details
      details.append(academic);
    });
    // ถ้า portfolio.deletedAt เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (portfolio.deletedAt) {
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน deleted
      const deleted = document.createElement('span');
      // กำหนดคลาสให้ deleted เพื่อใช้จัดหน้าตาด้วย CSS
      deleted.className = 'portfolio-card-university';
      // ใส่ เรียก uiText() โดยส่ง “ลบชั่วคราว” เป็นข้อความที่แสดงใน deleted
      deleted.textContent = uiText('ลบชั่วคราว');
      // เพิ่ม deleted ลงใน details
      details.append(deleted);
    }
    // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน openDetails
    const openDetails = document.createElement('button');
    // เปลี่ยนชนิดของ openDetails เป็น “button”
    openDetails.type = 'button';
    // กำหนดคลาสให้ openDetails เพื่อใช้จัดหน้าตาด้วย CSS
    openDetails.className = 'portfolio-open-details';
    // เพิ่ม details ลงใน openDetails
    openDetails.append(details);
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน summary
    const summary = document.createElement('div');
    // กำหนดคลาสให้ summary เพื่อใช้จัดหน้าตาด้วย CSS
    summary.className = 'portfolio-card-summary';
    // เพิ่ม openDetails ลงใน summary
    summary.append(openDetails);
    // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน wrapper
    const wrapper = document.createElement('div');
    // กำหนดคลาสให้ wrapper เพื่อใช้จัดหน้าตาด้วย CSS
    wrapper.className = 'portfolio-card-wrap';
    // เก็บ ค่า portfolio.id ไว้ใน wrapper.dataset.portfolioId
    wrapper.dataset.portfolioId = portfolio.id;
    // เพิ่ม card, window.createSavedButton({ type: 'portfolio', id: portfolio.id, title: portfolio.title || 'Port ลงใน wrapper
    wrapper.append(card, window.createSavedButton({
      type: 'portfolio', id: portfolio.id, title: portfolio.title || 'Portfolio',
      detail: portfolio.summary || '', image: portfolio.cover || null, iconOnly: true
    }));
    // เพิ่ม openCover, summary ลงใน card
    card.append(openCover, summary);
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน cardError
    const cardError = document.createElement('p');
    // กำหนดคลาสให้ cardError เพื่อใช้จัดหน้าตาด้วย CSS
    cardError.className = 'portfolio-card-error';
    // กำหนดคุณสมบัติ “role” ของ cardError เป็น “alert”
    cardError.setAttribute('role', 'alert');
    // ตั้ง cardError.hidden เป็น true เพื่อซ่อนส่วนนี้
    cardError.hidden = true;
    // เพิ่ม cardError ลงใน card
    card.append(cardError);
    // โหลดพอร์ตล่าสุดแล้วเปิดหน้าดูผลงาน
    async function openPortfolio(opener) {
      // ค่าที่รับมา: opener = ปุ่มหรือรูปที่กดเปิดหน้าต่าง

      // ตั้ง cardError.hidden เป็น true เพื่อซ่อนส่วนนี้
      cardError.hidden = true;
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // เก็บค่าจาก portfolio ไว้ใน detail
        let detail = portfolio;
        // ถ้า portfolio.directory เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (portfolio.directory) {
          // รอเรียก window.UniGoPortfolio.storage.getForUser() โดยส่ง portfolio.authorId และรอให้เสร็จ แล้วเก็บผลไว้ใน records
          const records = await window.UniGoPortfolio.storage.getForUser(portfolio.authorId);
          // เก็บ ค่า records[0] ไว้ใน detail
          detail = records[0];
          // ถ้า detail เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
          if (!detail) throw new Error(uiText('พอร์ตนี้ไม่พร้อมให้เข้าชมแล้ว'));
        }
        // เรียก window.UniGoPortfolio.viewer.open() โดยส่ง detail, opener
        window.UniGoPortfolio.viewer.open(detail, opener);
      } catch {
        // ใส่ เรียก uiText() โดยส่ง “เปิดพอร์ตไม่สำเร็จ หรือเจ้าของเปลี่ยนการมองเห็นแล้ว” เป็นข้อความที่แสดงใน cardError
        cardError.textContent = uiText('เปิดพอร์ตไม่สำเร็จ หรือเจ้าของเปลี่ยนการมองเห็นแล้ว');
        // ตั้ง cardError.hidden เป็น false เพื่อแสดงส่วนนี้
        cardError.hidden = false;
      }
    }
    // เมื่อกดที่ openCover ให้ทำคำสั่งในฟังก์ชันด้านใน
    openCover.addEventListener('click', () => openPortfolio(openCover));
    // เมื่อกดที่ openDetails ให้ทำคำสั่งในฟังก์ชันด้านใน
    openDetails.addEventListener('click', () => openPortfolio(openDetails));
    // ส่งค่าใน wrapper กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return wrapper;
  }
  // เก็บ ค่า window.UniGoPortfolio.options ไว้ใน options
  const options = window.UniGoPortfolio.options;
      // หาตัวแรกใน options.universities ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน university
      const university = options.universities.find((item) => item.id === portfolio.universityId);
      // เรียก window.UniGoPortfolio.getFaculty() โดยส่ง portfolio แล้วเก็บผลไว้ใน faculty
      const faculty = window.UniGoPortfolio.getFaculty(portfolio);
      // ถ้า university เป็นค่าว่างหรือ false หรือ faculty เป็นค่าว่างหรือ false หรือ portfolio.cover เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!university || !faculty || !portfolio.cover) return;
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน card
      const card = document.createElement('div');
      // กำหนดคลาสให้ card เพื่อใช้จัดหน้าตาด้วย CSS
      card.className = 'portfolio-card';
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน openCover
      const openCover = document.createElement('button');
      // เปลี่ยนชนิดของ openCover เป็น “button”
      openCover.type = 'button';
      // กำหนดคลาสให้ openCover เพื่อใช้จัดหน้าตาด้วย CSS
      openCover.className = 'portfolio-open-cover';
      // กำหนดคุณสมบัติ “aria-label” ของ openCover เป็น uiFormat`เปิดพอร์ต ${university.name} · ${faculty.name}`
      openCover.setAttribute('aria-label', uiFormat`เปิดพอร์ต ${university.name} · ${faculty.name}`);
      // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน cover
      const cover = document.createElement('img');
      // กำหนดคลาสให้ cover เพื่อใช้จัดหน้าตาด้วย CSS
      cover.className = 'portfolio-card-cover';
      // กำหนดลิงก์ของ cover เป็น สร้างลิงก์ชั่วคราวของไฟล์ในเครื่องเพื่อใช้แสดงรูปตัวอย่าง
      cover.src = URL.createObjectURL(portfolio.cover);
      // เพิ่ม cover.src ต่อท้ายรายการ objectUrls
      objectUrls.push(cover.src);
      // เรียก uiText() โดยส่ง “หน้าปกพอร์ต” แล้วเก็บผลไว้ใน cover.alt
      cover.alt = uiText('หน้าปกพอร์ต');
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน details
      const details = document.createElement('span');
      // กำหนดคลาสให้ details เพื่อใช้จัดหน้าตาด้วย CSS
      details.className = 'portfolio-card-details';
      // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน facultyName
      const facultyName = document.createElement('strong');
      // กำหนดคลาสให้ facultyName เพื่อใช้จัดหน้าตาด้วย CSS
      facultyName.className = 'portfolio-card-faculty';
      // ใส่ ค่า faculty.name เป็นข้อความที่แสดงใน facultyName
      facultyName.textContent = faculty.name;
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน universityName
      const universityName = document.createElement('span');
      // กำหนดคลาสให้ universityName เพื่อใช้จัดหน้าตาด้วย CSS
      universityName.className = 'portfolio-card-university';
      // ใส่ ค่า university.name เป็นข้อความที่แสดงใน universityName
      universityName.textContent = university.name;
      // เพิ่ม facultyName, universityName ลงใน details
      details.append(facultyName, universityName);
      // เรียก window.UniGoPortfolio.getAuthor() โดยส่ง portfolio แล้วเก็บผลไว้ใน authorInfo
      const authorInfo = window.UniGoPortfolio.getAuthor(portfolio);
      // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน authorLine
      const authorLine = document.createElement('span');
      // กำหนดคลาสให้ authorLine เพื่อใช้จัดหน้าตาด้วย CSS
      authorLine.className = 'portfolio-card-author';
      // สร้างแท็ก “b” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน authorName
      const authorName = document.createElement('b');
      // ใส่ ค่า authorInfo.displayName ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก uiText() โดยส่ง “คุณ” เป็นข้อความที่แสดงใน authorName
      authorName.textContent = authorInfo.displayName || uiText('คุณ');
      // เพิ่ม authorName ลงใน authorLine
      authorLine.append(authorName);
      // ถ้า authorInfo.role เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (authorInfo.role) {
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน role
        const role = document.createElement('span');
        // กำหนดคลาสให้ role เพื่อใช้จัดหน้าตาด้วย CSS
        role.className = 'portfolio-author-role';
        // เก็บ ค่า authorInfo.role ไว้ใน role.dataset.role
        role.dataset.role = authorInfo.role;
        // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน role
        role.textContent = ` · ${authorInfo.role}`;
        // เพิ่ม role ลงใน authorLine
        authorLine.append(role);
      }
      // แทรกไว้ด้านหน้า authorLine ลงใน details
      details.prepend(authorLine);
      // เพิ่ม cover ลงใน openCover
      openCover.append(cover);
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน summary
      const summary = document.createElement('div');
      // กำหนดคลาสให้ summary เพื่อใช้จัดหน้าตาด้วย CSS
      summary.className = 'portfolio-card-summary';
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน openDetails
      const openDetails = document.createElement('button');
      // เปลี่ยนชนิดของ openDetails เป็น “button”
      openDetails.type = 'button';
      // กำหนดคลาสให้ openDetails เพื่อใช้จัดหน้าตาด้วย CSS
      openDetails.className = 'portfolio-open-details';
      // เพิ่ม details ลงใน openDetails
      openDetails.append(details);
      // เพิ่ม openDetails, window.UniGoPortfolio.likes.createButton(portfolio) ลงใน summary
      summary.append(openDetails, window.UniGoPortfolio.likes.createButton(portfolio));
      // เพิ่ม openCover, summary ลงใน card
      card.append(openCover, summary);
      // เมื่อกดที่ openCover ให้ทำคำสั่งในฟังก์ชันด้านใน
      openCover.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, openCover));
      // เมื่อกดที่ openDetails ให้ทำคำสั่งในฟังก์ชันด้านใน
      openDetails.addEventListener('click', () => window.UniGoPortfolio.viewer.open(portfolio, openDetails));
      // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน wrapper
      const wrapper = document.createElement('div');
      // กำหนดคลาสให้ wrapper เพื่อใช้จัดหน้าตาด้วย CSS
      wrapper.className = 'portfolio-card-wrap';
      // เก็บ ค่า portfolio.id ไว้ใน wrapper.dataset.portfolioId
      wrapper.dataset.portfolioId = portfolio.id;
      // เพิ่ม card, window.createSavedButton({ type: 'portfolio', id: portfolio.id, title: uiFormat`พอร์ต ${faculty ลงใน wrapper
      wrapper.append(card, window.createSavedButton({
        type: 'portfolio', id: portfolio.id,
        title: uiFormat`พอร์ต ${faculty.name} · ${university.name}`,
        detail: portfolio.caption || '', image: portfolio.cover,
        demo: Boolean(portfolio.demo), iconOnly: true
      }));
      // ส่งค่าใน wrapper กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return wrapper;
};
