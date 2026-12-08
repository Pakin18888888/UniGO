/**
 * Controller: Exam Library
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 */

const examModel = require('../models/exam.model');

const MAX_LIMIT = 50;

// ตรวจค่าจำนวนเต็มบวกก่อนนำไปใช้เป็นรหัส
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
 * GET /api/v1/exams
 * Query: category, q, page, limit
 */
// โหลดรายการข้อสอบตามหมวด วิชา และคำค้น
async function listExams(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.category เท่ากับ “string” ไว้ใน category
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 50) : '';
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.q เท่ากับ “string” ไว้ใน q
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof req.query.subject เท่ากับ “string” ไว้ใน subject
    const subject = typeof req.query.subject === 'string' ? req.query.subject.trim().slice(0, 100) : '';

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

    // เก็บค่าจาก rawPage ไว้ใน page
    const page = rawPage;
    // เรียก Math.min() โดยส่ง rawLimit, MAX_LIMIT แล้วเก็บผลไว้ใน limit
    const limit = Math.min(rawLimit, MAX_LIMIT);

    // ดึงหมวดหมู่และรายการข้อสอบพร้อมกันเพื่อลดเวลาตอบสนอง
    const [categories, examResult] = await Promise.all([
      examModel.findAllCategories(),
      examModel.findExams({ category, subject, q, page, limit }),
    ]);

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: {
        categories,
        items: examResult.items,
        pagination: {
          page,
          limit,
          total: examResult.total,
          totalPages: Math.ceil(examResult.total / limit) || 1,
        },
      },
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[exam.controller] listExams error:”, err
    console.error('[exam.controller] listExams error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงรายการข้อสอบได้' },
    });
  }
}

/**
 * GET /api/v1/exams/:id
 */
// อ่านรายละเอียดข้อสอบตามรหัสในคำขอ
async function getExamDetail(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก parsePositiveInt() เพื่อตรวจค่าจำนวนเต็มบวกก่อนนำไปใช้เป็นรหัส แล้วเก็บผลไว้ใน id
    const id = parsePositiveInt(req.params.id);
    // ถ้า id เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!id) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'รหัสข้อสอบ (id) ต้องเป็นตัวเลขจำนวนเต็มบวก' },
      });
    }

    // รอเรียก examModel.findExamById() โดยส่ง id และรอให้เสร็จ แล้วเก็บผลไว้ใน exam
    const exam = await examModel.findExamById(id);
    // ถ้า exam เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!exam) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'ไม่พบชุดข้อสอบที่ระบุ' },
      });
    }

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: exam,
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[exam.controller] getExamDetail error:”, err
    console.error('[exam.controller] getExamDetail error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงรายละเอียดข้อสอบได้' },
    });
  }
}

module.exports = {
  listExams,
  getExamDetail,
};
