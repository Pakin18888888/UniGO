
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

function resolveMigrationDirectory() {
    const requestedDirectory = process.env.DB_MIGRATION_DIRECTORY;

    if (!requestedDirectory) {
        return path.resolve(
            __dirname,
            DB_DIALECT === 'mariadb'
                ? '../../database/migrations-mariadb'
                : '../../database/migrations'
        );
    }

    // A custom directory is available only to the isolated upgrade test.
    // Normal db:migrate behavior continues to use the checked-in directory.
    if (
        process.env.UNIGO_MIGRATION_TEST_MODE !== 'upgrade' ||
        process.env.NODE_ENV !== 'test' ||
        DB_DIALECT !== 'mariadb' ||
        DB_NAME !== 'unigo_upgrade_test' ||
        DB_TARGET !== DB_NAME
    ) {
        throw new Error('Custom migration directories are restricted to the isolated upgrade test.');
    }

    const resolvedDirectory = fs.realpathSync(path.resolve(requestedDirectory));
    const tempDirectory = fs.realpathSync(os.tmpdir());
    const relativeDirectory = path.relative(tempDirectory, resolvedDirectory);

    if (
        !relativeDirectory ||
        relativeDirectory === '..' ||
        relativeDirectory.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relativeDirectory)
    ) {
        throw new Error('Upgrade-test migrations must be inside a dedicated temporary directory.');
    }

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
function validateConfig() {
    if (
        !DB_NAME ||
        !(LOCAL_UPGRADE ? DB_NAME === LOCAL_UPGRADE.database :
            (FRESH_MAIN_INSTALL ? DB_NAME === 'unigo_db' : MIGRATION_TARGETS.has(DB_NAME))) ||
        DB_NAME !== DB_TARGET
    ) {
        throw new Error(
            'Unsafe database target. Check DB_NAME and DB_MIGRATION_TARGET.'
        );
    }

    if (process.env.NODE_ENV === 'production') {
        throw new Error(
            'Production migrations are disabled in this runner.'
        );
    }

    if (FRESH_MAIN_INSTALL && (
        process.env.NODE_ENV !== 'development' || DB_NAME !== 'unigo_db' ||
        DB_TARGET !== DB_NAME || DB_DIALECT !== 'mariadb' ||
        process.env.DB_HOST !== '127.0.0.1' || process.env.DB_USER !== 'unigo_migrator' ||
        !process.env.DB_PASSWORD || process.env.UNIGO_AUTO_INIT_EMPTY_DB !== '1' ||
        !Number.isInteger(Number(process.env.DB_PORT)) ||
        Number(process.env.DB_PORT) < 1 || Number(process.env.DB_PORT) > 65535
    )) {
        throw new Error('Fresh main install requires local MariaDB, UNIGO_AUTO_INIT_EMPTY_DB=1, an empty unigo_db target and the dedicated unigo_migrator account.');
    }

    if (!process.env.DB_USER || /^(root|unigo_app)$/i.test(process.env.DB_USER)) {
        throw new Error('A dedicated isolated migration account is required.');
    }

    if (ACCOUNT_TEST || DB_NAME === 'unigo_account_test') {
        if (!ACCOUNT_TEST || DB_NAME !== 'unigo_account_test' ||
            process.env.NODE_ENV !== 'test' || DB_DIALECT !== 'mariadb' ||
            process.env.DB_HOST !== '127.0.0.1' ||
            process.env.DB_USER !== 'unigo_migrator' || !process.env.DB_PASSWORD ||
            process.env.DB_MIGRATION_DIRECTORY ||
            !Number.isInteger(Number(process.env.DB_PORT)) ||
            Number(process.env.DB_PORT) < 1 || Number(process.env.DB_PORT) > 65535) {
            throw new Error('Account-test mode requires explicit local isolated MariaDB settings and unigo_migrator.');
        }
    }

    if (LOCAL_UPGRADE) {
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
            throw new Error('Local upgrade requires explicit matching target, mode, account, confirmation and local MariaDB settings.');
        }
    }

    if (!['mysql', 'mariadb'].includes(DB_DIALECT)) {
        throw new Error('Unsupported DB_DIALECT.');
    }
}

function checksum(content) {
    return crypto
        .createHash('sha256')
        .update(content)
        .digest('hex');
}

// Read and validate migration files.
function loadMigrations() {
    const files = fs.readdirSync(MIGRATION_DIR)
        .filter(name => name.endsWith('.sql'))
        .sort();

    if (files.length < INITIAL_TABLES.length) {
        throw new Error('Expected at least 15 migrations.');
    }

    return files.map((file, index) => {
        const expectedNumber = String(index + 1).padStart(3, '0');

        const sql = fs.readFileSync(
            path.join(MIGRATION_DIR, file),
            'utf8'
        );

        if (file === MIGRATION_026_FILE) {
            if (DB_DIALECT !== 'mariadb' || index !== 25) {
                throw new Error('Migration 026 is supported only as migration 026 in the MariaDB directory.');
            }
            const statements = sql.replace(/\r\n/g, '\n').trim().split(';').map(part => part.trim()).filter(Boolean);
            const expectedStatements = migration026.OPERATIONS.map(operation => operation.sql.replace(/\r\n/g, '\n').replace(/;$/, '').trim());
            if (statements.length !== expectedStatements.length ||
                statements.some((statement, statementIndex) => statement !== expectedStatements[statementIndex])) {
                throw new Error('Migration 026 SQL does not exactly match its controlled operation definitions.');
            }
            return { file, table: null, sql, hash: checksum(sql), special: 'portfolio-026' };
        }

        const match = file.match(
            /^(\d{3})_create_([a-z][a-z0-9_]*)\.sql$/
        );

        if (!match || match[1] !== expectedNumber) {
            throw new Error(`Invalid migration order: ${file}`);
        }

        const table = match[2];

        if (
            index < INITIAL_TABLES.length &&
            table !== INITIAL_TABLES[index]
        ) {
            throw new Error(`Unexpected table in ${file}`);
        }

        // Current migrations each contain one CREATE TABLE.
        const withoutComments = sql
            .replace(/^\s*--.*$/gm, '')
            .trim();

        const statements = withoutComments
            .split(';')
            .map(part => part.trim())
            .filter(Boolean);

        if (statements.length !== 1) {
            throw new Error(
                `Expected exactly one SQL statement: ${file}`
            );
        }

        const createMatch = statements[0].match(
            /^CREATE\s+TABLE\s+`?([a-z][a-z0-9_]*)`?\s*\(/i
        );

        if (!createMatch || createMatch[1] !== table) {
            throw new Error(
                `CREATE TABLE does not match filename: ${file}`
            );
        }

        return {
            file,
            table,
            sql,
            hash: checksum(sql)
        };
    });
}

async function getTables(connection) {
    const [rows] = await connection.execute(
        `SELECT TABLE_NAME AS name
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ?
       AND TABLE_TYPE = 'BASE TABLE'`,
        [DB_NAME]
    );

    return new Set(rows.map(row => row.name));
}

const ACCOUNT_TABLES = [...INITIAL_TABLES,
    'universities', 'faculties', 'programs', 'admission_details',
    'exam_categories', 'exams', 'chat_rooms', 'chat_participants',
    'chat_messages', 'email_change_tokens'
];

async function getSchemaObjects(connection) {
    const [rows] = await connection.execute(
        'SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
        [DB_NAME]
    );
    return rows;
}

async function getMigration026Metadata(connection) {
    const [columns] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
                IS_NULLABLE AS nullable
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('faculties', 'portfolios', 'profiles')`, [DB_NAME]
    );
    const [indexes] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, INDEX_NAME AS indexName, NON_UNIQUE AS nonUnique,
                SEQ_IN_INDEX AS position, COLUMN_NAME AS columnName
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN ('faculties', 'portfolios')
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`, [DB_NAME]
    );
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
    const [checkRows] = await connection.execute(
        `SELECT tc.TABLE_NAME AS tableName, tc.CONSTRAINT_NAME AS constraintName,
                cc.CHECK_CLAUSE AS checkClause
         FROM information_schema.TABLE_CONSTRAINTS AS tc
         JOIN information_schema.CHECK_CONSTRAINTS AS cc
           ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
         WHERE tc.CONSTRAINT_SCHEMA = ? AND tc.TABLE_NAME = 'portfolios'
           AND tc.CONSTRAINT_TYPE = 'CHECK'`, [DB_NAME]
    );

    const columnMap = new Map(columns.map(row => [
        `${row.tableName}.${row.columnName}`,
        { columnType: row.columnType, nullable: row.nullable }
    ]));
    const indexGroups = new Map();
    for (const row of indexes) {
        const key = `${row.tableName}.${row.indexName}`;
        if (!indexGroups.has(key)) indexGroups.set(key, { unique: Number(row.nonUnique) === 0, columns: [] });
        indexGroups.get(key).columns[Number(row.position) - 1] = row.columnName;
    }
    const groupedForeignKeys = new Map();
    for (const row of foreignKeyRows) {
        const key = `${row.tableName}.${row.constraintName}`;
        if (!groupedForeignKeys.has(key)) groupedForeignKeys.set(key, {
            columns: [], referencedTable: row.referencedTable, referencedColumns: [],
            deleteRule: row.deleteRule, updateRule: row.updateRule
        });
        const value = groupedForeignKeys.get(key);
        value.columns[Number(row.position) - 1] = row.columnName;
        value.referencedColumns[Number(row.position) - 1] = row.referencedColumn;
    }
    const checkMap = new Map(checkRows.map(row => [`${row.tableName}.${row.constraintName}`, row.checkClause]));
    return {
        getColumn: (table, name) => columnMap.get(`${table}.${name}`) || null,
        getIndex: (table, name) => indexGroups.get(`${table}.${name}`) || null,
        getForeignKey: (table, name) => groupedForeignKeys.get(`${table}.${name}`) || null,
        getCheck: (table, name) => checkMap.get(`${table}.${name}`) || null
    };
}

async function applyMigration026(connection) {
    let metadata = await getMigration026Metadata(connection);
    let states = migration026.inspectMigration(metadata);
    if (states.some(result => result.state === migration026.STATES.CONFLICTING)) {
        throw new Error('Migration 026 found conflicting schema; no further DDL was executed.');
    }
    for (let index = 0; index < migration026.OPERATIONS.length; index += 1) {
        const operation = migration026.OPERATIONS[index];
        const state = migration026.inspectOperation(operation, metadata);
        if (state === migration026.STATES.CONFLICTING) {
            throw new Error(`Migration 026 schema conflict at ${operation.id}; no further DDL was executed.`);
        }
        if (state === migration026.STATES.NOT_APPLIED) {
            console.log(`RUN: migration 026 operation ${index + 1}/${migration026.OPERATIONS.length}`);
            await connection.query(operation.sql);
            metadata = await getMigration026Metadata(connection);
            if (migration026.inspectOperation(operation, metadata) !== migration026.STATES.APPLIED_EXACTLY) {
                throw new Error(`Migration 026 operation verification failed: ${operation.id}. Migration remains unrecorded.`);
            }
        } else {
            console.log(`SKIP: migration 026 operation ${index + 1} already matches exactly`);
        }
    }
    states = migration026.inspectMigration(metadata);
    if (states.some(result => result.state !== migration026.STATES.APPLIED_EXACTLY)) {
        throw new Error('Migration 026 final schema verification failed; migration remains unrecorded.');
    }
}

async function assertAccountSchema(connection, migrations, label = 'Account-test') {
    const objects = await getSchemaObjects(connection);
    const expected = ['schema_migrations', ...ACCOUNT_TABLES].sort();
    const actual = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    if (objects.length !== expected.length || JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error('Integrated schema must contain exactly the expected 26 base tables.');
    }
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    if (history.length !== migrations.length || migrations.some(m => applied.get(m.file) !== m.hash)) {
        throw new Error('Account-test migration history is incomplete or has a checksum mismatch.');
    }
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    const expectedFk = migrations.some(m => m.special === 'portfolio-026') ? 30 : 28;
    if (Number(keys.pk) !== 26 || Number(keys.fk) !== expectedFk) {
        throw new Error(`Unexpected account-test keys: PK=${keys.pk}, FK=${keys.fk}.`);
    }
    console.log(`${label} schema PASS: 26 tables, 26 primary keys, ${expectedFk} foreign keys, ${migrations.length} migrations.`);
}

async function assertLocalUpgradeBaseline(connection, migrations) {
    const expected = ['schema_migrations', ...INITIAL_TABLES].sort();
    const objects = await getSchemaObjects(connection);
    const actual = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    if (objects.length !== expected.length || JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error('Local upgrade requires exactly the original 16 base tables. Stop and inspect; no writes made.');
    }
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    if (history.length !== 15 || migrations.slice(0, 15).some(m => applied.get(m.file) !== m.hash)) {
        throw new Error('Local upgrade requires exactly the original 15 matching migration checksums. No writes made.');
    }
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    if (Number(keys.pk) !== 16 || Number(keys.fk) !== 18) {
        throw new Error('Original schema must have 16 primary keys and 18 foreign keys. No writes made.');
    }
    const [[external]] = await connection.execute(
        `SELECT COUNT(*) AS n FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_SCHEMA IS NOT NULL
           AND REFERENCED_TABLE_SCHEMA <> ?`, [DB_NAME, DB_NAME]
    );
    if (Number(external.n) !== 0) throw new Error('Cross-database foreign keys found. No writes made.');
    console.log('Local upgrade baseline PASS: 16 tables, 15 matching migrations, 16 PK, 18 FK.');
}

async function verify025Or026State(connection, migrations) {
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    if (history.length === 25) {
        await assertAccount025Baseline(connection, migrations);
        console.log('Current-schema verification PASS: exact 025 baseline (read-only).');
        return;
    }
    if (history.length === 26) {
        await assertAccountSchema(connection, migrations);
        console.log('Current-schema verification PASS: exact 026 schema (read-only).');
        return;
    }
    // Report the checksum/history issue without exposing row values.
    if (history.some(row => !migrations.some(migration => migration.file === row.file_name && migration.hash === row.checksum))) {
        throw new Error('Current schema verification found unknown migration history or checksum mismatch.');
    }
    throw new Error(`Current schema verification expected 25 or 26 migration records; found ${history.length}.`);
}

async function snapshotOriginalCounts(connection) {
    const counts = {};
    for (const table of INITIAL_TABLES) {
        const [[row]] = await connection.query('SELECT COUNT(*) AS n FROM `' + table + '`');
        counts[table] = String(row.n);
    }
    return counts;
}

async function assertAccount025Baseline(connection, migrations) {
    const expectedTables = ['schema_migrations', ...ACCOUNT_TABLES].sort();
    const objects = await getSchemaObjects(connection);
    const actualTables = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    const baseMigrations = migrations.filter(migration => !migration.special);
    if (objects.length !== expectedTables.length || JSON.stringify(actualTables) !== JSON.stringify(expectedTables)) {
        throw new Error('Account upgrade requires exactly the isolated 025 schema. No writes made.');
    }
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    if (history.length !== 25 || baseMigrations.length !== 25 || baseMigrations.some(migration => applied.get(migration.file) !== migration.hash)) {
        throw new Error('Account upgrade requires exactly migrations 001–025 with matching checksums. No writes made.');
    }
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    if (Number(keys.pk) !== 26 || Number(keys.fk) !== 28) {
        throw new Error('Account upgrade baseline must have 26 PK and 28 FK. No writes made.');
    }
    return snapshotTables(connection, ACCOUNT_TABLES);
}

async function assertAccount025RecoveryState(connection, migrations, connectedDatabase) {
    const objects = await getSchemaObjects(connection);
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    const [[keys]] = await connection.execute(
        `SELECT SUM(CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk,
                SUM(CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk
         FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`, [DB_NAME]
    );
    const metadata = await getMigration026Metadata(connection);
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
    const counts = await snapshotTables(connection, ACCOUNT_TABLES);
    console.log(`Verified migration 026 recovery state: ${recovery.state}; PK=26, FK=${recovery.expectedForeignKeys}.`);
    return { ...recovery, counts };
}

async function snapshotTables(connection, tables) {
    const counts = {};
    for (const table of tables) {
        const [[row]] = await connection.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
        counts[table] = String(row.n);
    }
    return counts;
}

async function runMigrations() {
    validateConfig();

    // Preflight all files before any database changes.
    const migrations = loadMigrations();
    const applicationMigrations = migrations.filter(m => !m.special);
    const hasPortfolio026 = migrations.some(m => m.special === 'portfolio-026');
    if ((ACCOUNT_TEST || LOCAL_UPGRADE || FRESH_MAIN_INSTALL) && (applicationMigrations.length !== ACCOUNT_TABLES.length ||
        applicationMigrations.some((m, i) => m.table !== ACCOUNT_TABLES[i]) ||
        (DB_DIALECT === 'mariadb' && !hasPortfolio026))) {
        throw new Error('Account-test/local-upgrade mode requires migrations 001–025 and the controlled MariaDB migration 026.');
    }

    let connection;
    let locked = false;

    const lockName =
        'unigo_migrate_' +
        checksum(DB_NAME).slice(0, 24);

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: DB_NAME,
            multipleStatements: false
        });


        const [dbRows] = await connection.query(
            'SELECT DATABASE() AS db, VERSION() AS version, CURRENT_USER() AS account'
        );

        // ตรวจชื่อ Database
        if (dbRows[0].db !== DB_NAME) {
            throw new Error('Connected to the wrong database.');
        }

        // ตรวจว่าเป็น MariaDB จริงหรือไม่
        if (
            DB_DIALECT === 'mariadb' &&
            !/mariadb/i.test(dbRows[0].version)
        ) {
            throw new Error(
                'Wrong database server: expected MariaDB.'
            );
        }

        if (ACCOUNT_TEST || LOCAL_UPGRADE || FRESH_MAIN_INSTALL) {
            if (!isMariaDbVersion(dbRows[0].version) ||
                !/^unigo_migrator@(localhost|127\.0\.0\.1)$/i.test(dbRows[0].account)) {
                throw new Error('Migration requires a MariaDB server and the authorized local unigo_migrator account; the database target and migration history must also pass validation.');
            }
            console.log(`Verified account: ${dbRows[0].account}`);
        }
        console.log(`Database: ${dbRows[0].db}`);
        console.log(`Database Version: ${dbRows[0].version}`);


        // Prevent simultaneous migrations by two processes.
        const [lockRows] = await connection.query(
            'SELECT GET_LOCK(?, 10) AS acquired',
            [lockName]
        );

        if (lockRows[0].acquired !== 1) {
            throw new Error('Could not acquire migration lock.');
        }

        locked = true;

        const existingTables = await getTables(connection);
        const hasHistory = existingTables.has('schema_migrations');

        let originalCounts;
        let migration026RecoveryState;
        if (UPGRADE_ACCOUNT_TEST) {
            if (!hasHistory) throw new Error('Account upgrade requires migration history.');
            migration026RecoveryState = await assertAccount025RecoveryState(connection, migrations, dbRows[0].db);
            originalCounts = migration026RecoveryState.counts;
            console.log('Verified isolated migration 026 upgrade/recovery state; application row counts captured.');
        }
        if (LOCAL_UPGRADE) {
            if (!hasHistory) throw new Error('Local upgrade requires existing migration history.');
            if (LOCAL_UPGRADE.verify) {
                if (LOCAL_UPGRADE.baseline === '025') await verify025Or026State(connection, migrations);
                else await assertAccountSchema(connection, migrations);
                console.log('Local upgrade verification PASS (read-only).');
                console.log('Done. New migrations: 0');
                console.log(`Total available: ${migrations.length}`);
                return;
            }
            if (LOCAL_UPGRADE.baseline === '025') {
                migration026RecoveryState = await assertAccount025RecoveryState(connection, migrations, dbRows[0].db);
                originalCounts = migration026RecoveryState.counts;
                console.log('Verified 025 baseline or valid migration 026 recovery prefix; application row counts captured.');
            } else {
                await assertLocalUpgradeBaseline(connection, migrations);
                originalCounts = await snapshotOriginalCounts(connection);
                console.log('Original application-table row counts captured.');
            }
        }

        // Check before creating even the migration tracker, while holding the lock.
        if (FRESH_ACCOUNT_TEST || FRESH_MAIN_INSTALL) {
            const objects = await getSchemaObjects(connection);
            if (objects.length !== 0) {
                throw new Error('Fresh-install database must be completely empty before migration. No writes made.');
            }
            console.log('Verified fresh-install database is empty.');
        }
        if (REPEAT_ACCOUNT_TEST) {
            // The repeat mode is verification-only: never apply missing migrations.
            if (!hasHistory) throw new Error('Repeat requires an existing migration history.');
            await assertAccountSchema(connection, migrations);
        }

        // Do not adopt an existing unmanaged database.
        if (existingTables.size > 0 && !hasHistory) {
            throw new Error(
                'Database already has tables but no migration history. ' +
                'Use a NEW empty database.'
            );
        }

        if (!hasHistory) {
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

            console.log('Created schema_migrations');
        }

        const [historyRows] = await connection.query(
            'SELECT file_name, checksum FROM schema_migrations'
        );

        const applied = new Map(
            historyRows.map(row => [row.file_name, row.checksum])
        );

        const knownFiles = new Set(
            migrations.map(migration => migration.file)
        );

        // Validate history before running anything.
        for (const row of historyRows) {
            if (!knownFiles.has(row.file_name)) {
                throw new Error(
                    `Applied migration file is missing: ${row.file_name}`
                );
            }
        }

        for (const migration of migrations) {
            if (applied.has(migration.file)) {
                if (applied.get(migration.file) !== migration.hash) {
                    throw new Error(
                        `Checksum mismatch: ${migration.file}`
                    );
                }

                if (migration.special === 'portfolio-026') {
                    const metadata = await getMigration026Metadata(connection);
                    if (migration026.inspectMigration(metadata).some(result => result.state !== migration026.STATES.APPLIED_EXACTLY)) {
                        throw new Error('Migration 026 is recorded but its schema is missing or conflicting.');
                    }
                    continue;
                }

                if (!existingTables.has(migration.table)) {
                    throw new Error(
                        `Tracked table is missing: ${migration.table}`
                    );
                }
            } else if (!migration.special && existingTables.has(migration.table)) {
                throw new Error(
                    `Untracked table already exists: ${migration.table}`
                );
            }
        }

        // Apply only migrations not recorded in history.
        let count = 0;

        for (const migration of migrations) {
            if (applied.has(migration.file)) {
                console.log(`SKIP: ${migration.file}`);
                continue;
            }

            console.log(`RUN: ${migration.file}`);

            try {
                if (migration.special === 'portfolio-026') {
                    await applyMigration026(connection);
                } else {
                    await connection.query(migration.sql);
                }
            } catch (error) {
                error.message = `Migration ${migration.file} failed: ${error.message}`;
                throw error;
            }

            await connection.execute(
                `INSERT INTO schema_migrations
           (file_name, checksum)
         VALUES (?, ?)`,
                [migration.file, migration.hash]
            );

            console.log(`OK: ${migration.file}`);
            count++;
            if (migration.special === 'portfolio-026') {
                const verified = migration026.inspectMigration(await getMigration026Metadata(connection));
                if (verified.some(result => result.state !== migration026.STATES.APPLIED_EXACTLY)) {
                    throw new Error('Migration 026 could not be verified after recording; inspect schema before retrying.');
                }
            }
        }

        if (ACCOUNT_TEST) {
            const expectedCount = FRESH_ACCOUNT_TEST ? migrations.length
                : UPGRADE_ACCOUNT_TEST ? (migration026RecoveryState.migration026Recorded ? 0 : 1) : 0;
            if (count !== expectedCount) {
                throw new Error(`Unexpected account-test migration count: ${count}`);
            }
            await assertAccountSchema(connection, migrations);
        }
        if (FRESH_MAIN_INSTALL) {
            if (count !== migrations.length) {
                throw new Error(`Unexpected fresh-install migration count: ${count}`);
            }
            await assertAccountSchema(connection, migrations, 'Fresh-install');
        }
        if (UPGRADE_ACCOUNT_TEST) {
            const after = await snapshotTables(connection, ACCOUNT_TABLES);
            if (JSON.stringify(originalCounts) !== JSON.stringify(after)) {
                throw new Error('Existing application row counts changed during account migration 026. Stop and investigate.');
            }
            console.log('Account 025 upgrade preserved all application-table row counts.');
        }
        if (LOCAL_UPGRADE) {
            const baselineCount = LOCAL_UPGRADE.baseline === '025' ? 25 : 15;
            const expectedUpgradeCount = LOCAL_UPGRADE.baseline === '025'
                ? (migration026RecoveryState.migration026Recorded ? 0 : 1)
                : migrations.length - baselineCount;
            if (count !== expectedUpgradeCount) throw new Error(`Unexpected local-upgrade migration count: ${count}`);
            await assertAccountSchema(connection, migrations);
            const after = LOCAL_UPGRADE.baseline === '025'
                ? await snapshotTables(connection, ACCOUNT_TABLES)
                : await snapshotOriginalCounts(connection);
            if (JSON.stringify(originalCounts) !== JSON.stringify(after)) {
                throw new Error('Original table row counts changed. Stop and investigate before using this database.');
            }
            console.log(`Original ${baselineCount} migration baseline application-table row counts unchanged.`);
            console.log('Local upgrade schema and migration history PASS.');
        }
        console.log(`Done. New migrations: ${count}`);
        console.log(`Total available: ${migrations.length}`);
    } finally {
        if (connection) {
            if (locked) {
                try {
                    await connection.query(
                        'SELECT RELEASE_LOCK(?)',
                        [lockName]
                    );
                } catch (error) {
                    console.error('Lock release warning:', error.message);
                }
            }

            await connection.end();
        }
    }
}

runMigrations().catch(error => {
    const secret = process.env.DB_PASSWORD;
    const message = secret ? String(error.message).split(secret).join('[REDACTED]') : error.message;
    console.error('Migration failed:', message);
    console.error(
        'Check the database state before retrying.'
    );
    process.exitCode = 1;
});
