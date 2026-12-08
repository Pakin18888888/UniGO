// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   resolveMigrationDirectory, applyMigration026, snapshotOriginalCounts, snapshotTables
//   runMigrations
// ตรวจข้อมูลและสิทธิ์
//   validateConfig, checksum, assertAccountSchema, assertLocalUpgradeBaseline
//   verify025Or026State, assertAccount025Baseline, assertAccount025RecoveryState
// อ่านข้อมูลและเรียก API
//   loadMigrations, getTables, getSchemaObjects, getMigration026Metadata

// เตรียมและตรวจฐานข้อมูลสำหรับ migrate

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const migration026 = require('./migration-026');
const migration026Recovery = require('./migration-026-recovery');
const { isMariaDbVersion } = require('./mariadb-compatibility');

const MIGRATION_026_FILE = migration026.FILE_NAME;

// Explicit account-test modes must never fall back to the local .env.
const TEST_MODE = process.env.UNIGO_MIGRATION_TEST_MODE || '';
const FRESH_MAIN_INSTALL = TEST_MODE === 'fresh-main-install';
const ACCOUNT_TEST = ['fresh-account', 'repeat-account', 'upgrade-account'].includes(TEST_MODE);
const LOCAL_UPGRADE_MODES = new Map([
    ['rehearsal-upgrade', { database: 'unigo_main_rehearsal', verify: false, baseline: '015' }],
    ['rehearsal-verify', { database: 'unigo_main_rehearsal', verify: true, baseline: '015' }],
    ['main-upgrade', { database: 'unigo_db', verify: false, baseline: '015' }],
    ['main-verify', { database: 'unigo_db', verify: true, baseline: '015' }],
    ['rehearsal-upgrade-026', { database: 'unigo_main_rehearsal', verify: false, baseline: '025' }],
    ['rehearsal-verify-026', { database: 'unigo_main_rehearsal', verify: true, baseline: '025' }],
    ['recovery-upgrade-026', { database: 'unigo_migration_recovery_test', verify: false, baseline: '025' }],
    ['recovery-verify-026', { database: 'unigo_migration_recovery_test', verify: true, baseline: '025' }],
    ['main-upgrade-026', { database: 'unigo_db', verify: false, baseline: '025' }],
    ['main-verify-026', { database: 'unigo_db', verify: true, baseline: '025' }]
]);
const LOCAL_UPGRADE = LOCAL_UPGRADE_MODES.get(TEST_MODE);
if (!ACCOUNT_TEST && !LOCAL_UPGRADE && !FRESH_MAIN_INSTALL) {
    dotenv.config({
        path: path.resolve(__dirname, '../.env'),
        quiet: true
    });
}

const DB_DIALECT = process.env.DB_DIALECT || 'mysql';
const DB_NAME = process.env.DB_NAME;
const DB_TARGET = process.env.DB_MIGRATION_TARGET;
const MIGRATION_TARGETS = new Set(['unigo_integration_test', 'unigo_account_test', 'unigo_upgrade_test']);
const FRESH_ACCOUNT_TEST = TEST_MODE === 'fresh-account';
const REPEAT_ACCOUNT_TEST = TEST_MODE === 'repeat-account';
const UPGRADE_ACCOUNT_TEST = TEST_MODE === 'upgrade-account';

// หาตำแหน่งโฟลเดอร์ไฟล์ปรับโครงสร้าง
function resolveMigrationDirectory() {
    // เก็บ ค่า process.env.DB_MIGRATION_DIRECTORY ไว้ใน requestedDirectory
    const requestedDirectory = process.env.DB_MIGRATION_DIRECTORY;

    // ถ้า requestedDirectory เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!requestedDirectory) {
        // ส่ง เรียก path.resolve() โดยส่ง __dirname, DB_DIALECT === 'mariadb' ? '../../database/migrations-mariadb' : '../../database/migrations' กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return path.resolve(
            __dirname,
            DB_DIALECT === 'mariadb'
                ? '../../database/migrations-mariadb'
                : '../../database/migrations'
        );
    }

    // A custom directory is available only to the isolated upgrade test.
    // Normal db:migrate behavior continues to use the checked-in directory.
    // ถ้า process.env.UNIGO_MIGRATION_TEST_MODE !== 'upgrade' || process.env.NODE_ENV !== 'test' หรือ DB_DIALECT !== 'mariadb' หรือ DB_NAME ไม่เท่ากับ “unigo_upgrade_test” หรือ DB_TARGET ไม่เท่ากับ DB_NAME ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        process.env.UNIGO_MIGRATION_TEST_MODE !== 'upgrade' ||
        process.env.NODE_ENV !== 'test' ||
        DB_DIALECT !== 'mariadb' ||
        DB_NAME !== 'unigo_upgrade_test' ||
        DB_TARGET !== DB_NAME
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Custom migration directories are restricted to the isolated upgrade test.');
    }

    // เรียก fs.realpathSync() โดยส่ง path.resolve(requestedDirectory) แล้วเก็บผลไว้ใน resolvedDirectory
    const resolvedDirectory = fs.realpathSync(path.resolve(requestedDirectory));
    // เรียก fs.realpathSync() โดยส่ง os.tmpdir() แล้วเก็บผลไว้ใน tempDirectory
    const tempDirectory = fs.realpathSync(os.tmpdir());
    // เรียก path.relative() โดยส่ง tempDirectory, resolvedDirectory แล้วเก็บผลไว้ใน relativeDirectory
    const relativeDirectory = path.relative(tempDirectory, resolvedDirectory);

    // ถ้า !relativeDirectory หรือ relativeDirectory === '..' หรือ relativeDirectory.startsWith(`..${path.sep}`) เป็นจริงหรือมีค่า หรือ path.isAbsolute(relativeDirectory) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !relativeDirectory ||
        relativeDirectory === '..' ||
        relativeDirectory.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relativeDirectory)
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Upgrade-test migrations must be inside a dedicated temporary directory.');
    }

    // ส่งค่าใน resolvedDirectory กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return resolvedDirectory;
}

const MIGRATION_DIR = resolveMigrationDirectory();

const DB_COLLATION = DB_DIALECT === 'mariadb'
    ? 'utf8mb4_unicode_ci'
    : 'utf8mb4_0900_ai_ci';

const INITIAL_TABLES = [
    'users',
    'profiles',
    'posts',
    'post_media',
    'comments',
    'post_likes',
    'follows',
    'hashtags',
    'post_hashtags',
    'post_reports',
    'portfolios',
    'portfolio_items',
    'password_reset_tokens',
    'sessions',
    'admin_audit_logs'
];

// Confirm the database target before connecting.
// ตรวจค่าตั้งต้นก่อนเชื่อมต่อหรือแก้ฐานข้อมูล
function validateConfig() {
    // ถ้า DB_NAME เป็นค่าว่างหรือ false หรือ LOCAL_UPGRADE ? DB_NAME === LOCAL_UPGRADE.database : (FRESH_MAIN_INSTALL ? DB_NAME === 'unigo_d เป็นค่าว่างหรือ false หรือ DB_NAME ไม่เท่ากับ DB_TARGET ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        !DB_NAME ||
        !(LOCAL_UPGRADE ? DB_NAME === LOCAL_UPGRADE.database :
            (FRESH_MAIN_INSTALL ? DB_NAME === 'unigo_db' : MIGRATION_TARGETS.has(DB_NAME))) ||
        DB_NAME !== DB_TARGET
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(
            'Unsafe database target. Check DB_NAME and DB_MIGRATION_TARGET.'
        );
    }

    // ถ้า process.env.NODE_ENV เท่ากับ “production” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.NODE_ENV === 'production') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(
            'Production migrations are disabled in this runner.'
        );
    }

    // ถ้า FRESH_MAIN_INSTALL เป็นจริงหรือมีค่า และ process.env.NODE_ENV !== 'development' || DB_NAME !== 'unigo_db' || DB_TARGET !== DB_NAME || DB หรือ Number(process.env.DB_PORT) < 1 หรือ Number(process.env.DB_PORT) มากกว่า 65535 ให้ทำคำสั่งในเงื่อนไขนี้
    if (FRESH_MAIN_INSTALL && (
        process.env.NODE_ENV !== 'development' || DB_NAME !== 'unigo_db' ||
        DB_TARGET !== DB_NAME || DB_DIALECT !== 'mariadb' ||
        process.env.DB_HOST !== '127.0.0.1' || process.env.DB_USER !== 'unigo_migrator' ||
        !process.env.DB_PASSWORD || process.env.UNIGO_AUTO_INIT_EMPTY_DB !== '1' ||
        !Number.isInteger(Number(process.env.DB_PORT)) ||
        Number(process.env.DB_PORT) < 1 || Number(process.env.DB_PORT) > 65535
    )) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Fresh main install requires local MariaDB, UNIGO_AUTO_INIT_EMPTY_DB=1, an empty unigo_db target and the dedicated unigo_migrator account.');
    }

    // ถ้า process.env.DB_USER เป็นค่าว่างหรือ false หรือ /^(root|unigo_app)$/i.test(process.env.DB_USER) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (!process.env.DB_USER || /^(root|unigo_app)$/i.test(process.env.DB_USER)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('A dedicated isolated migration account is required.');
    }

    // ถ้า ACCOUNT_TEST เป็นจริงหรือมีค่า หรือ DB_NAME เท่ากับ “unigo_account_test” ให้ทำคำสั่งในเงื่อนไขนี้
    if (ACCOUNT_TEST || DB_NAME === 'unigo_account_test') {
        // ถ้า !ACCOUNT_TEST || DB_NAME !== 'unigo_account_test' || process.env.NODE_ENV !== 'test' || DB_DIAL หรือ !Number.isInteger(Number(process.env.DB_PORT)) หรือ Number(process.env.DB_PORT) น้อยกว่า 1 หรือ Number(process.env.DB_PORT) มากกว่า 65535 ให้ทำคำสั่งในเงื่อนไขนี้
        if (!ACCOUNT_TEST || DB_NAME !== 'unigo_account_test' ||
            process.env.NODE_ENV !== 'test' || DB_DIALECT !== 'mariadb' ||
            process.env.DB_HOST !== '127.0.0.1' ||
            process.env.DB_USER !== 'unigo_migrator' || !process.env.DB_PASSWORD ||
            process.env.DB_MIGRATION_DIRECTORY ||
            !Number.isInteger(Number(process.env.DB_PORT)) ||
            Number(process.env.DB_PORT) < 1 || Number(process.env.DB_PORT) > 65535) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Account-test mode requires explicit local isolated MariaDB settings and unigo_migrator.');
        }
    }

    // ถ้า LOCAL_UPGRADE เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (LOCAL_UPGRADE) {
        // เก็บ ค่าที่เลือกตามเงื่อนไข DB_NAME เท่ากับ “unigo_db” ไว้ใน expectedEnv
        const expectedEnv = DB_NAME === 'unigo_db' ? 'development' : 'test';
        if (process.env.NODE_ENV !== expectedEnv ||
            DB_DIALECT !== 'mariadb' ||
            process.env.DB_HOST !== '127.0.0.1' ||
            process.env.DB_USER !== 'unigo_migrator' ||
            !process.env.DB_PASSWORD ||
            process.env.DB_MIGRATION_DIRECTORY ||
            !Number.isInteger(Number(process.env.DB_PORT)) ||
            Number(process.env.DB_PORT) < 1 || Number(process.env.DB_PORT) > 65535 ||
            (!LOCAL_UPGRADE.verify && process.env.UNIGO_LOCAL_UPGRADE_CONFIRM !== DB_NAME)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Local upgrade requires explicit matching target, mode, account, confirmation and local MariaDB settings.');
        }
    }

    // ถ้า ['mysql', 'mariadb'].includes(DB_DIALECT) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!['mysql', 'mariadb'].includes(DB_DIALECT)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Unsupported DB_DIALECT.');
    }
}

// คำนวณค่าแฮชของไฟล์เพื่อตรวจว่าเนื้อหาเปลี่ยนหรือไม่
function checksum(content) {
  // ค่าที่รับมา: content

    // ส่ง เรียก crypto .createHash('sha256') .update(content).digest() โดยส่ง “hex” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return crypto
        .createHash('sha256')
        .update(content)
        .digest('hex');
}

// Read and validate migration files.
// อ่านไฟล์ปรับโครงสร้างและเรียงลำดับการใช้งาน
function loadMigrations() {
    // เก็บ เรียงลำดับ fs.readdirSync(MIGRATION_DIR) .filter(name => name.endsWith('.sql')) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน files
    const files = fs.readdirSync(MIGRATION_DIR)
        .filter(name => name.endsWith('.sql'))
        .sort();

    // ถ้า files.length น้อยกว่า INITIAL_TABLES.length ให้ทำคำสั่งในเงื่อนไขนี้
    if (files.length < INITIAL_TABLES.length) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Expected at least 15 migrations.');
    }

    // ส่ง แปลงแต่ละรายการใน files แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return files.map((file, index) => {
        // เรียก String(index + 1).padStart() โดยส่ง 3, “0” แล้วเก็บผลไว้ใน expectedNumber
        const expectedNumber = String(index + 1).padStart(3, '0');

        // เรียก fs.readFileSync() โดยส่ง path.join(MIGRATION_DIR, file), “utf8” แล้วเก็บผลไว้ใน sql
        const sql = fs.readFileSync(
            path.join(MIGRATION_DIR, file),
            'utf8'
        );

        // ถ้า file เท่ากับ MIGRATION_026_FILE ให้ทำคำสั่งในเงื่อนไขนี้
        if (file === MIGRATION_026_FILE) {
            // ถ้า DB_DIALECT ไม่เท่ากับ “mariadb” หรือ index ไม่เท่ากับ 25 ให้ทำคำสั่งในเงื่อนไขนี้
            if (DB_DIALECT !== 'mariadb' || index !== 25) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error('Migration 026 is supported only as migration 026 in the MariaDB directory.');
            }
            // คัดรายการใน sql.replace(/\r\n/g, '\n').trim().split(';').map(part => part.trim()) ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน statements
            const statements = sql.replace(/\r\n/g, '\n').trim().split(';').map(part => part.trim()).filter(Boolean);
            // แปลงแต่ละรายการใน migration026.OPERATIONS แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน expectedStatements
            const expectedStatements = migration026.OPERATIONS.map(operation => operation.sql.replace(/\r\n/g, '\n').replace(/;$/, '').trim());
            // ถ้า statements.length ไม่เท่ากับ expectedStatements.length หรือ statements.some((statement, statementIndex) => statement !== expectedStatements[statementIndex] เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (statements.length !== expectedStatements.length ||
                statements.some((statement, statementIndex) => statement !== expectedStatements[statementIndex])) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error('Migration 026 SQL does not exactly match its controlled operation definitions.');
            }
            // ส่ง ออบเจ็กต์ที่รวม file, table, sql, hash, special กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return { file, table: null, sql, hash: checksum(sql), special: 'portfolio-026' };
        }

        // เรียก file.match() โดยส่ง /^(\d{3})_create_([a-z][a-z0-9_]*)\.sql$/ แล้วเก็บผลไว้ใน match
        const match = file.match(
            /^(\d{3})_create_([a-z][a-z0-9_]*)\.sql$/
        );

        // ถ้า match เป็นค่าว่างหรือ false หรือ match[1] ไม่เท่ากับ expectedNumber ให้ทำคำสั่งในเงื่อนไขนี้
        if (!match || match[1] !== expectedNumber) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(`Invalid migration order: ${file}`);
        }

        // เก็บ ค่า match[2] ไว้ใน table
        const table = match[2];

        // ถ้า index น้อยกว่า INITIAL_TABLES.length และ table ไม่เท่ากับ INITIAL_TABLES[index] ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            index < INITIAL_TABLES.length &&
            table !== INITIAL_TABLES[index]
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(`Unexpected table in ${file}`);
        }

        // Current migrations each contain one CREATE TABLE.
        // ตัดช่องว่างหน้าและหลังข้อความใน sql .replace(/^\s*--.*$/gm, '') แล้วเก็บไว้ใน withoutComments
        const withoutComments = sql
            .replace(/^\s*--.*$/gm, '')
            .trim();

        // คัดรายการใน withoutComments .split(';') .map(part => part.trim()) ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน statements
        const statements = withoutComments
            .split(';')
            .map(part => part.trim())
            .filter(Boolean);

        // ถ้า statements.length ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (statements.length !== 1) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(
                `Expected exactly one SQL statement: ${file}`
            );
        }

        // เรียก statements[0].match() โดยส่ง /^CREATE\s+TABLE\s+`?([a-z][a-z0-9_]*)`?\s*\(/i แล้วเก็บผลไว้ใน createMatch
        const createMatch = statements[0].match(
            /^CREATE\s+TABLE\s+`?([a-z][a-z0-9_]*)`?\s*\(/i
        );

        // ถ้า createMatch เป็นค่าว่างหรือ false หรือ createMatch[1] ไม่เท่ากับ table ให้ทำคำสั่งในเงื่อนไขนี้
        if (!createMatch || createMatch[1] !== table) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(
                `CREATE TABLE does not match filename: ${file}`
            );
        }

        // ส่ง ออบเจ็กต์ที่รวม file, table, sql, hash กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return {
            file,
            table,
            sql,
            hash: checksum(sql)
        };
    });
}

// อ่านรายชื่อตารางของฐานข้อมูล
async function getTables(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    const [rows] = await connection.execute(
        `SELECT TABLE_NAME AS name
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ?
       AND TABLE_TYPE = 'BASE TABLE'`,
        [DB_NAME]
    );

    // ส่ง สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Set(rows.map(row => row.name));
}

const ACCOUNT_TABLES = [...INITIAL_TABLES,
    'universities', 'faculties', 'programs', 'admission_details',
    'exam_categories', 'exams', 'chat_rooms', 'chat_participants',
    'chat_messages', 'email_change_tokens'
];

// อ่านข้อมูลตารางและองค์ประกอบของโครงสร้าง
async function getSchemaObjects(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    const [rows] = await connection.execute(
        'SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
        [DB_NAME]
    );
    // ส่งค่าใน rows กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows;
}

// อ่านโครงสร้างที่ใช้ตรวจการอัปเกรดชุด 026
async function getMigration026Metadata(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [columns]
    const [columns] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
                IS_NULLABLE AS nullable
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('faculties', 'portfolios', 'profiles')`, [DB_NAME]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [indexes]
    const [indexes] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, INDEX_NAME AS indexName, NON_UNIQUE AS nonUnique,
                SEQ_IN_INDEX AS position, COLUMN_NAME AS columnName
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('faculties', 'portfolios')
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`, [DB_NAME]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [foreignKeyRows]
    const [foreignKeyRows] = await connection.execute(
        `SELECT kcu.TABLE_NAME AS tableName, kcu.CONSTRAINT_NAME AS constraintName,
                kcu.COLUMN_NAME AS columnName, kcu.REFERENCED_TABLE_NAME AS referencedTable,
                kcu.REFERENCED_COLUMN_NAME AS referencedColumn, kcu.ORDINAL_POSITION AS position,
                rc.DELETE_RULE AS deleteRule, rc.UPDATE_RULE AS updateRule
         FROM information_schema.KEY_COLUMN_USAGE AS kcu
         JOIN information_schema.REFERENTIAL_CONSTRAINTS AS rc
           ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
          AND rc.TABLE_NAME = kcu.TABLE_NAME
         WHERE kcu.TABLE_SCHEMA = ? AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
           AND kcu.TABLE_NAME = 'portfolios'
         ORDER BY kcu.CONSTRAINT_NAME, kcu.ORDINAL_POSITION`, [DB_NAME]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [checkRows]
    const [checkRows] = await connection.execute(
        `SELECT tc.TABLE_NAME AS tableName, tc.CONSTRAINT_NAME AS constraintName,
                cc.CHECK_CLAUSE AS checkClause
         FROM information_schema.TABLE_CONSTRAINTS AS tc
         JOIN information_schema.CHECK_CONSTRAINTS AS cc
           ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
         WHERE tc.CONSTRAINT_SCHEMA = ? AND tc.TABLE_NAME = 'portfolios'
           AND tc.CONSTRAINT_TYPE = 'CHECK'`, [DB_NAME]
    );

    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน columnMap
    const columnMap = new Map(columns.map(row => [
        `${row.tableName}.${row.columnName}`,
        { columnType: row.columnType, nullable: row.nullable }
    ]));
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน indexGroups
    const indexGroups = new Map();
    // อ่าน indexes ทีละรายการแล้วทำคำสั่งในลูป
    for (const row of indexes) {
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
        const key = `${row.tableName}.${row.indexName}`;
        // ถ้า indexGroups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!indexGroups.has(key)) indexGroups.set(key, { unique: Number(row.nonUnique) === 0, columns: [] });
        // เก็บ ค่า row.columnName ไว้ใน indexGroups.get(key).columns[Number(row.position) - 1]
        indexGroups.get(key).columns[Number(row.position) - 1] = row.columnName;
    }
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน groupedForeignKeys
    const groupedForeignKeys = new Map();
    // อ่าน foreignKeyRows ทีละรายการแล้วทำคำสั่งในลูป
    for (const row of foreignKeyRows) {
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
        const key = `${row.tableName}.${row.constraintName}`;
        // ถ้า groupedForeignKeys.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!groupedForeignKeys.has(key)) groupedForeignKeys.set(key, {
            columns: [], referencedTable: row.referencedTable, referencedColumns: [],
            deleteRule: row.deleteRule, updateRule: row.updateRule
        });
        // เรียก groupedForeignKeys.get() โดยส่ง key แล้วเก็บผลไว้ใน value
        const value = groupedForeignKeys.get(key);
        // เก็บ ค่า row.columnName ไว้ใน value.columns[Number(row.position) - 1]
        value.columns[Number(row.position) - 1] = row.columnName;
        // เก็บ ค่า row.referencedColumn ไว้ใน value.referencedColumns[Number(row.position) - 1]
        value.referencedColumns[Number(row.position) - 1] = row.referencedColumn;
    }
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน checkMap
    const checkMap = new Map(checkRows.map(row => [`${row.tableName}.${row.constraintName}`, row.checkClause]));
    // ส่ง ออบเจ็กต์ที่รวม getColumn, getIndex, getForeignKey, getCheck กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        // หาข้อมูลคอลัมน์ตามชื่อที่ต้องการตรวจ
        getColumn: (table, name) => columnMap.get(`${table}.${name}`) || null,
        // หาข้อมูลดัชนีตามชื่อที่ต้องการตรวจ
        getIndex: (table, name) => indexGroups.get(`${table}.${name}`) || null,
        // อ่านข้อกำหนดความสัมพันธ์ระหว่างตาราง
        getForeignKey: (table, name) => groupedForeignKeys.get(`${table}.${name}`) || null,
        // อ่านเงื่อนไขตรวจค่าของตาราง
        getCheck: (table, name) => checkMap.get(`${table}.${name}`) || null
    };
}

// ทำการอัปเกรดชุด 026 ตามสถานะฐานข้อมูลปัจจุบัน
async function applyMigration026(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // รอเรียก getMigration026Metadata() เพื่ออ่านโครงสร้างที่ใช้ตรวจการอัปเกรดชุด 026 แล้วเก็บผลไว้ใน metadata
    let metadata = await getMigration026Metadata(connection);
    // เรียก migration026.inspectMigration() โดยส่ง metadata แล้วเก็บผลไว้ใน states
    let states = migration026.inspectMigration(metadata);
    // ถ้า states.some(result => result.state === migration026.STATES.CONFLICTING) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (states.some(result => result.state === migration026.STATES.CONFLICTING)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration 026 found conflicting schema; no further DDL was executed.');
    }
    // ทำขั้นตอนในลูปซ้ำขณะที่ index น้อยกว่า migration026.OPERATIONS.length
    for (let index = 0; index < migration026.OPERATIONS.length; index += 1) {
        // เก็บ ค่า migration026.OPERATIONS[index] ไว้ใน operation
        const operation = migration026.OPERATIONS[index];
        // เรียก migration026.inspectOperation() โดยส่ง operation, metadata แล้วเก็บผลไว้ใน state
        const state = migration026.inspectOperation(operation, metadata);
        // ถ้า state เท่ากับ migration026.STATES.CONFLICTING ให้ทำคำสั่งในเงื่อนไขนี้
        if (state === migration026.STATES.CONFLICTING) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(`Migration 026 schema conflict at ${operation.id}; no further DDL was executed.`);
        }
        // ถ้า state เท่ากับ migration026.STATES.NOT_APPLIED ให้ทำคำสั่งในเงื่อนไขนี้
        if (state === migration026.STATES.NOT_APPLIED) {
            // เรียก console.log() โดยส่ง `RUN: migration 026 operation ${index + 1}/${migration026.OPERATIONS.length}`
            console.log(`RUN: migration 026 operation ${index + 1}/${migration026.OPERATIONS.length}`);
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            await connection.query(operation.sql);
            // เก็บ ผลจาก เรียก getMigration026Metadata() เพื่ออ่านโครงสร้างที่ใช้ตรวจการอัปเกรดชุด 026 ไว้ใน metadata
            metadata = await getMigration026Metadata(connection);
            // ถ้า migration026.inspectOperation(operation, metadata) ไม่เท่ากับ migration026.STATES.APPLIED_EXACTLY ให้ทำคำสั่งในเงื่อนไขนี้
            if (migration026.inspectOperation(operation, metadata) !== migration026.STATES.APPLIED_EXACTLY) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error(`Migration 026 operation verification failed: ${operation.id}. Migration remains unrecorded.`);
            }
        } else {
            // เรียก console.log() โดยส่ง `SKIP: migration 026 operation ${index + 1} already matches exactly`
            console.log(`SKIP: migration 026 operation ${index + 1} already matches exactly`);
        }
    }
    // เรียก migration026.inspectMigration() โดยส่ง metadata แล้วเก็บผลไว้ใน states
    states = migration026.inspectMigration(metadata);
    // ถ้า states.some(result => result.state !== migration026.STATES.APPLIED_EXACTLY) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (states.some(result => result.state !== migration026.STATES.APPLIED_EXACTLY)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration 026 final schema verification failed; migration remains unrecorded.');
    }
}

// ตรวจว่าตารางบัญชีมีโครงสร้างที่ส่วนบัญชีต้องใช้
async function assertAccountSchema(connection, migrations, label = 'Account-test') {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล / label = ข้อความหัวข้อ

    // รอเรียก getSchemaObjects() เพื่ออ่านข้อมูลตารางและองค์ประกอบของโครงสร้าง แล้วเก็บผลไว้ใน objects
    const objects = await getSchemaObjects(connection);
    // เก็บ เรียงลำดับ ['schema_migrations', ...ACCOUNT_TABLES] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน expected
    const expected = ['schema_migrations', ...ACCOUNT_TABLES].sort();
    // เก็บ เรียงลำดับ objects.filter(row => row.type === 'BASE TABLE').map(row => row.name) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน actual
    const actual = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    // ถ้า objects.length ไม่เท่ากับ expected.length หรือ JSON.stringify(actual) ไม่เท่ากับ JSON.stringify(expected) ให้ทำคำสั่งในเงื่อนไขนี้
    if (objects.length !== expected.length || JSON.stringify(actual) !== JSON.stringify(expected)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Integrated schema must contain exactly the expected 26 base tables.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน applied
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    // ถ้า history.length ไม่เท่ากับ migrations.length หรือ migrations.some(m => applied.get(m.file) !== m.hash) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length !== migrations.length || migrations.some(m => applied.get(m.file) !== m.hash)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Account-test migration history is incomplete or has a checksum mismatch.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[keys]]
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    // เก็บ ค่าที่เลือกตามเงื่อนไข migrations.some(m => m.special === 'portfolio-026') เป็นจริงหรือมีค่า ไว้ใน expectedFk
    const expectedFk = migrations.some(m => m.special === 'portfolio-026') ? 30 : 28;
    // ถ้า Number(keys.pk) ไม่เท่ากับ 26 หรือ Number(keys.fk) ไม่เท่ากับ expectedFk ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(keys.pk) !== 26 || Number(keys.fk) !== expectedFk) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`Unexpected account-test keys: PK=${keys.pk}, FK=${keys.fk}.`);
    }
    // เรียก console.log() โดยส่ง `${label} schema PASS: 26 tables, 26 primary keys, ${expectedFk} foreign keys, ${migrations.len
    console.log(`${label} schema PASS: 26 tables, 26 primary keys, ${expectedFk} foreign keys, ${migrations.length} migrations.`);
}

// ตรวจสภาพตั้งต้นก่อนอัปเกรดฐานข้อมูลในเครื่อง
async function assertLocalUpgradeBaseline(connection, migrations) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // เก็บ เรียงลำดับ ['schema_migrations', ...INITIAL_TABLES] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน expected
    const expected = ['schema_migrations', ...INITIAL_TABLES].sort();
    // รอเรียก getSchemaObjects() เพื่ออ่านข้อมูลตารางและองค์ประกอบของโครงสร้าง แล้วเก็บผลไว้ใน objects
    const objects = await getSchemaObjects(connection);
    // เก็บ เรียงลำดับ objects.filter(row => row.type === 'BASE TABLE').map(row => row.name) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน actual
    const actual = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    // ถ้า objects.length ไม่เท่ากับ expected.length หรือ JSON.stringify(actual) ไม่เท่ากับ JSON.stringify(expected) ให้ทำคำสั่งในเงื่อนไขนี้
    if (objects.length !== expected.length || JSON.stringify(actual) !== JSON.stringify(expected)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Local upgrade requires exactly the original 16 base tables. Stop and inspect; no writes made.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน applied
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    // ถ้า history.length ไม่เท่ากับ 15 หรือ migrations.slice(0, 15).some(m => applied.get(m.file) !== m.hash) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length !== 15 || migrations.slice(0, 15).some(m => applied.get(m.file) !== m.hash)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Local upgrade requires exactly the original 15 matching migration checksums. No writes made.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[keys]]
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    // ถ้า Number(keys.pk) ไม่เท่ากับ 16 หรือ Number(keys.fk) ไม่เท่ากับ 18 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(keys.pk) !== 16 || Number(keys.fk) !== 18) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Original schema must have 16 primary keys and 18 foreign keys. No writes made.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[external]]
    const [[external]] = await connection.execute(
        `SELECT COUNT(*) AS n FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_SCHEMA IS NOT NULL
           AND REFERENCED_TABLE_SCHEMA <> ?`, [DB_NAME, DB_NAME]
    );
    // ถ้า Number(external.n) ไม่เท่ากับ 0 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (Number(external.n) !== 0) throw new Error('Cross-database foreign keys found. No writes made.');
    // เรียก console.log() โดยส่ง “Local upgrade baseline PASS: 16 tables, 15 matching migratio”
    console.log('Local upgrade baseline PASS: 16 tables, 15 matching migrations, 16 PK, 18 FK.');
}

// ตรวจว่าโครงสร้างอยู่ในสถานะชุด 025 หรือ 026 ที่รองรับ
async function verify025Or026State(connection, migrations) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน applied
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    // ถ้า history.length เท่ากับ 25 ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length === 25) {
        // เรียก assertAccount025Baseline() เพื่อตรวจโครงสร้างบัญชีตั้งต้นของชุด 025 ก่อนทำคำสั่งถัดไป
        await assertAccount025Baseline(connection, migrations);
        // เรียก console.log() โดยส่ง “Current-schema verification PASS: exact 025 baseline (read-o”
        console.log('Current-schema verification PASS: exact 025 baseline (read-only).');
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
    }
    // ถ้า history.length เท่ากับ 26 ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length === 26) {
        // เรียก assertAccountSchema() เพื่อตรวจว่าตารางบัญชีมีโครงสร้างที่ส่วนบัญชีต้องใช้ ก่อนทำคำสั่งถัดไป
        await assertAccountSchema(connection, migrations);
        // เรียก console.log() โดยส่ง “Current-schema verification PASS: exact 026 schema (read-onl”
        console.log('Current-schema verification PASS: exact 026 schema (read-only).');
        // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
        return;
    }
    // Report the checksum/history issue without exposing row values.
    // ถ้า history.some(row => !migrations.some(migration => migration.file === row.file_name && migration เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.some(row => !migrations.some(migration => migration.file === row.file_name && migration.hash === row.checksum))) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Current schema verification found unknown migration history or checksum mismatch.');
    }
    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
    throw new Error(`Current schema verification expected 25 or 26 migration records; found ${history.length}.`);
}

// เก็บจำนวนข้อมูลเดิมไว้เทียบหลังปรับโครงสร้าง
async function snapshotOriginalCounts(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน counts
    const counts = {};
    // อ่าน INITIAL_TABLES ทีละรายการแล้วทำคำสั่งในลูป
    for (const table of INITIAL_TABLES) {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[row]]
        const [[row]] = await connection.query('SELECT COUNT(*) AS n FROM `' + table + '`');
        // เรียก String() โดยส่ง row.n แล้วเก็บผลไว้ใน counts[table]
        counts[table] = String(row.n);
    }
    // ส่งค่าใน counts กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return counts;
}

// ตรวจโครงสร้างบัญชีตั้งต้นของชุด 025
async function assertAccount025Baseline(connection, migrations) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // เก็บ เรียงลำดับ ['schema_migrations', ...ACCOUNT_TABLES] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน expectedTables
    const expectedTables = ['schema_migrations', ...ACCOUNT_TABLES].sort();
    // รอเรียก getSchemaObjects() เพื่ออ่านข้อมูลตารางและองค์ประกอบของโครงสร้าง แล้วเก็บผลไว้ใน objects
    const objects = await getSchemaObjects(connection);
    // เก็บ เรียงลำดับ objects.filter(row => row.type === 'BASE TABLE').map(row => row.name) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน actualTables
    const actualTables = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    // คัดรายการใน migrations ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน baseMigrations
    const baseMigrations = migrations.filter(migration => !migration.special);
    // ถ้า objects.length ไม่เท่ากับ expectedTables.length หรือ JSON.stringify(actualTables) ไม่เท่ากับ JSON.stringify(expectedTables) ให้ทำคำสั่งในเงื่อนไขนี้
    if (objects.length !== expectedTables.length || JSON.stringify(actualTables) !== JSON.stringify(expectedTables)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Account upgrade requires exactly the isolated 025 schema. No writes made.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน applied
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    // ถ้า history.length ไม่เท่ากับ 25 หรือ baseMigrations.length ไม่เท่ากับ 25 หรือ baseMigrations.some(migration => applied.get(migration.file) !== migration.hash) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length !== 25 || baseMigrations.length !== 25 || baseMigrations.some(migration => applied.get(migration.file) !== migration.hash)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Account upgrade requires exactly migrations 001–025 with matching checksums. No writes made.');
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[keys]]
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    // ถ้า Number(keys.pk) ไม่เท่ากับ 26 หรือ Number(keys.fk) ไม่เท่ากับ 28 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(keys.pk) !== 26 || Number(keys.fk) !== 28) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Account upgrade baseline must have 26 PK and 28 FK. No writes made.');
    }
    // ส่ง เรียก snapshotTables() เพื่ออ่านข้อมูลตารางที่ต้องเก็บไว้เปรียบเทียบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return snapshotTables(connection, ACCOUNT_TABLES);
}

// ตรวจสถานะฐานข้อมูลก่อนกู้การอัปเกรดชุด 025
async function assertAccount025RecoveryState(connection, migrations, connectedDatabase) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล / connectedDatabase

    // รอเรียก getSchemaObjects() เพื่ออ่านข้อมูลตารางและองค์ประกอบของโครงสร้าง แล้วเก็บผลไว้ใน objects
    const objects = await getSchemaObjects(connection);
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[keys]]
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    // รอเรียก getMigration026Metadata() เพื่ออ่านโครงสร้างที่ใช้ตรวจการอัปเกรดชุด 026 แล้วเก็บผลไว้ใน metadata
    const metadata = await getMigration026Metadata(connection);
    // เรียก migration026Recovery.validate025UpgradeState() โดยส่ง { databaseName: connectedDatabase, expectedDatabaseName: DB_NAME, tableNames: objects.map(row = แล้วเก็บผลไว้ใน recovery
    const recovery = migration026Recovery.validate025UpgradeState({
        databaseName: connectedDatabase,
        expectedDatabaseName: DB_NAME,
        tableNames: objects.map(row => row.name),
        expectedTableNames: ['schema_migrations', ...ACCOUNT_TABLES],
        history,
        migrations,
        metadata,
        primaryKeyCount: keys.pk,
        foreignKeyCount: keys.fk
    });
    // รอเรียก snapshotTables() เพื่ออ่านข้อมูลตารางที่ต้องเก็บไว้เปรียบเทียบ แล้วเก็บผลไว้ใน counts
    const counts = await snapshotTables(connection, ACCOUNT_TABLES);
    // เรียก console.log() โดยส่ง `Verified migration 026 recovery state: ${recovery.state}; PK=26, FK=${recovery.expectedForeign
    console.log(`Verified migration 026 recovery state: ${recovery.state}; PK=26, FK=${recovery.expectedForeignKeys}.`);
    // ส่ง ออบเจ็กต์ที่รวม counts กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...recovery, counts };
}

// อ่านข้อมูลตารางที่ต้องเก็บไว้เปรียบเทียบ
async function snapshotTables(connection, tables) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / tables

    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน counts
    const counts = {};
    // อ่าน tables ทีละรายการแล้วทำคำสั่งในลูป
    for (const table of tables) {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[row]]
        const [[row]] = await connection.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
        // เรียก String() โดยส่ง row.n แล้วเก็บผลไว้ใน counts[table]
        counts[table] = String(row.n);
    }
    // ส่งค่าใน counts กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return counts;
}

// ปรับโครงสร้างตามไฟล์ที่ยังไม่ได้ทำ
async function runMigrations() {
    // เรียก validateConfig() เพื่อConfirm the database target before connecting. ตรวจค่าตั้งต้นก่อนเชื่อมต่อหรือแก้ฐานข้อมูล
    validateConfig();

    // Preflight all files before any database changes.
    // เรียก loadMigrations() เพื่อRead and validate migration files. อ่านไฟล์ปรับโครงสร้างและเรียงลำดับการใช้งาน แล้วเก็บผลไว้ใน migrations
    const migrations = loadMigrations();
    // คัดรายการใน migrations ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน applicationMigrations
    const applicationMigrations = migrations.filter(m => !m.special);
    // เก็บ ตรวจว่าใน migrations มีอย่างน้อยหนึ่งรายการที่ผ่านเงื่อนไขหรือไม่ ไว้ใน hasPortfolio026
    const hasPortfolio026 = migrations.some(m => m.special === 'portfolio-026');
    // ถ้า ACCOUNT_TEST หรือ LOCAL_UPGRADE หรือ FRESH_MAIN_INSTALL เป็นจริงหรือมีค่า และ applicationMigrations.length !== ACCOUNT_TABLES.length หรือ applicationMigrations.some((m, i) => m.table !== ACCOUNT_TABLES[i]) หรือ DB_DIALECT === 'mariadb' และ !hasPortfolio026 ให้ทำคำสั่งในเงื่อนไขนี้
    if ((ACCOUNT_TEST || LOCAL_UPGRADE || FRESH_MAIN_INSTALL) && (applicationMigrations.length !== ACCOUNT_TABLES.length ||
        applicationMigrations.some((m, i) => m.table !== ACCOUNT_TABLES[i]) ||
        (DB_DIALECT === 'mariadb' && !hasPortfolio026))) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Account-test/local-upgrade mode requires migrations 001–025 and the controlled MariaDB migration 026.');
    }

    // เตรียมตัวแปร connection ไว้รับค่าภายหลัง
    let connection;
    // เก็บ false ไว้ใน locked
    let locked = false;

    // เก็บ 'unigo_migrate_' + checksum(DB_NAME).slice(0, 24) ไว้ใน lockName
    const lockName =
        'unigo_migrate_' +
        checksum(DB_NAME).slice(0, 24);

    // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เก็บ ผลจาก เรียก mysql.createConnection() โดยส่ง { host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306), user: pr และรอให้เสร็จ ไว้ใน connection
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: DB_NAME,
            multipleStatements: false
        });


        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [dbRows]
        const [dbRows] = await connection.query(
            'SELECT DATABASE() AS db, VERSION() AS version, CURRENT_USER() AS account'
        );

        // ตรวจชื่อ Database
        if (dbRows[0].db !== DB_NAME) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Connected to the wrong database.');
        }

        // ตรวจว่าเป็น MariaDB จริงหรือไม่
        if (
            DB_DIALECT === 'mariadb' &&
            !/mariadb/i.test(dbRows[0].version)
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(
                'Wrong database server: expected MariaDB.'
            );
        }

        // ถ้า ACCOUNT_TEST เป็นจริงหรือมีค่า หรือ LOCAL_UPGRADE เป็นจริงหรือมีค่า หรือ FRESH_MAIN_INSTALL เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (ACCOUNT_TEST || LOCAL_UPGRADE || FRESH_MAIN_INSTALL) {
            // ถ้า isMariaDbVersion(dbRows[0].version) เป็นค่าว่างหรือ false หรือ /^unigo_migrator@(localhost|127\.0\.0\.1)$/i.test(dbRows[0].account) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!isMariaDbVersion(dbRows[0].version) ||
                !/^unigo_migrator@(localhost|127\.0\.0\.1)$/i.test(dbRows[0].account)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error('Migration requires a MariaDB server and the authorized local unigo_migrator account; the database target and migration history must also pass validation.');
            }
            // เรียก console.log() โดยส่ง `Verified account: ${dbRows[0].account}`
            console.log(`Verified account: ${dbRows[0].account}`);
        }
        // เรียก console.log() โดยส่ง `Database: ${dbRows[0].db}`
        console.log(`Database: ${dbRows[0].db}`);
        // เรียก console.log() โดยส่ง `Database Version: ${dbRows[0].version}`
        console.log(`Database Version: ${dbRows[0].version}`);


        // Prevent simultaneous migrations by two processes.
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [lockRows]
        const [lockRows] = await connection.query(
            'SELECT GET_LOCK(?, 10) AS acquired',
            [lockName]
        );

        // ถ้า lockRows[0].acquired ไม่เท่ากับ 1 ให้ทำคำสั่งในเงื่อนไขนี้
        if (lockRows[0].acquired !== 1) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Could not acquire migration lock.');
        }

        // เก็บ true ไว้ใน locked
        locked = true;

        // รอเรียก getTables() เพื่ออ่านรายชื่อตารางของฐานข้อมูล แล้วเก็บผลไว้ใน existingTables
        const existingTables = await getTables(connection);
        // เรียก existingTables.has() โดยส่ง “schema_migrations” แล้วเก็บผลไว้ใน hasHistory
        const hasHistory = existingTables.has('schema_migrations');

        // เตรียมตัวแปร originalCounts ไว้รับค่าภายหลัง
        let originalCounts;
        // เตรียมตัวแปร migration026RecoveryState ไว้รับค่าภายหลัง
        let migration026RecoveryState;
        // ถ้า UPGRADE_ACCOUNT_TEST เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (UPGRADE_ACCOUNT_TEST) {
            // ถ้า hasHistory เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!hasHistory) throw new Error('Account upgrade requires migration history.');
            // เก็บ ผลจาก เรียก assertAccount025RecoveryState() เพื่อตรวจสถานะฐานข้อมูลก่อนกู้การอัปเกรดชุด 025 ไว้ใน migration026RecoveryState
            migration026RecoveryState = await assertAccount025RecoveryState(connection, migrations, dbRows[0].db);
            // เก็บ ค่า migration026RecoveryState.counts ไว้ใน originalCounts
            originalCounts = migration026RecoveryState.counts;
            // เรียก console.log() โดยส่ง “Verified isolated migration 026 upgrade/recovery state; appl”
            console.log('Verified isolated migration 026 upgrade/recovery state; application row counts captured.');
        }
        // ถ้า LOCAL_UPGRADE เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (LOCAL_UPGRADE) {
            // ถ้า hasHistory เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!hasHistory) throw new Error('Local upgrade requires existing migration history.');
            // ถ้า LOCAL_UPGRADE.verify เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (LOCAL_UPGRADE.verify) {
                // ถ้า LOCAL_UPGRADE.baseline เท่ากับ “025” ให้ทำคำสั่งในเงื่อนไขนี้
                if (LOCAL_UPGRADE.baseline === '025') await verify025Or026State(connection, migrations);
                else await assertAccountSchema(connection, migrations);
                // เรียก console.log() โดยส่ง “Local upgrade verification PASS (read-only).”
                console.log('Local upgrade verification PASS (read-only).');
                // เรียก console.log() โดยส่ง “Done. New migrations: 0”
                console.log('Done. New migrations: 0');
                // เรียก console.log() โดยส่ง `Total available: ${migrations.length}`
                console.log(`Total available: ${migrations.length}`);
                // จบฟังก์ชันตรงนี้ ไม่ทำคำสั่งที่อยู่ถัดลงไป
                return;
            }
            // ถ้า LOCAL_UPGRADE.baseline เท่ากับ “025” ให้ทำคำสั่งในเงื่อนไขนี้
            if (LOCAL_UPGRADE.baseline === '025') {
                // เก็บ ผลจาก เรียก assertAccount025RecoveryState() เพื่อตรวจสถานะฐานข้อมูลก่อนกู้การอัปเกรดชุด 025 ไว้ใน migration026RecoveryState
                migration026RecoveryState = await assertAccount025RecoveryState(connection, migrations, dbRows[0].db);
                // เก็บ ค่า migration026RecoveryState.counts ไว้ใน originalCounts
                originalCounts = migration026RecoveryState.counts;
                // เรียก console.log() โดยส่ง “Verified 025 baseline or valid migration 026 recovery prefix”
                console.log('Verified 025 baseline or valid migration 026 recovery prefix; application row counts captured.');
            } else {
                // เรียก assertLocalUpgradeBaseline() เพื่อตรวจสภาพตั้งต้นก่อนอัปเกรดฐานข้อมูลในเครื่อง ก่อนทำคำสั่งถัดไป
                await assertLocalUpgradeBaseline(connection, migrations);
                // เก็บ ผลจาก เรียก snapshotOriginalCounts() เพื่อเก็บจำนวนข้อมูลเดิมไว้เทียบหลังปรับโครงสร้าง ไว้ใน originalCounts
                originalCounts = await snapshotOriginalCounts(connection);
                // เรียก console.log() โดยส่ง “Original application-table row counts captured.”
                console.log('Original application-table row counts captured.');
            }
        }

        // Check before creating even the migration tracker, while holding the lock.
        // ถ้า FRESH_ACCOUNT_TEST เป็นจริงหรือมีค่า หรือ FRESH_MAIN_INSTALL เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (FRESH_ACCOUNT_TEST || FRESH_MAIN_INSTALL) {
            // รอเรียก getSchemaObjects() เพื่ออ่านข้อมูลตารางและองค์ประกอบของโครงสร้าง แล้วเก็บผลไว้ใน objects
            const objects = await getSchemaObjects(connection);
            // ถ้า objects.length ไม่เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
            if (objects.length !== 0) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error('Fresh-install database must be completely empty before migration. No writes made.');
            }
            // เรียก console.log() โดยส่ง “Verified fresh-install database is empty.”
            console.log('Verified fresh-install database is empty.');
        }
        // ถ้า REPEAT_ACCOUNT_TEST เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (REPEAT_ACCOUNT_TEST) {
            // The repeat mode is verification-only: never apply missing migrations.
            // ถ้า hasHistory เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!hasHistory) throw new Error('Repeat requires an existing migration history.');
            // เรียก assertAccountSchema() เพื่อตรวจว่าตารางบัญชีมีโครงสร้างที่ส่วนบัญชีต้องใช้ ก่อนทำคำสั่งถัดไป
            await assertAccountSchema(connection, migrations);
        }

        // Do not adopt an existing unmanaged database.
        // ถ้า existingTables.size มากกว่า 0 และ hasHistory เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (existingTables.size > 0 && !hasHistory) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(
                'Database already has tables but no migration history. ' +
                'Use a NEW empty database.'
            );
        }

        // ถ้า hasHistory เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!hasHistory) {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            await connection.query(`
        CREATE TABLE schema_migrations (
          file_name VARCHAR(128) NOT NULL,
          checksum CHAR(64)
            CHARACTER SET ascii
            COLLATE ascii_bin NOT NULL,
          applied_at TIMESTAMP NOT NULL
            DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (file_name)
        ) ENGINE=InnoDB
        DEFAULT CHARACTER SET utf8mb4
        COLLATE ${DB_COLLATION}
      `);

            // เรียก console.log() โดยส่ง “Created schema_migrations”
            console.log('Created schema_migrations');
        }

        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [historyRows]
        const [historyRows] = await connection.query(
            'SELECT file_name, checksum FROM schema_migrations'
        );

        // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน applied
        const applied = new Map(
            historyRows.map(row => [row.file_name, row.checksum])
        );

        // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน knownFiles
        const knownFiles = new Set(
            migrations.map(migration => migration.file)
        );

        // Validate history before running anything.
        // อ่าน historyRows ทีละรายการแล้วทำคำสั่งในลูป
        for (const row of historyRows) {
            // ถ้า knownFiles.has(row.file_name) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (!knownFiles.has(row.file_name)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error(
                    `Applied migration file is missing: ${row.file_name}`
                );
            }
        }

        // อ่าน migrations ทีละรายการแล้วทำคำสั่งในลูป
        for (const migration of migrations) {
            // ถ้า applied.has(migration.file) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (applied.has(migration.file)) {
                // ถ้า applied.get(migration.file) ไม่เท่ากับ migration.hash ให้ทำคำสั่งในเงื่อนไขนี้
                if (applied.get(migration.file) !== migration.hash) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw new Error(
                        `Checksum mismatch: ${migration.file}`
                    );
                }

                // ถ้า migration.special เท่ากับ “portfolio-026” ให้ทำคำสั่งในเงื่อนไขนี้
                if (migration.special === 'portfolio-026') {
                    // รอเรียก getMigration026Metadata() เพื่ออ่านโครงสร้างที่ใช้ตรวจการอัปเกรดชุด 026 แล้วเก็บผลไว้ใน metadata
                    const metadata = await getMigration026Metadata(connection);
                    // ถ้า migration026.inspectMigration(metadata).some(result => result.state !== migration026.STATES.APP เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                    if (migration026.inspectMigration(metadata).some(result => result.state !== migration026.STATES.APPLIED_EXACTLY)) {
                        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                        throw new Error('Migration 026 is recorded but its schema is missing or conflicting.');
                    }
                    // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
                    continue;
                }

                // ถ้า existingTables.has(migration.table) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
                if (!existingTables.has(migration.table)) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw new Error(
                        `Tracked table is missing: ${migration.table}`
                    );
                }
            } else if (!migration.special && existingTables.has(migration.table)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error(
                    `Untracked table already exists: ${migration.table}`
                );
            }
        }

        // Apply only migrations not recorded in history.
        // เก็บ 0 ไว้ใน count
        let count = 0;

        // อ่าน migrations ทีละรายการแล้วทำคำสั่งในลูป
        for (const migration of migrations) {
            // ถ้า applied.has(migration.file) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (applied.has(migration.file)) {
                // เรียก console.log() โดยส่ง `SKIP: ${migration.file}`
                console.log(`SKIP: ${migration.file}`);
                // ข้ามรายการนี้ แล้วไปทำรายการถัดไปในลูป
                continue;
            }

            // เรียก console.log() โดยส่ง `RUN: ${migration.file}`
            console.log(`RUN: ${migration.file}`);

            // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
            try {
                // ถ้า migration.special เท่ากับ “portfolio-026” ให้ทำคำสั่งในเงื่อนไขนี้
                if (migration.special === 'portfolio-026') {
                    // เรียก applyMigration026() เพื่อทำการอัปเกรดชุด 026 ตามสถานะฐานข้อมูลปัจจุบัน ก่อนทำคำสั่งถัดไป
                    await applyMigration026(connection);
                } else {
                    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                    await connection.query(migration.sql);
                }
            } catch (error) {
                // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน error.message
                error.message = `Migration ${migration.file} failed: ${error.message}`;
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw error;
            }

            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            await connection.execute(
                `INSERT INTO schema_migrations
           (file_name, checksum)
         VALUES (?, ?)`,
                [migration.file, migration.hash]
            );

            // เรียก console.log() โดยส่ง `OK: ${migration.file}`
            console.log(`OK: ${migration.file}`);
            // เพิ่มค่า count ทีละ 1
            count++;
            // ถ้า migration.special เท่ากับ “portfolio-026” ให้ทำคำสั่งในเงื่อนไขนี้
            if (migration.special === 'portfolio-026') {
                // เรียก migration026.inspectMigration() โดยส่ง await getMigration026Metadata(connection) แล้วเก็บผลไว้ใน verified
                const verified = migration026.inspectMigration(await getMigration026Metadata(connection));
                // ถ้า verified.some(result => result.state !== migration026.STATES.APPLIED_EXACTLY) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (verified.some(result => result.state !== migration026.STATES.APPLIED_EXACTLY)) {
                    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                    throw new Error('Migration 026 could not be verified after recording; inspect schema before retrying.');
                }
            }
        }

        // ถ้า ACCOUNT_TEST เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (ACCOUNT_TEST) {
            // เก็บ ค่าที่เลือกตามเงื่อนไข FRESH_ACCOUNT_TEST เป็นจริงหรือมีค่า ไว้ใน expectedCount
            const expectedCount = FRESH_ACCOUNT_TEST ? migrations.length
                : UPGRADE_ACCOUNT_TEST ? (migration026RecoveryState.migration026Recorded ? 0 : 1) : 0;
            // ถ้า count ไม่เท่ากับ expectedCount ให้ทำคำสั่งในเงื่อนไขนี้
            if (count !== expectedCount) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error(`Unexpected account-test migration count: ${count}`);
            }
            // เรียก assertAccountSchema() เพื่อตรวจว่าตารางบัญชีมีโครงสร้างที่ส่วนบัญชีต้องใช้ ก่อนทำคำสั่งถัดไป
            await assertAccountSchema(connection, migrations);
        }
        // ถ้า FRESH_MAIN_INSTALL เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (FRESH_MAIN_INSTALL) {
            // ถ้า count ไม่เท่ากับ migrations.length ให้ทำคำสั่งในเงื่อนไขนี้
            if (count !== migrations.length) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error(`Unexpected fresh-install migration count: ${count}`);
            }
            // เรียก assertAccountSchema() เพื่อตรวจว่าตารางบัญชีมีโครงสร้างที่ส่วนบัญชีต้องใช้ ก่อนทำคำสั่งถัดไป
            await assertAccountSchema(connection, migrations, 'Fresh-install');
        }
        // ถ้า UPGRADE_ACCOUNT_TEST เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (UPGRADE_ACCOUNT_TEST) {
            // รอเรียก snapshotTables() เพื่ออ่านข้อมูลตารางที่ต้องเก็บไว้เปรียบเทียบ แล้วเก็บผลไว้ใน after
            const after = await snapshotTables(connection, ACCOUNT_TABLES);
            // ถ้า JSON.stringify(originalCounts) ไม่เท่ากับ JSON.stringify(after) ให้ทำคำสั่งในเงื่อนไขนี้
            if (JSON.stringify(originalCounts) !== JSON.stringify(after)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error('Existing application row counts changed during account migration 026. Stop and investigate.');
            }
            // เรียก console.log() โดยส่ง “Account 025 upgrade preserved all application-table row coun”
            console.log('Account 025 upgrade preserved all application-table row counts.');
        }
        // ถ้า LOCAL_UPGRADE เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (LOCAL_UPGRADE) {
            // เก็บ ค่าที่เลือกตามเงื่อนไข LOCAL_UPGRADE.baseline เท่ากับ “025” ไว้ใน baselineCount
            const baselineCount = LOCAL_UPGRADE.baseline === '025' ? 25 : 15;
            // เก็บ ค่าที่เลือกตามเงื่อนไข LOCAL_UPGRADE.baseline เท่ากับ “025” ไว้ใน expectedUpgradeCount
            const expectedUpgradeCount = LOCAL_UPGRADE.baseline === '025'
                ? (migration026RecoveryState.migration026Recorded ? 0 : 1)
                : migrations.length - baselineCount;
            // ถ้า count ไม่เท่ากับ expectedUpgradeCount ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (count !== expectedUpgradeCount) throw new Error(`Unexpected local-upgrade migration count: ${count}`);
            // เรียก assertAccountSchema() เพื่อตรวจว่าตารางบัญชีมีโครงสร้างที่ส่วนบัญชีต้องใช้ ก่อนทำคำสั่งถัดไป
            await assertAccountSchema(connection, migrations);
            // เก็บ ค่าที่เลือกตามเงื่อนไข LOCAL_UPGRADE.baseline เท่ากับ “025” ไว้ใน after
            const after = LOCAL_UPGRADE.baseline === '025'
                ? await snapshotTables(connection, ACCOUNT_TABLES)
                : await snapshotOriginalCounts(connection);
            // ถ้า JSON.stringify(originalCounts) ไม่เท่ากับ JSON.stringify(after) ให้ทำคำสั่งในเงื่อนไขนี้
            if (JSON.stringify(originalCounts) !== JSON.stringify(after)) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw new Error('Original table row counts changed. Stop and investigate before using this database.');
            }
            // เรียก console.log() โดยส่ง `Original ${baselineCount} migration baseline application-table row counts unchanged.`
            console.log(`Original ${baselineCount} migration baseline application-table row counts unchanged.`);
            // เรียก console.log() โดยส่ง “Local upgrade schema and migration history PASS.”
            console.log('Local upgrade schema and migration history PASS.');
        }
        // เรียก console.log() โดยส่ง `Done. New migrations: ${count}`
        console.log(`Done. New migrations: ${count}`);
        // เรียก console.log() โดยส่ง `Total available: ${migrations.length}`
        console.log(`Total available: ${migrations.length}`);
    } finally {
        // ถ้า connection เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (connection) {
            // ถ้า locked เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (locked) {
                // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
                try {
                    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                    await connection.query(
                        'SELECT RELEASE_LOCK(?)',
                        [lockName]
                    );
                } catch (error) {
                    // เรียก console.error() โดยส่ง “Lock release warning:”, error.message
                    console.error('Lock release warning:', error.message);
                }
            }

            // เรียก connection.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await connection.end();
        }
    }
}

runMigrations().catch(error => {
    // เก็บ ค่า process.env.DB_PASSWORD ไว้ใน secret
    const secret = process.env.DB_PASSWORD;
    // เก็บ ค่าที่เลือกตามเงื่อนไข secret เป็นจริงหรือมีค่า ไว้ใน message
    const message = secret ? String(error.message).split(secret).join('[REDACTED]') : error.message;
    // เรียก console.error() โดยส่ง “Migration failed:”, message
    console.error('Migration failed:', message);
    // เรียก console.error() โดยส่ง “Check the database state before retrying.”
    console.error(
        'Check the database state before retrying.'
    );
    // เก็บ 1 ไว้ใน process.exitCode
    process.exitCode = 1;
});
