// การ์ดหัวข้อและอันดับมหาวิทยาลัย ใช้ข้อมูลชุดเดียวกันทุกหน้า
(function () {
  const tags = document.querySelector('#trending-tags');
  const universities = document.querySelector('#social-university-list');
  if (!tags || !universities) return;
  let tagRequest = 0;
  let universityRequest = 0;

  // นับหัวข้อจากโพสต์สาธารณะ โดยนับแท็กซ้ำในโพสต์เดียวเพียงครั้งเดียว
  async function showTopics() {
    const request = ++tagRequest;
    const empty = document.querySelector('#tags-empty');
    try {
      const posts = await window.UniGoPostStorage.getAll();
      if (request !== tagRequest) return;
      const counts = new Map();
      posts.filter((post) => !post.demo && !post.isDemo && post.visibility !== 'private' && post.status !== 'draft' && !post.isDraft)
        .forEach((post) => {
          const names = (post.tags || []).filter((tag) => typeof tag === 'string')
            .map((tag) => tag.replace(/^#/, '').trim()).filter(Boolean);
          new Set(names).forEach((name) => counts.set(name, (counts.get(name) || 0) + 1));
        });
      tags.replaceChildren();
      [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th')).slice(0, 4).forEach(([name]) => {
        // ฟีดคงการกรองโพสต์เดิม หน้าอื่นเปิดผลค้นหาของหัวข้อนั้น
        const inFeed = Boolean(document.querySelector('#posts'));
        const link = document.createElement(inFeed ? 'button' : 'a');
        if (inFeed) link.type = 'button';
        else link.href = `Search.html?type=post&q=${encodeURIComponent('#' + name)}`;
        link.textContent = '#' + name;
        tags.append(link);
      });
      empty.textContent = 'ยังไม่มีหัวข้อจากโพสต์';
      empty.hidden = counts.size > 0;
    } catch {
      if (request !== tagRequest) return;
      tags.replaceChildren();
      empty.textContent = 'ยังอ่านข้อมูลหัวข้อไม่ได้';
      empty.hidden = false;
    }
  }

  // แสดงสามอันดับจากจำนวนพอร์ตที่แชร์จริง ไม่มีการเติมจำนวนตัวอย่าง
  async function showUniversities() {
    const request = ++universityRequest;
    const empty = document.querySelector('#universities-empty');
    try {
      const portfolios = await window.UniGoPortfolio.storage.getAll();
      if (request !== universityRequest) return;
      const options = window.UniGoPortfolio.options.universities;
      const counts = new Map();
      portfolios.forEach((portfolio) => {
        if (!portfolio.demo && !portfolio.isDemo && portfolio.visibility !== 'private' && portfolio.status !== 'draft' && !portfolio.isDraft
          && options.some((item) => item.id === portfolio.universityId)) {
          counts.set(portfolio.universityId, (counts.get(portfolio.universityId) || 0) + 1);
        }
      });
      const ranked = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
      universities.replaceChildren();
      ranked.forEach(([id, count], index) => {
        const row = document.createElement('li');
        const rank = document.createElement('b');
        const name = document.createElement('span');
        const total = document.createElement('small');
        rank.textContent = String(index + 1);
        name.textContent = options.find((item) => item.id === id).name;
        total.textContent = `${count} พอร์ต`;
        row.append(rank, name, total);
        universities.append(row);
      });
      empty.textContent = 'ยังไม่มีพอร์ตที่แชร์';
      empty.hidden = ranked.length > 0;
    } catch {
      if (request !== universityRequest) return;
      universities.replaceChildren();
      empty.textContent = 'ยังอ่านข้อมูลพอร์ตไม่ได้';
      empty.hidden = false;
    }
  }

  showTopics();
  showUniversities();
  document.addEventListener('social:post-created', showTopics);
  document.addEventListener('portfolio:removed', showUniversities);
  document.addEventListener('portfolio:created', showUniversities);
}());
