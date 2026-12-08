// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   getAll, getByAuthor
// บันทึกและเปลี่ยนข้อมูล
//   save, remove

// เชื่อมงานจัดเก็บโพสต์กับบริการข้อมูลจริง
// Compatibility facade used by profile and composer code; all shared posts come from the API.
(function () {
  'use strict';
  // เก็บ ค่า window.UniGoSocialApi ไว้ใน social
  const social = window.UniGoSocialApi;
  // ถ้า social เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
  if (!social) throw new Error('social-api.js must load before social-storage.js.');

  // อ่านรายการทั้งหมดตามเงื่อนไขของส่วนนี้
  async function getAll(options = {}) {
    // ค่าที่รับมา: options = ตัวเลือกเพิ่มเติมของการทำงาน

    // รอเรียก social.listPosts() โดยส่ง { limit: options.limit || 50, authorId: options.authorId } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
    const result = await social.listPosts({ limit: options.limit || 50, authorId: options.authorId });
    // ถ้า result เป็นค่าว่างหรือ false หรือ Array.isArray(result.posts) เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!result || !Array.isArray(result.posts)) throw new Error('รายการโพสต์จากเซิร์ฟเวอร์ไม่ถูกต้อง');
    // ส่ง ค่า result.posts กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result.posts;
  }
  // อ่านโพสต์ของผู้เขียนที่ระบุ
  async function getByAuthor(authorId) {
    // ค่าที่รับมา: authorId

    // ส่ง เรียก getAll() เพื่ออ่านรายการทั้งหมดตามเงื่อนไขของส่วนนี้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return getAll({ authorId: String(authorId), limit: 50 });
  }
  // บันทึกข้อมูลที่ส่งมาในที่จัดเก็บของส่วนนี้
  async function save(post) {
    // ค่าที่รับมา: post = ข้อมูลโพสต์

    // ส่ง เรียก social.savePost() โดยส่ง post กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return social.savePost(post);
  }
  // นำรายการที่ระบุออกจากที่จัดเก็บ
  async function remove(id) {
    // ค่าที่รับมา: id = รหัสรายการ

    // ส่ง เรียก social.removePost() โดยส่ง String(id) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return social.removePost(String(id));
  }
  // เรียก Object.freeze() โดยส่ง { getAll, getByAuthor, save, remove } แล้วเก็บผลไว้ใน window.UniGoPostStorage
  window.UniGoPostStorage = Object.freeze({ getAll, getByAuthor, save, remove });
}());
