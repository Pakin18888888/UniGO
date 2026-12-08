// เตรียมการเชื่อมต่อฐานข้อมูลจากค่าที่ตั้งไว้

'use strict';

const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const isolatedTestMode = process.env.UNIGO_ISOLATED_TEST === '1';

// In isolated test mode, never load .env.app; the runner must provide all values.
if (!isolatedTestMode) {
  dotenv.config({
    path: path.resolve(__dirname, '../../.env.app')
  });
}

const required = [
  'APP_DB_HOST',
  'APP_DB_PORT',
  'APP_DB_USER',
  'APP_DB_PASSWORD',
  'APP_DB_NAME'
];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing environment variable: ${key}`);
  }
}

// ป้องกันไม่ให้ Backend ใช้บัญชี Migration หรือ root
if (isolatedTestMode) {
  if (!['unigo_integration_test', 'unigo_account_test'].includes(process.env.APP_DB_NAME)) {
    throw new Error('Isolated test mode only permits an allowlisted test database.');
  }
  if (/^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$/i.test(process.env.APP_DB_USER) ||
      (process.env.APP_DB_NAME === 'unigo_account_test' && process.env.APP_DB_USER !== 'unigo_media_test')) {
    throw new Error('Use the dedicated isolated runtime account (unigo_media_test for account tests).');
  }
} else if (
  process.env.APP_DB_USER !== 'unigo_app' ||
  process.env.APP_DB_NAME !== 'unigo_db'
) {
  throw new Error('Invalid application database configuration.');
}

const port = Number(process.env.APP_DB_PORT);
const limit = Number(
  process.env.APP_DB_CONNECTION_LIMIT || 10
);

if (
  !Number.isInteger(port) || port < 1 || port > 65535 ||
  !Number.isInteger(limit) || limit < 1 || limit > 50
) {
  throw new Error('Invalid database pool settings.');
}

// สร้าง Connection Pool สำหรับ Backend
const pool = mysql.createPool({
  host: process.env.APP_DB_HOST,
  port,
  user: process.env.APP_DB_USER,
  password: process.env.APP_DB_PASSWORD,
  database: process.env.APP_DB_NAME,

  waitForConnections: true,
  connectionLimit: limit,
  queueLimit: 0,
  timezone: 'Z',
  charset: 'utf8mb4'
});

// mysql2's timezone controls JavaScript Date serialization/parsing. MariaDB's
// session timezone is set separately on every newly created pooled connection
// so TIMESTAMP values and UTC-labelled API timestamps share the same basis.
pool.on('connection', connection => {
  // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล
  connection.query("SET SESSION time_zone = '+00:00'", error => {
    // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error) {
      // เรียก console.error() โดยส่ง “Database UTC session initialization failed:”, error.code || 'DB_ERROR'
      console.error('Database UTC session initialization failed:', error.code || 'DB_ERROR');
      // เรียก connection.destroy()
      connection.destroy();
    }
  });
});

module.exports = { pool };
