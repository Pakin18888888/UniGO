// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   findRoomById, findUsersByIds, findParticipantsByRoomIds, findRoomsByUserId
//   findOrCreateDirectRoom, findMessagesByRoomId
// ตรวจข้อมูลและสิทธิ์
//   isRoomParticipant, isActiveUser
// บันทึกและเปลี่ยนข้อมูล
//   createGroupRoom, createMessage

/**
 * Model: Live Chat (จัดการ SQL ของตาราง chat_rooms, chat_participants, chat_messages)
 * ผู้รับผิดชอบ: บอล (ปฐณวรรณ จารุนงคราญ)
 *
 * Uses Kin's users/profiles tables and shared database pool.
 */

const { pool } = require('../config/database');

/**
 * ตรวจสอบว่าห้องแชตมีอยู่จริงหรือไม่
 */
async function findRoomById(roomId) {
  // ค่าที่รับมา: roomId

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, room_type, name, direct_key, created_by, created_at... จากตาราง chat_rooms; เงื่อนไข id = ?; ค่า String(roomId)
  const [rows] = await pool.query(
    'SELECT id, room_type, name, direct_key, CAST(created_by AS CHAR) AS created_by, created_at, updated_at FROM chat_rooms WHERE id = ?',
    [String(roomId)]
  );
  // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows[0] || null;
}

/**
 * ตรวจสอบว่าผู้ใช้เป็นสมาชิกในห้องแชตนั้นจริงหรือไม่ (ใช้กันคนอื่นแอบอ่าน/ส่งข้อความ)
 */
async function isRoomParticipant(roomId, userId) {
  // ค่าที่รับมา: roomId / userId = รหัสผู้ใช้

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ is_member จากตาราง chat_participants; เงื่อนไข room_id = ? AND user_id = ?; ค่า String(roomId), String(userId)
  const [rows] = await pool.query(
    'SELECT 1 AS is_member FROM chat_participants WHERE room_id = ? AND user_id = ? LIMIT 1',
    [String(roomId), String(userId)]
  );
  // ส่ง rows.length > 0 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows.length > 0;
}

// ตรวจว่าบัญชียังเปิดใช้งานและ session ยังตรงกับข้อมูลล่าสุด
async function isActiveUser(userId, sessionVersion) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ active จากตาราง users; เงื่อนไข id = ? AND is_active = 1 AND session_version = ?; ค่า String(userId), String(sessionVersion)
  const [rows] = await pool.execute(
    'SELECT 1 AS active FROM users WHERE id = ? AND is_active = 1 AND session_version = ? LIMIT 1',
    [String(userId), String(sessionVersion)]
  );
  // ส่ง rows.length > 0 กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows.length > 0;
}

/**
 * ตรวจสอบว่ามีผู้ใช้ตามรายการ ID อยู่จริงในตาราง users หรือไม่
 */
async function findUsersByIds(userIds) {
  // ค่าที่รับมา: userIds

  // ถ้า userIds เป็นค่าว่างหรือ false หรือ userIds.length เท่ากับ 0 ให้ส่ง [] กลับไปทันที
  if (!userIds || userIds.length === 0) return [];
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน uniqueIds
  const uniqueIds = [...new Set(userIds.map(String))];
  // รวมข้อความใน uniqueIds.map(() => '?') โดยคั่นด้วย “, ” แล้วเก็บไว้ใน placeholders
  const placeholders = uniqueIds.map(() => '?').join(', ');
  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, username, display_name, avatar_url จากตาราง users, profiles; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า uniqueIds
  const [rows] = await pool.query(
    `SELECT CAST(u.id AS CHAR) AS id, u.username,
       COALESCE(NULLIF(p.display_name, ''), NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''), u.username) AS display_name,
       p.avatar_url
     FROM users u LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.id IN (${placeholders})`,
    uniqueIds
  );
  // ส่งค่าใน rows กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows;
}

/**
 * ดึงรายชื่อสมาชิกทั้งหมดของห้องที่ระบุ
 */
async function findParticipantsByRoomIds(roomIds) {
  // ค่าที่รับมา: roomIds

  // ถ้า roomIds เป็นค่าว่างหรือ false หรือ roomIds.length เท่ากับ 0 ให้ส่ง new Map() กลับไปทันที
  if (!roomIds || roomIds.length === 0) return new Map();
  // รวมข้อความใน roomIds.map(() => '?') โดยคั่นด้วย “, ” แล้วเก็บไว้ใน placeholders
  const placeholders = roomIds.map(() => '?').join(', ');
  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ room_id, user_id, role, username, display_name, educati... จากตาราง chat_participants, users, profiles; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า roomIds
  const [rows] = await pool.query(
    `SELECT
       cp.room_id,
       CAST(cp.user_id AS CHAR) AS user_id,
       cp.role,
       u.username,
       COALESCE(NULLIF(p.display_name, ''), NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''), u.username) AS display_name,
       p.education_type,
       p.avatar_url
     FROM chat_participants cp
     INNER JOIN users u ON u.id = cp.user_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE cp.room_id IN (${placeholders})
     ORDER BY cp.id ASC`,
    roomIds
  );

  // ส่ง นำค่าจากแต่ละรายการใน rows มารวมเป็นผลเดียว กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows.reduce((map, row) => {
    // ถ้า map.has(row.room_id) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!map.has(row.room_id)) {
      // เรียก map.set() โดยส่ง row.room_id, []
      map.set(row.room_id, []);
    }
    // เพิ่ม { user_id: row.user_id, username: row.username, display_name: row.display_name, education_type: ต่อท้ายรายการ map.get(row.room_id)
    map.get(row.room_id).push({
      user_id: row.user_id,
      username: row.username,
      display_name: row.display_name,
      education_type: row.education_type,
      avatar_url: row.avatar_url,
      role: row.role,
    });
    // ส่งค่าใน map กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return map;
  }, new Map());
}

/**
 * ดึงรายชื่อห้องแชตทั้งหมดของผู้ใช้ที่ล็อกอินอยู่ พร้อมสมาชิกและข้อความล่าสุด
 */
async function findRoomsByUserId(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rooms]
  // CRUD: อ่านคอลัมน์ id, room_type, name, created_by, created_at, updated_at จากตาราง chat_rooms, chat_participants; เงื่อนไข cp.user_id = ?; ค่า String(userId)
  const [rooms] = await pool.query(
    `SELECT
       r.id,
       r.room_type,
       r.name,
       CAST(r.created_by AS CHAR) AS created_by,
       r.created_at,
       r.updated_at
     FROM chat_rooms r
     INNER JOIN chat_participants cp ON cp.room_id = r.id
     WHERE cp.user_id = ?
     ORDER BY r.updated_at DESC, r.id DESC`,
    [String(userId)]
  );

  // ถ้า rooms.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (rooms.length === 0) {
    // ส่ง รายการว่างสำหรับเก็บข้อมูล กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return [];
  }

  // แปลงแต่ละรายการใน rooms แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน roomIds
  const roomIds = rooms.map((r) => r.id);
  // รอเรียก findParticipantsByRoomIds() โดยส่ง roomIds และรอให้เสร็จ แล้วเก็บผลไว้ใน participantsMap
  const participantsMap = await findParticipantsByRoomIds(roomIds);

  // ดึงข้อความล่าสุดของแต่ละห้อง
  const placeholders = roomIds.map(() => '?').join(', ');
  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [lastMessages]
  // CRUD: อ่านคอลัมน์ id, room_id, sender_id, sender_name, content, created_at จากตาราง chat_messages, users, profiles; ค่า roomIds
  const [lastMessages] = await pool.query(
    `SELECT CAST(m.id AS CHAR) AS id, m.room_id, CAST(m.sender_id AS CHAR) AS sender_id,
       COALESCE(NULLIF(p.display_name, ''), NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''), u.username) AS sender_name,
       m.content, m.created_at
     FROM chat_messages m
     INNER JOIN (
       SELECT room_id, MAX(id) AS max_id
       FROM chat_messages
       WHERE room_id IN (${placeholders})
       GROUP BY room_id
     ) latest ON latest.max_id = m.id
     INNER JOIN users u ON u.id = m.sender_id
     LEFT JOIN profiles p ON p.user_id = u.id`,
    roomIds
  );

  // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน lastMessageMap
  const lastMessageMap = new Map(lastMessages.map((msg) => [msg.room_id, msg]));

  // ส่ง แปลงแต่ละรายการใน rooms แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rooms.map((room) => ({
    ...room,
    participants: participantsMap.get(room.id) || [],
    last_message: lastMessageMap.get(room.id) || null,
  }));
}

/**
 * สร้างหรือคืนค่าห้องแชต 1-ต่อ-1 เดิม (ใช้ direct_key รูปแบบ "minId:maxId" กันห้องซ้ำ)
 */
async function findOrCreateDirectRoom(currentUserId, targetUserId) {
  // ค่าที่รับมา: currentUserId / targetUserId

  // เก็บ ค่าที่เลือกตามเงื่อนไข BigInt(currentUserId) น้อยกว่า BigInt(targetUserId) ไว้ใน [userA, userB]
  const [userA, userB] = BigInt(currentUserId) < BigInt(targetUserId)
    ? [String(currentUserId), String(targetUserId)]
    : [String(targetUserId), String(currentUserId)];
  // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน directKey
  const directKey = `${userA}:${userB}`;

  // เช็กก่อนว่ามีห้อง 1-ต่อ-1 ของคู่นี้อยู่แล้วหรือไม่
  // CRUD: อ่านคอลัมน์ id, room_type, name, created_by, created_at, updated_at จากตาราง chat_rooms; เงื่อนไข direct_key = ?; ค่า directKey
  const [existingRows] = await pool.query(
    'SELECT id, room_type, name, created_by, created_at, updated_at FROM chat_rooms WHERE direct_key = ? LIMIT 1',
    [directKey]
  );

  // ถ้า existingRows.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
  if (existingRows.length > 0) {
    // เก็บ ค่า existingRows[0] ไว้ใน room
    const room = existingRows[0];
    // รอเรียก findParticipantsByRoomIds() โดยส่ง [room.id] และรอให้เสร็จ แล้วเก็บผลไว้ใน participantsMap
    const participantsMap = await findParticipantsByRoomIds([room.id]);
    // ส่ง ออบเจ็กต์ที่รวม created, room กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
      created: false,
      room: { ...room, participants: participantsMap.get(room.id) || [] },
    };
  }

  // ใช้ Transaction เพื่อให้สร้างห้อง + เพิ่มสมาชิก 2 คนสำเร็จพร้อมกัน
  const conn = await pool.getConnection();
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
    await conn.beginTransaction();

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [insertRes]
    // CRUD: เพิ่มข้อมูลลงตาราง chat_rooms ในคอลัมน์ room_type, name, direct_key, created_by; ค่า directKey, String(currentUserId)
    const [insertRes] = await conn.query(
      `INSERT INTO chat_rooms (room_type, name, direct_key, created_by)
       VALUES ('direct', NULL, ?, ?)`,
      [directKey, String(currentUserId)]
    );
    // เก็บ ค่า insertRes.insertId ไว้ใน roomId
    const roomId = insertRes.insertId;

    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
    // CRUD: เพิ่มข้อมูลลงตาราง chat_participants ในคอลัมน์ room_id, user_id, role; ค่า roomId, userA, roomId, userB
    await conn.query(
      `INSERT INTO chat_participants (room_id, user_id, role)
       VALUES (?, ?, 'member'), (?, ?, 'member')`,
      [roomId, userA, roomId, userB]
    );

    // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
    await conn.commit();

    // รอเรียก findRoomById() โดยส่ง roomId และรอให้เสร็จ แล้วเก็บผลไว้ใน room
    const room = await findRoomById(roomId);
    // รอเรียก findParticipantsByRoomIds() โดยส่ง [roomId] และรอให้เสร็จ แล้วเก็บผลไว้ใน participantsMap
    const participantsMap = await findParticipantsByRoomIds([roomId]);
    // ส่ง ออบเจ็กต์ที่รวม created, room กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
      created: true,
      room: { ...room, participants: participantsMap.get(roomId) || [] },
    };
  } catch (err) {
    // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
    await conn.rollback();

    // กรณีกดสร้างพร้อมกัน 2 ฝั่งแล้วชน UNIQUE direct_key ให้ดึงห้องเดิมคืนกลับไปแทน
    if (err.code === 'ER_DUP_ENTRY') {
      // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [dupRows]
      // CRUD: อ่านคอลัมน์ id, room_type, name, created_by, created_at, updated_at จากตาราง chat_rooms; เงื่อนไข direct_key = ?; ค่า directKey
      const [dupRows] = await pool.query(
        'SELECT id, room_type, name, created_by, created_at, updated_at FROM chat_rooms WHERE direct_key = ? LIMIT 1',
        [directKey]
      );
      // ถ้า dupRows.length มากกว่า 0 ให้ทำคำสั่งในเงื่อนไขนี้
      if (dupRows.length > 0) {
        // เก็บ ค่า dupRows[0] ไว้ใน room
        const room = dupRows[0];
        // รอเรียก findParticipantsByRoomIds() โดยส่ง [room.id] และรอให้เสร็จ แล้วเก็บผลไว้ใน participantsMap
        const participantsMap = await findParticipantsByRoomIds([room.id]);
        // ส่ง ออบเจ็กต์ที่รวม created, room กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
          created: false,
          room: { ...room, participants: participantsMap.get(room.id) || [] },
        };
      }
    }
    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
    throw err;
  } finally {
    // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
    conn.release();
  }
}

/**
 * สร้างห้องแชตกลุ่ม (Group Room)
 */
async function createGroupRoom(creatorId, name, participantIds) {
  // ค่าที่รับมา: creatorId / name = ชื่อที่ใช้ระบุรายการ / participantIds

  // เรียก String() โดยส่ง creatorId แล้วเก็บผลไว้ใน creator
  const creator = String(creatorId);
  // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน uniqueMembers
  const uniqueMembers = [...new Set([creator, ...participantIds.map(String)])];
  // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน conn
  const conn = await pool.getConnection();

  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
    await conn.beginTransaction();

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [insertRes]
    // CRUD: เพิ่มข้อมูลลงตาราง chat_rooms ในคอลัมน์ room_type, name, direct_key, created_by; ค่า name, creator
    const [insertRes] = await conn.query(
      `INSERT INTO chat_rooms (room_type, name, direct_key, created_by)
       VALUES ('group', ?, NULL, ?)`,
      [name, creator]
    );
    // เก็บ ค่า insertRes.insertId ไว้ใน roomId
    const roomId = insertRes.insertId;

    // อ่าน uniqueMembers ทีละรายการแล้วทำคำสั่งในลูป
    for (const memberId of uniqueMembers) {
      // เก็บ ค่าที่เลือกตามเงื่อนไข memberId เท่ากับ creator ไว้ใน role
      const role = memberId === creator ? 'admin' : 'member';
      // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
      // CRUD: เพิ่มข้อมูลลงตาราง chat_participants ในคอลัมน์ room_id, user_id, role; ค่า roomId, memberId, role
      await conn.query(
        'INSERT INTO chat_participants (room_id, user_id, role) VALUES (?, ?, ?)',
        [roomId, memberId, role]
      );
    }

    // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
    await conn.commit();

    // รอเรียก findRoomById() โดยส่ง roomId และรอให้เสร็จ แล้วเก็บผลไว้ใน room
    const room = await findRoomById(roomId);
    // รอเรียก findParticipantsByRoomIds() โดยส่ง [roomId] และรอให้เสร็จ แล้วเก็บผลไว้ใน participantsMap
    const participantsMap = await findParticipantsByRoomIds([roomId]);
    // ส่ง ออบเจ็กต์ที่รวม created, room กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
      created: true,
      room: { ...room, participants: participantsMap.get(roomId) || [] },
    };
  } catch (err) {
    // ย้อนการแก้ฐานข้อมูลของชุดนี้เมื่อทำไม่สำเร็จ ก่อนทำคำสั่งถัดไป
    await conn.rollback();
    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
    throw err;
  } finally {
    // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
    conn.release();
  }
}

/**
 * ดึงประวัติข้อความของห้องแชต (เรียงจากเก่าไปใหม่ในชุดที่ดึงมา)
 */
async function findMessagesByRoomId(roomId, { page = 1, limit = 30 }) {
  // ค่าที่รับมา: roomId / แยกค่าจากออบเจ็กต์ page, limit

  // เก็บ (page - 1) * limit ไว้ใน offset
  const offset = (page - 1) * limit;

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[countRow]]
  // CRUD: อ่านคอลัมน์ total จากตาราง chat_messages; เงื่อนไข room_id = ?; ค่า String(roomId)
  const [[countRow]] = await pool.query(
    'SELECT COUNT(*) AS total FROM chat_messages WHERE room_id = ?',
    [String(roomId)]
  );

  // ดึงข้อความล่าสุดก่อนตามหน้า แล้วค่อยกลับลำดับเป็นเก่า -> ใหม่ สำหรับแสดงผลในแชต
  // CRUD: อ่านคอลัมน์ id, room_id, sender_id, sender_username, sender_name, c... จากตาราง chat_messages, users, profiles; เงื่อนไข m.room_id = ?; ค่า String(roomId), Number(limit), Number(offset)
  const [rows] = await pool.query(
    `SELECT
       CAST(m.id AS CHAR) AS id,
       m.room_id,
       CAST(m.sender_id AS CHAR) AS sender_id,
       u.username AS sender_username,
       COALESCE(NULLIF(p.display_name, ''), NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''), u.username) AS sender_name,
       m.content,
       m.created_at
     FROM chat_messages m
     INNER JOIN users u ON u.id = m.sender_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE m.room_id = ?
     ORDER BY m.id DESC
     LIMIT ? OFFSET ?`,
    [String(roomId), Number(limit), Number(offset)]
  );

  // ส่ง ออบเจ็กต์ที่รวม messages, total กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return {
    messages: rows.reverse(),
    total: Number(countRow.total),
  };
}

/**
 * บันทึกข้อความใหม่ลงฐานข้อมูล และอัปเดตเวลา updated_at ของห้องแชต
 */
async function createMessage(roomId, senderId, content) {
  // ค่าที่รับมา: roomId / senderId / content

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [insertRes]
  // CRUD: เพิ่มข้อมูลลงตาราง chat_messages ในคอลัมน์ room_id, sender_id, content; ค่า String(roomId), String(senderId), content
  const [insertRes] = await pool.query(
    'INSERT INTO chat_messages (room_id, sender_id, content) VALUES (?, ?, ?)',
    [String(roomId), String(senderId), content]
  );

  // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
  // CRUD: แก้ไขตาราง chat_rooms; กำหนด updated_at = CURRENT_TIMESTAMP; กรอง id = ?; ค่า String(roomId)
  await pool.query(
    'UPDATE chat_rooms SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [String(roomId)]
  );

  // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
  // CRUD: อ่านคอลัมน์ id, room_id, sender_id, sender_username, sender_name, c... จากตาราง chat_messages, users, profiles; เงื่อนไข m.id = ?; ค่า insertRes.insertId
  const [rows] = await pool.query(
    `SELECT
       CAST(m.id AS CHAR) AS id,
       m.room_id,
       CAST(m.sender_id AS CHAR) AS sender_id,
       u.username AS sender_username,
       COALESCE(NULLIF(p.display_name, ''), NULLIF(CONCAT_WS(' ', p.first_name, p.last_name), ''), u.username) AS sender_name,
       m.content,
       m.created_at
     FROM chat_messages m
     INNER JOIN users u ON u.id = m.sender_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE m.id = ?`,
    [insertRes.insertId]
  );

  // ส่ง ค่า rows[0] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return rows[0];
}

module.exports = {
  findRoomById,
  isRoomParticipant,
  isActiveUser,
  findUsersByIds,
  findRoomsByUserId,
  findOrCreateDirectRoom,
  createGroupRoom,
  findMessagesByRoomId,
  createMessage,
};
