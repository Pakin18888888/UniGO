// สารบัญฟังก์ชันในไฟล์นี้
// อ่านข้อมูลและเรียก API
//   loadApplicationConfig, readSchema
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   migrationFiles, classifyObjects, authorizedFreshMode, serverIdentity
//   runFreshMigration, runApprovedCatalogSeeds, prepareDatabase
// ตรวจข้อมูลและสิทธิ์
//   validateHistory, verifyCatalog
// เหตุการณ์และการเปิดปิดหน้าต่าง
//   startupTarget

// เตรียมและตรวจฐานข้อมูลสำหรับ initialize-database
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const compatibility = require('./mariadb-compatibility');
const { readRequiredCapabilities } = require('./schema-compatibility');

const BACKEND_DIR = path.resolve(__dirname, '..');
const PROJECT_DIR = path.resolve(BACKEND_DIR, '..');
const MIGRATIONS_DIR = path.join(PROJECT_DIR, 'database', 'migrations-mariadb');
const SEED_FILES = [
    ['universities.sql', '701cf8fa3c40614c159896e62041739445e49b23b428b57295476e4c5ed9e925'],
    ['exams.sql', '563364fd0bd0de132621f0e160f2d351266c9271dc1b47b33572649f185d3930']
];
const EXPECTED_TABLE_COUNT = 26;
const EXPECTED_PK_COUNT = 26;
const EXPECTED_FK_COUNT = 30;
const EXPECTED_MIGRATION_COUNT = 26;
const { classifyMariaDbVersion, assertMariaDbVersion } = compatibility;

// อ่านค่าตั้งต้นที่ใช้เปิดแอปและเชื่อมฐานข้อมูล
function loadApplicationConfig() {
    // ถ้า process.env.UNIGO_ISOLATED_TEST ไม่เท่ากับ “1” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.UNIGO_ISOLATED_TEST !== '1') dotenv.config({ path: path.join(BACKEND_DIR, '.env.app') });
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน required
    const required = ['APP_DB_HOST', 'APP_DB_PORT', 'APP_DB_USER', 'APP_DB_PASSWORD', 'APP_DB_NAME'];
    // อ่าน required ทีละรายการแล้วทำคำสั่งในลูป
    for (const name of required) {
        // ถ้า process.env[name] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!process.env[name]) throw new Error(`Missing application configuration: ${name}`);
    }
}

// อ่านรายชื่อไฟล์ปรับโครงสร้างฐานข้อมูล
function migrationFiles() {
    // เก็บ เรียงลำดับ fs.readdirSync(MIGRATIONS_DIR).filter(name => name.endsWith('.sql')) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน files
    const files = fs.readdirSync(MIGRATIONS_DIR).filter(name => name.endsWith('.sql')).sort();
    // ถ้า files.length ไม่เท่ากับ EXPECTED_MIGRATION_COUNT ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (files.length !== EXPECTED_MIGRATION_COUNT) throw new Error('Expected MariaDB migrations 001–026. Review migration files before startup.');
    // ทำคำสั่งด้านในทีละรายการของ files
    files.forEach((file, index) => {
        // เรียก String(index + 1).padStart() โดยส่ง 3, “0” แล้วเก็บผลไว้ใน expected
        const expected = String(index + 1).padStart(3, '0');
        // ถ้า index === 25 ? file !== '026_add_portfolio_university_and_cover.sql' : !new RegExp(`^${expected เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (index === 25 ? file !== '026_add_portfolio_university_and_cover.sql' :
            !new RegExp(`^${expected}_create_[a-z][a-z0-9_]*\\.sql$`).test(file)) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(`Unexpected migration filename/order: ${file}`);
        }
    });
    // ส่ง แปลงแต่ละรายการใน files แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return files.map(file => ({
        file,
        checksum: crypto.createHash('sha256').update(fs.readFileSync(path.join(MIGRATIONS_DIR, file))).digest('hex')
    }));
}

// แยกประเภทตารางและองค์ประกอบในฐานข้อมูล
function classifyObjects(objects, migrations) {
  // ค่าที่รับมา: objects / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // ถ้า objects.length เท่ากับ 0 ให้ส่ง 'EMPTY' กลับไปทันที
    if (objects.length === 0) return 'EMPTY';
    // เก็บ เรียงลำดับ objects.filter(row => row.type === 'BASE TABLE').map(row => row.name) ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน names
    const names = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    // เก็บ เรียงลำดับ [ 'schema_migrations', ...migrations.slice(0, 25).map(item => item.file.match(/^\d{3}_create_(. ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน expectedNames
    const expectedNames = [
        'schema_migrations', ...migrations.slice(0, 25).map(item => item.file.match(/^\d{3}_create_(.+)\.sql$/)[1])
    ].sort();
    // ถ้า objects.some(row => row.type !== 'BASE TABLE') เป็นจริงหรือมีค่า หรือ JSON.stringify(names) ไม่เท่ากับ JSON.stringify(expectedNames) ให้ทำคำสั่งในเงื่อนไขนี้
    if (objects.some(row => row.type !== 'BASE TABLE') || JSON.stringify(names) !== JSON.stringify(expectedNames)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Database schema is partial or incompatible; no automatic repair was attempted. See README recovery steps.');
    }
    // ส่ง “HAS_SCHEMA” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return 'HAS_SCHEMA';
}

// ตรวจประวัติการปรับโครงสร้างให้ตรงกับไฟล์ที่มี
function validateHistory(history, migrations) {
  // ค่าที่รับมา: history / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน expectedHistory
    const expectedHistory = new Map(migrations.map(item => [item.file, item.checksum]));
    // ถ้า history.length ไม่เท่ากับ EXPECTED_MIGRATION_COUNT หรือ history.some(row => expectedHistory.get(row.file_name) !== row.checksum) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length !== EXPECTED_MIGRATION_COUNT || history.some(row => expectedHistory.get(row.file_name) !== row.checksum)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration history is incomplete or checksum verification failed; no automatic repair was attempted.');
    }
}

// ตรวจว่าอนุญาตให้เริ่มฐานข้อมูลใหม่หรือไม่
function authorizedFreshMode(env) {
  // ค่าที่รับมา: env

    // เก็บ env.UNIGO_ISOLATED_TEST === '1' ไว้ใน isolated
    const isolated = env.UNIGO_ISOLATED_TEST === '1';
    // เก็บ ค่าที่เลือกตามเงื่อนไข isolated เป็นจริงหรือมีค่า ไว้ใน database
    const database = isolated ? 'unigo_account_test' : 'unigo_db';
    // เก็บ ค่าที่เลือกตามเงื่อนไข isolated เป็นจริงหรือมีค่า ไว้ใน authorized
    const authorized = isolated
        ? env.NODE_ENV === 'test' && env.UNIGO_INITIALIZE_ISOLATED_TEST === '1' && env.MIGRATION_DB_NAME === database
        : env.NODE_ENV === 'development' && env.UNIGO_AUTO_INIT_EMPTY_DB === '1' &&
          env.MIGRATION_DB_NAME === database;
    // เก็บ ผลตรวจเงื่อนไข env.MIGRATION_DB_USER === 'unigo_migrator' && env.MIGRATION_DB_HOST === '127.0.0.1' && Boolean( และ Number.isInteger(Number(env.MIGRATION_DB_PORT)) และ Number(env.MIGRATION_DB_PORT) ไม่น้อยกว่า 1 และ Number(env.MIGRATION_DB_PORT) ไม่เกิน 65535 ไว้ใน migrationCredentialsValid
    const migrationCredentialsValid = env.MIGRATION_DB_USER === 'unigo_migrator' &&
        env.MIGRATION_DB_HOST === '127.0.0.1' && Boolean(env.MIGRATION_DB_PASSWORD) &&
        Number.isInteger(Number(env.MIGRATION_DB_PORT)) && Number(env.MIGRATION_DB_PORT) >= 1 && Number(env.MIGRATION_DB_PORT) <= 65535;
    // ถ้า authorized เป็นค่าว่างหรือ false หรือ migrationCredentialsValid เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!authorized || !migrationCredentialsValid) return null;
    // ส่ง ค่าที่เลือกตามเงื่อนไข isolated เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return isolated ? 'fresh-account' : 'fresh-main-install';
}

// เลือกโหมดเริ่มระบบจากค่าที่กำหนด
function startupTarget() {
    // ถ้า process.env.UNIGO_ISOLATED_TEST เท่ากับ “1” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.UNIGO_ISOLATED_TEST === '1') {
        // ถ้า process.env.NODE_ENV !== 'test' หรือ process.env.UNIGO_INITIALIZE_ISOLATED_TEST !== '1' หรือ process.env.APP_DB_NAME ไม่เท่ากับ “unigo_account_test” หรือ process.env.APP_DB_USER ไม่เท่ากับ “unigo_media_test” ให้ทำคำสั่งในเงื่อนไขนี้
        if (process.env.NODE_ENV !== 'test' || process.env.UNIGO_INITIALIZE_ISOLATED_TEST !== '1' ||
            process.env.APP_DB_NAME !== 'unigo_account_test' || process.env.APP_DB_USER !== 'unigo_media_test') {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Isolated initialization requires explicit test mode and unigo_account_test/unigo_media_test.');
        }
        // ส่ง ออบเจ็กต์ที่รวม database, account, isolated กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { database: 'unigo_account_test', account: 'unigo_media_test', isolated: true };
    }
    // ถ้า process.env.APP_DB_NAME ไม่เท่ากับ “unigo_db” หรือ process.env.APP_DB_USER ไม่เท่ากับ “unigo_app” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.env.APP_DB_NAME !== 'unigo_db' || process.env.APP_DB_USER !== 'unigo_app') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Startup requires the configured unigo_app connection to unigo_db.');
    }
    // ส่ง ออบเจ็กต์ที่รวม database, account, isolated กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { database: 'unigo_db', account: 'unigo_app', isolated: false };
}

// อ่านข้อมูลเซิร์ฟเวอร์ฐานข้อมูลที่กำลังเชื่อมต่อ
async function serverIdentity(connection, expectedDb) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / expectedDb

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[row]]
    const [[row]] = await connection.query('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
    // เรียก startupTarget() เพื่อเลือกโหมดเริ่มระบบจากค่าที่กำหนด แล้วเก็บผลไว้ใน target
    const target = startupTarget();
    // ถ้า row.db !== expectedDb หรือ row.db !== target.database หรือ row.account.split('@')[0] ไม่เท่ากับ target.account หรือ classifyMariaDbVersion(row.version).status เท่ากับ “UNSUPPORTED” ให้ทำคำสั่งในเงื่อนไขนี้
    if (row.db !== expectedDb || row.db !== target.database || row.account.split('@')[0] !== target.account ||
        classifyMariaDbVersion(row.version).status === 'UNSUPPORTED') {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`Database identity rejected: expected existing database ${target.database}, account ${target.account}, and a MariaDB server. No migration was executed.`);
    }
    // ส่งค่าใน row กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return row;
}

// อ่านโครงสร้างตารางเพื่อใช้ตรวจสอบ
async function readSchema(connection, migrations) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / migrations = ชุดปรับโครงสร้างฐานข้อมูล

    // เก็บ ค่า process.env.APP_DB_NAME ไว้ใน database
    const database = process.env.APP_DB_NAME;
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [objects]
    const [objects] = await connection.execute(
        'SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [database]
    );
    // เรียก classifyObjects() เพื่อแยกประเภทตารางและองค์ประกอบในฐานข้อมูล แล้วเก็บผลไว้ใน state
    const state = classifyObjects(objects, migrations);
    // ถ้า state เท่ากับ “EMPTY” ให้ส่ง { state, objects } กลับไปทันที
    if (state === 'EMPTY') return { state, objects };

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [history]
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations ORDER BY file_name');
    // เรียก validateHistory() เพื่อตรวจประวัติการปรับโครงสร้างให้ตรงกับไฟล์ที่มี
    validateHistory(history, migrations);
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[counts]]
    const [[counts]] = await connection.execute(
        `SELECT
           (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE') AS tables_count,
           (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk_count,
           (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk_count`,
        [database, database, database]
    );
    // ถ้า Number(counts.tables_count) ไม่เท่ากับ EXPECTED_TABLE_COUNT หรือ Number(counts.pk_count) ไม่เท่ากับ EXPECTED_PK_COUNT หรือ Number(counts.fk_count) ไม่เท่ากับ EXPECTED_FK_COUNT ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(counts.tables_count) !== EXPECTED_TABLE_COUNT || Number(counts.pk_count) !== EXPECTED_PK_COUNT || Number(counts.fk_count) !== EXPECTED_FK_COUNT) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`Schema count mismatch: tables=${counts.tables_count}, PK=${counts.pk_count}, FK=${counts.fk_count}.`);
    }
    // รอเรียก readRequiredCapabilities() โดยส่ง connection, database และรอให้เสร็จ แล้วเก็บผลไว้ใน capabilities
    const capabilities = await readRequiredCapabilities(connection, database);
    // ส่ง ออบเจ็กต์ที่รวม state, objects, history, counts, capabilities กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { state: 'READY', objects, history, counts, capabilities };
}

// ตรวจชุดข้อมูลมหาวิทยาลัย คณะ และหลักสูตร
async function verifyCatalog(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[rows]]
    const [[rows]] = await connection.query('SELECT (SELECT COUNT(*) FROM universities) AS universities, (SELECT COUNT(*) FROM exams) AS exams');
    // ถ้า Number(rows.universities) น้อยกว่า 1 หรือ Number(rows.exams) น้อยกว่า 1 ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(rows.universities) < 1 || Number(rows.exams) < 1) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Schema is valid but required catalog data is missing. No seed was re-imported; review the catalog recovery procedure.');
    }
    // ส่งค่าใน rows กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows;
}

// ปรับโครงสร้างสำหรับฐานข้อมูลใหม่ตามลำดับ
function runFreshMigration() {
    // เก็บ ค่า process.env ไว้ใน env
    const env = process.env;
    // เก็บ env.UNIGO_ISOLATED_TEST === '1' ไว้ใน isolated
    const isolated = env.UNIGO_ISOLATED_TEST === '1';
    // เก็บ ค่าที่เลือกตามเงื่อนไข isolated เป็นจริงหรือมีค่า ไว้ใน database
    const database = isolated ? 'unigo_account_test' : 'unigo_db';
    // เรียก authorizedFreshMode() เพื่อตรวจว่าอนุญาตให้เริ่มฐานข้อมูลใหม่หรือไม่ แล้วเก็บผลไว้ใน migrationMode
    const migrationMode = authorizedFreshMode(env);
    // ถ้า migrationMode เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!migrationMode) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`The existing database ${database} is empty. For local development, set UNIGO_AUTO_INIT_EMPTY_DB=1 and configure MIGRATION_DB_* for unigo_migrator targeting ${database}. No database, user or grants were created.`);
    }

    // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Promise((resolve, reject) => {
        // เรียก spawn() โดยส่ง process.execPath, [path.join(__dirname, 'migrate.js')], { cwd: BACKEND_DIR, windowsHide: true, stdio: 'inherit', env: { ...env, NODE_ENV: isolated ? 't แล้วเก็บผลไว้ใน child
        const child = spawn(process.execPath, [path.join(__dirname, 'migrate.js')], {
            cwd: BACKEND_DIR,
            windowsHide: true,
            stdio: 'inherit',
            env: {
                ...env,
                NODE_ENV: isolated ? 'test' : 'development',
                UNIGO_MIGRATION_TEST_MODE: migrationMode,
                DB_DIALECT: 'mariadb',
                DB_HOST: env.MIGRATION_DB_HOST,
                DB_PORT: env.MIGRATION_DB_PORT,
                DB_USER: env.MIGRATION_DB_USER,
                DB_PASSWORD: env.MIGRATION_DB_PASSWORD,
                DB_NAME: database,
                DB_MIGRATION_TARGET: database,
                UNIGO_AUTO_INIT_EMPTY_DB: isolated ? undefined : env.UNIGO_AUTO_INIT_EMPTY_DB
            }
        });
        // ผูกฟังก์ชันไว้รับเหตุการณ์ “error” จาก child
        child.once('error', reject);
        // ผูกฟังก์ชันไว้รับเหตุการณ์ “exit” จาก child
        child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Fresh migration runner exited with code ${code}. Inspect migration state before retrying.`)));
    });
}

// เพิ่มชุดข้อมูลตั้งต้นที่อนุญาตให้ใช้กับระบบ
async function runApprovedCatalogSeeds() {
    // เก็บ ออบเจ็กต์ที่รวม host, port, user, password, database, charset และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน options
    const options = {
        host: process.env.APP_DB_HOST,
        port: Number(process.env.APP_DB_PORT),
        user: process.env.APP_DB_USER,
        password: process.env.APP_DB_PASSWORD,
        database: process.env.APP_DB_NAME,
        charset: 'utf8mb4',
        multipleStatements: true
    };
    // รอเรียก mysql.createConnection() โดยส่ง options และรอให้เสร็จ แล้วเก็บผลไว้ใน connection
    const connection = await mysql.createConnection(options);
    // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เรียก serverIdentity() เพื่ออ่านข้อมูลเซิร์ฟเวอร์ฐานข้อมูลที่กำลังเชื่อมต่อ ก่อนทำคำสั่งถัดไป
        await serverIdentity(connection, startupTarget().database);
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[existing]]
        const [[existing]] = await connection.query('SELECT (SELECT COUNT(*) FROM universities) AS universities, (SELECT COUNT(*) FROM exams) AS exams');
        // ถ้า Number(existing.universities) ไม่เท่ากับ 0 หรือ Number(existing.exams) ไม่เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (Number(existing.universities) !== 0 || Number(existing.exams) !== 0) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Fresh catalog seed phase expects empty university and exam catalogs. No seed SQL was run.');
        }
        // อ่าน SEED_FILES ทีละรายการแล้วทำคำสั่งในลูป
        for (const [filename, expectedHash] of SEED_FILES) {
            // รวมข้อความใน path โดยคั่นด้วย PROJECT_DIR แล้วเก็บไว้ใน filePath
            const filePath = path.join(PROJECT_DIR, 'database', 'seeds', filename);
            // เรียก fs.readFileSync() โดยส่ง filePath, “utf8” แล้วเก็บผลไว้ใน sql
            const sql = fs.readFileSync(filePath, 'utf8');
            // เรียก crypto.createHash('sha256').update(sql).digest() โดยส่ง “hex” แล้วเก็บผลไว้ใน actualHash
            const actualHash = crypto.createHash('sha256').update(sql).digest('hex');
            // ถ้า actualHash ไม่เท่ากับ expectedHash ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (actualHash !== expectedHash) throw new Error(`Approved seed checksum mismatch: ${filename}`);
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            await connection.query(sql);
        }
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [[catalog]]
        const [[catalog]] = await connection.query('SELECT (SELECT COUNT(*) FROM universities) AS universities, (SELECT COUNT(*) FROM exams) AS exams');
        // ถ้า Number(catalog.universities) น้อยกว่า 1 หรือ Number(catalog.exams) น้อยกว่า 1 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (Number(catalog.universities) < 1 || Number(catalog.exams) < 1) throw new Error('Catalog seed verification failed.');
    } finally {
        // เรียก connection.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.end();
    }
}

// เตรียมฐานข้อมูลและตรวจความพร้อมก่อนเปิดแอป
async function prepareDatabase() {
    // เรียก loadApplicationConfig() เพื่ออ่านค่าตั้งต้นที่ใช้เปิดแอปและเชื่อมฐานข้อมูล
    loadApplicationConfig();
    // เรียก startupTarget() เพื่อเลือกโหมดเริ่มระบบจากค่าที่กำหนด แล้วเก็บผลไว้ใน target
    const target = startupTarget();
    // เรียก migrationFiles() เพื่ออ่านรายชื่อไฟล์ปรับโครงสร้างฐานข้อมูล แล้วเก็บผลไว้ใน migrations
    const migrations = migrationFiles();
    // เก็บ ออบเจ็กต์ที่รวม host, port, user, password, database, charset ไว้ใน connectionOptions
    const connectionOptions = {
        host: process.env.APP_DB_HOST,
        port: Number(process.env.APP_DB_PORT),
        user: process.env.APP_DB_USER,
        password: process.env.APP_DB_PASSWORD,
        database: process.env.APP_DB_NAME,
        charset: 'utf8mb4'
    };
    // เตรียมตัวแปร connection ไว้รับค่าภายหลัง
    let connection;
    // เก็บ false ไว้ใน initialized
    let initialized = false;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เก็บ ผลจาก เรียก mysql.createConnection() โดยส่ง connectionOptions และรอให้เสร็จ ไว้ใน connection
        connection = await mysql.createConnection(connectionOptions);
        // รอเรียก serverIdentity() เพื่ออ่านข้อมูลเซิร์ฟเวอร์ฐานข้อมูลที่กำลังเชื่อมต่อ แล้วเก็บผลไว้ใน identity
        const identity = await serverIdentity(connection, target.database);
        // เรียก classifyMariaDbVersion() โดยส่ง identity.version แล้วเก็บผลไว้ใน versionPolicy
        const versionPolicy = classifyMariaDbVersion(identity.version);
        // ถ้า versionPolicy.status ไม่เท่ากับ “RUNTIME_VERIFIED” ให้ทำคำสั่งในเงื่อนไขนี้
        if (versionPolicy.status !== 'RUNTIME_VERIFIED') {
            // เรียก console.warn() โดยส่ง `MariaDB compatibility warning: ${versionPolicy.version || 'unknown version'} is not runtime-ve
            console.warn(`MariaDB compatibility warning: ${versionPolicy.version || 'unknown version'} is not runtime-verified for this project. Startup will validate required capabilities; initialization will stop on the first incompatible migration.`);
        }
        // รอเรียก readSchema() เพื่ออ่านโครงสร้างตารางเพื่อใช้ตรวจสอบ แล้วเก็บผลไว้ใน schema
        let schema = await readSchema(connection, migrations);
        // ถ้า schema.state เท่ากับ “EMPTY” ให้ทำคำสั่งในเงื่อนไขนี้
        if (schema.state === 'EMPTY') {
            // เรียก assertMariaDbVersion() โดยส่ง identity.version, “Fresh database migration”
            assertMariaDbVersion(identity.version, 'Fresh database migration');
            // เรียก connection.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await connection.end();
            // เก็บ null ไว้ใน connection
            connection = null;
            // เรียก runFreshMigration() เพื่อปรับโครงสร้างสำหรับฐานข้อมูลใหม่ตามลำดับ ก่อนทำคำสั่งถัดไป
            await runFreshMigration();
            // เก็บ true ไว้ใน initialized
            initialized = true;
            // เก็บ ผลจาก เรียก mysql.createConnection() โดยส่ง connectionOptions และรอให้เสร็จ ไว้ใน connection
            connection = await mysql.createConnection(connectionOptions);
            // เรียก serverIdentity() เพื่ออ่านข้อมูลเซิร์ฟเวอร์ฐานข้อมูลที่กำลังเชื่อมต่อ ก่อนทำคำสั่งถัดไป
            await serverIdentity(connection, target.database);
            // เก็บ ผลจาก เรียก readSchema() เพื่ออ่านโครงสร้างตารางเพื่อใช้ตรวจสอบ ไว้ใน schema
            schema = await readSchema(connection, migrations);
            // ถ้า schema.state ไม่เท่ากับ “READY” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (schema.state !== 'READY') throw new Error('Fresh migration did not produce a verified schema.');
        }
        // ถ้า initialized เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (initialized) {
            // เรียก connection.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await connection.end();
            // เก็บ null ไว้ใน connection
            connection = null;
            // เรียก runApprovedCatalogSeeds() เพื่อเพิ่มชุดข้อมูลตั้งต้นที่อนุญาตให้ใช้กับระบบ ก่อนทำคำสั่งถัดไป
            await runApprovedCatalogSeeds();
            // เก็บ ผลจาก เรียก mysql.createConnection() โดยส่ง connectionOptions และรอให้เสร็จ ไว้ใน connection
            connection = await mysql.createConnection(connectionOptions);
            // เรียก serverIdentity() เพื่ออ่านข้อมูลเซิร์ฟเวอร์ฐานข้อมูลที่กำลังเชื่อมต่อ ก่อนทำคำสั่งถัดไป
            await serverIdentity(connection, target.database);
            // เก็บ ผลจาก เรียก readSchema() เพื่ออ่านโครงสร้างตารางเพื่อใช้ตรวจสอบ ไว้ใน schema
            schema = await readSchema(connection, migrations);
        }
        // รอเรียก verifyCatalog() เพื่อตรวจชุดข้อมูลมหาวิทยาลัย คณะ และหลักสูตร แล้วเก็บผลไว้ใน catalog
        const catalog = await verifyCatalog(connection);
        // เรียก console.log() โดยส่ง `Startup preflight: Database READY (${target.database})`
        console.log(`Startup preflight: Database READY (${target.database})`);
        // เรียก console.log() โดยส่ง `Startup preflight: MariaDB ${identity.version}; ${schema.counts.tables_count} tables, ${schema
        console.log(`Startup preflight: MariaDB ${identity.version}; ${schema.counts.tables_count} tables, ${schema.counts.pk_count} PK, ${schema.counts.fk_count} FK, ${schema.history.length} migrations verified`);
        // ถ้า versionPolicy.status เท่ากับ “RUNTIME_VERIFIED” ให้ทำคำสั่งในเงื่อนไขนี้
        if (versionPolicy.status === 'RUNTIME_VERIFIED') console.log(`Startup compatibility: MariaDB ${versionPolicy.version} runtime-verified; required schema capabilities verified`);
        // เรียก console.log() โดยส่ง `Startup preflight: Catalog READY (${catalog.universities} universities, ${catalog.exams} exams
        console.log(`Startup preflight: Catalog READY (${catalog.universities} universities, ${catalog.exams} exams)`);
        // ถ้า initialized เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (initialized) console.log('Startup preflight: Approved catalog seeds imported and verified');
        // ส่ง ออบเจ็กต์ที่รวม initialized, schema กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { initialized, schema };
    } catch (error) {
        // ถ้า error เป็นจริงหรือมีค่า และ error.code เท่ากับ “ER_BAD_DB_ERROR” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error && error.code === 'ER_BAD_DB_ERROR') {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Configured database does not exist. Create unigo_db manually in phpMyAdmin; startup never creates databases.');
        }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // ถ้า connection เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (connection) await connection.end();
    }
}

module.exports = {
    prepareDatabase, classifyObjects, validateHistory, authorizedFreshMode,
    ...compatibility
};

if (require.main === module) {
    prepareDatabase().catch(error => {
        // เรียก console.error() โดยส่ง “Database initialization failed:”, error.message
        console.error('Database initialization failed:', error.message);
        // เก็บ 1 ไว้ใน process.exitCode
        process.exitCode = 1;
    });
}
