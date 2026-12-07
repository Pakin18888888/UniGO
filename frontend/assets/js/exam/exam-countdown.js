var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// แปลงวันสอบเป็นข้อความไทย โดยไม่สร้างเวลาเริ่มสอบที่แหล่งอ้างอิงไม่ได้ระบุ
function formatExamDate(dateText) {
  const date = new Date(`${dateText}T00:00:00+07:00`);
  return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(date);
}

// แสดงเวลาถึงการสอบถัดไปและปรับตัวเลขทุกนาที
function updateExamCountdowns() {
  const schedule = window.EXAM_LIBRARY_DATA.schedules;
  const now = Date.now();
  document.querySelectorAll("[data-exam-countdown]").forEach((card) => {
    const kind = card.dataset.examCountdown;
    const sessions = (schedule[kind] || []).slice().sort((a, b) => {
      const aTime = a.dateOnly ? Date.parse(`${a.startsOn}T00:00:00+07:00`) : Date.parse(a.startsAt);
      const bTime = b.dateOnly ? Date.parse(`${b.startsOn}T00:00:00+07:00`) : Date.parse(b.startsAt);
      return aTime - bTime;
    });
    const next = sessions.find((item) => (item.dateOnly ? Date.parse(`${item.endsOn}T23:59:59+07:00`) : Date.parse(item.endsAt)) >= now);
    const status = card.querySelector("[data-countdown-status]");
    const units = card.querySelector("[data-countdown-units]");
    const subject = card.querySelector("[data-countdown-subject]");
    if (!next) {
      units.hidden = true;
      subject.textContent = "";
      status.textContent = sessions.length ? (window.EXAM_LIBRARY_DATA.scheduleFallbacks[kind] || uiText("สอบแล้ว · ยังไม่มีกำหนดการรอบถัดไป")) : uiText("รอกำหนดการสอบ");
      return;
    }
    subject.textContent = next.subject === kind ? "" : next.subject;
    if (next.dateOnly) {
      units.hidden = true;
      status.textContent = uiFormat`สอบ ${formatExamDate(next.startsOn)}–${formatExamDate(next.endsOn)} · ยังไม่ยืนยันเวลาเริ่มสอบ`;
      return;
    }
    units.hidden = false;
    status.textContent = uiFormat`สอบ ${formatExamDate(next.startsAt.slice(0, 10))} · ${new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(next.startsAt))} น.`;
    const remaining = Math.max(0, Date.parse(next.startsAt) - now);
    const totalMinutes = Math.floor(remaining / 60000);
    card.querySelector("[data-days]").textContent = String(Math.floor(totalMinutes / 1440)).padStart(2, "0");
    card.querySelector("[data-hours]").textContent = String(Math.floor((totalMinutes % 1440) / 60)).padStart(2, "0");
    card.querySelector("[data-minutes]").textContent = String(totalMinutes % 60).padStart(2, "0");
  });
}

updateExamCountdowns();
window.setInterval(updateExamCountdowns, 60000);
