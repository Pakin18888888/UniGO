// ตั้งค่าการเก็บ session และคุกกี้ของบัญชี

'use strict';

require('./database');

const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

const secret = process.env.SESSION_SECRET;

if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
  throw new Error('SESSION_SECRET must be at least 32 bytes');
}

const { DAY, withAbsoluteExpiry, fixCookie } = require('./session-lifetime');
const SessionStore = withAbsoluteExpiry(MySQLStore);

const sessionStore = new SessionStore({
  host: process.env.APP_DB_HOST,
  port: Number(process.env.APP_DB_PORT || 3306),
  user: process.env.APP_DB_USER,
  password: process.env.APP_DB_PASSWORD,
  database: process.env.APP_DB_NAME,

  createDatabaseTable: false,
  clearExpired: true,
  disableTouch: true,
  expiration: DAY,
  connectionLimit: 5,

  schema: {
    tableName: 'sessions',
    columnNames: {
      session_id: 'session_id',
      expires: 'expires',
      data: 'data'
    }
  }
});

const loadSession = session({
  name: 'unigo.sid',
  secret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  }
});

// อ่านและตรวจ session ก่อนส่งต่อคำขอ
function sessionMiddleware(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

  // เรียก loadSession() โดยส่ง req, res, error => { if (!error) fixCookie(req.session); next(error); }
  loadSession(req, res, error => {
    // ถ้า error เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!error) fixCookie(req.session);
    // เรียก next() โดยส่ง error
    next(error);
  });
}

module.exports = {
  sessionMiddleware,
  sessionStore
};
