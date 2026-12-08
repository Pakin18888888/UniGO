// เตรียมและตรวจฐานข้อมูลสำหรับ check-db

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../src/config/database');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../database/migrations-mariadb');

// ตรวจการเชื่อมต่อและโครงสร้างฐานข้อมูลที่แอปต้องใช้
async function checkDatabase() {
  // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
  try {
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [serverRows]
    const [serverRows] = await pool.query(`
      SELECT
        CURRENT_USER() AS account,
        DATABASE() AS database_name,
        VERSION() AS version
    `);

    // เก็บ ค่า serverRows[0] ไว้ใน server
    const server = serverRows[0];

    // ถ้า server.account ไม่เท่ากับ “unigo_app@127.0.0.1” หรือ server.database_name ไม่เท่ากับ “unigo_db” หรือ /^10\.11\.16(?:[-.]|$).*mariadb/i.test(server.version) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
      server.account !== 'unigo_app@127.0.0.1' ||
      server.database_name !== 'unigo_db' ||
      !/^10\.11\.16(?:[-.]|$).*mariadb/i.test(server.version)
    ) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('Connected to an unexpected database.');
    }

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [tableRows]
    const [tableRows] = await pool.execute(`
      SELECT COUNT(*) AS total_tables
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = ?
        AND TABLE_TYPE = 'BASE TABLE'
    `, ['unigo_db']);

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [userRows]
    const [userRows] = await pool.query(`
      SELECT COUNT(*) AS total_users
      FROM users
    `);

    // เรียก console.log() โดยส่ง “Database connection: SUCCESS”
    console.log('Database connection: SUCCESS');
    // เรียก console.log() โดยส่ง “Account:”, server.account
    console.log('Account:', server.account);
    // เรียก console.log() โดยส่ง “Database:”, server.database_name
    console.log('Database:', server.database_name);
    // เรียก console.log() โดยส่ง “Server:”, server.version
    console.log('Server:', server.version);
    // เก็บ เรียงลำดับ fs.readdirSync(MIGRATIONS_DIR).filter(file => file.endsWith('.sql')) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน migrationFiles
    const migrationFiles = fs.readdirSync(MIGRATIONS_DIR).filter(file => file.endsWith('.sql')).sort();
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน expectedHistory
    const expectedHistory = new Map(migrationFiles.map(file => [
      file, crypto.createHash('sha256').update(fs.readFileSync(path.join(MIGRATIONS_DIR, file))).digest('hex')
    ]));
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await pool.query('SELECT file_name, checksum FROM schema_migrations ORDER BY file_name');
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[keys]]
    const [[keys]] = await pool.execute(`
      SELECT SUM(CONSTRAINT_TYPE='PRIMARY KEY') AS primary_keys,
             SUM(CONSTRAINT_TYPE='FOREIGN KEY') AS foreign_keys
      FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=?
    `, ['unigo_db']);
    // เก็บ ผลตรวจเงื่อนไข history.length เท่ากับ 26 และ history.every(row => expectedHistory.get(row.file_name) === row.checksum) เป็นจริงหรือมีค่า ไว้ใน validHistory
    const validHistory = history.length === 26 && history.every(row => expectedHistory.get(row.file_name) === row.checksum);
    // เรียก console.log() โดยส่ง “Tables:”, tableRows[0].total_tables
    console.log('Tables:', tableRows[0].total_tables);
    // เรียก console.log() โดยส่ง “Migrations:”, history.length
    console.log('Migrations:', history.length);
    // เรียก console.log() โดยส่ง “Primary keys:”, keys.primary_keys
    console.log('Primary keys:', keys.primary_keys);
    // เรียก console.log() โดยส่ง “Foreign keys:”, keys.foreign_keys
    console.log('Foreign keys:', keys.foreign_keys);
    // เรียก console.log() โดยส่ง “Users:”, userRows[0].total_users
    console.log('Users:', userRows[0].total_users);

    // ถ้า Number(tableRows[0].total_tables) !== 26 หรือ Number(keys.primary_keys) !== 26 หรือ Number(keys.foreign_keys) ไม่เท่ากับ 30 หรือ validHistory เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(tableRows[0].total_tables) !== 26 || Number(keys.primary_keys) !== 26 ||
        Number(keys.foreign_keys) !== 30 || !validHistory) {
      // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
      throw new Error('Schema verification failed: expected 26 tables, 26 PK, 30 FK and matching migrations 001–026.');
    }

    // เรียก console.log() โดยส่ง “Database check passed.”
    console.log('Database check passed.');
  } catch (error) {
    // เรียก console.error() โดยส่ง “Database check failed:”, error.message
    console.error('Database check failed:', error.message);
    // เก็บ 1 ไว้ใน process.exitCode
    process.exitCode = 1;
  } finally {
    // เรียก pool.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await pool.end();
  }
}

checkDatabase();
