(() => {
  const data = window.EXAM_LIBRARY_DATA;
  const tabs = [...document.querySelectorAll("[data-exam-tab]")];
  const select = document.querySelector("#exam-subject-select");
  const subjectField = document.querySelector("#exam-subject-field");
  const panel = document.querySelector("#exam-panel");
  const panelTitle = document.querySelector("#exam-list-title");
  const recordsNode = document.querySelector("#exam-records");
  const emptyNode = document.querySelector("#exam-empty");
  const demoNote = document.querySelector("#exam-demo-note");
  const search = document.querySelector("#exam-search");
  let activeType = "TGAT";
  let activeSubject = "all";
  let records = [];
  let loadState = "loading";

  // ตรวจข้อมูลจาก API ก่อนนำไปสร้างลิงก์ในหน้าเว็บ
  function isValidRecord(record) {
    if (!record || !data.subjects[record.examType]) return false;
    if (!data.subjects[record.examType].some((subject) => subject.id === record.subject)) return false;
    if (!Number.isInteger(record.year) || !String(record.title || "").trim() || !String(record.source || "").trim()) return false;
    try {
      return new URL(record.url).protocol === "https:";
    } catch {
      return false;
    }
  }

  // โหลดรายการที่แอดมินเพิ่มผ่านระบบ; ถ้า API ยังไม่พร้อมจะแสดงสถานะตามจริง
  async function loadRecords() {
    try {
      const items = await window.UniGoExamService.listExams();
      const realRecords = items.filter(isValidRecord);
      records = realRecords.length ? realRecords : window.UniGoDemo.exams;
      loadState = realRecords.length ? "ready" : "demo";
    } catch {
      records = window.UniGoDemo.exams;
      loadState = "demo";
    }
    renderSubjectOptions(activeType);
  }

  // กรองข้อสอบตามแท็บ วิชา และคำค้น แล้วเรียงปีใหม่ไปเก่า
  function renderRecords() {
    recordsNode.replaceChildren();
    emptyNode.hidden = false;
    demoNote.hidden = true;
    if (loadState === "loading") {
      emptyNode.textContent = "กำลังโหลดข้อสอบ...";
      return;
    }
    if (loadState === "error") {
      emptyNode.textContent = "ยังเชื่อมระบบข้อสอบไม่ได้ กรุณาลองใหม่ภายหลัง";
      return;
    }
    const selected = records.filter((record) => record.examType === activeType && (activeSubject === "all" || record.subject === activeSubject));
    const query = search.value.trim().toLocaleLowerCase("th-TH");
    const matches = selected.filter((record) => `${record.title} ${record.source} ${record.year} ${record.subject}`.toLocaleLowerCase("th-TH").includes(query));
    demoNote.hidden = loadState !== "demo" || matches.length === 0;
    matches.sort((a, b) => b.year - a.year).forEach((record) => {
      const row = document.createElement("article");
      row.className = "exam-record";
      const copy = document.createElement("div");
      copy.className = "exam-record-copy";
      const title = document.createElement("h3");
      title.textContent = `${record.title} · ปี ${record.year}`;
      const source = document.createElement("p");
      source.textContent = record.source;
      const link = document.createElement("a");
      link.className = "exam-record-link";
      link.href = record.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "เปิดแหล่งข้อสอบ ↗";
      const actions = document.createElement("div");
      actions.className = "exam-record-actions";
      actions.append(window.createSavedButton({
        type: "exam", id: record.id, title: `${record.title} · ปี ${record.year}`,
        detail: record.source, url: record.url, demo: Boolean(record.demo), iconOnly: true
      }), link);
      copy.append(title, source);
      row.append(copy, actions);
      recordsNode.append(row);
    });
    emptyNode.hidden = matches.length > 0;
    if (matches.length) emptyNode.textContent = "";
    else if (query) emptyNode.textContent = "ไม่พบรายการที่ตรงกับคำค้นหา";
    else emptyNode.textContent = `ยังไม่มีลิงก์ข้อสอบ ${activeType}${activeSubject === "all" ? "" : ` ${getSubjectName(activeType, activeSubject)}`}`;
  }

  // คืนชื่อวิชาที่เลือกเพื่อแสดงหัวข้อและสถานะว่าง
  function getSubjectName(type, id) {
    return (data.subjects[type] || []).find((item) => item.id === id)?.name || id;
  }

  // เติมตัวเลือกวิชาของ TGAT, TPAT และ A-Level ด้วยวิธีเดียวกัน
  function renderSubjectOptions(type) {
    select.replaceChildren();
    (data.subjects[type] || []).forEach((subject) => {
      const option = document.createElement("option");
      option.value = subject.id;
      option.textContent = subject.name;
      select.append(option);
    });
    const firstAvailable = records.find((record) => record.examType === type);
    activeSubject = firstAvailable?.subject || data.subjects[type][0]?.id || "";
    select.value = activeSubject;
    select.dispatchEvent(new Event('exam:subjects-updated'));
    subjectField.hidden = false;
    panelTitle.innerHTML = "";
    const name = document.createElement("span");
    name.textContent = type;
    panelTitle.append(name, document.createTextNode(" · "));
    panelTitle.append(document.createTextNode("ข้อสอบแยกตามปี"));
    renderRecords();
  }

  // สลับประเภทข้อสอบและรองรับปุ่มลูกศรตามรูปแบบแท็บที่เข้าถึงได้
  function activateTab(tab, focus = false) {
    activeType = tab.dataset.examTab;
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("is-selected", active);
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", tab.id);
    if (focus) tab.focus();
    renderSubjectOptions(activeType);
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (event) => {
      let nextIndex = index;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else return;
      event.preventDefault();
      activateTab(tabs[nextIndex], true);
    });
  });
  select.addEventListener("change", () => {
    activeSubject = select.value;
    renderRecords();
  });
  search.addEventListener("input", renderRecords);
  renderSubjectOptions(activeType);
  loadRecords();
})();
