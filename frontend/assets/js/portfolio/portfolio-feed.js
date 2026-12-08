// สารบัญฟังก์ชันในไฟล์นี้
// ตรวจข้อมูลและสิทธิ์
//   hasVerifiedAccount
// แสดงผลและสร้างส่วนหน้าจอ
//   renderPopular, updateTabs, renderCards, render
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   reload
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   openSearchResult

var uiText = window.UniGoPreferences?.t || (text => text);
// วาดพอร์ตของบัญชีปัจจุบันหรือไดเรกทอรีพอร์ตสาธารณะจาก API
(function () {
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-cards” จาก document แล้วเก็บไว้ใน cards
  const cards = document.querySelector('#portfolio-cards');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-empty” จาก document แล้วเก็บไว้ใน empty
  const empty = document.querySelector('#portfolio-empty');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-load-error” จาก document แล้วเก็บไว้ใน loadError
  const loadError = document.querySelector('#portfolio-load-error');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-pagination” จาก document แล้วเก็บไว้ใน pagination
  const pagination = document.querySelector('#portfolio-pagination');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-load-more” จาก document แล้วเก็บไว้ใน loadMore
  const loadMore = document.querySelector('#portfolio-load-more');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-load-sentinel” จาก document แล้วเก็บไว้ใน loadSentinel
  const loadSentinel = document.querySelector('#portfolio-load-sentinel');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-back-to-top” จาก document แล้วเก็บไว้ใน backToTop
  const backToTop = document.querySelector('#portfolio-back-to-top');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#popular-universities” จาก document แล้วเก็บไว้ใน popular
  const popular = document.querySelector('#popular-universities');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-ranking-basis” จาก document แล้วเก็บไว้ใน rankingBasis
  const rankingBasis = document.querySelector('#portfolio-ranking-basis');
  // หาส่วนของหน้าเว็บที่ตรงกับ “.portfolio-filters” จาก document แล้วเก็บไว้ใน filters
  const filters = document.querySelector('.portfolio-filters');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-filter-all” จาก document แล้วเก็บไว้ใน filterAll
  const filterAll = document.querySelector('#portfolio-filter-all');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-filter-university” จาก document แล้วเก็บไว้ใน filterUniversity
  const filterUniversity = document.querySelector('#portfolio-filter-university');
  // หาส่วนของหน้าเว็บที่ตรงกับ “#portfolio-filter-faculty” จาก document แล้วเก็บไว้ใน filterFaculty
  const filterFaculty = document.querySelector('#portfolio-filter-faculty');
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
  let portfolios = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน cardUrls
  let cardUrls = [];
  // เก็บ 0 ไว้ใน loadGeneration
  let loadGeneration = 0;
  // เก็บ “public” ไว้ใน mode
  let mode = 'public';
  // เก็บ null ไว้ใน publicCursor
  let publicCursor = null;
  // เก็บ false ไว้ใน publicHasMore
  let publicHasMore = false;
  // เก็บ false ไว้ใน loadingMore
  let loadingMore = false;

  // ตรวจว่าบัญชีปัจจุบันผ่านการยืนยันแล้ว
  function hasVerifiedAccount() {
    // เก็บ ค่า window.UniGoProfileStore ไว้ใน store
    const store = window.UniGoProfileStore;
    // เก็บ store?.getVerifiedCurrentUserId?.() ไว้ใน id
    const id = store?.getVerifiedCurrentUserId?.();
    // ส่ง เรียก Boolean() โดยส่ง id && store.isCurrentAccountVerified?.(id) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Boolean(id && store.isCurrentAccountVerified?.(id));
  }

  // แสดงอันดับมหาวิทยาลัยจากพอร์ตที่แชร์
  function renderPopular() {
    // ถ้า popular เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!popular) return;
    // ล้างเนื้อหาที่อยู่ภายใน popular
    popular.replaceChildren();
    // สร้างแท็ก “p” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน loading
    const loading = document.createElement('p');
    // กำหนดคลาสให้ loading เพื่อใช้จัดหน้าตาด้วย CSS
    loading.className = 'popular-empty';
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลด…” เป็นข้อความที่แสดงใน loading
    loading.textContent = uiText('กำลังโหลด…');
    // เพิ่ม loading ลงใน popular
    popular.append(loading);
    // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
    window.UniGoApi.request('/api/v1/portfolios/university-ranking').then(payload => {
      // ถ้า payload.success ไม่เท่ากับ true หรือ payload.data เป็นค่าว่างหรือ false หรือ Array.isArray(payload.data.items) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
      if (payload.success !== true || !payload.data || !Array.isArray(payload.data.items)) throw new Error('Invalid ranking response');
      // ถ้า rankingBasis เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (rankingBasis) rankingBasis.textContent = payload.data.basis === 'portfolio_target_university'
        ? uiText('จัดอันดับตามมหาวิทยาลัยที่เลือกในพอร์ต')
        : uiText('จัดอันดับชั่วคราวตามมหาวิทยาลัยในโปรไฟล์เจ้าของพอร์ต');
      // ล้างเนื้อหาที่อยู่ภายใน popular
      popular.replaceChildren();
      // ถ้า payload.data.items.length เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!payload.data.items.length) {
        // ใส่ เรียก uiText() โดยส่ง “ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ” เป็นข้อความที่แสดงใน loading
        loading.textContent = uiText('ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ');
        // เพิ่ม loading ลงใน popular
        popular.append(loading);
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
      }
      // เก็บ คัดลอกข้อมูลบางช่วงจาก payload.data.items โดยไม่ลบต้นฉบับ ไว้ใน items
      const items = payload.data.items.slice(0, 3);
      // เรียก String() โดยส่ง items.length แล้วเก็บผลไว้ใน popular.dataset.rankCount
      popular.dataset.rankCount = String(items.length);
      // สร้างการ์ดหนึ่งใบจากข้อมูลที่ส่งมา
      const makeCard = (item, index) => {
        // ค่าที่รับมา: item / index = ลำดับรายการ

        // สร้างแท็ก “article” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน card
        const card = document.createElement('article');
        // กำหนดคลาสให้ card เพื่อใช้จัดหน้าตาด้วย CSS
        card.className = 'popular-card ' + (index === 0 ? 'popular-card-first' : 'popular-card-small') + ' popular-rank-' + (index + 1);
        // ใช้ตราจาก API และมีไฟล์ตราในโปรเจกต์สำรองเมื่อ API ยังไม่ได้ระบุรูป
        const localLogos = [
          ['จุฬาลงกรณ์', 'chulalongkorn.webp'], ['มหิดล', 'mahidol.svg'],
          ['เชียงใหม่', 'chiang-mai.png'], ['ธรรมศาสตร์', 'thammasat.svg'],
          ['เกษตรศาสตร์', 'kasetsart.svg'], ['สงขลานครินทร์', 'prince-of-songkla.svg'],
          ['ขอนแก่น', 'khon-kaen.jpg'], ['พระจอมเกล้าธนบุรี', 'kmutt.svg'],
          ['เจ้าคุณทหารลาดกระบัง', 'kmitl.svg'], ['พระจอมเกล้าพระนครเหนือ', 'kmutnb.png'],
        ];
        // หาตัวแรกใน localLogos ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน local
        const local = localLogos.find(([name]) => String(item.name).replace(/\s/g, '').includes(name));
        // เก็บ ค่า item.logoUrl ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าที่เลือกตามเงื่อนไข local เป็นจริงหรือมีค่า ไว้ใน logoUrl
        const logoUrl = item.logoUrl || (local ? 'assets/images/universities/' + local[1] : '');
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน mark
        const mark = document.createElement('span');
        // กำหนดคลาสให้ mark เพื่อใช้จัดหน้าตาด้วย CSS
        mark.className = 'university-mark university-mark-large';
        // ถ้า logoUrl เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (logoUrl) {
          // สร้างแท็ก “img” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน image
          const image = document.createElement('img');
          // กำหนดลิงก์ของ image เป็น ค่าใน logoUrl
          image.src = logoUrl;
          // เก็บ 'ตรา' + item.name ไว้ใน image.alt
          image.alt = 'ตรา' + item.name;
          // เก็บ “lazy” ไว้ใน image.loading
          image.loading = 'lazy';
          // ถ้า logoUrl.includes('prince-of-songkla.svg') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
          if (logoUrl.includes('prince-of-songkla.svg')) mark.dataset.university = 'prince-of-songkla';
          // ถ้า logoUrl.includes('chulalongkorn.webp') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
          if (logoUrl.includes('chulalongkorn.webp')) mark.dataset.university = 'chulalongkorn';
          // เพิ่ม image ลงใน mark
          mark.append(image);
        } else {
          // เพิ่มคลาส “university-mark-fallback” ของ mark เพื่ออัปเดตหน้าตาหรือสถานะ
          mark.classList.add('university-mark-fallback');
          // ใส่ คัดลอกข้อมูลบางช่วงจาก String(item.name || 'U').trim() โดยไม่ลบต้นฉบับ เป็นข้อความที่แสดงใน mark
          mark.textContent = String(item.name || 'U').trim().slice(0, 2);
          // กำหนดคุณสมบัติ “aria-hidden” ของ mark เป็น “true”
          mark.setAttribute('aria-hidden', 'true');
        }
        // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน copy
        const copy = document.createElement('div');
        // กำหนดคลาสให้ copy เพื่อใช้จัดหน้าตาด้วย CSS
        copy.className = 'popular-copy';
        // สร้างแท็ก “strong” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน title
        const title = document.createElement('strong');
        // ใส่ ค่า item.name เป็นข้อความที่แสดงใน title
        title.textContent = item.name;
        // สร้างแท็ก “span” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน count
        const count = document.createElement('span');
        // กำหนดคลาสให้ count เพื่อใช้จัดหน้าตาด้วย CSS
        count.className = 'popular-count';
        // ใส่ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} เป็นข้อความที่แสดงใน count
        count.textContent = `${new Intl.NumberFormat(window.UniGoPreferences?.locale || 'th-TH').format(item.portfolioCount)} ${uiText('พอร์ต')}`;
        // สร้างแท็ก “b” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน rank
        const rank = document.createElement('b');
        // ใส่ '#' + (index + 1) เป็นข้อความที่แสดงใน rank
        rank.textContent = '#' + (index + 1);
        // เพิ่ม title, count ลงใน copy
        copy.append(title, count);
        // เพิ่ม mark, copy, rank ลงใน card
        card.append(mark, copy, rank);
        // ส่งค่าใน card กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return card;
      };
      // ถ้า items.length เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (items.length) popular.append(makeCard(items[0], 0));
      // ถ้า items.length มากกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
      if (items.length > 1) {
        // สร้างแท็ก “div” ไว้ประกอบเนื้อหาบนหน้า แล้วเก็บไว้ใน rest
        const rest = document.createElement('div');
        // กำหนดคลาสให้ rest เพื่อใช้จัดหน้าตาด้วย CSS
        rest.className = 'popular-rest';
        // ทำคำสั่งด้านในทีละรายการของ items.slice(1)
        items.slice(1).forEach((item, index) => rest.append(makeCard(item, index + 1)));
        // เพิ่ม rest ลงใน popular
        popular.append(rest);
      }
    }).catch(() => {
      // ล้างเนื้อหาที่อยู่ภายใน popular
      popular.replaceChildren();
      // ใส่ เรียก uiText() โดยส่ง “โหลดอันดับมหาวิทยาลัยไม่สำเร็จ” เป็นข้อความที่แสดงใน loading
      loading.textContent = uiText('โหลดอันดับมหาวิทยาลัยไม่สำเร็จ');
      // เพิ่ม loading ลงใน popular
      popular.append(loading);
    });
  }

  // ปรับตัวเลือกหมวดให้ตรงกับค่าปัจจุบัน
  function updateTabs() {
    // หาส่วนของหน้าเว็บที่ตรงกับ “#open-portfolio-form” จาก document แล้วเก็บไว้ใน createButton
    const createButton = document.querySelector('#open-portfolio-form');
    // ถ้า createButton เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (createButton) createButton.hidden = !hasVerifiedAccount();
    // ถ้า filters เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (filters) filters.hidden = mode !== 'public';
    // กำหนดว่าจะแสดงหรือซ่อน loadMore ตาม mode !== 'public' ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ publicHasMore
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  // สร้างการ์ดตามรายการและตัวกรองที่เลือก
  function renderCards() {
    // ทำคำสั่งด้านในทีละรายการของ cardUrls
    cardUrls.forEach((url) => URL.revokeObjectURL(url));
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน cardUrls
    cardUrls = [];
    // ล้างเนื้อหาที่อยู่ภายใน cards
    cards.replaceChildren();
    // คัดรายการใน portfolios ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน publicItems
    const publicItems = portfolios.filter((portfolio) => {
      // เก็บ ค่าตรงข้ามของ filterUniversity?.value ถ้าเป็นค่าว่างหรือ false จึงใช้ String(portfolio.universityId || '') === filterUniversity.value ไว้ใน universityMatch
      const universityMatch = !filterUniversity?.value || String(portfolio.universityId || '') === filterUniversity.value;
      // เก็บ ค่าตรงข้ามของ filterFaculty?.value ถ้าเป็นค่าว่างหรือ false จึงใช้ String(portfolio.facultyId || '') === filterFaculty.value ไว้ใน facultyMatch
      const facultyMatch = !filterFaculty?.value || String(portfolio.facultyId || '') === filterFaculty.value;
      // ส่ง ผลตรวจเงื่อนไข universityMatch เป็นจริงหรือมีค่า และ facultyMatch เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return universityMatch && facultyMatch;
    });
    // เก็บค่าจาก publicItems ไว้ใน visible
    const visible = publicItems;
    // ทำคำสั่งด้านในทีละรายการของ visible
    visible.forEach((portfolio) => {
      // เรียก window.UniGoPortfolio.createCard() โดยส่ง portfolio, cardUrls แล้วเก็บผลไว้ใน card
      const card = window.UniGoPortfolio.createCard(portfolio, cardUrls);
      // ถ้า card เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (card) cards.append(card);
    });
    // ตั้ง pagination.hidden เป็น true เพื่อซ่อนส่วนนี้
    pagination.hidden = true;
    // เรียก Boolean() โดยส่ง filterUniversity?.value || filterFaculty?.value แล้วเก็บผลไว้ใน hasPublicFilter
    const hasPublicFilter = Boolean(filterUniversity?.value || filterFaculty?.value);
    // ใส่ ค่าที่เลือกตามเงื่อนไข hasPublicFilter เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน empty
    empty.textContent = hasPublicFilter ? uiText('ไม่พบพอร์ตที่ตรงกับตัวกรอง') : uiText('ยังไม่มีพอร์ตที่พร้อมให้เข้าชม');
    // กำหนดว่าจะแสดงหรือซ่อน empty ตาม cards.childElementCount > 0
    empty.hidden = cards.childElementCount > 0;
    // กำหนดว่าจะแสดงหรือซ่อน loadMore ตาม mode !== 'public' ถ้าเป็นค่าว่างหรือ false จึงใช้ ค่าตรงข้ามของ publicHasMore
    loadMore.hidden = mode !== 'public' || !publicHasMore;
  }

  // นำข้อมูลปัจจุบันมาแสดงบนหน้า
  function render() {
    // เรียก renderPopular() เพื่อแสดงอันดับมหาวิทยาลัยจากพอร์ตที่แชร์
    renderPopular();
    // เรียก renderCards() เพื่อสร้างการ์ดตามรายการและตัวกรองที่เลือก
    renderCards();
    // เรียก updateTabs() เพื่อปรับตัวเลือกหมวดให้ตรงกับค่าปัจจุบัน
    updateTabs();
  }

  // โหลดรายการใหม่โดยใช้ตัวกรองปัจจุบัน
  async function reload(nextMode = mode, append = false) {
    // ค่าที่รับมา: nextMode / append

    // ศูนย์รวมพอร์ตแสดงเฉพาะรายการสาธารณะ พอร์ตส่วนตัวดูในหน้าโปรไฟล์
    mode = 'public';
    // เก็บ ++loadGeneration ไว้ใน generation
    const generation = ++loadGeneration;
    // เก็บ ค่าที่เลือกตามเงื่อนไข append เป็นจริงหรือมีค่า และ mode เท่ากับ “public” ไว้ใน useCursor
    const useCursor = append && mode === 'public' ? publicCursor : null;
    // ถ้า append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!append) {
      // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
      portfolios = [];
      // เก็บ null ไว้ใน publicCursor
      publicCursor = null;
      // เก็บ false ไว้ใน publicHasMore
      publicHasMore = false;
      // เรียก window.UniGoPortfolio.pagination.reset()
      window.UniGoPortfolio.pagination.reset();
      // เรียก render() เพื่อนำข้อมูลปัจจุบันมาแสดงบนหน้า
      render();
    }
    // ตั้ง loadError.hidden เป็น true เพื่อซ่อนส่วนนี้
    loadError.hidden = true;
    // เรียก updateTabs() เพื่อปรับตัวเลือกหมวดให้ตรงกับค่าปัจจุบัน
    updateTabs();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอเรียก window.UniGoPortfolio.storage.listPublic() โดยส่ง { limit: 12, cursor: useCursor } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
      const result = await window.UniGoPortfolio.storage.listPublic({ limit: 12, cursor: useCursor });
      // ถ้า generation ไม่เท่ากับ loadGeneration ให้ส่ง portfolios กลับไปทันที
      if (generation !== loadGeneration) return portfolios;
      // เก็บ ค่าที่เลือกตามเงื่อนไข append เป็นจริงหรือมีค่า ไว้ใน portfolios
      portfolios = append ? portfolios.concat(result.portfolios) : result.portfolios;
      // เก็บ ค่า result.nextCursor ถ้าเป็นค่าว่างหรือ false จึงใช้ null ไว้ใน publicCursor
      publicCursor = result.nextCursor || null;
      // เรียก Boolean() โดยส่ง result.hasMore && publicCursor แล้วเก็บผลไว้ใน publicHasMore
      publicHasMore = Boolean(result.hasMore && publicCursor);
      // เรียก render() เพื่อนำข้อมูลปัจจุบันมาแสดงบนหน้า
      render();
      // ส่งค่าใน portfolios กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return portfolios;
    } catch {
      // ถ้า generation ไม่เท่ากับ loadGeneration ให้ส่ง portfolios กลับไปทันที
      if (generation !== loadGeneration) return portfolios;
      // ถ้า append เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!append) portfolios = [];
      // ใส่ ค่าที่เลือกตามเงื่อนไข mode เท่ากับ “public” เป็นข้อความที่แสดงใน loadError
      loadError.textContent = mode === 'public'
        ? uiText('โหลดพอร์ตสาธารณะไม่สำเร็จ กรุณาลองอีกครั้ง')
        : uiText('โหลดพอร์ตของคุณไม่สำเร็จ กรุณาลองอีกครั้ง');
      // ตั้ง loadError.hidden เป็น false เพื่อแสดงส่วนนี้
      loadError.hidden = false;
      // เรียก renderCards() เพื่อสร้างการ์ดตามรายการและตัวกรองที่เลือก
      renderCards();
      // เรียก updateTabs() เพื่อปรับตัวเลือกหมวดให้ตรงกับค่าปัจจุบัน
      updateTabs();
      // ส่งค่าใน portfolios กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return portfolios;
    }
  }

  // เปิดรายการที่เลือกมาจากผลค้นหา
  function openSearchResult() {
    // เก็บ อ่านค่า “edit” จากเงื่อนไขใน URL ไว้ใน editId
    const editId = new URLSearchParams(location.search).get('edit');
    // ถ้า editId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (editId) {
      // หาตัวแรกใน portfolios ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน editable
      const editable = portfolios.find((item) => item.id === editId);
      // ถ้า editable เป็นจริงหรือมีค่า และ mode เท่ากับ “mine” ให้ทำคำสั่งในเงื่อนไขนี้
      if (editable && mode === 'mine') {
        // ถ้า window.UniGoPortfolio.upload เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (window.UniGoPortfolio.upload) window.UniGoPortfolio.upload.edit(editable);
        else document.addEventListener('portfolio:upload-ready', () => window.UniGoPortfolio.upload.edit(editable), { once: true });
      }
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // เก็บ อ่านค่า “portfolio” จากเงื่อนไขใน URL ไว้ใน id
    const id = new URLSearchParams(location.search).get('portfolio');
    // หาตัวแรกใน portfolios ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน portfolio
    const portfolio = portfolios.find((item) => item.id === id);
    // ถ้า portfolio เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!portfolio) return;
    // หาตัวแรกใน Array.from(cards.children) ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน wrapper
    const wrapper = Array.from(cards.children).find((item) => item.dataset.portfolioId === id);
    wrapper?.querySelector('.portfolio-open-cover')?.click();
  }

  // เมื่อกดที่ loadMore ให้ทำคำสั่งในฟังก์ชันด้านใน
  loadMore.addEventListener('click', async () => {
    // ถ้า loadingMore เป็นจริงหรือมีค่า หรือ publicHasMore เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (loadingMore || !publicHasMore) return;
    // เก็บ true ไว้ใน loadingMore
    loadingMore = true;
    // ตั้ง loadMore.disabled เป็น true เพื่อกันผู้ใช้กดหรือกรอกซ้ำ
    loadMore.disabled = true;
    // ใส่ เรียก uiText() โดยส่ง “กำลังโหลด…” เป็นข้อความที่แสดงใน loadMore
    loadMore.textContent = uiText('กำลังโหลด…');
    // เรียก reload() เพื่อโหลดรายการใหม่โดยใช้ตัวกรองปัจจุบัน ก่อนทำคำสั่งถัดไป
    await reload('public', true);
    // เก็บ false ไว้ใน loadingMore
    loadingMore = false;
    // ตั้ง loadMore.disabled เป็น false เพื่อให้กลับมาใช้งานได้
    loadMore.disabled = false;
    // ใส่ เรียก uiText() โดยส่ง “โหลดพอร์ตเพิ่มเติม” เป็นข้อความที่แสดงใน loadMore
    loadMore.textContent = uiText('โหลดพอร์ตเพิ่มเติม');
  });
  // ถ้า loadSentinel เป็นจริงหรือมีค่า และ typeof IntersectionObserver ไม่เท่ากับ “undefined” ให้ทำคำสั่งในเงื่อนไขนี้
  if (loadSentinel && typeof IntersectionObserver !== 'undefined') {
    // สร้าง IntersectionObserver ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน observer
    const observer = new IntersectionObserver((entries) => {
      // ถ้า entries[0]?.isIntersecting && window.matchMedia?.('(max-width: 760px)')?.matches && publicHasMo และ !loadingMore และ loadMore.disabled เป็นค่าว่างหรือ false และ loadError.hidden เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (entries[0]?.isIntersecting && window.matchMedia?.('(max-width: 760px)')?.matches
        && publicHasMore && !loadingMore && !loadMore.disabled && loadError.hidden) loadMore.click();
    }, { rootMargin: '300px 0px' });
    // เรียก observer.observe() โดยส่ง loadSentinel
    observer.observe(loadSentinel);
  }
  // ถ้า backToTop เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (backToTop) {
    // แสดงปุ่มกลับขึ้นบนเมื่อเลื่อนหน้าลงมา
    const updateBackToTop = () => {
      // ถ้า window.matchMedia?.('(max-width: 760px)')?.matches ถ้าเป็นค่าว่างหรือ false จึงใช้ window.scrollY < 650 มีค่าให้แสดง backToTop ถ้าค่าว่างหรือ false ให้ซ่อน
      backToTop.hidden = !window.matchMedia?.('(max-width: 760px)')?.matches || window.scrollY < 650;
    };
    // เมื่อเลื่อนหน้าที่ window ให้เรียก updateBackToTop() ต่อ
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    // เมื่อเปลี่ยนขนาดจอที่ window ให้เรียก updateBackToTop() ต่อ
    window.addEventListener('resize', updateBackToTop);
    // เมื่อกดที่ backToTop ให้ทำคำสั่งในฟังก์ชันด้านใน
    backToTop.addEventListener('click', () => {
      // เก็บ window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ไว้ใน reducedMotion
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      // เรียก window.scrollTo() โดยส่ง { top: 0, behavior: reducedMotion ? 'instant' : 'smooth' }
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
    });
    // เรียก updateBackToTop()
    updateBackToTop();
  }
  // เมื่อเกิดเหตุการณ์ portfolio:page-changedที่ document ให้เรียก renderCards() ต่อ
  document.addEventListener('portfolio:page-changed', renderCards);
  // เมื่อเกิดเหตุการณ์ portfolio:removedที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('portfolio:removed', () => reload(mode));
  // เมื่อเกิดเหตุการณ์ portfolio:changedที่ document ให้ทำคำสั่งในฟังก์ชันด้านใน
  document.addEventListener('portfolio:changed', () => reload(mode));
  // เมื่อเกิดเหตุการณ์ unigo-account-state-changeที่ window ให้ทำคำสั่งในฟังก์ชันด้านใน
  window.addEventListener('unigo-account-state-change', () => {
    // ปรับค่า loadGeneration ด้วย += 1
    loadGeneration += 1;
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน portfolios
    portfolios = [];
    // เก็บ null ไว้ใน publicCursor
    publicCursor = null;
    // เก็บ false ไว้ใน publicHasMore
    publicHasMore = false;
    // เรียก window.UniGoPortfolio.pagination.reset()
    window.UniGoPortfolio.pagination.reset();
    // เรียก reload() เพื่อโหลดรายการใหม่โดยใช้ตัวกรองปัจจุบัน
    reload(mode);
  });

  // เก็บ ออบเจ็กต์ที่รวม reload ไว้ใน window.UniGoPortfolio.feed
  window.UniGoPortfolio.feed = { reload: () => reload('public') };
  // ถ้า filterUniversity เป็นจริงหรือมีค่า และ filterFaculty เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (filterUniversity && filterFaculty) {
    // เมื่อเปลี่ยนค่าที่ filterUniversity ให้ทำคำสั่งในฟังก์ชันด้านใน
    filterUniversity.addEventListener('change', () => {
      // ล้างค่าที่กรอกในช่อง filterFaculty
      filterFaculty.value = '';
      // เรียก window.UniGoPortfolio.updateFacultySelect() โดยส่ง filterFaculty, filterUniversity.value, false
      window.UniGoPortfolio.updateFacultySelect(filterFaculty, filterUniversity.value, false);
      // เรียก renderCards() เพื่อสร้างการ์ดตามรายการและตัวกรองที่เลือก
      renderCards();
    });
    // เมื่อเปลี่ยนค่าที่ filterFaculty ให้ทำคำสั่งในฟังก์ชันด้านใน
    filterFaculty.addEventListener('change', () => {
      // เรียก Boolean() โดยส่ง filterUniversity.value || filterFaculty.value แล้วเก็บผลไว้ใน selected
      const selected = Boolean(filterUniversity.value || filterFaculty.value);
      filterAll?.classList.toggle('is-selected', !selected);
      filterAll?.setAttribute('aria-pressed', String(!selected));
      // เรียก renderCards() เพื่อสร้างการ์ดตามรายการและตัวกรองที่เลือก
      renderCards();
    });
    filterAll?.addEventListener('click', () => {
      // ล้างค่าที่กรอกในช่อง filterUniversity
      filterUniversity.value = '';
      // แจ้งเหตุการณ์ให้ส่วนอื่นที่รอฟังจาก filterUniversity ทำงานต่อ
      filterUniversity.dispatchEvent(new Event('change'));
      // เพิ่มคลาส “is-selected” ของ filterAll เพื่ออัปเดตหน้าตาหรือสถานะ
      filterAll.classList.add('is-selected');
      // กำหนดคุณสมบัติ “aria-pressed” ของ filterAll เป็น “true”
      filterAll.setAttribute('aria-pressed', 'true');
      filterUniversity.closest('.portfolio-dropdown')?.classList.remove('has-selection');
      filterFaculty.closest('.portfolio-dropdown')?.classList.remove('has-selection');
    });
    // เมื่อเปลี่ยนค่าที่ filterUniversity ให้ทำคำสั่งในฟังก์ชันด้านใน
    filterUniversity.addEventListener('change', () => {
      // เรียก Boolean() โดยส่ง filterUniversity.value || filterFaculty.value แล้วเก็บผลไว้ใน selected
      const selected = Boolean(filterUniversity.value || filterFaculty.value);
      filterAll?.classList.toggle('is-selected', !selected);
      filterAll?.setAttribute('aria-pressed', String(!selected));
    });
  }
  // เรียก async () => { try { if (window.UniGoAccountReady) await window.UniGoAccountReady; } catch { /* ()
  (async () => {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { if (window.UniGoAccountReady) await window.UniGoAccountReady; } catch { /* Guest directory remains available. */ }
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
      // รอค่า window.UniGoPortfolio.catalogReady แล้วเก็บผลไว้ใน catalog
      const catalog = await window.UniGoPortfolio.catalogReady;
      // ถ้า filterUniversity เป็นจริงหรือมีค่า และ filterFaculty เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (filterUniversity && filterFaculty) {
        // เรียก window.UniGoPortfolio.fillSelect() โดยส่ง filterUniversity, catalog.universities, uiText('มหาวิทยาลัย')
        window.UniGoPortfolio.fillSelect(filterUniversity, catalog.universities, uiText('มหาวิทยาลัย'));
        // เรียก window.UniGoPortfolio.updateFacultySelect() โดยส่ง filterFaculty, “”, false
        window.UniGoPortfolio.updateFacultySelect(filterFaculty, '', false);
      }
    } catch { /* Portfolio reads remain available if catalog lookup fails. */ }
    // เก็บ “public” ไว้ใน mode
    mode = 'public';
    // เรียก reload() เพื่อโหลดรายการใหม่โดยใช้ตัวกรองปัจจุบัน ก่อนทำคำสั่งถัดไป
    await reload(mode);
    // เรียก openSearchResult() เพื่อเปิดรายการที่เลือกมาจากผลค้นหา
    openSearchResult();
  })();
}());
