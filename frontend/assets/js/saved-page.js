// แสดง ค้นหา กรอง และยกเลิกรายการที่ผู้ใช้บันทึกไว้
(function () {
  const list = document.querySelector("#saved-list");
  const empty = document.querySelector("#saved-empty");
  const search = document.querySelector("#saved-search");
  const filters = [...document.querySelectorAll("[data-saved-filter]")];
  const typeNames = { post: "โพสต์", portfolio: "พอร์ตโฟลิโอ", exam: "ข้อสอบ" };
  let items = [];
  let activeType = "all";
  let imageUrls = [];

  // วาดรายการเฉพาะประเภทและข้อความที่กำลังค้นหา
  function render() {
    imageUrls.forEach(URL.revokeObjectURL);
    imageUrls = [];
    list.replaceChildren();
    const query = search.value.trim().toLocaleLowerCase("th-TH");
    const visible = items.filter((item) =>
      (activeType === "all" || item.type === activeType) &&
      `${item.title} ${item.detail || ""}`.toLocaleLowerCase("th-TH").includes(query)
    );
    visible.forEach((item) => {
      const card = document.createElement("article");
      card.className = "saved-card";
      if (item.image) {
        const image = document.createElement("img");
        image.className = "saved-card-image";
        image.src = item.image instanceof Blob ? URL.createObjectURL(item.image) : item.image;
        if (item.image instanceof Blob) imageUrls.push(image.src);
        image.alt = "รูปภาพของรายการที่บันทึก";
        card.append(image);
      }
      const body = document.createElement("div");
      body.className = "saved-card-body";
      const kind = document.createElement("span");
      kind.className = "saved-card-type";
      kind.textContent = typeNames[item.type] || "รายการ";
      const title = document.createElement("h2");
      title.textContent = item.title;
      body.append(kind, title);
      if (item.detail && item.detail !== item.title) {
        const detail = document.createElement("p");
        detail.textContent = item.detail;
        body.append(detail);
      }
      if (item.demo) {
        const badge = document.createElement("span");
        badge.className = "demo-badge";
        badge.textContent = "ตัวอย่าง";
        body.append(badge);
      }
      const actions = document.createElement("div");
      actions.className = "saved-card-actions";
      if (item.type === "exam" && item.url) {
        const link = document.createElement("a");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "เปิดแหล่งข้อสอบ ↗";
        actions.append(link);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "ยกเลิกบันทึก";
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          await window.UniGoSaved.remove(item.type, item.id);
          items = items.filter((saved) => saved.key !== item.key);
          render();
        } catch {
          remove.disabled = false;
          remove.textContent = "ลองใหม่";
        }
      });
      actions.append(remove);
      card.append(body, actions);
      list.append(card);
    });
    empty.hidden = visible.length > 0;
    empty.textContent = query ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มีรายการที่บันทึกในหมวดนี้";
  }

  // โหลดรายการจากเบราว์เซอร์เมื่อเปิดหน้านี้
  async function load() {
    try {
      items = await window.UniGoSaved.getAll();
      render();
    } catch {
      empty.textContent = "ยังอ่านรายการที่บันทึกไม่ได้";
    }
  }

  filters.forEach((button) => button.addEventListener("click", () => {
    activeType = button.dataset.savedFilter;
    filters.forEach((filter) => {
      const selected = filter === button;
      filter.classList.toggle("is-selected", selected);
      filter.setAttribute("aria-pressed", String(selected));
    });
    render();
  }));
  search.addEventListener("input", render);
  load();
}());
