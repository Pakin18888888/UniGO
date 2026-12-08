/**
 * Model: Exam Library (จัดการ SQL ของตาราง exam_categories และ exams)
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 * กติกา: ใช้ Parameterized Query (?) ทุกคำสั่ง และแยก SQL ไว้ในชั้น Model เท่านั้น
 */

const { pool } = require('../config/database');

/**
 * ดึงหมวดหมู่ข้อสอบทั้งหมด (ใช้แสดงปุ่มกรองหน้า Exam Library)
 */
async function findAllCategories() {
  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, slug, name, description จากตาราง exam_categories
  const [rows] = await pool.query(
    'SELECT id, slug, name, description FROM exam_categories ORDER BY id ASC'
  );
  // ส่งค่าใน rows กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows;
}

/**
 * ดึงรายการข้อสอบพร้อมกรองหมวดหมู่ ค้นหา และแบ่งหน้า
 */
async function findExams({ category = '', subject = '', q = '', page = 1, limit = 10 }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ category, subject, q, page, limit

  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน conditions
  const conditions = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน params
  const params = [];

  // ถ้า category เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (category) {
    // รองรับทั้งส่ง slug (เช่น "tgat", "a-level") หรือส่ง category_id เป็นตัวเลข
    if (/^\d+$/.test(String(category))) {
      // เพิ่ม “e.category_id = ?” ต่อท้ายรายการ conditions
      conditions.push('e.category_id = ?');
      // เพิ่ม String(category) ต่อท้ายรายการ params
      params.push(String(category));
    } else {
      // เพิ่ม “c.slug = ?” ต่อท้ายรายการ conditions
      conditions.push('c.slug = ?');
      // เพิ่ม String(category).toLowerCase() ต่อท้ายรายการ params
      params.push(String(category).toLowerCase());
    }
  }

  // ถ้า subject เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (subject) {
    // เพิ่ม “e.subject LIKE ?” ต่อท้ายรายการ conditions
    conditions.push('e.subject LIKE ?');
    // เพิ่ม `${subject}%` ต่อท้ายรายการ params
    params.push(`${subject}%`);
  }

  // ถ้า q เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (q) {
    // เพิ่ม “(e.title LIKE ? OR e.subject LIKE ? OR e.summary LIKE ?)” ต่อท้ายรายการ conditions
    conditions.push('(e.title LIKE ? OR e.subject LIKE ? OR e.summary LIKE ?)');
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน keyword
    const keyword = `%${q}%`;
    // เพิ่ม keyword, keyword, keyword ต่อท้ายรายการ params
    params.push(keyword, keyword, keyword);
  }

  // เก็บ ค่าที่เลือกตามเงื่อนไข conditions.length มากกว่า 0 ไว้ใน whereClause
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  // เก็บ (page - 1) * limit ไว้ใน offset
  const offset = (page - 1) * limit;

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[countRow]]
  // CRUD: อ่านคอลัมน์ total จากตาราง exams, exam_categories; ค่า params
  const [[countRow]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM exams e
     INNER JOIN exam_categories c ON c.id = e.category_id
     ${whereClause}`,
    params
  );

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, category_id, category_slug, category_name, title, s... จากตาราง exams, exam_categories; ค่า ...params, Number(limit), Number(offset)
  const [rows] = await pool.query(
    `SELECT
       e.id,
       e.category_id,
       c.slug AS category_slug,
       c.name AS category_name,
       e.title,
       e.subject,
       e.exam_year,
       e.difficulty,
       e.duration_minutes,
       e.total_questions,
       e.summary,
       e.file_url,
       e.answer_key_url,
       e.created_at
     FROM exams e
     INNER JOIN exam_categories c ON c.id = e.category_id
     ${whereClause}
     ORDER BY e.exam_year DESC, e.id ASC
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  // ส่ง ออบเจ็กต์ที่รวม items, total กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return {
    items: rows,
    total: Number(countRow.total),
  };
}

/**
 * ดึงรายละเอียดข้อสอบ 1 ชุดตาม id
 */
async function findExamById(id) {
  // ค่าที่รับมา: id = รหัสรายการ

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, category_id, category_slug, category_name, title, s... จากตาราง exams, exam_categories; เงื่อนไข e.id = ?; ค่า String(id)
  const [rows] = await pool.query(
    `SELECT
       e.id,
       e.category_id,
       c.slug AS category_slug,
       c.name AS category_name,
       e.title,
       e.subject,
       e.exam_year,
       e.difficulty,
       e.duration_minutes,
       e.total_questions,
       e.summary,
       e.file_url,
       e.answer_key_url,
       e.created_at,
       e.updated_at
     FROM exams e
     INNER JOIN exam_categories c ON c.id = e.category_id
     WHERE e.id = ?`,
    [String(id)]
  );

  // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows[0] || null;
}

module.exports = {
  findAllCategories,
  findExams,
  findExamById,
};
