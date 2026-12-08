// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   parsePositiveInt
// อ่านข้อมูลและเรียก API
//   listUniversities, getUniversityDetail, getUniversityPrograms

/**
 * Controller: University Explorer
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 * หน้าที่: ตรวจความถูกต้องของ input, เรียก Model, และส่ง Response รูปแบบมาตรฐานของทีม
 */

const universityModel = require('../models/university.model');

const ALLOWED_TYPES = new Set(['public', 'autonomous', 'private', 'rajabhat', 'rajamangala', 'government']);
const MAX_LIMIT = 50;

// ฟังก์ชันช่วยตรวจว่าเป็นจำนวนเต็มบวกหรือไม่ (สำหรับ :id)
function parsePositiveInt(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ถ้า /^[1-9]\d*$/.test(String(value)) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
  if (!/^[1-9]\d*$/.test(String(value))) return null;
  // เรียก Number() โดยส่ง value แล้วเก็บผลไว้ใน num
  const num = Number(value);
  // ส่ง ค่าที่เลือกตามเงื่อนไข Number.isSafeInteger(num) เป็นจริงหรือมีค่า และ num ไม่เกิน 4294967295 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return Number.isSafeInteger(num) && num <= 4294967295 ? String(value) : null;
}

/**
 * GET /api/v1/universities
 * Query: q, type, province, page, limit
 */
// อ่านรายชื่อมหาวิทยาลัยพร้อมตัวกรองและแบ่งหน้า
async function listUniversities(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.q เท่ากับ “string” ไว้ใน q
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.type เท่ากับ “string” ไว้ใน type
    const type = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : '';
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.province เท่ากับ “string” ไว้ใน province
    const province =
      typeof req.query.province === 'string' ? req.query.province.trim().slice(0, 100) : '';

    // ถ้า type เป็นจริงหรือมีค่า และ ALLOWED_TYPES.has(type) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (type && !ALLOWED_TYPES.has(type)) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_INPUT',
          message: 'ค่า type ไม่ถูกต้อง (รองรับ: public, autonomous, private, rajabhat, rajamangala, government)',
        },
      });
    }

    // เก็บ ค่าที่เลือกตามเงื่อนไข req.query.page ไม่เท่ากับ undefined ไว้ใน rawPage
    const rawPage = req.query.page !== undefined ? Number(req.query.page) : 1;
    // เก็บ ค่าที่เลือกตามเงื่อนไข req.query.limit ไม่เท่ากับ undefined ไว้ใน rawLimit
    const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : 10;

    // ถ้า Number.isInteger(rawPage) เป็นค่าว่างหรือ false หรือ rawPage น้อยกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Number.isInteger(rawPage) || rawPage < 1) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'พารามิเตอร์ page ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป' },
      });
    }

    // ถ้า Number.isInteger(rawLimit) เป็นค่าว่างหรือ false หรือ rawLimit น้อยกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Number.isInteger(rawLimit) || rawLimit < 1) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'พารามิเตอร์ limit ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป' },
      });
    }

    // จำกัดค่า limit สูงสุดเพื่อกันการดึงข้อมูลหนักเกินไป
    const page = rawPage;
    // เรียก Math.min() โดยส่ง rawLimit, MAX_LIMIT แล้วเก็บผลไว้ใน limit
    const limit = Math.min(rawLimit, MAX_LIMIT);

    // รอเรียก universityModel.findUniversities() โดยส่ง { q, type, province, page, limit, } และรอให้เสร็จ แล้วเก็บผลไว้ใน { items, total }
    const { items, total } = await universityModel.findUniversities({
      q,
      type,
      province,
      page,
      limit,
    });

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[university.controller] listUniversities error:”, err
    console.error('[university.controller] listUniversities error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงข้อมูลมหาวิทยาลัยได้' },
    });
  }
}

/**
 * GET /api/v1/universities/:id
 */
// อ่านรายละเอียดมหาวิทยาลัยตามรหัส
async function getUniversityDetail(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก parsePositiveInt() เพื่อฟังก์ชันช่วยตรวจว่าเป็นจำนวนเต็มบวกหรือไม่ (สำหรับ :id) แล้วเก็บผลไว้ใน id
    const id = parsePositiveInt(req.params.id);
    // ถ้า id เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!id) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'รหัสมหาวิทยาลัย (id) ต้องเป็นตัวเลขจำนวนเต็มบวก' },
      });
    }

    // รอเรียก universityModel.findUniversityById() โดยส่ง id และรอให้เสร็จ แล้วเก็บผลไว้ใน university
    const university = await universityModel.findUniversityById(id);
    // ถ้า university เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!university) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'ไม่พบข้อมูลมหาวิทยาลัยที่ระบุ' },
      });
    }

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: university,
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[university.controller] getUniversityDetail error:”, err
    console.error('[university.controller] getUniversityDetail error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงรายละเอียดมหาวิทยาลัยได้' },
    });
  }
}

/**
 * GET /api/v1/universities/:id/programs
 * Query (เสริม): faculty_id, q
 */
async function getUniversityPrograms(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก parsePositiveInt() เพื่อฟังก์ชันช่วยตรวจว่าเป็นจำนวนเต็มบวกหรือไม่ (สำหรับ :id) แล้วเก็บผลไว้ใน id
    const id = parsePositiveInt(req.params.id);
    // ถ้า id เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!id) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'รหัสมหาวิทยาลัย (id) ต้องเป็นตัวเลขจำนวนเต็มบวก' },
      });
    }

    // รอเรียก universityModel.findUniversityById() โดยส่ง id และรอให้เสร็จ แล้วเก็บผลไว้ใน university
    const university = await universityModel.findUniversityById(id);
    // ถ้า university เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!university) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'ไม่พบข้อมูลมหาวิทยาลัยที่ระบุ' },
      });
    }

    // เก็บ null ไว้ใน facultyId
    let facultyId = null;
    // ถ้า req.query.faculty_id ไม่เท่ากับ undefined และ req.query.faculty_id ไม่เท่ากับ “” ให้ทำคำสั่งในเงื่อนไขนี้
    if (req.query.faculty_id !== undefined && req.query.faculty_id !== '') {
      // เรียก parsePositiveInt() เพื่อฟังก์ชันช่วยตรวจว่าเป็นจำนวนเต็มบวกหรือไม่ (สำหรับ :id) แล้วเก็บผลไว้ใน facultyId
      facultyId = parsePositiveInt(req.query.faculty_id);
      // ถ้า facultyId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!facultyId) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'พารามิเตอร์ faculty_id ต้องเป็นตัวเลขจำนวนเต็มบวก' },
        });
      }
    }

    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.q เท่ากับ “string” ไว้ใน q
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    // เก็บ ค่า req.query.includePrograms ไว้ใน includeProgramsValue
    const includeProgramsValue = req.query.includePrograms;
    // ถ้า includeProgramsValue ไม่เท่ากับ undefined และ ['true', 'false'].includes(includeProgramsValue) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (includeProgramsValue !== undefined && !['true', 'false'].includes(includeProgramsValue)) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'พารามิเตอร์ includePrograms ต้องเป็น true หรือ false' } });
    }
    // เก็บ includeProgramsValue !== 'false' ไว้ใน includePrograms
    const includePrograms = includeProgramsValue !== 'false';
    // รอเรียก universityModel.findUniversityPrograms() โดยส่ง id, { facultyId, q, includePrograms } และรอให้เสร็จ แล้วเก็บผลไว้ใน faculties
    const faculties = await universityModel.findUniversityPrograms(id, { facultyId, q, includePrograms });

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: {
        university: {
          id: university.id,
          name_th: university.name_th,
          name_en: university.name_en,
          short_name: university.short_name,
          province: university.province,
          website_url: university.website_url,
        },
        faculties,
      },
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[university.controller] getUniversityPrograms error:”, err
    console.error('[university.controller] getUniversityPrograms error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงข้อมูลคณะและสาขาได้' },
    });
  }
}

module.exports = {
  listUniversities,
  getUniversityDetail,
  getUniversityPrograms,
};
