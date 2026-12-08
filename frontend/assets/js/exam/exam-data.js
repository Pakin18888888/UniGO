// เก็บรายวิชาและกำหนดการสอบ ส่วนลิงก์ข้อสอบจะอ่านจากระบบที่แอดมินจัดการ
window.EXAM_LIBRARY_DATA = {
  subjects: {
    TGAT: [
      { id: "TGAT1", name: "TGAT1 การสื่อสารภาษาอังกฤษ" },
      { id: "TGAT2", name: "TGAT2 การคิดอย่างมีเหตุผล" },
      { id: "TGAT3", name: "TGAT3 สมรรถนะการทำงาน" }
    ],
    TPAT: [
      { id: "TPAT1", name: "TPAT1 วิชาเฉพาะ กสพท" },
      { id: "TPAT2", name: "TPAT2 ความถนัดศิลปกรรมศาสตร์" },
      { id: "TPAT3", name: "TPAT3 ความถนัดด้านวิทยาศาสตร์ เทคโนโลยี และวิศวกรรมศาสตร์" },
      { id: "TPAT4", name: "TPAT4 ความถนัดทางสถาปัตยกรรม" },
      { id: "TPAT5", name: "TPAT5 ความถนัดครุศาสตร์–ศึกษาศาสตร์" }
    ],
    "A-Level": [
      { id: "61", name: "คณิตศาสตร์ประยุกต์ 1" },
      { id: "62", name: "คณิตศาสตร์ประยุกต์ 2" },
      { id: "63", name: "วิทยาศาสตร์ประยุกต์" },
      { id: "64", name: "ฟิสิกส์" },
      { id: "65", name: "เคมี" },
      { id: "66", name: "ชีววิทยา" },
      { id: "70", name: "สังคมศึกษา" },
      { id: "81", name: "ภาษาไทย" },
      { id: "82", name: "ภาษาอังกฤษ" },
      { id: "83", name: "ภาษาฝรั่งเศส" },
      { id: "84", name: "ภาษาเยอรมัน" },
      { id: "85", name: "ภาษาญี่ปุ่น" },
      { id: "86", name: "ภาษาเกาหลี" },
      { id: "87", name: "ภาษาจีน" },
      { id: "88", name: "ภาษาบาลี" },
      { id: "89", name: "ภาษาสเปน" }
    ]
  },
  scheduleUpdatedAt: "2026-12-06",
  schedules: {
    TGAT: [
      { subject: "TGAT", startsAt: "2027-01-30T13:00:00+07:00", endsAt: "2027-01-30T16:00:00+07:00", source: "https://www.mytcas.com/venues/1606/" }
    ],
    TPAT: [
      { subject: "TPAT3", startsAt: "2027-01-30T09:00:00+07:00", endsAt: "2027-01-30T12:00:00+07:00", source: "https://www.mytcas.com/venues/1606/" },
      { subject: "TPAT5", startsAt: "2027-01-31T09:00:00+07:00", endsAt: "2027-01-31T12:00:00+07:00", source: "https://www.mytcas.com/venues/1606/" },
      { subject: "TPAT2", startsAt: "2027-01-31T13:00:00+07:00", endsAt: "2027-01-31T16:00:00+07:00", source: "https://www.mytcas.com/venues/1606/" },
      { subject: "TPAT4", startsAt: "2027-02-01T09:00:00+07:00", endsAt: "2027-02-01T12:00:00+07:00", source: "https://www.mytcas.com/venues/0113/" }
    ],
    "A-Level": [
      { subject: "A-Level", dateOnly: true, startsOn: "2027-03-13", endsOn: "2027-03-15", source: "https://mytcas.com/" }
    ]
  },
  scheduleFallbacks: {
    TPAT: "สอบแล้ว · รอยืนยันกำหนดการ TPAT1 รอบถัดไปจาก กสพท"
  }
};
