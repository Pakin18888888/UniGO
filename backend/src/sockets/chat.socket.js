// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   trace, roomId, sessionGet, broadcastToAuthorizedMembers
// ตรวจข้อมูลและสิทธิ์
//   validSession, safeErrorCode
// บันทึกและเปลี่ยนข้อมูล
//   sendSocketError, registerChatSocket

// จัดการข้อมูลของแชท
'use strict';

const chatModel = require('../models/chat.model');
const { sessionStore } = require('../config/session');
const MAX_MESSAGE_LENGTH = 2000;
const UINT32_MAX = 4294967295n;
const ISOLATED_CHAT_TRACE = process.env.UNIGO_ISOLATED_TEST === '1';
let nextTraceSocket = 0;

// บันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
function trace(socket, event, stage, startedAt = Date.now(), detail = '') {
  // ค่าที่รับมา: socket = การเชื่อมต่อแชท / event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ / stage / startedAt / detail

  // ถ้า ISOLATED_CHAT_TRACE เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
  if (!ISOLATED_CHAT_TRACE) return;
  // เก็บ socket?.data?.chatTraceTag ถ้าเป็นค่าว่างหรือ false จึงใช้ “server” ไว้ใน socketTag
  const socketTag = socket?.data?.chatTraceTag || 'server';
  // เก็บ คัดลอกข้อมูลบางช่วงจาก String(detail).replace(/[|\r\n]/g, ' ') โดยไม่ลบต้นฉบับ ไว้ใน safeDetail
  const safeDetail = String(detail).replace(/[|\r\n]/g, ' ').slice(0, 160);
  // เรียก console.log() โดยส่ง 'CHAT_SERVER_TRACE|time=' + new Date().toISOString() + '|elapsedMs=' + Math.max(0, Date.now() -
  console.log('CHAT_SERVER_TRACE|time=' + new Date().toISOString() +
    '|elapsedMs=' + Math.max(0, Date.now() - startedAt) +
    '|socket=' + socketTag + '|event=' + event + '|stage=' + stage +
    (safeDetail ? '|detail=' + safeDetail : ''));
}

// สร้างชื่อห้องที่ใช้รับส่งเหตุการณ์แชท
function roomId(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ถ้า /^[1-9]\d{0,9}$/.test(String(value ?? '')) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
  if (!/^[1-9]\d{0,9}$/.test(String(value ?? ''))) return null;
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
  try { return BigInt(value) <= UINT32_MAX ? String(value) : null; } catch { return null; }
}

// อ่าน session ตามรหัสจากตัวเก็บข้อมูล
function sessionGet(id) {
  // ค่าที่รับมา: id = รหัสรายการ

  // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return new Promise(resolve => sessionStore.get(id, (error, value) => resolve(error ? null : value)));
}

// ตรวจว่า session ยังใช้กับบัญชีนี้ได้
async function validSession(socket, userId, version, context = {}) {
  // ค่าที่รับมา: socket = การเชื่อมต่อแชท / userId = รหัสผู้ใช้ / version / context

  // เก็บ ค่า context.startedAt ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Date.now() ไว้ใน startedAt
  const startedAt = context.startedAt || Date.now();
  // เก็บ ค่า context.event ถ้าเป็นค่าว่างหรือ false จึงใช้ “session-validation” ไว้ใน event
  const event = context.event || 'session-validation';
  // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
  trace(socket, event, 'session-lookup-started', startedAt);
  // รอเรียก sessionGet() เพื่ออ่าน session ตามรหัสจากตัวเก็บข้อมูล แล้วเก็บผลไว้ใน session
  const session = await sessionGet(socket.request.sessionID);
  // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
  trace(socket, event, 'session-lookup-completed', startedAt, 'found=' + Boolean(session));
  // เรียก Boolean() โดยส่ง session && String(session.userId) === userId && String(session.sessionVersion) === version แล้วเก็บผลไว้ใน claimsMatch
  const claimsMatch = Boolean(session && String(session.userId) === userId &&
    String(session.sessionVersion) === version);
  // เก็บ false ไว้ใน accountAndVersionValid
  let accountAndVersionValid = false;
  // ถ้า claimsMatch เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
  if (claimsMatch) {
    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(socket, event, 'account-version-validation-started', startedAt);
    // เก็บ ผลจาก เรียก chatModel.isActiveUser() โดยส่ง userId, version และรอให้เสร็จ ไว้ใน accountAndVersionValid
    accountAndVersionValid = await chatModel.isActiveUser(userId, version);
  }
  // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
  trace(socket, event, 'account-version-validation-completed', startedAt,
    'claimsMatch=' + claimsMatch + '|valid=' + accountAndVersionValid);
  // ส่ง ผลตรวจเงื่อนไข claimsMatch เป็นจริงหรือมีค่า และ accountAndVersionValid เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return claimsMatch && accountAndVersionValid;
}

// ส่งข้อความเฉพาะสมาชิกห้องที่ยังมีสิทธิ์
async function broadcastToAuthorizedMembers(io, id, message) {
  // ค่าที่รับมา: io / id = รหัสรายการ / message = ข้อความที่จะใช้แจ้งผล

  // เรียก Date.now() แล้วเก็บผลไว้ใน startedAt
  const startedAt = Date.now();
  // เก็บ 'room:' + id ไว้ใน channel
  const channel = 'room:' + id;
  // อ่าน io.sockets.sockets.values() ทีละรายการแล้วทำคำสั่งในลูป
  for (const recipient of io.sockets.sockets.values()) {
    // ถ้า recipient.rooms.has(channel) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!recipient.rooms.has(channel)) continue;

    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(recipient, 'chat:send', 'broadcast-recipient-authorization-started', startedAt);
    // เก็บ ค่า recipient.request.session ไว้ใน session
    const session = recipient.request.session;
    // เรียก String() โดยส่ง session?.userId ?? '' แล้วเก็บผลไว้ใน recipientId
    const recipientId = String(session?.userId ?? '');
    // เรียก String() โดยส่ง session?.sessionVersion ?? '' แล้วเก็บผลไว้ใน version
    const version = String(session?.sessionVersion ?? '');
    // ถ้า /^[1-9]\d{0,19}$/.test(recipientId) เป็นค่าว่างหรือ false หรือ /^\d+$/.test(version) เป็นค่าว่างหรือ false หรือ await validSession(recipient, recipientId, version, { event: 'chat:send-recipient', startedAt } เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!/^[1-9]\d{0,19}$/.test(recipientId) ||
        !/^\d+$/.test(version) ||
        !(await validSession(recipient, recipientId, version, { event: 'chat:send-recipient', startedAt }))) {
      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(recipient, 'chat:send', 'broadcast-recipient-rejected-and-disconnected', startedAt);
      // เรียก recipient.disconnect() โดยส่ง true
      recipient.disconnect(true);
      // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
      continue;
    }

    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(recipient, 'chat:send', 'broadcast-membership-validation-started', startedAt);
    // ถ้า await chatModel.isRoomParticipant(id, recipientId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!(await chatModel.isRoomParticipant(id, recipientId))) {
      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(recipient, 'chat:send', 'broadcast-nonmember-removed-from-room', startedAt);
      // เรียก recipient.leave() โดยส่ง channel และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
      await recipient.leave(channel);
      // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
      continue;
    }

    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(recipient, 'chat:send', 'broadcast-recipient-authorized', startedAt);
    // ส่งเหตุการณ์ “chat:message” พร้อมข้อมูลผ่าน recipient
    recipient.emit('chat:message', message);
  }
  // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
  trace(null, 'chat:send', 'broadcast-loop-completed', startedAt);
}

// ส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท
function sendSocketError(socket, acknowledge, code, message) {
  // ค่าที่รับมา: socket = การเชื่อมต่อแชท / acknowledge / code / message = ข้อความที่จะใช้แจ้งผล

  // เก็บ ออบเจ็กต์ที่รวม code, message ไว้ใน error
  const error = { code, message };
  // เรียก acknowledge() โดยส่ง { success: false, error }
  acknowledge({ success: false, error });
  // ส่งเหตุการณ์ “chat:error” พร้อมข้อมูลผ่าน socket
  socket.emit('chat:error', error);
}

// คัดรหัสข้อผิดพลาดที่อนุญาตให้ส่งกลับ
function safeErrorCode(error) {
  // ค่าที่รับมา: error = ข้อผิดพลาดที่เกิดขึ้น

  // เรียก String() โดยส่ง error?.code || error?.name || 'ERROR' แล้วเก็บผลไว้ใน code
  const code = String(error?.code || error?.name || 'ERROR');
  // ส่ง ค่าที่เลือกตามเงื่อนไข /^[A-Z0-9_]+$/i.test(code) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return /^[A-Z0-9_]+$/i.test(code) ? code : 'ERROR';
}

// ผูกเหตุการณ์เข้าห้องและส่งข้อความกับ Socket
function registerChatSocket(io) {
  // ค่าที่รับมา: io

  // ผูกฟังก์ชันไว้รับเหตุการณ์ “connection” จาก io
  io.on('connection', socket => {
    // เรียก Date.now() แล้วเก็บผลไว้ใน connectionStartedAt
    const connectionStartedAt = Date.now();
    // เก็บ 's' + (++nextTraceSocket) ไว้ใน socket.data.chatTraceTag
    socket.data.chatTraceTag = 's' + (++nextTraceSocket);
    // เก็บ null ไว้ใน revalidateTimer
    let revalidateTimer = null;
    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(socket, 'connection', 'received', connectionStartedAt, 'source=' + __filename);
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “disconnect” จาก socket
    socket.on('disconnect', reason => {
      // ถ้า revalidateTimer เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
      if (revalidateTimer) clearInterval(revalidateTimer);
      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(socket, 'connection', 'disconnected', Date.now(), 'reason=' + String(reason || 'unknown'));
    });

    // เก็บ ค่า socket.request.session ไว้ใน session
    const session = socket.request.session;
    // เก็บ ค่าที่เลือกตามเงื่อนไข typeof session?.userId เท่ากับ “string” ไว้ใน userId
    const userId = typeof session?.userId === 'string' ? session.userId : String(session?.userId ?? '');
    // เรียก String() โดยส่ง session?.sessionVersion ?? '' แล้วเก็บผลไว้ใน sessionVersion
    const sessionVersion = String(session?.sessionVersion ?? '');
    // เก็บ ผลตรวจเงื่อนไข /^[1-9]\d{0,19}$/.test(userId) เป็นจริงหรือมีค่า และ /^\d+$/.test(sessionVersion) เป็นจริงหรือมีค่า ไว้ใน identityValid
    const identityValid = /^[1-9]\d{0,19}$/.test(userId) && /^\d+$/.test(sessionVersion);

    // เรียก (identityValid ? validSession(socket, userId, sessionVersion, { event: 'connection', startedAt:.catch() โดยส่ง () => { trace(socket, 'connection', 'authorization-error-disconnect', connectionStartedAt); soc แล้วเก็บผลไว้ใน initialAuthorization
    const initialAuthorization = (identityValid
      ? validSession(socket, userId, sessionVersion, { event: 'connection', startedAt: connectionStartedAt })
      : Promise.resolve(false)
    ).then(valid => {
      // ถ้า valid เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!valid) {
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'connection', 'authorization-rejected', connectionStartedAt);
        // ส่งเหตุการณ์ “chat:error” พร้อมข้อมูลผ่าน socket
        socket.emit('chat:error', { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat' });
        // เรียก socket.disconnect() โดยส่ง true
        socket.disconnect(true);
        // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return false;
      }

      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(socket, 'connection', 'authenticated-connection-accepted', connectionStartedAt);
      // เรียก setInterval() โดยส่ง () => { const startedAt = Date.now(); validSession(socket, userId, sessionVersion, { event: 'se, 15000 แล้วเก็บผลไว้ใน revalidateTimer
      revalidateTimer = setInterval(() => {
        // เรียก Date.now() แล้วเก็บผลไว้ใน startedAt
        const startedAt = Date.now();
        // รับกรณีงานก่อนหน้าผิดพลาดแล้วจัดการตามคำสั่งด้านใน
        validSession(socket, userId, sessionVersion, { event: 'session-recheck', startedAt })
          .then(active => { if (!active) socket.disconnect(true); })
          .catch(() => socket.disconnect(true));
      }, 15000);
      revalidateTimer.unref?.();
      // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return true;
    }).catch(() => {
      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(socket, 'connection', 'authorization-error-disconnect', connectionStartedAt);
      // ส่งเหตุการณ์ “chat:error” พร้อมข้อมูลผ่าน socket
      socket.emit('chat:error', { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat' });
      // เรียก socket.disconnect() โดยส่ง true
      socket.disconnect(true);
      // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return false;
    });

    // ตรวจสิทธิ์ปัจจุบันก่อนทำงานกับห้องแชท
    const ensureAuthorized = async (event, startedAt) => {
      // ค่าที่รับมา: event = ข้อมูลเหตุการณ์ที่ผู้ใช้ทำ / startedAt

      // ถ้า await initialAuthorization เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!(await initialAuthorization)) {
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, event, 'initial-authorization-failed', startedAt);
        // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return false;
      }
      // ถ้า await validSession(socket, userId, sessionVersion, { event, startedAt }) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
      if (!(await validSession(socket, userId, sessionVersion, { event, startedAt }))) {
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, event, 'session-authorization-rejected', startedAt);
        // เรียก socket.disconnect() โดยส่ง true
        socket.disconnect(true);
        // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return false;
      }
      // ส่ง true กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
      return true;
    };

    // ผูกฟังก์ชันไว้รับเหตุการณ์ “chat:join” จาก socket
    socket.on('chat:join', async (payload = {}, ack) => {
      // เรียก Date.now() แล้วเก็บผลไว้ใน startedAt
      const startedAt = Date.now();
      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(socket, 'chat:join', 'received', startedAt, 'ackCallback=' + (typeof ack === 'function'));
      // เก็บ false ไว้ใน acknowledgementSent
      let acknowledgementSent = false;
      // ส่งผลยืนยันกลับไปยังผู้ที่ส่งเหตุการณ์
      const acknowledge = result => {
        // ค่าที่รับมา: result

        // ถ้า acknowledgementSent เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
        if (acknowledgementSent) return;
        // เก็บ true ไว้ใน acknowledgementSent
        acknowledgementSent = true;
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:join', 'acknowledgement-invoked', startedAt,
          'success=' + Boolean(result.success) + '|errorCode=' + String(result.error?.code || 'none'));
        // ถ้า typeof ack เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof ack === 'function') ack(result);
      };
      // เก็บ “authorization” ไว้ใน stage
      let stage = 'authorization';
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // ถ้า await ensureAuthorized('chat:join', startedAt) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!(await ensureAuthorized('chat:join', startedAt))) {
          // ส่ง เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return sendSocketError(socket, acknowledge, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat');
        }
        // เก็บ “validation” ไว้ใน stage
        stage = 'validation';
        // เรียก roomId() เพื่อสร้างชื่อห้องที่ใช้รับส่งเหตุการณ์แชท แล้วเก็บผลไว้ใน id
        const id = roomId(payload.roomId);
        // ถ้า id เป็นค่าว่างหรือ false ให้ส่ง sendSocketError(socket, acknowledge, 'INVALID_INPUT', 'roomId ไม่ถูกต้อง') กลับไปทันที
        if (!id) return sendSocketError(socket, acknowledge, 'INVALID_INPUT', 'roomId ไม่ถูกต้อง');
        // เก็บ “membership authorization” ไว้ใน stage
        stage = 'membership authorization';
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:join', 'membership-validation-started', startedAt);
        // ถ้า await chatModel.isRoomParticipant(id, userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!(await chatModel.isRoomParticipant(id, userId))) {
          // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
          trace(socket, 'chat:join', 'membership-rejected', startedAt);
          // ส่ง เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return sendSocketError(socket, acknowledge, 'FORBIDDEN', 'คุณไม่ได้เป็นสมาชิกของห้องแชตนี้');
        }
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:join', 'membership-validated', startedAt);
        // เก็บ 'room:' + id ไว้ใน channel
        const channel = 'room:' + id;
        // เก็บ “room join” ไว้ใน stage
        stage = 'room join';
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:join', 'room-join-started', startedAt);
        // รวมข้อความใน socket โดยคั่นด้วย channel ก่อนทำคำสั่งถัดไป
        await socket.join(channel);
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:join', 'room-join-completed', startedAt);
        // เรียก acknowledge() โดยส่ง { success: true, data: { roomId: id, channel } }
        acknowledge({ success: true, data: { roomId: id, channel } });
      } catch (error) {
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:join', 'failed', startedAt, 'stage=' + stage + '|code=' + safeErrorCode(error));
        // เรียก console.error() โดยส่ง '[chat:join] ' + stage + ' failed (' + safeErrorCode(error) + ')'
        console.error('[chat:join] ' + stage + ' failed (' + safeErrorCode(error) + ')');
        // เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท
        sendSocketError(socket, acknowledge, 'INTERNAL_ERROR', 'ไม่สามารถเข้าห้องแชตได้');
      }
    });
    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(socket, 'chat:join', 'handler-registered', connectionStartedAt,
      'source=' + __filename + '|ackHandlerSignature=payload,ack');

    // ผูกฟังก์ชันไว้รับเหตุการณ์ “chat:send” จาก socket
    socket.on('chat:send', async (payload = {}, ack) => {
      // เรียก Date.now() แล้วเก็บผลไว้ใน startedAt
      const startedAt = Date.now();
      // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
      trace(socket, 'chat:send', 'received', startedAt, 'ackCallback=' + (typeof ack === 'function'));
      // เก็บ false ไว้ใน acknowledgementSent
      let acknowledgementSent = false;
      // ส่งผลยืนยันกลับไปยังผู้ที่ส่งเหตุการณ์
      const acknowledge = result => {
        // ค่าที่รับมา: result

        // ถ้า acknowledgementSent เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
        if (acknowledgementSent) return;
        // เก็บ true ไว้ใน acknowledgementSent
        acknowledgementSent = true;
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'acknowledgement-invoked', startedAt,
          'success=' + Boolean(result.success) + '|errorCode=' + String(result.error?.code || 'none'));
        // ถ้า typeof ack เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
        if (typeof ack === 'function') ack(result);
      };
      // เก็บ “authorization” ไว้ใน stage
      let stage = 'authorization';
      // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
      try {
        // ถ้า await ensureAuthorized('chat:send', startedAt) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!(await ensureAuthorized('chat:send', startedAt))) {
          // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
          trace(socket, 'chat:send', 'authorization-rejected', startedAt);
          // ส่ง เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return sendSocketError(socket, acknowledge, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat');
        }
        // เก็บ “validation” ไว้ใน stage
        stage = 'validation';
        // เรียก roomId() เพื่อสร้างชื่อห้องที่ใช้รับส่งเหตุการณ์แชท แล้วเก็บผลไว้ใน id
        const id = roomId(payload.roomId);
        // เก็บ ค่าที่เลือกตามเงื่อนไข typeof payload.content เท่ากับ “string” ไว้ใน content
        const content = typeof payload.content === 'string' ? payload.content.trim() : '';
        // ถ้า id เป็นค่าว่างหรือ false หรือ content เป็นค่าว่างหรือ false หรือ content.length มากกว่า MAX_MESSAGE_LENGTH ให้ทำคำสั่งในเงื่อนไขนี้
        if (!id || !content || content.length > MAX_MESSAGE_LENGTH) {
          // ส่ง เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return sendSocketError(socket, acknowledge, 'INVALID_INPUT', 'roomId หรือข้อความไม่ถูกต้อง (สูงสุด ' + MAX_MESSAGE_LENGTH + ' ตัวอักษร)');
        }
        // เก็บ “membership authorization” ไว้ใน stage
        stage = 'membership authorization';
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'membership-validation-started', startedAt);
        // ถ้า await chatModel.isRoomParticipant(id, userId) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!(await chatModel.isRoomParticipant(id, userId))) {
          // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
          trace(socket, 'chat:send', 'membership-rejected', startedAt);
          // ส่ง เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
          return sendSocketError(socket, acknowledge, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ส่งข้อความในห้องนี้');
        }
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'membership-validated', startedAt);
        // เก็บ “database persistence” ไว้ใน stage
        stage = 'database persistence';
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'database-insertion-started', startedAt);
        // รอเรียก chatModel.createMessage() โดยส่ง id, userId, content และรอให้เสร็จ แล้วเก็บผลไว้ใน message
        const message = await chatModel.createMessage(id, userId, content);
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'database-insertion-completed', startedAt);
        // A successful acknowledgement means the message is persisted. Do not
        // wait for per-recipient session and membership checks before replying.
        // เรียก acknowledge() โดยส่ง { success: true, data: message }
        acknowledge({ success: true, data: message });
        // เก็บ “authorized broadcast” ไว้ใน stage
        stage = 'authorized broadcast';
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'broadcast-started', startedAt);
        // เรียก broadcastToAuthorizedMembers() เพื่อส่งข้อความเฉพาะสมาชิกห้องที่ยังมีสิทธิ์ ก่อนทำคำสั่งถัดไป
        await broadcastToAuthorizedMembers(io, id, message);
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'broadcast-completed', startedAt);
      } catch (error) {
        // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
        trace(socket, 'chat:send', 'failed', startedAt, 'stage=' + stage + '|code=' + safeErrorCode(error));
        // เรียก console.error() โดยส่ง '[chat:send] ' + stage + ' failed (' + safeErrorCode(error) + ')'
        console.error('[chat:send] ' + stage + ' failed (' + safeErrorCode(error) + ')');
        // เรียก sendSocketError() เพื่อส่งข้อผิดพลาดกลับไปยังการเชื่อมต่อแชท
        sendSocketError(socket, acknowledge, 'INTERNAL_ERROR', 'ไม่สามารถส่งข้อความได้');
      }
    });
    // เรียก trace() เพื่อบันทึกข้อมูลสำหรับไล่ตรวจการทำงาน
    trace(socket, 'chat:send', 'handler-registered', connectionStartedAt,
      'source=' + __filename + '|ackHandlerSignature=payload,ack');
  });
}
module.exports = registerChatSocket;
