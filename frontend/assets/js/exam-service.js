// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   queryPath, data
// อ่านข้อมูลและเรียก API
//   request, listExams, getExam

// อ่านรายการและรายละเอียดข้อสอบจาก API
// Read-only adapter for the real Exam Library API.
(function () {
  'use strict';
  // ใช้ตัวช่วยประกอบข้อความที่มีค่าตัวแปรแทรกอยู่ ตามภาษาที่เลือก
  var uiFormat = window.UniGoPreferences?.format || ((parts, ...values) => parts.reduce((out, part, i) => out + (i ? values[i-1] : '') + part, ''));
  // ใช้ตัวช่วยแปลข้อความของเว็บ ถ้ายังไม่มีให้แสดงข้อความเดิม
  var uiText = window.UniGoPreferences?.t || (text => text);
  // เก็บ ค่า window.UniGoApi ไว้ใน api
  const api = window.UniGoApi;
  // ถ้า api เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!api) throw new Error('UniGO API client is not loaded.');

  // ประกอบ URL พร้อมเงื่อนไขค้นหาและแบ่งหน้า
  function queryPath(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // อ่านค่าหลังเครื่องหมาย ? ใน URL แล้วเก็บไว้ใน query
    const query = new URLSearchParams();
    // อ่าน ['category', 'subject', 'q', 'page', 'limit'] ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of ['category', 'subject', 'q', 'page', 'limit']) {
      // เก็บ ค่า options[key] ไว้ใน value
      const value = options[key];
      // ถ้า value ไม่เท่ากับ undefined และ value ไม่เท่ากับ null และ String(value).trim() ไม่เท่ากับ “” ให้ทำคำสั่งในเงื่อนไขนี้
      if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value));
    }
    // เรียก query.toString() แล้วเก็บผลไว้ใน suffix
    const suffix = query.toString();
    // ส่ง ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return `/api/v1/exams${suffix ? `?${suffix}` : ''}`;
  }

  // ดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง
  function data(payload, label) {
    // ค่าที่รับมา: payload = ข้อมูลผลตอบกลับ / label = ข้อความหัวข้อ

    // ถ้า payload เป็นค่าว่างหรือ false หรือ payload.success ไม่เท่ากับ true หรือ payload.data เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!payload || payload.success !== true || !payload.data) throw new Error(uiFormat`ข้อมูล${label}จากระบบไม่ถูกต้อง`);
    // ส่ง ค่า payload.data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return payload.data;
  }

  // ส่งคำขอไปยัง API และส่งต่อข้อผิดพลาดให้ส่วนที่เรียกใช้
  async function request(path) {
    // ค่าที่รับมา: path = เส้นทางที่จะเรียก

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try { return await api.request(path); }
    catch (error) {
      // ถ้า error เป็นจริงหรือมีค่า และ typeof error เท่ากับ “object” ให้ทำคำสั่งในเงื่อนไขนี้
      if (error && typeof error === 'object') {
        // เก็บ “GET” ไว้ใน error.method
        error.method = 'GET';
        // เก็บ ค่า String(path).split('?')[0] ไว้ใน error.path
        error.path = String(path).split('?')[0];
      }
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw error;
    }
  }

  // โหลดรายการข้อสอบตามหมวด วิชา และคำค้น
  async function listExams(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(await request(queryPath({ page: 1, limit: 10, ...options })), uiText('รายการข้อสอบ'));
    // ถ้า Array.isArray(result.categories) เป็นค่าว่างหรือ false หรือ Array.isArray(result.items) เป็นค่าว่างหรือ false หรือ result.pagination เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Array.isArray(result.categories) || !Array.isArray(result.items) || !result.pagination) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error(uiText('รูปแบบรายการข้อสอบไม่ถูกต้อง'));
    }
    // ส่ง ออบเจ็กต์ที่รวม categories, items, pagination กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
      categories: result.categories.map((category) => ({ ...category, id: String(category.id) })),
      items: result.items.map((item) => ({ ...item, id: String(item.id), category_id: String(item.category_id) })),
      pagination: result.pagination,
    };
  }

  // โหลดรายละเอียดข้อสอบตามรหัส
  async function getExam(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // เรียก String() โดยส่ง id แล้วเก็บผลไว้ใน key
    const key = String(id);
    // ถ้า /^\d+$/.test(key) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!/^\d+$/.test(key)) throw new TypeError(uiText('รหัสข้อสอบไม่ถูกต้อง'));
    // เรียก data() เพื่อดึงข้อมูลจากผลตอบกลับและตรวจว่าโครงสร้างถูกต้อง แล้วเก็บผลไว้ใน result
    const result = data(await request(`/api/v1/exams/${encodeURIComponent(key)}`), uiText('รายละเอียดข้อสอบ'));
    // ถ้า result.id เท่ากับ undefined หรือ String(result.id) ไม่เท่ากับ key ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (result.id === undefined || String(result.id) !== key) throw new Error(uiText('รูปแบบรายละเอียดข้อสอบไม่ถูกต้อง'));
    // ส่ง ออบเจ็กต์ที่รวม id, category_id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...result, id: String(result.id), category_id: String(result.category_id) };
  }

  // เรียก Object.freeze() โดยส่ง { listExams, getExam } แล้วเก็บผลไว้ใน window.UniGoExamService
  window.UniGoExamService = Object.freeze({ listExams, getExam });
}());
