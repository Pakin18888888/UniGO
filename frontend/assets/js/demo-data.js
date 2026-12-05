// ข้อมูลตัวอย่างสำหรับทดลองหน้าตาเว็บ แยกจากข้อมูลที่ผู้ใช้สร้างจริง
window.UniGoDemo = {
  people: [
    { id: 'demo-pim', displayName: 'พิม · ตัวอย่าง', username: 'pim_demo', role: 'นักเรียน', university: 'จุฬาลงกรณ์' },
    { id: 'demo-bright', displayName: 'ไบรท์ · ตัวอย่าง', username: 'bright_demo', role: 'นักศึกษา', university: 'เกษตรศาสตร์' },
    { id: 'demo-mint', displayName: 'มิ้นท์ · ตัวอย่าง', username: 'mint_demo', role: 'นักเรียน', university: 'ขอนแก่น' },
    { id: 'demo-nan', displayName: 'แนน · ตัวอย่าง', username: 'nan_demo', role: 'นักศึกษา', university: 'ธรรมศาสตร์' },
    { id: 'demo-bank', displayName: 'แบงค์ · ตัวอย่าง', username: 'bank_demo', role: 'บุคคลทั่วไป', university: 'เชียงใหม่' }
  ],
  universityRanking: [
    { universityId: 'chulalongkorn', count: 8 },
    { universityId: 'thammasat', count: 4 },
    { universityId: 'kasetsart', count: 3 }
  ],
  posts: [
    { id: "demo-post-1", name: "ผู้ใช้ตัวอย่าง", role: "บุคคลทั่วไป", time: "ข้อมูลตัวอย่าง", text: "กำลังเตรียมพอร์ตเข้ามหาวิทยาลัย ใครมีวิธีจัดผลงานให้อ่านง่ายบ้าง? #พอร์ตโฟลิโอ", tags: ["พอร์ตโฟลิโอ"], likes: 0, comments: 0, demo: true },
    { id: "demo-post-2", name: "นักเรียนตัวอย่าง", role: "นักเรียน", time: "ข้อมูลตัวอย่าง", text: "ช่วงนี้อ่านหนังสือสอบ TGAT กันอย่างไร มาแลกเปลี่ยนวิธีแบ่งเวลากันได้เลย #TGAT", tags: ["TGAT"], likes: 0, comments: 0, demo: true },
    { id: "demo-post-3", name: "รุ่นพี่ตัวอย่าง", role: "นักศึกษา", time: "ข้อมูลตัวอย่าง", text: "ลองเลือกคณะที่สนใจ แล้วจดเหตุผลที่อยากเรียนไว้ก่อนเริ่มทำพอร์ต #ชีวิตมหาวิทยาลัย", tags: ["ชีวิตมหาวิทยาลัย"], likes: 0, comments: 0, demo: true }
  ],

  // ลิงก์เดโมเหล่านี้เปิดหน้าแนวข้อสอบของ myTCAS จริง และไม่ได้อ้างว่าเป็นข้อสอบย้อนหลัง
  exams: [
    { id: "demo-exam-tgat", examType: "TGAT", subject: "TGAT1", year: 2570, title: "TGAT1 การสื่อสารภาษาอังกฤษ", source: "ตัวอย่างรายการข้อสอบ · myTCAS", url: "https://mytcas.com/blueprint/tgat1-91/", demo: true },
    { id: "demo-exam-tpat", examType: "TPAT", subject: "TPAT3", year: 2570, title: "แนวข้อสอบ TPAT3 วิทยาศาสตร์และวิศวกรรมศาสตร์", source: "myTCAS · ตัวอย่าง", url: "https://mytcas.com/blueprint/tpat3-30/", demo: true },
    { id: "demo-exam-alevel", examType: "A-Level", subject: "61", year: 2570, title: "แนวข้อสอบ A-Level คณิตศาสตร์ประยุกต์ 1", source: "myTCAS · ตัวอย่าง", url: "https://mytcas.com/blueprint/a-level-61-math1/", demo: true }
  ],

  // สร้างภาพปกเดโมในหน่วยความจำ ไม่บันทึกลงฐานข้อมูลพอร์ตจริง
  portfolios() {
    const examples = [
      { id: "demo-portfolio-1", universityId: "chulalongkorn", facultyId: "engineering", color: "#0077ff", accent: "#ffe374", caption: "ตัวอย่างการจัดหน้าพอร์ตสำหรับคณะวิศวกรรมศาสตร์" },
      { id: "demo-portfolio-2", universityId: "mahidol", facultyId: "faculty-แพทยศาสตร์ศิริราชพยาบาล", color: "#ffe374", accent: "#0077ff", caption: "ตัวอย่างการเล่ากิจกรรมและเหตุผลที่สนใจคณะแพทยศาสตร์" },
      { id: "demo-portfolio-3", universityId: "chiang-mai", facultyId: "architecture", color: "#14233b", accent: "#ffe374", caption: "ตัวอย่างการคัดผลงานออกแบบสำหรับคณะสถาปัตยกรรมศาสตร์" }
    ];
    return examples.map((item, index) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="680" viewBox="0 0 600 680"><rect width="600" height="680" fill="${item.color}"/><circle cx="480" cy="120" r="160" fill="${item.accent}" opacity=".95"/><rect x="65" y="280" width="470" height="260" rx="26" fill="#ffffff" opacity=".9"/><rect x="95" y="315" width="280" height="18" rx="9" fill="${item.color}" opacity=".8"/><rect x="95" y="355" width="350" height="12" rx="6" fill="${item.color}" opacity=".35"/><rect x="95" y="383" width="250" height="12" rx="6" fill="${item.color}" opacity=".35"/><text x="65" y="620" fill="#ffffff" font-size="27" font-family="sans-serif" font-weight="700">SAMPLE PORTFOLIO ${index + 1}</text></svg>`;
      const cover = new Blob([svg], { type: "image/svg+xml" });
      const page = new Blob([svg.replace(`SAMPLE PORTFOLIO ${index + 1}`, 'SAMPLE WORKS · PAGE 2')], { type: 'image/svg+xml' });
      return { ...item, author: { displayName: `ผู้ใช้ตัวอย่าง ${index + 1}`, role: ['นักศึกษา', 'นักเรียน', 'บุคคลทั่วไป'][index] }, cover, images: [page], createdAt: `2026-12-0${3 - index}T12:00:00.000Z`, demo: true };
    });
  }
};
