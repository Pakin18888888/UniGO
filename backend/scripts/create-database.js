// เตรียมและตรวจฐานข้อมูลสำหรับ create-database

'use strict';

const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config({
    path: path.resolve(__dirname, '../.env'),
    quiet: true
});

// สร้างฐานข้อมูลตามชื่อและค่าที่ตั้งไว้
async function createDatabase() {
    // เก็บ ค่า process.env.DB_NAME ไว้ใน name
    const name = process.env.DB_NAME;
    // เก็บ ค่า process.env.DB_MIGRATION_TARGET ไว้ใน target
    const target = process.env.DB_MIGRATION_TARGET;

    // Allow only the UniGO development and test databases.
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน allowed
    const allowed = [
        'unigo_mariadb_test',
        'unigo_db'
    ];

    // ถ้า allowed.includes(name) เป็นค่าว่างหรือ false หรือ target ไม่เท่ากับ name ให้ทำคำสั่งในเงื่อนไขนี้
    if (!allowed.includes(name) || target !== name) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Unsafe database target.');
    }

    // ถ้า process.env.DB_DIALECT ไม่เท่ากับ “mariadb” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.DB_DIALECT !== 'mariadb') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('DB_DIALECT must be mariadb.');
    }

    // ถ้า process.env.NODE_ENV เท่ากับ “production” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.NODE_ENV === 'production') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Automatic setup is disabled in production.');
    }

    // ถ้า process.env.DB_USER เป็นค่าว่างหรือ false หรือ process.env.DB_USER เท่ากับ “root” หรือ process.env.DB_PASSWORD เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !process.env.DB_USER ||
        process.env.DB_USER === 'root' ||
        !process.env.DB_PASSWORD
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Use a dedicated migration account.');
    }

    // เตรียมตัวแปร connection ไว้รับค่าภายหลัง
    let connection;

    // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // Connect to MariaDB without selecting a database.
        // เก็บ ผลจาก เรียก mysql.createConnection() โดยส่ง { host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306), user: pr และรอให้เสร็จ ไว้ใน connection
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            connectTimeout: 10000
        });

        // Verify that this is really MariaDB.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [serverRows]
        const [serverRows] = await connection.query(
            'SELECT VERSION() AS version'
        );

        // เก็บ ค่า serverRows[0].version ไว้ใน version
        const version = serverRows[0].version;

        // ถ้า /mariadb/i.test(version) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!/mariadb/i.test(version)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(
                `Expected MariaDB, connected to: ${version}`
            );
        }

        // เรียก console.log() โดยส่ง “Connected to MariaDB:”, version
        console.log('Connected to MariaDB:', version);

        // Check whether the database already exists.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [databases]
        const [databases] = await connection.execute(
            `SELECT
         DEFAULT_CHARACTER_SET_NAME AS charset_name,
         DEFAULT_COLLATION_NAME AS collation_name
       FROM information_schema.SCHEMATA
       WHERE SCHEMA_NAME = ?`,
            [name]
        );

        // ถ้า databases.length เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (databases.length === 0) {
            // The database name is safe because of the allowlist.
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            await connection.query(
                `CREATE DATABASE \`${name}\`
         CHARACTER SET utf8mb4
         COLLATE utf8mb4_unicode_ci`
            );

            // เรียก console.log() โดยส่ง `Database created: ${name}`
            console.log(`Database created: ${name}`);
        } else {
            // เก็บ ค่า databases[0] ไว้ใน current
            const current = databases[0];

            // ถ้า current.charset_name ไม่เท่ากับ “utf8mb4” หรือ current.collation_name ไม่เท่ากับ “utf8mb4_unicode_ci” ให้ทำคำสั่งในเงื่อนไขนี้
            if (
                current.charset_name !== 'utf8mb4' ||
                current.collation_name !== 'utf8mb4_unicode_ci'
            ) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error(
                    'Database exists with an unexpected charset or collation.'
                );
            }

            // เรียก console.log() โดยส่ง `Database already exists: ${name}`
            console.log(`Database already exists: ${name}`);
        }

        // เรียก console.log() โดยส่ง “Database setup check passed.”
        console.log('Database setup check passed.');
    } finally {
        // ถ้า connection เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (connection) {
            // เรียก connection.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await connection.end();
        }
    }
}

createDatabase().catch(error => {
    // เรียก console.error() โดยส่ง “Database setup failed:”, error.message
    console.error('Database setup failed:', error.message);
    // เก็บ 1 ไว้ใน process.exitCode
    process.exitCode = 1;
});
