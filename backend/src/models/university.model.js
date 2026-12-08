/**
 * Model: University Explorer (จัดการ SQL ของตาราง universities, faculties, programs, admission_details)
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 * กติกา: ใช้ Parameterized Query (?) ทุกคำสั่ง และแยก SQL ไว้ในชั้น Model เท่านั้น
 */

const { pool } = require('../config/database');

/**
 * ดึงรายชื่อมหาวิทยาลัยพร้อมค้นหา กรอง และแบ่งหน้า (Pagination)
 */
async function findUniversities({ q = '', type = '', province = '', page = 1, limit = 10 }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ q, type, province, page, limit

  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน conditions
  const conditions = [];
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน params
  const params = [];

  // ถ้า q เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (q) {
    // เพิ่ม “(u.name_th LIKE ? OR u.name_en LIKE ? OR u.short_name LIKE ?” ต่อท้ายรายการ conditions
    conditions.push('(u.name_th LIKE ? OR u.name_en LIKE ? OR u.short_name LIKE ?)');
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน keyword
    const keyword = `%${q}%`;
    // เพิ่ม keyword, keyword, keyword ต่อท้ายรายการ params
    params.push(keyword, keyword, keyword);
  }

  // ตัวกรองรัฐรวมมหาวิทยาลัยในกำกับ ราชภัฏ และราชมงคลด้วย
  if (type === 'government') {
    // เพิ่ม “u.type IN (?, ?, ?, ?)” ต่อท้ายรายการ conditions
    conditions.push('u.type IN (?, ?, ?, ?)');
    // เพิ่ม “public”, “autonomous”, “rajabhat” ต่อท้ายรายการ params
    params.push('public', 'autonomous', 'rajabhat', 'rajamangala');
  } else if (type) {
    // เพิ่ม “u.type = ?” ต่อท้ายรายการ conditions
    conditions.push('u.type = ?');
    // เพิ่ม type ต่อท้ายรายการ params
    params.push(type);
  }

  // ถ้า province เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (province) {
    // เพิ่ม “u.province LIKE ?” ต่อท้ายรายการ conditions
    conditions.push('u.province LIKE ?');
    // เพิ่ม `%${province}%` ต่อท้ายรายการ params
    params.push(`%${province}%`);
  }

  // เก็บ ค่าที่เลือกตามเงื่อนไข conditions.length มากกว่า 0 ไว้ใน whereClause
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  // เก็บ (page - 1) * limit ไว้ใน offset
  const offset = (page - 1) * limit;

  // นับจำนวนทั้งหมดที่ตรงเงื่อนไข เพื่อคำนวณ pagination
  // CRUD: อ่านคอลัมน์ total จากตาราง universities; ค่า params
  const [[countRow]] = await pool.query(
    `SELECT COUNT(*) AS total FROM universities u ${whereClause}`,
    params
  );

  // ดึงข้อมูลมหาวิทยาลัยพร้อมจำนวนคณะและสาขา
  // CRUD: อ่านคอลัมน์ id, name_th, name_en, short_name, type, province, ... จากตาราง universities, faculties, programs; ค่า ...params, Number(limit), Number(offset)
  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.name_th,
       u.name_en,
       u.short_name,
       u.type,
       u.province,
       u.region,
       u.description,
       u.logo_url,
       u.cover_url,
       u.website_url,
       COUNT(DISTINCT f.id) AS faculty_count,
       COUNT(DISTINCT p.id) AS program_count
     FROM universities u
     LEFT JOIN faculties f ON f.university_id = u.id
     LEFT JOIN programs p ON p.faculty_id = f.id
     ${whereClause}
     GROUP BY u.id
     ORDER BY u.id ASC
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
 * ดึงรายละเอียดมหาวิทยาลัย 1 แห่งตาม id
 */
async function findUniversityById(id) {
  // ค่าที่รับมา: id = รหัสรายการ

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, name_th, name_en, short_name, type, province, ... จากตาราง universities, faculties, programs; เงื่อนไข u.id = ?; ค่า String(id)
  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.name_th,
       u.name_en,
       u.short_name,
       u.type,
       u.province,
       u.region,
       u.description,
       u.logo_url,
       u.cover_url,
       u.website_url,
       u.created_at,
       u.updated_at,
       COUNT(DISTINCT f.id) AS faculty_count,
       COUNT(DISTINCT p.id) AS program_count
     FROM universities u
     LEFT JOIN faculties f ON f.university_id = u.id
     LEFT JOIN programs p ON p.faculty_id = f.id
     WHERE u.id = ?
     GROUP BY u.id`,
    [String(id)]
  );

  // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows[0] || null;
}

/**
 * ดึงคณะ สาขา และข้อมูลรับสมัคร TCAS ทั้งหมดของมหาวิทยาลัยที่ระบุ
 */
async function findUniversityPrograms(universityId, { facultyId = null, q = '', includePrograms = true } = {}) {
  // ค่าที่รับมา: universityId = รหัสมหาวิทยาลัย / แยกค่าจากออบเจ็กต์ facultyId, q, includePrograms

  // 1. ดึงคณะของมหาวิทยาลัย
  const facultyConditions = ['university_id = ?'];
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน facultyParams
  const facultyParams = [String(universityId)];

  // ถ้า facultyId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (facultyId) {
    // เพิ่ม “id = ?” ต่อท้ายรายการ facultyConditions
    facultyConditions.push('id = ?');
    // เพิ่ม String(facultyId) ต่อท้ายรายการ facultyParams
    facultyParams.push(String(facultyId));
  }

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [faculties]
  // CRUD: อ่านคอลัมน์ id, university_id, name_th, name_en, description จากตาราง faculties; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า facultyParams
  const [faculties] = await pool.query(
    `SELECT id, university_id, name_th, name_en, description
     FROM faculties
     WHERE ${facultyConditions.join(' AND ')}
     ORDER BY id ASC`,
    facultyParams
  );

  // ถ้า faculties.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (faculties.length === 0) {
    // ส่ง รายการว่างสำหรับเก็บข้อมูล กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return [];
  }
  // ถ้า includePrograms เป็นค่าว่างหรือ false ให้ส่ง faculties.map((faculty) => ({ ...faculty, programs: [] })) กลับไปทันที
  if (!includePrograms) return faculties.map((faculty) => ({ ...faculty, programs: [] }));

  // 2. ดึงสาขาในคณะเหล่านั้น (กรองด้วยคำค้นหา q ถ้ามี)
  const facultyIds = faculties.map((f) => f.id);
  // รวมข้อความใน facultyIds.map(() => '?') โดยคั่นด้วย “, ” แล้วเก็บไว้ใน placeholders
  const placeholders = facultyIds.map(() => '?').join(', ');
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน programConditions
  const programConditions = [`p.faculty_id IN (${placeholders})`];
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน programParams
  const programParams = [...facultyIds];

  // ถ้า q เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (q) {
    // เพิ่ม “(p.name_th LIKE ? OR p.name_en LIKE ? OR p.description LIKE ” ต่อท้ายรายการ programConditions
    programConditions.push('(p.name_th LIKE ? OR p.name_en LIKE ? OR p.description LIKE ?)');
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน keyword
    const keyword = `%${q}%`;
    // เพิ่ม keyword, keyword, keyword ต่อท้ายรายการ programParams
    programParams.push(keyword, keyword, keyword);
  }

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [programs]
  // CRUD: อ่านคอลัมน์ id, faculty_id, name_th, name_en, degree_level, study_t... จากตาราง programs; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า programParams
  const [programs] = await pool.query(
    `SELECT
       p.id,
       p.faculty_id,
       p.name_th,
       p.name_en,
       p.degree_level,
       p.study_type,
       p.tuition_fee,
       p.duration_years,
       p.description
     FROM programs p
     WHERE ${programConditions.join(' AND ')}
     ORDER BY p.id ASC`,
    programParams
  );

  // 3. ดึงรายละเอียดการรับสมัคร TCAS ของทุกสาขาที่เจอ
  let admissionsByProgram = new Map();
  // ถ้า programs.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (programs.length > 0) {
    // แปลงแต่ละรายการใน programs แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน programIds
    const programIds = programs.map((p) => p.id);
    // รวมข้อความใน programIds.map(() => '?') โดยคั่นด้วย “, ” แล้วเก็บไว้ใน progPlaceholders
    const progPlaceholders = programIds.map(() => '?').join(', ');
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [admissions]
    // CRUD: อ่านคอลัมน์ id, program_id, academic_year, tcas_round, round_name, ... จากตาราง admission_details; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า programIds
    const [admissions] = await pool.query(
      `SELECT
         id,
         program_id,
         academic_year,
         tcas_round,
         round_name,
         quota_seats,
         min_gpax,
         required_exams,
         criteria_summary,
         application_url
       FROM admission_details
       WHERE program_id IN (${progPlaceholders})
       ORDER BY academic_year DESC, tcas_round ASC`,
      programIds
    );

    // เก็บ นำค่าจากแต่ละรายการใน admissions มารวมเป็นผลเดียว ไว้ใน admissionsByProgram
    admissionsByProgram = admissions.reduce((map, item) => {
      // ถ้า map.has(item.program_id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!map.has(item.program_id)) {
        // เรียก map.set() โดยส่ง item.program_id, []
        map.set(item.program_id, []);
      }
      // เพิ่ม item ต่อท้ายรายการ map.get(item.program_id)
      map.get(item.program_id).push(item);
      // ส่งค่าใน map กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return map;
    }, new Map());
  }

  // 4. จัดโครงสร้างซ้อนกัน: คณะ -> สาขา -> รอบรับสมัคร TCAS
  const programsByFaculty = programs.reduce((map, prog) => {
    // ถ้า map.has(prog.faculty_id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!map.has(prog.faculty_id)) {
      // เรียก map.set() โดยส่ง prog.faculty_id, []
      map.set(prog.faculty_id, []);
    }
    // เพิ่ม { ...prog, admissions: admissionsByProgram.get(prog.id) || [], } ต่อท้ายรายการ map.get(prog.faculty_id)
    map.get(prog.faculty_id).push({
      ...prog,
      admissions: admissionsByProgram.get(prog.id) || [],
    });
    // ส่งค่าใน map กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return map;
  }, new Map());

  // แปลงแต่ละรายการใน faculties แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน result
  const result = faculties.map((fac) => ({
    ...fac,
    programs: programsByFaculty.get(fac.id) || [],
  }));

  // ถ้ามีการค้นหาคำค้น q ให้แสดงเฉพาะคณะที่มีสาขาตรงกับคำค้น
  return q ? result.filter((fac) => fac.programs.length > 0) : result;
}

module.exports = {
  findUniversities,
  findUniversityById,
  findUniversityPrograms,
};
