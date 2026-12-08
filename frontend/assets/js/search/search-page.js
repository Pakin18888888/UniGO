// สารบัญฟังก์ชันในไฟล์นี้
// แสดงผลและสร้างส่วนหน้าจอ
//   show, hideNonPosts, appendItems, renderPagination
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   resultLink

// แสดงผลค้นหาแยกตามหมวดและเปิดรายการที่เลือก
(async function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน params
  const params = new URLSearchParams(location.search);
  // ตัดช่องว่างหน้าและหลังข้อความใน params.get('q') || '' แล้วเก็บไว้ใน query
  const query = (params.get('q') || '').trim();
  // เก็บ อ่านค่า “id” จากเงื่อนไขใน URL ไว้ใน id
  const id = params.get('id');
  // เก็บ อ่านค่า “name” จากเงื่อนไขใน URL ไว้ใน hashtagName
  const hashtagName = params.get('name');
  // เก็บ อ่านค่า “type” จากเงื่อนไขใน URL ถ้าเป็นค่าว่างหรือ false จึงใช้ “all” ไว้ใน requestedType
  const requestedType = params.get('type') || 'all';
  // เก็บ ค่าที่เลือกตามเงื่อนไข Object.prototype.hasOwnProperty.call(window.UniGoSearch.types, requestedType) เป็นจริงหรือมีค่า หรือ requestedType เท่ากับ “all” ไว้ใน type
  const type = Object.prototype.hasOwnProperty.call(window.UniGoSearch.types, requestedType) || requestedType === 'all' ? requestedType : 'all';
  // หาส่วนของหน้าเว็บที่ตรงกับ “#search-page-description” จาก document แล้วเก็บไว้ใน description
  const description = document.querySelector('#search-page-description');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#posts” จาก document แล้วเก็บไว้ใน posts
  const posts = document.querySelector('#posts');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#search-portfolio-results” จาก document แล้วเก็บไว้ใน portfolioResults
  const portfolioResults = document.querySelector('#search-portfolio-results');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#search-other-results” จาก document แล้วเก็บไว้ใน other
  const other = document.querySelector('#search-other-results');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#search-page-categories” จาก document แล้วเก็บไว้ใน categories
  const categories = document.querySelector('#search-page-categories');
  // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน pagination
  const pagination = document.createElement('div');
  // กำหนดคลาสให้ pagination เพื่อใช้จัดหน้าตาด้วย CSS
  pagination.className = 'search-page-pagination';
  // เรียก other.after() โดยส่ง pagination
  other.after(pagination);
  // เติมค่าของช่อง document.querySelector('#global-search-input') ด้วย ค่าใน query
  document.querySelector('#global-search-input').value = query;
  // เก็บ ออบเจ็กต์ที่รวม ไว้ใน paginationState
  let paginationState = {};

  // ทำคำสั่งด้านในทีละรายการของ Object.entries({ all: uiText('ทั้งหมด'), ...window.UniGoSearch.types })
  Object.entries({ all: uiText('ทั้งหมด'), ...window.UniGoSearch.types }).forEach(([key, label]) => {
    // สร้างแท็ก “a” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน link
    const link = document.createElement('a');
    // กำหนดคลาสให้ link เพื่อใช้จัดหน้าตาด้วย CSS
    link.className = 'search-page-category';
    // กำหนดลิงก์ของ link เป็น 'Search.html?q=' + encodeURIComponent(query) + '&type=' + encodeURIComponent(key)
    link.href = 'Search.html?q=' + encodeURIComponent(query) + '&type=' + encodeURIComponent(key);
    // นำค่า label ไปแสดงเป็นข้อความใน link
    link.textContent = label;
    // ถ้า key เท่ากับ type ให้ทำคำสั่งในเงื่อนไขนี้
    if (key === type) link.setAttribute('aria-current', 'page');
    // เพิ่ม link ลงใน categories
    categories.append(link);
  });

  // แสดงข้อความในส่วนผลค้นหา
  function show(text) { description.textContent = text; }
  // ซ่อนผลลัพธ์ที่ไม่ใช่รายการที่กำลังดู
  function hideNonPosts() { posts.hidden = true; portfolioResults.hidden = true; }
  // เพิ่มผลค้นหาชุดใหม่ต่อจากรายการเดิม
  function appendItems(items) {
    // ค่าที่รับมา: items

    // ทำคำสั่งด้านในทีละรายการของ items
    items.forEach((item) => {
      // เรียก resultLink() เพื่อสร้างลิงก์ผลค้นหาพร้อมชื่อและรายละเอียด แล้วเก็บผลไว้ใน row
      const row = resultLink(item.href, item.title, item.detail, item.type);
      // ถ้า item.type เท่ากับ “people” และ item.person?.avatarUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (item.type === 'people' && item.person?.avatarUrl) {
        // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน avatar
        const avatar = document.createElement('img');
        // กำหนดคลาสให้ avatar เพื่อใช้จัดหน้าตาด้วย CSS
        avatar.className = 'search-result-avatar';
        // กำหนดลิงก์ของ avatar เป็น ค่า item.person.avatarUrl
        avatar.src = item.person.avatarUrl;
        // เก็บ “” ไว้ใน avatar.alt
        avatar.alt = '';
        // แทรกไว้ด้านหน้า avatar ลงใน row
        row.prepend(avatar);
      }
      // เพิ่ม row ลงใน other
      other.append(row);
    });
  }
  // แสดงปุ่มเปลี่ยนหน้าตามข้อมูลที่มี
  function renderPagination(pageInfo) {
    // ค่าที่รับมา: pageInfo

    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน paginationState
    paginationState = { ...paginationState, ...(pageInfo || {}) };
    // ล้างเนื้อหาที่อยู่ภายใน pagination
    pagination.replaceChildren();
    // ทำคำสั่งด้านในทีละรายการของ Object.entries(paginationState)
    Object.entries(paginationState).forEach(([kind, page]) => {
      // ถ้า page?.hasMore เป็นค่าว่างหรือ false หรือ page.nextCursor เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
      if (!page?.hasMore || !page.nextCursor) return;
      // สร้างแท็ก “button” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน button
      const button = document.createElement('button');
      // เปลี่ยนชนิดของ button เป็น “button”
      button.type = 'button';
      // กำหนดคลาสให้ button เพื่อใช้จัดหน้าตาด้วย CSS
      button.className = 'primary-button';
      // เก็บ ออบเจ็กต์ที่รวม people, post, hashtag, portfolio, exam, university ไว้ใน labels
      const labels = { people: uiText('สมาชิก'), post: uiText('โพสต์'), hashtag: uiText('แฮชแท็ก'), portfolio: uiText('พอร์ต'), exam: uiText('ข้อสอบ'), university: uiText('มหาวิทยาลัย') };
      // ใส่ uiText('โหลด') + (labels[kind] || uiText('ผลลัพธ์เพิ่มเติม')) เป็นข้อความที่แสดงใน button
      button.textContent = uiText('โหลด') + (labels[kind] || uiText('ผลลัพธ์เพิ่มเติม'));
      // เมื่อกดที่ button ให้ทำคำสั่งในฟังก์ชันด้านใน
      button.addEventListener('click', async () => {
        // ตั้ง button.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
        button.disabled = true;
        // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
        try {
          // รอเรียก window.UniGoSearch.search() โดยส่ง query, kind, { [kind]: page.nextCursor } และรอให้เสร็จ แล้วเก็บผลไว้ใน next
          const next = await window.UniGoSearch.search(query, kind, { [kind]: page.nextCursor });
          // เรียก appendItems() เพื่อเพิ่มผลค้นหาชุดใหม่ต่อจากรายการเดิม
          appendItems(next.items);
          // เรียก renderPagination() เพื่อแสดงปุ่มเปลี่ยนหน้าตามข้อมูลที่มี
          renderPagination(next.pagination);
        } catch (error) {
          // เรียก show() เพื่อแสดงข้อความในส่วนผลค้นหา
          show(error.message || uiText('โหลดผลลัพธ์เพิ่มเติมไม่ได้'));
          // ตั้ง button.disabled เป็น false เพื่อให้กลับมาใช้งานได้
          button.disabled = false;
        }
      });
      // เพิ่ม button ลงใน pagination
      pagination.append(button);
    });
  }
  // สร้างลิงก์ผลค้นหาพร้อมชื่อและรายละเอียด
  function resultLink(href, title, detail, kind) {
    // ค่าที่รับมา: href = ลิงก์ปลายทาง / title = ข้อความหัวเรื่อง / detail / kind

    // สร้างแท็ก href ? 'a' : 'article' ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน row
    const row = document.createElement(href ? 'a' : 'article');
    // กำหนดคลาสให้ row เพื่อใช้จัดหน้าตาด้วย CSS
    row.className = 'search-page-result card';
    // ถ้า href เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (href) row.href = href;
    // สร้างแท็ก “h2” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน heading
    const heading = document.createElement('h2');
    // นำค่า title ไปแสดงเป็นข้อความใน heading
    heading.textContent = title;
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน copy
    const copy = document.createElement('p');
    // นำค่า detail ถ้าเป็นค่าว่างหรือ false จึงใช้ “” ไปแสดงเป็นข้อความใน copy
    copy.textContent = detail || '';
    // เพิ่ม heading, copy ลงใน row
    row.append(heading, copy);
    // ถ้า kind เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (kind) {
      // สร้างแท็ก “small” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน label
      const label = document.createElement('small');
      // ใส่ ค่า window.UniGoSearch.types[kind] เป็นข้อความที่แสดงใน label
      label.textContent = window.UniGoSearch.types[kind];
      // เพิ่ม label ลงใน row
      row.append(label);
    }
    // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return row;
  }

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก window.UniGoAccountReady || Promise.resolve(null).catch() โดยส่ง () => null และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await (window.UniGoAccountReady || Promise.resolve(null)).catch(() => null);
    // ถ้า type เท่ากับ “post” และ id เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (type === 'post' && id) {
      // เรียก hideNonPosts() เพื่อซ่อนผลลัพธ์ที่ไม่ใช่รายการที่กำลังดู
      hideNonPosts();
      // ตั้ง document.querySelector('#posts-empty').hidden เป็น true เพื่อซ่อนส่วนนี้
      document.querySelector('#posts-empty').hidden = true;
      // ตั้ง document.querySelector('#no-results').hidden เป็น true เพื่อซ่อนส่วนนี้
      document.querySelector('#no-results').hidden = true;
      // รอเรียก window.UniGoSocialApi.getPost() โดยส่ง id และรอให้เสร็จ แล้วเก็บผลไว้ใน post
      const post = await window.UniGoSocialApi.getPost(id);
      // แทนเนื้อหาเดิมของ posts ด้วย createPost(post)
      posts.replaceChildren(createPost(post));
      // ตั้ง posts.hidden เป็น false เพื่อแสดงส่วนนี้
      posts.hidden = false;
      // เรียก show() เพื่อแสดงข้อความในส่วนผลค้นหา
      show(uiText('โพสต์จาก API'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }

    // เรียก hideNonPosts() เพื่อซ่อนผลลัพธ์ที่ไม่ใช่รายการที่กำลังดู
    hideNonPosts();
    // ล้างเนื้อหาที่อยู่ภายใน posts
    posts.replaceChildren();
    // ถ้า type เท่ากับ “hashtag” และ hashtagName เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (type === 'hashtag' && hashtagName) {
      // รอเรียก window.UniGoSocialApi.getHashtag() โดยส่ง hashtagName และรอให้เสร็จ แล้วเก็บผลไว้ใน hashtag
      const hashtag = await window.UniGoSocialApi.getHashtag(hashtagName);
      // ตั้ง other.hidden เป็น false เพื่อแสดงส่วนนี้
      other.hidden = false;
      // แทนเนื้อหาเดิมของ other ด้วย resultLink( 'Social%20Community.html?tag=' + encodeURIComponent(hashtag.name), '#' + hashtag.na
      other.replaceChildren(resultLink(
        'Social%20Community.html?tag=' + encodeURIComponent(hashtag.name),
        '#' + hashtag.name,
        uiFormat`${Number(hashtag.postCount) || 0} โพสต์ · แสดงโพสต์ที่มีแฮชแท็กนี้`,
        'hashtag'
      ));
      // เรียก show() เพื่อแสดงข้อความในส่วนผลค้นหา
      show(uiText('รายละเอียดแฮชแท็กจาก API'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ถ้า query เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!query) {
      // เรียก show() เพื่อแสดงข้อความในส่วนผลค้นหา
      show(uiText('กรอกคำค้นเพื่อค้นหาสมาชิก โพสต์ แฮชแท็ก พอร์ต ข้อสอบ หรือมหาวิทยาลัย'));
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // รอเรียก window.UniGoSearch.search() โดยส่ง query, type และรอให้เสร็จ แล้วเก็บผลไว้ใน result
    const result = await window.UniGoSearch.search(query, type);
    // ตั้ง other.hidden เป็น false เพื่อแสดงส่วนนี้
    other.hidden = false;
    // ล้างเนื้อหาที่อยู่ภายใน other
    other.replaceChildren();
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน paginationState
    paginationState = {};
    // เรียก appendItems() เพื่อเพิ่มผลค้นหาชุดใหม่ต่อจากรายการเดิม
    appendItems(result.items);
    // เรียก renderPagination() เพื่อแสดงปุ่มเปลี่ยนหน้าตามข้อมูลที่มี
    renderPagination(result.pagination);
    // เรียก show() เพื่อแสดงข้อความในส่วนผลค้นหา
    show(result.items.length ? (window.UniGoPreferences?.locale === 'en-GB' ? result.items.length + ' results' : 'พบ ' + result.items.length + ' รายการจาก API') : uiText('ไม่พบผลการค้นหา'));
  } catch (error) {
    // ถ้า type ไม่เท่ากับ “post” ให้ทำคำสั่งในเงื่อนไขนี้
    if (type !== 'post') other.hidden = false;
    // เรียก show() เพื่อแสดงข้อความในส่วนผลค้นหา
    show(error.message || uiText('โหลดผลค้นหาไม่ได้ กรุณาลองใหม่'));
  }
}());
