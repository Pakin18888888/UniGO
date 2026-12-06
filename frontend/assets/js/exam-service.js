// จุดเชื่อม API ข้อสอบร่วมกันสำหรับหน้าคลังข้อสอบและหน้าแอดมินในอนาคต
// รูปแบบข้อสอบ: { id, examType, subject, year, title, source, url }
// id ออกโดยเซิร์ฟเวอร์, subject ใช้รหัสใน exam-data.js, year เป็น พ.ศ.
// title ไม่ต้องใส่ปี เพราะหน้าคลังข้อสอบจะแสดงปีต่อท้ายให้เอง
// backend ต้องตรวจสิทธิ์แอดมินและตรวจข้อมูลก่อนรับ POST/DELETE เสมอ
window.UniGoExamService = {
  // โหลดข้อสอบที่แอดมินเพิ่มไว้จากเซิร์ฟเวอร์
  async listExams() {
    const response = await fetch("/api/exams", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("โหลดรายการข้อสอบไม่สำเร็จ");
    const exams = await response.json();
    if (!Array.isArray(exams)) throw new Error("รูปแบบรายการข้อสอบไม่ถูกต้อง");
    return exams;
  },

  // หน้าแอดมินใช้เพิ่มข้อสอบหนึ่งรายการ
  async addExam(exam) {
    const response = await fetch("/api/exams", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exam)
    });
    if (!response.ok) throw new Error("เพิ่มข้อสอบไม่สำเร็จ");
    return response.json();
  },

  // หน้าแอดมินใช้ลบข้อสอบตาม id ที่เซิร์ฟเวอร์กำหนด
  async deleteExam(id) {
    const response = await fetch(`/api/exams/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "same-origin"
    });
    if (!response.ok) throw new Error("ลบข้อสอบไม่สำเร็จ");
  }
};
