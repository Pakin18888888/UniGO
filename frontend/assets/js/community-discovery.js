var uiText = window.UniGoPreferences?.t || (text => text);
(function () {
  const tags = document.querySelector('#trending-tags');
  const tagsEmpty = document.querySelector('#tags-empty');
  const universities = document.querySelector('#social-university-list');
  const universitiesEmpty = document.querySelector('#universities-empty');
  const rankingBasis = document.querySelector('#university-ranking-basis');

  if (tags) {
    const loading = document.createElement('span');
    loading.textContent = uiText('กำลังโหลดหัวข้อ…');
    tags.replaceChildren(loading);
    window.UniGoApi.request('/api/v1/hashtags/trending?limit=5').then(payload => {
      const items = payload?.data?.hashtags;
      if (payload?.success !== true || !Array.isArray(items)) throw new Error('Invalid trending response');
      tags.replaceChildren();
      if (tagsEmpty) {
        tagsEmpty.hidden = items.length > 0;
        tagsEmpty.textContent = uiText('ยังไม่มีหัวข้อที่กำลังได้รับความสนใจ');
      }
      items.forEach(item => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tag';
        button.dataset.hashtag = item.name;
        button.textContent = '#' + item.name;
        button.setAttribute('aria-label', uiText('กรองโพสต์ตามหัวข้อ ') + item.name);
        const count = document.createElement('small');
        count.textContent = uiText('โพสต์ ') + new Intl.NumberFormat(window.UniGoPreferences?.locale || 'th-TH').format(item.postCount);
        button.append(' ', count);
        tags.append(button);
      });
    }).catch(() => {
      tags.replaceChildren();
      if (tagsEmpty) { tagsEmpty.hidden = false; tagsEmpty.textContent = uiText('โหลดหัวข้อไม่สำเร็จ'); }
    });
  }

  if (universities) {
    const loading = document.createElement('li');
    loading.textContent = uiText('กำลังโหลด…');
    universities.replaceChildren(loading);
    window.UniGoApi.request('/api/v1/portfolios/university-ranking').then(payload => {
      const items = payload?.data?.items;
      if (payload?.success !== true || !Array.isArray(items)) throw new Error('Invalid ranking response');
      if (rankingBasis) rankingBasis.textContent = payload.data.basis === 'portfolio_target_university'
        ? uiText('นับพอร์ตสาธารณะตามมหาวิทยาลัยเป้าหมาย')
        : uiText('นับชั่วคราวตามมหาวิทยาลัยในโปรไฟล์เจ้าของพอร์ต');
      universities.replaceChildren();
      if (universitiesEmpty) {
        universitiesEmpty.hidden = items.length > 0;
        universitiesEmpty.textContent = uiText('ยังไม่มีพอร์ตสาธารณะสำหรับจัดอันดับ');
      }
      items.forEach((item, index) => {
        const row = document.createElement('li');
        const rank = document.createElement('b');
        rank.textContent = '#' + (index + 1);
        const name = document.createElement('span');
        name.textContent = String(item.name || '').replace(/^มหาวิทยาลัย\s*/, '') || item.name;
        name.title = item.name;
        const count = document.createElement('small');
        count.textContent = new Intl.NumberFormat(window.UniGoPreferences?.locale || 'th-TH').format(item.portfolioCount) + ' ' + uiText('พอร์ต');
        row.append(rank);
        if (item.logoUrl) {
          const image = document.createElement('img');
          image.src = item.logoUrl;
          image.alt = '';
          image.width = 28;
          image.height = 28;
          image.loading = 'lazy';
          row.append(image);
        }
        row.append(name, count);
        universities.append(row);
      });
    }).catch(() => {
      universities.replaceChildren();
      if (universitiesEmpty) { universitiesEmpty.hidden = false; universitiesEmpty.textContent = uiText('โหลดอันดับมหาวิทยาลัยไม่สำเร็จ'); }
    });
  }
}());
