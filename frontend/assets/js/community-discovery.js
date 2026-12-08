// แสดงหัวข้อยอดนิยมและอันดับมหาวิทยาลัยในแถบขวา
var uiText = window.UniGoPreferences?.t || (text => text);
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#trending-tags” จาก document แล้วเก็บไว้ใน tags
  const tags = document.querySelector('#trending-tags');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#tags-empty” จาก document แล้วเก็บไว้ใน tagsEmpty
  const tagsEmpty = document.querySelector('#tags-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#social-university-list” จาก document แล้วเก็บไว้ใน universities
  const universities = document.querySelector('#social-university-list');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#universities-empty” จาก document แล้วเก็บไว้ใน universitiesEmpty
  const universitiesEmpty = document.querySelector('#universities-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#university-ranking-basis” จาก document แล้วเก็บไว้ใน rankingBasis
  const rankingBasis = document.querySelector('#university-ranking-basis');

  // ถ้า tags เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (tags) {
    // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน loading
    const loading = document.createElement('span');
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลดหัวข้อ…” เป็นข้อความที่แสดงใน loading
    loading.textContent = uiText('กำลังโหลดหัวข้อ…');
    // แทนเนื้อหาเดิมของ tags ด้วย loading
    tags.replaceChildren(loading);
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    window.UniGoApi.request('/api/v1/hashtags/trending?limit=5').then(payload => {
      // เก็บ payload?.data?.hashtags ไว้ใน items
      const items = payload?.data?.hashtags;
      // ถ้า payload?.success ไม่เท่ากับ true หรือ Array.isArray(items) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (payload?.success !== true || !Array.isArray(items)) throw new Error('Invalid trending response');
      // ล้างเนื้อหาที่อยู่ภายใน tags
      tags.replaceChildren();
      // ถ้า tagsEmpty เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (tagsEmpty) {
        // กำหนดว่าจะแสดงหรือซ่อน tagsEmpty ตาม items.length > 0
        tagsEmpty.hidden = items.length > 0;
        // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีหัวข้อที่กำลังได้รับความสนใจ” เป็นข้อความที่แสดงใน tagsEmpty
        tagsEmpty.textContent = uiText('ยังไม่มีหัวข้อที่กำลังได้รับความสนใจ');
      }
      // ทำคำสั่งด้านในทีละรายการของ items
      items.forEach(item => {
        // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
        const button = document.createElement('button');
        // เปลี่ยนชนิดของ button เป็น “button”
        button.type = 'button';
        // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
        button.className = 'tag';
        // เก็บ ค่า item.name ไว้ใน button.dataset.hashtag
        button.dataset.hashtag = item.name;
        // ใส่ '#' + item.name เป็นข้อความที่แสดงใน button
        button.textContent = '#' + item.name;
        // กำหนดคุณสมบัติ “aria-label” ของ button เป็น uiText('กรองโพสต์ตามหัวข้อ ') + item.name
        button.setAttribute('aria-label', uiText('กรองโพสต์ตามหัวข้อ ') + item.name);
        // เพิ่ม button ลงใน tags
        tags.append(button);
      });
    }).catch(() => {
      // ล้างเนื้อหาที่อยู่ภายใน tags
      tags.replaceChildren();
      // ถ้า tagsEmpty เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (tagsEmpty) { tagsEmpty.hidden = false; tagsEmpty.textContent = uiText('โหลดหัวข้อไม่สำเร็จ'); }
    });
  }

  // ถ้า universities เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (universities) {
    // สร้างแท็ก “li” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน loading
    const loading = document.createElement('li');
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลด…” เป็นข้อความที่แสดงใน loading
    loading.textContent = uiText('กำลังโหลด…');
    // แทนเนื้อหาเดิมของ universities ด้วย loading
    universities.replaceChildren(loading);
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    window.UniGoApi.request('/api/v1/portfolios/university-ranking').then(payload => {
      // เก็บ payload?.data?.items ไว้ใน items
      const items = payload?.data?.items;
      // ถ้า payload?.success ไม่เท่ากับ true หรือ Array.isArray(items) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (payload?.success !== true || !Array.isArray(items)) throw new Error('Invalid ranking response');
      // ถ้า rankingBasis เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (rankingBasis) rankingBasis.textContent = payload.data.basis === 'portfolio_target_university'
        ? uiText('นับพอร์ตสาธารณะตามมหาวิทยาลัยเป้าหมาย')
        : uiText('นับชั่วคราวตามมหาวิทยาลัยในโปรไฟล์เจ้าของพอร์ต');
      // ล้างเนื้อหาที่อยู่ภายใน universities
      universities.replaceChildren();
      // ถ้า universitiesEmpty เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (universitiesEmpty) {
        // กำหนดว่าจะแสดงหรือซ่อน universitiesEmpty ตาม items.length > 0
        universitiesEmpty.hidden = items.length > 0;
        // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ” เป็นข้อความที่แสดงใน universitiesEmpty
        universitiesEmpty.textContent = uiText('ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ');
      }
      // ทำคำสั่งด้านในทีละรายการของ items
      items.forEach((item, index) => {
        // สร้างแท็ก “li” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
        const row = document.createElement('li');
        // สร้างแท็ก “b” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน rank
        const rank = document.createElement('b');
        // ใส่ '#' + (index + 1) เป็นข้อความที่แสดงใน rank
        rank.textContent = '#' + (index + 1);
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน name
        const name = document.createElement('span');
        // ใส่ เรียก String(item.name || '').replace() โดยส่ง /^มหาวิทยาลัย\s*/, “” ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่า item.name เป็นข้อความที่แสดงใน name
        name.textContent = String(item.name || '').replace(/^มหาวิทยาลัย\s*/, '') || item.name;
        // เก็บ ค่า item.name ไว้ใน name.title
        name.title = item.name;
        // สร้างแท็ก “small” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน count
        const count = document.createElement('small');
        // ใส่ new Intl.NumberFormat(window.UniGoPreferences?.locale || 'th-TH').format(item.portfolioCount) + เป็นข้อความที่แสดงใน count
        count.textContent = new Intl.NumberFormat(window.UniGoPreferences?.locale || 'th-TH').format(item.portfolioCount) + ' ' + uiText('พอร์ต');
        // เพิ่ม rank ลงใน row
        row.append(rank);
        // ถ้า item.logoUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (item.logoUrl) {
          // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
          const image = document.createElement('img');
          // กำหนดลิงก์ของ image เป็น ค่า item.logoUrl
          image.src = item.logoUrl;
          // เก็บ “” ไว้ใน image.alt
          image.alt = '';
          // เก็บ 28 ไว้ใน image.width
          image.width = 28;
          // เก็บ 28 ไว้ใน image.height
          image.height = 28;
          // เก็บ “lazy” ไว้ใน image.loading
          image.loading = 'lazy';
          // เพิ่ม image ลงใน row
          row.append(image);
        }
        // เพิ่ม name, count ลงใน row
        row.append(name, count);
        // เพิ่ม row ลงใน universities
        universities.append(row);
      });
    }).catch(() => {
      // ล้างเนื้อหาที่อยู่ภายใน universities
      universities.replaceChildren();
      // ถ้า universitiesEmpty เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (universitiesEmpty) { universitiesEmpty.hidden = false; universitiesEmpty.textContent = uiText('โหลดอันดับมหาวิทยาลัยไม่สำเร็จ'); }
    });
  }
}());
