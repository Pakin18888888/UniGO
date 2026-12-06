'use strict';

const chatModel = require('../models/chat.model');
const { sessionStore } = require('../config/session');
const MAX_MESSAGE_LENGTH = 2000;
const UINT32_MAX = 4294967295n;
const ISOLATED_CHAT_TRACE = process.env.UNIGO_ISOLATED_TEST === '1';
let nextTraceSocket = 0;

function trace(socket, event, stage, startedAt = Date.now(), detail = '') {
  if (!ISOLATED_CHAT_TRACE) return;
  const socketTag = socket?.data?.chatTraceTag || 'server';
  const safeDetail = String(detail).replace(/[|\r\n]/g, ' ').slice(0, 160);
  console.log('CHAT_SERVER_TRACE|time=' + new Date().toISOString() +
    '|elapsedMs=' + Math.max(0, Date.now() - startedAt) +
    '|socket=' + socketTag + '|event=' + event + '|stage=' + stage +
    (safeDetail ? '|detail=' + safeDetail : ''));
}

function roomId(value) {
  if (!/^[1-9]\d{0,9}$/.test(String(value ?? ''))) return null;
  try { return BigInt(value) <= UINT32_MAX ? String(value) : null; } catch { return null; }
}

function sessionGet(id) {
  return new Promise(resolve => sessionStore.get(id, (error, value) => resolve(error ? null : value)));
}

async function validSession(socket, userId, version, context = {}) {
  const startedAt = context.startedAt || Date.now();
  const event = context.event || 'session-validation';
  trace(socket, event, 'session-lookup-started', startedAt);
  const session = await sessionGet(socket.request.sessionID);
  trace(socket, event, 'session-lookup-completed', startedAt, 'found=' + Boolean(session));
  const claimsMatch = Boolean(session && String(session.userId) === userId &&
    String(session.sessionVersion) === version);
  let accountAndVersionValid = false;
  if (claimsMatch) {
    trace(socket, event, 'account-version-validation-started', startedAt);
    accountAndVersionValid = await chatModel.isActiveUser(userId, version);
  }
  trace(socket, event, 'account-version-validation-completed', startedAt,
    'claimsMatch=' + claimsMatch + '|valid=' + accountAndVersionValid);
  return claimsMatch && accountAndVersionValid;
}

async function broadcastToAuthorizedMembers(io, id, message) {
  const startedAt = Date.now();
  const channel = 'room:' + id;
  for (const recipient of io.sockets.sockets.values()) {
    if (!recipient.rooms.has(channel)) continue;

    trace(recipient, 'chat:send', 'broadcast-recipient-authorization-started', startedAt);
    const session = recipient.request.session;
    const recipientId = String(session?.userId ?? '');
    const version = String(session?.sessionVersion ?? '');
    if (!/^[1-9]\d{0,19}$/.test(recipientId) ||
        !/^\d+$/.test(version) ||
        !(await validSession(recipient, recipientId, version, { event: 'chat:send-recipient', startedAt }))) {
      trace(recipient, 'chat:send', 'broadcast-recipient-rejected-and-disconnected', startedAt);
      recipient.disconnect(true);
      continue;
    }

    trace(recipient, 'chat:send', 'broadcast-membership-validation-started', startedAt);
    if (!(await chatModel.isRoomParticipant(id, recipientId))) {
      trace(recipient, 'chat:send', 'broadcast-nonmember-removed-from-room', startedAt);
      await recipient.leave(channel);
      continue;
    }

    trace(recipient, 'chat:send', 'broadcast-recipient-authorized', startedAt);
    recipient.emit('chat:message', message);
  }
  trace(null, 'chat:send', 'broadcast-loop-completed', startedAt);
}

function sendSocketError(socket, acknowledge, code, message) {
  const error = { code, message };
  acknowledge({ success: false, error });
  socket.emit('chat:error', error);
}

function safeErrorCode(error) {
  const code = String(error?.code || error?.name || 'ERROR');
  return /^[A-Z0-9_]+$/i.test(code) ? code : 'ERROR';
}

function registerChatSocket(io) {
  io.on('connection', socket => {
    const connectionStartedAt = Date.now();
    socket.data.chatTraceTag = 's' + (++nextTraceSocket);
    let revalidateTimer = null;
    trace(socket, 'connection', 'received', connectionStartedAt, 'source=' + __filename);
    socket.on('disconnect', reason => {
      if (revalidateTimer) clearInterval(revalidateTimer);
      trace(socket, 'connection', 'disconnected', Date.now(), 'reason=' + String(reason || 'unknown'));
    });

    const session = socket.request.session;
    const userId = typeof session?.userId === 'string' ? session.userId : String(session?.userId ?? '');
    const sessionVersion = String(session?.sessionVersion ?? '');
    const identityValid = /^[1-9]\d{0,19}$/.test(userId) && /^\d+$/.test(sessionVersion);

    const initialAuthorization = (identityValid
      ? validSession(socket, userId, sessionVersion, { event: 'connection', startedAt: connectionStartedAt })
      : Promise.resolve(false)
    ).then(valid => {
      if (!valid) {
        trace(socket, 'connection', 'authorization-rejected', connectionStartedAt);
        socket.emit('chat:error', { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat' });
        socket.disconnect(true);
        return false;
      }

      trace(socket, 'connection', 'authenticated-connection-accepted', connectionStartedAt);
      revalidateTimer = setInterval(() => {
        const startedAt = Date.now();
        validSession(socket, userId, sessionVersion, { event: 'session-recheck', startedAt })
          .then(active => { if (!active) socket.disconnect(true); })
          .catch(() => socket.disconnect(true));
      }, 15000);
      revalidateTimer.unref?.();
      return true;
    }).catch(() => {
      trace(socket, 'connection', 'authorization-error-disconnect', connectionStartedAt);
      socket.emit('chat:error', { code: 'UNAUTHORIZED', message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat' });
      socket.disconnect(true);
      return false;
    });

    const ensureAuthorized = async (event, startedAt) => {
      if (!(await initialAuthorization)) {
        trace(socket, event, 'initial-authorization-failed', startedAt);
        return false;
      }
      if (!(await validSession(socket, userId, sessionVersion, { event, startedAt }))) {
        trace(socket, event, 'session-authorization-rejected', startedAt);
        socket.disconnect(true);
        return false;
      }
      return true;
    };

    socket.on('chat:join', async (payload = {}, ack) => {
      const startedAt = Date.now();
      trace(socket, 'chat:join', 'received', startedAt, 'ackCallback=' + (typeof ack === 'function'));
      let acknowledgementSent = false;
      const acknowledge = result => {
        if (acknowledgementSent) return;
        acknowledgementSent = true;
        trace(socket, 'chat:join', 'acknowledgement-invoked', startedAt,
          'success=' + Boolean(result.success) + '|errorCode=' + String(result.error?.code || 'none'));
        if (typeof ack === 'function') ack(result);
      };
      let stage = 'authorization';
      try {
        if (!(await ensureAuthorized('chat:join', startedAt))) {
          return sendSocketError(socket, acknowledge, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat');
        }
        stage = 'validation';
        const id = roomId(payload.roomId);
        if (!id) return sendSocketError(socket, acknowledge, 'INVALID_INPUT', 'roomId ไม่ถูกต้อง');
        stage = 'membership authorization';
        trace(socket, 'chat:join', 'membership-validation-started', startedAt);
        if (!(await chatModel.isRoomParticipant(id, userId))) {
          trace(socket, 'chat:join', 'membership-rejected', startedAt);
          return sendSocketError(socket, acknowledge, 'FORBIDDEN', 'คุณไม่ได้เป็นสมาชิกของห้องแชตนี้');
        }
        trace(socket, 'chat:join', 'membership-validated', startedAt);
        const channel = 'room:' + id;
        stage = 'room join';
        trace(socket, 'chat:join', 'room-join-started', startedAt);
        await socket.join(channel);
        trace(socket, 'chat:join', 'room-join-completed', startedAt);
        acknowledge({ success: true, data: { roomId: id, channel } });
      } catch (error) {
        trace(socket, 'chat:join', 'failed', startedAt, 'stage=' + stage + '|code=' + safeErrorCode(error));
        console.error('[chat:join] ' + stage + ' failed (' + safeErrorCode(error) + ')');
        sendSocketError(socket, acknowledge, 'INTERNAL_ERROR', 'ไม่สามารถเข้าห้องแชตได้');
      }
    });
    trace(socket, 'chat:join', 'handler-registered', connectionStartedAt,
      'source=' + __filename + '|ackHandlerSignature=payload,ack');

    socket.on('chat:send', async (payload = {}, ack) => {
      const startedAt = Date.now();
      trace(socket, 'chat:send', 'received', startedAt, 'ackCallback=' + (typeof ack === 'function'));
      let acknowledgementSent = false;
      const acknowledge = result => {
        if (acknowledgementSent) return;
        acknowledgementSent = true;
        trace(socket, 'chat:send', 'acknowledgement-invoked', startedAt,
          'success=' + Boolean(result.success) + '|errorCode=' + String(result.error?.code || 'none'));
        if (typeof ack === 'function') ack(result);
      };
      let stage = 'authorization';
      try {
        if (!(await ensureAuthorized('chat:send', startedAt))) {
          trace(socket, 'chat:send', 'authorization-rejected', startedAt);
          return sendSocketError(socket, acknowledge, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน Live Chat');
        }
        stage = 'validation';
        const id = roomId(payload.roomId);
        const content = typeof payload.content === 'string' ? payload.content.trim() : '';
        if (!id || !content || content.length > MAX_MESSAGE_LENGTH) {
          return sendSocketError(socket, acknowledge, 'INVALID_INPUT', 'roomId หรือข้อความไม่ถูกต้อง (สูงสุด ' + MAX_MESSAGE_LENGTH + ' ตัวอักษร)');
        }
        stage = 'membership authorization';
        trace(socket, 'chat:send', 'membership-validation-started', startedAt);
        if (!(await chatModel.isRoomParticipant(id, userId))) {
          trace(socket, 'chat:send', 'membership-rejected', startedAt);
          return sendSocketError(socket, acknowledge, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ส่งข้อความในห้องนี้');
        }
        trace(socket, 'chat:send', 'membership-validated', startedAt);
        stage = 'database persistence';
        trace(socket, 'chat:send', 'database-insertion-started', startedAt);
        const message = await chatModel.createMessage(id, userId, content);
        trace(socket, 'chat:send', 'database-insertion-completed', startedAt);
        // A successful acknowledgement means the message is persisted. Do not
        // wait for per-recipient session and membership checks before replying.
        acknowledge({ success: true, data: message });
        stage = 'authorized broadcast';
        trace(socket, 'chat:send', 'broadcast-started', startedAt);
        await broadcastToAuthorizedMembers(io, id, message);
        trace(socket, 'chat:send', 'broadcast-completed', startedAt);
      } catch (error) {
        trace(socket, 'chat:send', 'failed', startedAt, 'stage=' + stage + '|code=' + safeErrorCode(error));
        console.error('[chat:send] ' + stage + ' failed (' + safeErrorCode(error) + ')');
        sendSocketError(socket, acknowledge, 'INTERNAL_ERROR', 'ไม่สามารถส่งข้อความได้');
      }
    });
    trace(socket, 'chat:send', 'handler-registered', connectionStartedAt,
      'source=' + __filename + '|ackHandlerSignature=payload,ack');
  });
}
module.exports = registerChatSocket;
