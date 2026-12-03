// ค้นหาและเลือก GIF จากแกลเลอรี Tenor (บริการ GIF ของ Google)
const gifPanel = document.querySelector('#gif-panel');
const gifQuery = document.querySelector('#gif-query');
const gifStatus = document.querySelector('#gif-status');
const gifResults = document.querySelector('#gif-results');
const gifButton = document.querySelector('#open-gif');
let searchNumber = 0;

// เปิดหรือปิดแกลเลอรี GIF ในหน้าต่างสร้างโพสต์
 gifButton.addEventListener('click', () => {
  gifPanel.hidden = !gifPanel.hidden;
  if (!gifPanel.hidden) gifQuery.focus();
});

// ค้นหา GIF จาก Tenor ผ่านตัวกลางฝั่งเซิร์ฟเวอร์ เพื่อไม่ใส่ API key ไว้ในหน้าเว็บ
async function searchGifs() {
  const query = gifQuery.value.trim();
  if (!query) {
    gifStatus.textContent = 'พิมพ์คำค้นหา GIF ก่อนครับ';
    return;
  }

  const currentSearch = ++searchNumber;
  gifStatus.textContent = 'กำลังค้นหา GIF...';
  gifResults.replaceChildren();

  try {
    const response = await fetch(`/api/gifs?q=${encodeURIComponent(query)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'ค้นหาไม่สำเร็จ');
    if (currentSearch !== searchNumber) return;

    const results = data.results || [];
    gifStatus.textContent = results.length ? 'เลือก GIF ที่ต้องการ' : 'ไม่พบ GIF ลองค้นหาด้วยคำอื่น';
    results.forEach((gif) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', gif.title || 'เลือก GIF');
      const image = document.createElement('img');
      image.src = gif.preview;
      image.alt = gif.title || 'GIF';
      image.loading = 'lazy';
      button.append(image);
      button.addEventListener('click', () => {
        selectAttachment(gif.url, null, 'gif');
        gifPanel.hidden = true;
      });
      gifResults.append(button);
    });
  } catch (error) {
    gifStatus.textContent = error.message === 'Failed to fetch'
      ? 'ยังเชื่อมบริการ GIF ไม่ได้ ตรวจสอบว่าเซิร์ฟเวอร์ทำงานและตั้งค่า TENOR_API_KEY แล้ว'
      : error.message;
  }
}

document.querySelector('#search-gif').addEventListener('click', searchGifs);
gifQuery.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    searchGifs();
  }
});
