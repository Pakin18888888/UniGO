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
const { classifyMariaDbVersion, assertMigrationCompatibleVersion } = compatibility;

function loadApplicationConfig() {
    if (process.env.UNIGO_ISOLATED_TEST !== '1') dotenv.config({ path: path.join(BACKEND_DIR, '.env.app') });
    const required = ['APP_DB_HOST', 'APP_DB_PORT', 'APP_DB_USER', 'APP_DB_PASSWORD', 'APP_DB_NAME'];
    for (const name of required) {
        if (!process.env[name]) throw new Error(`Missing application configuration: ${name}`);
    }
}

function migrationFiles() {
    const files = fs.readdirSync(MIGRATIONS_DIR).filter(name => name.endsWith('.sql')).sort();
    if (files.length !== EXPECTED_MIGRATION_COUNT) throw new Error('Expected MariaDB migrations 001–026. Review migration files before startup.');
    files.forEach((file, index) => {
        const expected = String(index + 1).padStart(3, '0');
        if (index === 25 ? file !== '026_add_portfolio_university_and_cover.sql' :
            !new RegExp(`^${expected}_create_[a-z][a-z0-9_]*\\.sql$`).test(file)) {
            throw new Error(`Unexpected migration filename/order: ${file}`);
        }
    });
    return files.map(file => ({
        file,
        checksum: crypto.createHash('sha256').update(fs.readFileSync(path.join(MIGRATIONS_DIR, file))).digest('hex')
    }));
}

function classifyObjects(objects, migrations) {
    if (objects.length === 0) return 'EMPTY';
    const names = objects.filter(row => row.type === 'BASE TABLE').map(row => row.name).sort();
    const expectedNames = [
        'schema_migrations', ...migrations.slice(0, 25).map(item => item.file.match(/^\d{3}_create_(.+)\.sql$/)[1])
    ].sort();
    if (objects.some(row => row.type !== 'BASE TABLE') || JSON.stringify(names) !== JSON.stringify(expectedNames)) {
        throw new Error('Database schema is partial or incompatible; no automatic repair was attempted. See README recovery steps.');
    }
    return 'HAS_SCHEMA';
}

function validateHistory(history, migrations) {
    const expectedHistory = new Map(migrations.map(item => [item.file, item.checksum]));
    if (history.length !== EXPECTED_MIGRATION_COUNT || history.some(row => expectedHistory.get(row.file_name) !== row.checksum)) {
        throw new Error('Migration history is incomplete or checksum verification failed; no automatic repair was attempted.');
    }
}

function authorizedFreshMode(env) {
    const isolated = env.UNIGO_ISOLATED_TEST === '1';
    const database = isolated ? 'unigo_account_test' : 'unigo_db';
    const authorized = isolated
        ? env.NODE_ENV === 'test' && env.UNIGO_INITIALIZE_ISOLATED_TEST === '1' && env.MIGRATION_DB_NAME === database
        : env.NODE_ENV === 'development' && env.UNIGO_AUTO_INIT_EMPTY_DB === '1' &&
          env.UNIGO_FRESH_INSTALL_CONFIRM === database && env.UNIGO_MAIN_FRESH_INSTALL_VERIFIED === '1' &&
          env.MIGRATION_DB_NAME === database;
    const migrationCredentialsValid = env.MIGRATION_DB_USER === 'unigo_migrator' &&
        env.MIGRATION_DB_HOST === '127.0.0.1' && Boolean(env.MIGRATION_DB_PASSWORD) &&
        Number.isInteger(Number(env.MIGRATION_DB_PORT)) && Number(env.MIGRATION_DB_PORT) >= 1 && Number(env.MIGRATION_DB_PORT) <= 65535;
    if (!authorized || !migrationCredentialsValid) return null;
    return isolated ? 'fresh-account' : 'fresh-main-install';
}

function startupTarget() {
    if (process.env.UNIGO_ISOLATED_TEST === '1') {
        if (process.env.NODE_ENV !== 'test' || process.env.UNIGO_INITIALIZE_ISOLATED_TEST !== '1' ||
            process.env.APP_DB_NAME !== 'unigo_account_test' || process.env.APP_DB_USER !== 'unigo_media_test') {
            throw new Error('Isolated initialization requires explicit test mode and unigo_account_test/unigo_media_test.');
        }
        return { database: 'unigo_account_test', account: 'unigo_media_test', isolated: true };
    }
    if (process.env.APP_DB_NAME !== 'unigo_db' || process.env.APP_DB_USER !== 'unigo_app') {
        throw new Error('Startup requires the configured unigo_app connection to unigo_db.');
    }
    return { database: 'unigo_db', account: 'unigo_app', isolated: false };
}

async function serverIdentity(connection, expectedDb) {
    const [[row]] = await connection.query('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
    const target = startupTarget();
    if (row.db !== expectedDb || row.db !== target.database || row.account.split('@')[0] !== target.account ||
        classifyMariaDbVersion(row.version).status === 'UNSUPPORTED') {
        throw new Error(`Database identity/version rejected: expected ${target.database}, account ${target.account}, and MariaDB 10.11.x or the read-only 10.4.32 candidate. No migration was executed.`);
    }
    return row;
}

async function readSchema(connection, migrations) {
    const database = process.env.APP_DB_NAME;
    const [objects] = await connection.execute(
        'SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [database]
    );
    const state = classifyObjects(objects, migrations);
    if (state === 'EMPTY') return { state, objects };

    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations ORDER BY file_name');
    validateHistory(history, migrations);
    const [[counts]] = await connection.execute(
        `SELECT
           (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE') AS tables_count,
           (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'PRIMARY KEY') AS pk_count,
           (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk_count`,
        [database, database, database]
    );
    if (Number(counts.tables_count) !== EXPECTED_TABLE_COUNT || Number(counts.pk_count) !== EXPECTED_PK_COUNT || Number(counts.fk_count) !== EXPECTED_FK_COUNT) {
        throw new Error(`Schema count mismatch: tables=${counts.tables_count}, PK=${counts.pk_count}, FK=${counts.fk_count}.`);
    }
    const capabilities = await readRequiredCapabilities(connection, database);
    return { state: 'READY', objects, history, counts, capabilities };
}

async function verifyCatalog(connection) {
    const [[rows]] = await connection.query('SELECT (SELECT COUNT(*) FROM universities) AS universities, (SELECT COUNT(*) FROM exams) AS exams');
    if (Number(rows.universities) < 1 || Number(rows.exams) < 1) {
        throw new Error('Schema is valid but required catalog data is missing. No seed was re-imported; review the catalog recovery procedure.');
    }
    return rows;
}

function runFreshMigration() {
    const env = process.env;
    const isolated = env.UNIGO_ISOLATED_TEST === '1';
    const database = isolated ? 'unigo_account_test' : 'unigo_db';
    const migrationMode = authorizedFreshMode(env);
    if (!migrationMode) {
        throw new Error(`The database exists but is empty. Create it manually and configure the dedicated migration account and explicit ${database} initialization authorization. No database, user or grants were created.`);
    }

    return new Promise((resolve, reject) => {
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
                UNIGO_FRESH_INSTALL_CONFIRM: isolated ? undefined : database,
                UNIGO_MAIN_FRESH_INSTALL_VERIFIED: isolated ? undefined : env.UNIGO_MAIN_FRESH_INSTALL_VERIFIED
            }
        });
        child.once('error', reject);
        child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Fresh migration runner exited with code ${code}. Inspect migration state before retrying.`)));
    });
}

async function runApprovedCatalogSeeds() {
    const options = {
        host: process.env.APP_DB_HOST,
        port: Number(process.env.APP_DB_PORT),
        user: process.env.APP_DB_USER,
        password: process.env.APP_DB_PASSWORD,
        database: process.env.APP_DB_NAME,
        charset: 'utf8mb4',
        multipleStatements: true
    };
    const connection = await mysql.createConnection(options);
    try {
        await serverIdentity(connection, startupTarget().database);
        const [[existing]] = await connection.query('SELECT (SELECT COUNT(*) FROM universities) AS universities, (SELECT COUNT(*) FROM exams) AS exams');
        if (Number(existing.universities) !== 0 || Number(existing.exams) !== 0) {
            throw new Error('Fresh catalog seed phase expects empty university and exam catalogs. No seed SQL was run.');
        }
        for (const [filename, expectedHash] of SEED_FILES) {
            const filePath = path.join(PROJECT_DIR, 'database', 'seeds', filename);
            const sql = fs.readFileSync(filePath, 'utf8');
            const actualHash = crypto.createHash('sha256').update(sql).digest('hex');
            if (actualHash !== expectedHash) throw new Error(`Approved seed checksum mismatch: ${filename}`);
            await connection.query(sql);
        }
        const [[catalog]] = await connection.query('SELECT (SELECT COUNT(*) FROM universities) AS universities, (SELECT COUNT(*) FROM exams) AS exams');
        if (Number(catalog.universities) < 1 || Number(catalog.exams) < 1) throw new Error('Catalog seed verification failed.');
    } finally {
        await connection.end();
    }
}

async function prepareDatabase() {
    loadApplicationConfig();
    const target = startupTarget();
    const migrations = migrationFiles();
    const connectionOptions = {
        host: process.env.APP_DB_HOST,
        port: Number(process.env.APP_DB_PORT),
        user: process.env.APP_DB_USER,
        password: process.env.APP_DB_PASSWORD,
        database: process.env.APP_DB_NAME,
        charset: 'utf8mb4'
    };
    let connection;
    let initialized = false;
    try {
        connection = await mysql.createConnection(connectionOptions);
        const identity = await serverIdentity(connection, target.database);
        let schema = await readSchema(connection, migrations);
        if (schema.state === 'EMPTY') {
            assertMigrationCompatibleVersion(identity.version, 'Fresh database migration');
            await connection.end();
            connection = null;
            await runFreshMigration();
            initialized = true;
            connection = await mysql.createConnection(connectionOptions);
            await serverIdentity(connection, target.database);
            schema = await readSchema(connection, migrations);
            if (schema.state !== 'READY') throw new Error('Fresh migration did not produce a verified schema.');
        }
        if (initialized) {
            await connection.end();
            connection = null;
            await runApprovedCatalogSeeds();
            connection = await mysql.createConnection(connectionOptions);
            await serverIdentity(connection, target.database);
            schema = await readSchema(connection, migrations);
        }
        const catalog = await verifyCatalog(connection);
        console.log(`Startup preflight: Database READY (${target.database})`);
        console.log(`Startup preflight: MariaDB ${identity.version}; ${schema.counts.tables_count} tables, ${schema.counts.pk_count} PK, ${schema.counts.fk_count} FK, ${schema.history.length} migrations verified`);
        const versionPolicy = classifyMariaDbVersion(identity.version);
        if (versionPolicy.status !== 'MIGRATION_SERIES') {
            console.warn(`Startup compatibility: MariaDB ${versionPolicy.version} passed read-only schema/capability verification, but application runtime compatibility is NOT VERIFIED. Migration and restore remain disabled for this version.`);
        } else {
            const exactVersionVerified = versionPolicy.version === '10.11.16';
            console.log(`Startup compatibility: MariaDB 10.11.x migration policy accepted; schema capabilities verified; exact runtime patch ${versionPolicy.version} ${exactVersionVerified ? 'was previously verified' : 'was not individually runtime-tested'}`);
        }
        console.log(`Startup preflight: Catalog READY (${catalog.universities} universities, ${catalog.exams} exams)`);
        if (initialized) console.log('Startup preflight: Approved catalog seeds imported and verified');
        return { initialized, schema };
    } catch (error) {
        if (error && error.code === 'ER_BAD_DB_ERROR') {
            throw new Error('Configured database does not exist. Create unigo_db manually in phpMyAdmin; startup never creates databases.');
        }
        throw error;
    } finally {
        if (connection) await connection.end();
    }
}

module.exports = {
    prepareDatabase, classifyObjects, validateHistory, authorizedFreshMode,
    ...compatibility
};

if (require.main === module) {
    prepareDatabase().catch(error => {
        console.error('Database initialization failed:', error.message);
        process.exitCode = 1;
    });
}
