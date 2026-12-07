
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

// Explicit account-test modes must never fall back to the local .env.
const TEST_MODE = process.env.UNIGO_MIGRATION_TEST_MODE || '';
const ACCOUNT_TEST = ['fresh-account', 'repeat-account'].includes(TEST_MODE);
if (!ACCOUNT_TEST) {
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
        !MIGRATION_TARGETS.has(DB_NAME) ||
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

        const sql = fs.readFileSync(
            path.join(MIGRATION_DIR, file),
            'utf8'
        );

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

async function assertAccountSchema(connection, migrations) {
    const objects = await getSchemaObjects(connection);
    const expected = ['schema_migrations', ...ACCOUNT_TABLES].sort();
    const actual = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    if (objects.length !== expected.length || JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error('Account-test schema must contain exactly the expected 26 base tables.');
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
    if (Number(keys.pk) !== 26 || Number(keys.fk) !== 28) {
        throw new Error(`Unexpected account-test keys: PK=${keys.pk}, FK=${keys.fk}.`);
    }
    console.log('Account-test schema PASS: 26 tables, 26 primary keys, 28 foreign keys, 25 migrations.');
}

async function runMigrations() {
    validateConfig();

    // Preflight all files before any database changes.
    const migrations = loadMigrations();
    if (ACCOUNT_TEST && (migrations.length !== ACCOUNT_TABLES.length ||
        migrations.some((m, i) => m.table !== ACCOUNT_TABLES[i]))) {
        throw new Error('Account-test mode requires the exact migration sequence 001–025.');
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

        if (ACCOUNT_TEST) {
            if (!/^10\.11\.16(?:[-.]|$).*mariadb/i.test(dbRows[0].version) ||
                !/^unigo_migrator@(localhost|127\.0\.0\.1)$/i.test(dbRows[0].account)) {
                throw new Error('Account-test MariaDB version or migration account does not match.');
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

        // Check before creating even the migration tracker, while holding the lock.
        if (FRESH_ACCOUNT_TEST) {
            const objects = await getSchemaObjects(connection);
            if (objects.length !== 0) {
                throw new Error('Fresh account test database must be empty before migration. No writes made.');
            }
            console.log('Verified fresh account-test database is empty.');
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

                if (!existingTables.has(migration.table)) {
                    throw new Error(
                        `Tracked table is missing: ${migration.table}`
                    );
                }
            } else if (existingTables.has(migration.table)) {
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

            await connection.query(migration.sql);

            await connection.execute(
                `INSERT INTO schema_migrations
           (file_name, checksum)
         VALUES (?, ?)`,
                [migration.file, migration.hash]
            );

            console.log(`OK: ${migration.file}`);
            count++;
        }

        if (ACCOUNT_TEST) {
            if (count !== (FRESH_ACCOUNT_TEST ? 25 : 0)) {
                throw new Error(`Unexpected account-test migration count: ${count}`);
            }
            await assertAccountSchema(connection, migrations);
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
