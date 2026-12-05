// แสดงอันดับมหาวิทยาลัยจากพอร์ตที่ผู้ใช้แชร์ไว้ในเบราว์เซอร์นี้
async function showPopularUniversities() {
  const list = document.querySelector('#social-university-list');
  const empty = document.querySelector('#universities-empty');
  try {
    const portfolios = await window.UniGoPortfolio.storage.getAll();
    const universities = window.UniGoPortfolio.options.universities;
    const counts = new Map();
    portfolios.forEach((portfolio) => {
      if (universities.some((item) => item.id === portfolio.universityId)) {
        counts.set(portfolio.universityId, (counts.get(portfolio.universityId) || 0) + 1);
      }
    });
    // ถ้ายังไม่มีพอร์ตจริง ให้แสดงสามอันดับตัวอย่างเพื่อดูสีและเลเอาต์
    const isDemo = counts.size === 0;
    const ranked = isDemo
      ? window.UniGoDemo.universityRanking.slice(0, 3).map((item) => [item.universityId, item.count])
      : [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
    list.replaceChildren();
    ranked.forEach(([id, count], index) => {
      const row = document.createElement('li');
      const rank = document.createElement('b');
      const name = document.createElement('span');
      const total = document.createElement('small');
      rank.textContent = String(index + 1);
      name.textContent = universities.find((item) => item.id === id).name;
      total.textContent = `${count} พอร์ต`;
      row.append(rank, name, total);
      list.append(row);
    });
    empty.textContent = isDemo ? 'อันดับตัวอย่างสำหรับทดลองหน้าเว็บ' : 'ยังไม่มีพอร์ตที่แชร์';
    empty.hidden = !isDemo && ranked.length > 0;
  } catch {
    empty.textContent = 'ยังอ่านข้อมูลพอร์ตไม่ได้';
  }
}
showPopularUniversities();
