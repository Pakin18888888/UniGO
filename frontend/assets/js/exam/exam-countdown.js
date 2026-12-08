var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
var uiText = window.UniGoPreferences?.t || (text => text);
// แปลงวันสอบเป็นข้อความไทย โดยไม่สร้างเวลาเริ่มสอบที่แหล่งอ้างอิงไม่ได้ระบุ
function formatExamDate(dateText) {
  // ค่าที่รับมา: dateText

  // สร้างค่าวันเวลาจากข้อมูลที่รับมา แล้วเก็บไว้ใน date
  const date = new Date(`${dateText}T00:00:00+07:00`);
  // ส่ง เรียก new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { day: "numeric", month: .format() โดยส่ง date กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(date);
}

// แสดงเวลาถึงการสอบถัดไปและปรับตัวเลขทุกนาที
function updateExamCountdowns() {
  // เก็บ ค่า window.EXAM_LIBRARY_DATA.schedules ไว้ใน schedule
  const schedule = window.EXAM_LIBRARY_DATA.schedules;
  // หาส่วนของหน้าเว็บที่ตรงกับ “[data-schedule-updated]” จาก document แล้วเก็บไว้ใน updatedEl
  const updatedEl = document.querySelector("[data-schedule-updated]");
  // ถ้า updatedEl เป็นจริงหรือมีค่า และ window.EXAM_LIBRARY_DATA.scheduleUpdatedAt เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (updatedEl && window.EXAM_LIBRARY_DATA.scheduleUpdatedAt) {
    // ใส่ uiFormat` · อัปเดตล่าสุด ${formatExamDate(window.EXAM_LIBRARY_DATA.scheduleUpdatedAt)}` เป็นข้อความที่แสดงใน updatedEl
    updatedEl.textContent = uiFormat` · อัปเดตล่าสุด ${formatExamDate(window.EXAM_LIBRARY_DATA.scheduleUpdatedAt)}`;
  }
  // เรียก Date.now() แล้วเก็บผลไว้ใน now
  const now = Date.now();
  // ทำคำสั่งด้านในทีละรายการของ document.querySelectorAll("[data-exam-countdown]")
  document.querySelectorAll("[data-exam-countdown]").forEach((card) => {
    // เก็บ ค่า card.dataset.examCountdown ไว้ใน kind
    const kind = card.dataset.examCountdown;
    // เก็บ เรียงลำดับ (schedule[kind] || []).slice() ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน sessions
    const sessions = (schedule[kind] || []).slice().sort((a, b) => {
      // เก็บ ค่าที่เลือกตามเงื่อนไข a.dateOnly เป็นจริงหรือมีค่า ไว้ใน aTime
      const aTime = a.dateOnly ? Date.parse(`${a.startsOn}T00:00:00+07:00`) : Date.parse(a.startsAt);
      // เก็บ ค่าที่เลือกตามเงื่อนไข b.dateOnly เป็นจริงหรือมีค่า ไว้ใน bTime
      const bTime = b.dateOnly ? Date.parse(`${b.startsOn}T00:00:00+07:00`) : Date.parse(b.startsAt);
      // ส่ง aTime - bTime กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return aTime - bTime;
    });
    // หาตัวแรกใน sessions ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน next
    const next = sessions.find((item) => (item.dateOnly ? Date.parse(`${item.endsOn}T23:59:59+07:00`) : Date.parse(item.endsAt)) >= now);
    // หาส่วนของหน้าเว็บที่ตรงกับ “[data-countdown-status]” จาก card แล้วเก็บไว้ใน status
    const status = card.querySelector("[data-countdown-status]");
    // หาส่วนของหน้าเว็บที่ตรงกับ “[data-countdown-units]” จาก card แล้วเก็บไว้ใน units
    const units = card.querySelector("[data-countdown-units]");
    // หาส่วนของหน้าเว็บที่ตรงกับ “[data-countdown-subject]” จาก card แล้วเก็บไว้ใน subject
    const subject = card.querySelector("[data-countdown-subject]");
    // ถ้า next เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!next) {
      // ตั้ง units.hidden เป็น true เพื่อซ่อนส่วนนี้
      units.hidden = true;
      // ล้างข้อความที่แสดงใน subject
      subject.textContent = "";
      // ใส่ ค่าที่เลือกตามเงื่อนไข sessions.length เป็นจริงหรือมีค่า เป็นข้อความที่แสดงใน status
      status.textContent = sessions.length ? (window.EXAM_LIBRARY_DATA.scheduleFallbacks[kind] || uiText("สอบแล้ว · ยังไม่มีกำหนดการรอบถัดไป")) : uiText("รอกำหนดการสอบ");
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ใส่ ค่าที่เลือกตามเงื่อนไข next.subject เท่ากับ kind เป็นข้อความที่แสดงใน subject
    subject.textContent = next.subject === kind ? "" : next.subject;
    // ถ้า next.dateOnly เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (next.dateOnly) {
      // ตั้ง units.hidden เป็น true เพื่อซ่อนส่วนนี้
      units.hidden = true;
      // ใส่ uiFormat`สอบ ${formatExamDate(next.startsOn)}–${formatExamDate(next.endsOn)} · ยังไม่ยืนยันเวลา เป็นข้อความที่แสดงใน status
      status.textContent = uiFormat`สอบ ${formatExamDate(next.startsOn)}–${formatExamDate(next.endsOn)} · ยังไม่ยืนยันเวลาเริ่มสอบ`;
      // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
      return;
    }
    // ตั้ง units.hidden เป็น false เพื่อแสดงส่วนนี้
    units.hidden = false;
    // ใส่ uiFormat`สอบ ${formatExamDate(next.startsAt.slice(0, 10))} · ${new Intl.DateTimeFormat((window. เป็นข้อความที่แสดงใน status
    status.textContent = uiFormat`สอบ ${formatExamDate(next.startsAt.slice(0, 10))} · ${new Intl.DateTimeFormat((window.UniGoPreferences?.locale || 'th-TH'), { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(next.startsAt))} น.`;
    // เรียก Math.max() โดยส่ง 0, Date.parse(next.startsAt) - now แล้วเก็บผลไว้ใน remaining
    const remaining = Math.max(0, Date.parse(next.startsAt) - now);
    // เรียก Math.floor() โดยส่ง remaining / 60000 แล้วเก็บผลไว้ใน totalMinutes
    const totalMinutes = Math.floor(remaining / 60000);
    // ใส่ เรียก String(Math.floor(totalMinutes / 1440)).padStart() โดยส่ง 2, “0” เป็นข้อความที่แสดงใน card.querySelector("[data-days]")
    card.querySelector("[data-days]").textContent = String(Math.floor(totalMinutes / 1440)).padStart(2, "0");
    // ใส่ เรียก String(Math.floor((totalMinutes % 1440) / 60)).padStart() โดยส่ง 2, “0” เป็นข้อความที่แสดงใน card.querySelector("[data-hours]")
    card.querySelector("[data-hours]").textContent = String(Math.floor((totalMinutes % 1440) / 60)).padStart(2, "0");
    // ใส่ เรียก String(totalMinutes % 60).padStart() โดยส่ง 2, “0” เป็นข้อความที่แสดงใน card.querySelector("[data-minutes]")
    card.querySelector("[data-minutes]").textContent = String(totalMinutes % 60).padStart(2, "0");
  });
}

updateExamCountdowns();
window.setInterval(updateExamCountdowns, 60000);
