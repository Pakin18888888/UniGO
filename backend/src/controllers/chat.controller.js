// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   parsePositiveInt, parseUserId
// อ่านข้อมูลและเรียก API
//   getCurrentUserId, listRooms, listRoomMessages
// บันทึกและเปลี่ยนข้อมูล
//   createOrGetRoom

/**
 * Controller: Live Chat REST API
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 *
 * ตัวแปรที่คาดหวังจากระบบ Session ของคิน:
 *   req.session.userId (ตัวเลข ID ของผู้ใช้ที่ล็อกอินอยู่)
 *   (รองรับ req.user?.id เผื่อคินผูกไว้ใน req.user ด้วย)
 */

const chatModel = require('../models/chat.model');

const MAX_MESSAGE_LIMIT = 100;
const MAX_ROOM_NAME_LENGTH = 150;

// ตรวจค่าจำนวนเต็มบวกก่อนนำไปใช้เป็นรหัส
function parsePositiveInt(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ถ้า /^[1-9]\d*$/.test(String(value)) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
  if (!/^[1-9]\d*$/.test(String(value))) return null;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try { return BigInt(value) <= 4294967295n ? String(value) : null; }
  catch { return null; }
}

// ตรวจรูปแบบรหัสผู้ใช้ที่รับเข้ามา
function parseUserId(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ถ้า /^[1-9]\d{0,19}$/.test(String(value)) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
  if (!/^[1-9]\d{0,19}$/.test(String(value))) return null;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try { return BigInt(value) <= 18446744073709551615n ? String(value) : null; }
  catch { return null; }
}

// ดึง userId จาก Session ของคิน
function getCurrentUserId(req) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ

  // เก็บ req.session?.userId ไว้ใน raw
  const raw = req.session?.userId;
  // ส่ง เรียก parseUserId() เพื่อตรวจรูปแบบรหัสผู้ใช้ที่รับเข้ามา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return parseUserId(raw);
}

/**
 * GET /api/v1/chat/rooms
 * คืนรายการห้องแชตทั้งหมดของผู้ใช้ที่ล็อกอินอยู่
 */
async function listRooms(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก getCurrentUserId() เพื่อดึง userId จาก Session ของคิน แล้วเก็บผลไว้ใน userId
    const userId = getCurrentUserId(req);
    // ถ้า userId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!userId) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนใช้งานห้องแชต' },
      });
    }

    // รอเรียก chatModel.findRoomsByUserId() โดยส่ง userId และรอให้เสร็จ แล้วเก็บผลไว้ใน rooms
    const rooms = await chatModel.findRoomsByUserId(userId);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: { rooms },
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[chat.controller] listRooms error:”, err
    console.error('[chat.controller] listRooms error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงรายการห้องแชตได้' },
    });
  }
}

/**
 * POST /api/v1/chat/rooms
 * สร้าง/เริ่มห้องสนทนา (1-ต่อ-1 หรือกลุ่ม)
 * - ห้อง 1-ต่อ-1: ส่ง { targetUserId: 2 } -> ถ้ามีห้องเดิมอยู่แล้วจะคืนห้องเดิม (200)
 * - ห้องกลุ่ม: ส่ง { roomType: "group", name: "ชื่อห้อง", participantIds: [2, 3] }
 */
async function createOrGetRoom(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก getCurrentUserId() เพื่อดึง userId จาก Session ของคิน แล้วเก็บผลไว้ใน currentUserId
    const currentUserId = getCurrentUserId(req);
    // ถ้า currentUserId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!currentUserId) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนสร้างห้องแชต' },
      });
    }

    // เก็บ ค่า req.body ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน { roomType = 'direct', targetUserId, name, participantIds }
    const { roomType = 'direct', targetUserId, name, participantIds } = req.body || {};

    // กรณีที่ 1: ห้องแชต 1-ต่อ-1 (Direct Chat)
    if (roomType === 'direct') {
      // เรียก parseUserId() เพื่อตรวจรูปแบบรหัสผู้ใช้ที่รับเข้ามา แล้วเก็บผลไว้ใน targetId
      const targetId = parseUserId(targetUserId);
      // ถ้า targetId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!targetId) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'กรุณาระบุ targetUserId เป็นตัวเลขจำนวนเต็มบวก' },
        });
      }

      // ถ้า targetId เท่ากับ currentUserId ให้ทำคำสั่งในเงื่อนไขนี้
      if (targetId === currentUserId) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'ไม่สามารถสร้างห้องแชต 1-ต่อ-1 กับตัวเองได้' },
        });
      }

      // ตรวจว่าผู้ใช้ปลายทางมีตัวตนจริงในตาราง users
      const foundUsers = await chatModel.findUsersByIds([targetId]);
      // ถ้า foundUsers.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
      if (foundUsers.length === 0) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'ไม่พบผู้ใช้ปลายทางที่ต้องการสนทนา' },
        });
      }

      // รอเรียก chatModel.findOrCreateDirectRoom() โดยส่ง currentUserId, targetId และรอให้เสร็จ แล้วเก็บผลไว้ใน result
      const result = await chatModel.findOrCreateDirectRoom(currentUserId, targetId);
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(result.created ? 201 : 200).json({
        success: true,
        data: result,
      });
    }

    // กรณีที่ 2: ห้องแชตกลุ่ม (Group Chat)
    if (roomType === 'group') {
      // เก็บ ค่าที่เลือกตามเงื่อนไข typeof name เท่ากับ “string” ไว้ใน trimmedName
      const trimmedName = typeof name === 'string' ? name.trim() : '';
      // ถ้า trimmedName เป็นค่าว่างหรือ false หรือ trimmedName.length มากกว่า MAX_ROOM_NAME_LENGTH ให้ทำคำสั่งในเงื่อนไขนี้
      if (!trimmedName || trimmedName.length > MAX_ROOM_NAME_LENGTH) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_INPUT',
            message: `กรุณาระบุชื่อห้องกลุ่ม (1–${MAX_ROOM_NAME_LENGTH} ตัวอักษร)`,
          },
        });
      }

      // ถ้า Array.isArray(participantIds) เป็นค่าว่างหรือ false หรือ participantIds.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
      if (!Array.isArray(participantIds) || participantIds.length === 0) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'กรุณาระบุสมาชิกในห้องกลุ่มอย่างน้อย 1 คน' },
        });
      }

      // แปลงแต่ละรายการใน participantIds แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน validIds
      const validIds = participantIds.map(parseUserId);
      // ถ้า validIds.some((id) => id === null) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (validIds.some((id) => id === null)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'รหัสสมาชิกใน participantIds ต้องเป็นตัวเลขจำนวนเต็มบวกทั้งหมด' },
        });
      }

      // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน uniqueIds
      const uniqueIds = [...new Set(validIds)];
      // รอเรียก chatModel.findUsersByIds() โดยส่ง uniqueIds และรอให้เสร็จ แล้วเก็บผลไว้ใน existingUsers
      const existingUsers = await chatModel.findUsersByIds(uniqueIds);
      // ถ้า existingUsers.length ไม่เท่ากับ uniqueIds.length ให้ทำคำสั่งในเงื่อนไขนี้
      if (existingUsers.length !== uniqueIds.length) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'มีรหัสสมาชิกบางคนไม่พบในระบบ' },
        });
      }

      // รอเรียก chatModel.createGroupRoom() โดยส่ง currentUserId, trimmedName, uniqueIds และรอให้เสร็จ แล้วเก็บผลไว้ใน result
      const result = await chatModel.createGroupRoom(currentUserId, trimmedName, uniqueIds);
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(201).json({
        success: true,
        data: result,
      });
    }

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_INPUT', message: 'roomType รองรับเฉพาะ direct หรือ group เท่านั้น' },
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[chat.controller] createOrGetRoom error:”, err
    console.error('[chat.controller] createOrGetRoom error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถสร้างห้องแชตได้' },
    });
  }
}

/**
 * GET /api/v1/chat/rooms/:id/messages
 * ดึงประวัติข้อความในห้องแชต (ต้องเป็นสมาชิกของห้องนั้นเท่านั้น!)
 */
async function listRoomMessages(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try {
    // เรียก getCurrentUserId() เพื่อดึง userId จาก Session ของคิน แล้วเก็บผลไว้ใน userId
    const userId = getCurrentUserId(req);
    // ถ้า userId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!userId) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนอ่านข้อความ' },
      });
    }

    // เรียก parsePositiveInt() เพื่อตรวจค่าจำนวนเต็มบวกก่อนนำไปใช้เป็นรหัส แล้วเก็บผลไว้ใน roomId
    const roomId = parsePositiveInt(req.params.id);
    // ถ้า roomId เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!roomId) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'รหัสห้องแชต (id) ต้องเป็นตัวเลขจำนวนเต็มบวก' },
      });
    }

    // 1. ตรวจว่าห้องมีอยู่จริงไหม
    const room = await chatModel.findRoomById(roomId);
    // ถ้า room เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!room) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'ไม่พบห้องแชตที่ระบุ' },
      });
    }

    // 2. กติกาความปลอดภัยสำคัญ: ตรวจที่ Backend ว่าผู้ใช้เป็นสมาชิกห้องจริง
    const isMember = await chatModel.isRoomParticipant(roomId, userId);
    // ถ้า isMember เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!isMember) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'คุณไม่ได้เป็นสมาชิกของห้องแชตนี้' },
      });
    }

    // เก็บ ค่าที่เลือกตามเงื่อนไข req.query.page ไม่เท่ากับ undefined ไว้ใน rawPage
    const rawPage = req.query.page !== undefined ? Number(req.query.page) : 1;
    // เก็บ ค่าที่เลือกตามเงื่อนไข req.query.limit ไม่เท่ากับ undefined ไว้ใน rawLimit
    const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : 30;

    // ถ้า !Number.isInteger(rawPage) หรือ rawPage < 1 หรือ Number.isInteger(rawLimit) เป็นค่าว่างหรือ false หรือ rawLimit น้อยกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Number.isInteger(rawPage) || rawPage < 1 || !Number.isInteger(rawLimit) || rawLimit < 1) {
      // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'พารามิเตอร์ page และ limit ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป' },
      });
    }

    // เก็บค่าจาก rawPage ไว้ใน page
    const page = rawPage;
    // เรียก Math.min() โดยส่ง rawLimit, MAX_MESSAGE_LIMIT แล้วเก็บผลไว้ใน limit
    const limit = Math.min(rawLimit, MAX_MESSAGE_LIMIT);

    // รอเรียก chatModel.findMessagesByRoomId() โดยส่ง roomId, { page, limit } และรอให้เสร็จ แล้วเก็บผลไว้ใน { messages, total }
    const { messages, total } = await chatModel.findMessagesByRoomId(roomId, { page, limit });

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.json({
      success: true,
      data: {
        roomId,
        messages,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err) {
    // เรียก console.error() โดยส่ง “[chat.controller] listRoomMessages error:”, err
    console.error('[chat.controller] listRoomMessages error:', err);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'ไม่สามารถดึงประวัติข้อความได้' },
    });
  }
}

module.exports = {
  listRooms,
  createOrGetRoom,
  listRoomMessages,
};
