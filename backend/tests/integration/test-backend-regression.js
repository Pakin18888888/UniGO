'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const mysql = require('mysql2/promise');
const sharp = require('sharp');
const EXPECTED_DATABASE = process.env.UNIGO_TEST_DB_NAME;
assert.ok(['unigo_integration_test', 'unigo_account_test'].includes(EXPECTED_DATABASE),
    'Explicit allowlisted UNIGO_TEST_DB_NAME is required.');
assert.ok(process.env.UNIGO_TEST_DB_USER &&
    !/^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$/i.test(process.env.UNIGO_TEST_DB_USER),
    'Use a dedicated test runtime account.');
if (EXPECTED_DATABASE === 'unigo_account_test') {
    assert.equal(process.env.UNIGO_TEST_DB_USER, 'unigo_media_test');
    assert.equal(process.env.UNIGO_TEST_DB_HOST, '127.0.0.1');
}
const testDb = require('../helpers/test-db-config');

const BACKEND = path.resolve(__dirname, '../..');
const EXPECTED_TABLES = [
    'users', 'profiles', 'posts', 'post_media', 'comments', 'post_likes',
    'follows', 'hashtags', 'post_hashtags', 'post_reports', 'portfolios',
    'portfolio_items', 'password_reset_tokens', 'sessions', 'admin_audit_logs',
    'universities', 'faculties', 'programs', 'admission_details',
    'exam_categories', 'exams', 'chat_rooms', 'chat_participants', 'chat_messages', 'email_change_tokens',
    'schema_migrations'
];
const CATALOG_TABLES = [
    'universities', 'faculties', 'programs', 'admission_details',
    'exam_categories', 'exams'
];
const SUITES = [
    { module: 'Admin', file: 'test-admin.js' },
    { module: 'Follow', file: 'test-follows.js' },
    { module: 'Portfolio', file: 'test-portfolios.js' },
    { module: 'Comments', file: 'test-post-comments.js' },
    { module: 'Likes', file: 'test-post-likes.js' },
    { module: 'Hashtags and Reports', file: 'test-social-search-reports.js' },
    { module: 'Social Search and My Reports', file: 'test-social-completion.js' },
    { module: 'Post Media Rollback', file: 'test-post-rollback.js', image: true }
];
const RESULTS = [];

function safeOutput(value) {
    let output = String(value || '');
    if (testDb.password) output = output.split(testDb.password).join('[REDACTED]');
    return output.replace(
        /((?:cookie|password|token|secret|authorization)\s*[:=]\s*)[^\s,;]+/gi,
        '$1[REDACTED]'
    );
}

async function getIdentity(connection) {
    const [[identity]] = await connection.query(
        'SELECT DATABASE() AS databaseName, CURRENT_USER() AS account, VERSION() AS version'
    );
    return identity;
}

async function catalogSnapshot(connection) {
    const snapshot = {};
    for (const table of CATALOG_TABLES) {
        const [rows] = await connection.query(`SELECT * FROM \`${table}\` ORDER BY id`);
        const normalized = rows.map(row => Object.keys(row).sort().map(key => {
            const value = row[key];
            if (value instanceof Date) return [key, value.toISOString()];
            if (Buffer.isBuffer(value)) return [key, value.toString('base64')];
            return [key, value];
        }));
        snapshot[table] = {
            rows: rows.length,
            checksum: crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex')
        };
    }
    return snapshot;
}

async function preflightAndSnapshotCatalog() {
    assert.equal(testDb.DB_NAME, EXPECTED_DATABASE, 'Regression runner requires the explicitly selected isolated database.');
    assert.equal(testDb.DB_USER, process.env.UNIGO_TEST_DB_USER);
    assert.equal(testDb.DB_HOST, process.env.UNIGO_TEST_DB_HOST);
    assert.equal(testDb.connectionOptions.database, EXPECTED_DATABASE);
    assert.equal(testDb.connectionOptions.user, process.env.UNIGO_TEST_DB_USER);
    assert.equal(testDb.connectionOptions.host, process.env.UNIGO_TEST_DB_HOST);
    const connection = await mysql.createConnection({
        ...testDb.connectionOptions,
        multipleStatements: false
    });

    try {
        const identity = await getIdentity(connection);
        assert.equal(identity.databaseName, EXPECTED_DATABASE, 'Connected to an unexpected test database.');
        assert.equal(identity.account, `${testDb.DB_USER}@${testDb.DB_HOST}`, 'Connected database account identity differs from the supplied account.');
        assert.match(identity.version, /^10\.11\.16.*mariadb/i, 'Expected MariaDB 10.11.16.');

        const [tableRows] = await connection.execute(
            `SELECT TABLE_NAME AS name
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
             ORDER BY TABLE_NAME`,
            [EXPECTED_DATABASE]
        );
        assert.deepEqual(tableRows.map(row => row.name).sort(), EXPECTED_TABLES.slice().sort(), 'Integrated database table inventory mismatch.');

        const [[migrationCount]] = await connection.execute('SELECT COUNT(*) AS total FROM schema_migrations');
        const [[pkCount]] = await connection.execute(
            `SELECT COUNT(*) AS total FROM information_schema.TABLE_CONSTRAINTS
             WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'PRIMARY KEY'`,
            [EXPECTED_DATABASE]
        );
        const [[fkCount]] = await connection.execute(
            `SELECT COUNT(*) AS total FROM information_schema.TABLE_CONSTRAINTS
             WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
            [EXPECTED_DATABASE]
        );
        assert.equal(Number(migrationCount.total), 25, 'Expected 25 applied migrations.');
        assert.equal(Number(pkCount.total), 26, 'Expected 26 primary keys including the migration tracker.');
        assert.equal(Number(fkCount.total), 28, 'Expected 28 foreign keys.');

        console.log(`Database preflight PASS: ${identity.databaseName}; ${identity.version}; account identity verified.`);
        console.log('Schema preflight PASS: 26 tables, 25 migrations, 26 primary keys, 28 foreign keys.');
        const catalog = await catalogSnapshot(connection);
        if (EXPECTED_DATABASE === 'unigo_account_test') {
            const expectedSeed = { universities: 15, faculties: 22, programs: 34,
                admission_details: 25, exam_categories: 5, exams: 15 };
            for (const [table, count] of Object.entries(expectedSeed)) {
                assert.equal(catalog[table].rows, count,
                    `Account-test catalog count mismatch: ${table}; load/verify seeds before testing.`);
            }
        }
        console.log(`Catalog baseline captured (row counts only): ${Object.entries(catalog).map(([name, value]) => `${name}=${value.rows}`).join(', ')}.`);
        return catalog;
    } finally {
        await connection.end();
    }
}

async function verifyCatalogUnchanged(expected) {
    assert.equal(testDb.DB_USER, process.env.UNIGO_TEST_DB_USER);
    assert.equal(testDb.DB_HOST, process.env.UNIGO_TEST_DB_HOST);
    assert.equal(testDb.connectionOptions.database, EXPECTED_DATABASE);
    assert.equal(testDb.connectionOptions.user, process.env.UNIGO_TEST_DB_USER);
    assert.equal(testDb.connectionOptions.host, process.env.UNIGO_TEST_DB_HOST);
    const connection = await mysql.createConnection({
        ...testDb.connectionOptions,
        multipleStatements: false
    });
    try {
        const identity = await getIdentity(connection);
        assert.equal(identity.databaseName, EXPECTED_DATABASE, 'Catalog verification connected to an unexpected database.');
        assert.equal(identity.account, `${testDb.DB_USER}@${testDb.DB_HOST}`, 'Catalog verification account identity changed.');
        const actual = await catalogSnapshot(connection);
        assert.deepEqual(actual, expected, 'University/Exam seed data changed during Kin regression suites.');
        console.log('Catalog seed preservation PASS: all six tables retain their original rows and content.');
    } finally {
        await connection.end();
    }
}

function runSuite(suite, imagePath) {
    const filename = path.join(__dirname, suite.file);
    if (!fs.existsSync(filename)) {
        RESULTS.push({ module: suite.module, status: 'FAIL', detail: 'required runner file not found' });
        console.log(`FAIL ${suite.module}: required runner file not found.`);
        return;
    }

    const childEnv = { ...process.env };
    // Portfolio exercises the real rate limiter with per-fixture session identity.
    if (suite.file === 'test-portfolios.js') {
        childEnv.UNIGO_ISOLATED_TEST = '1';
        childEnv.APP_DB_NAME = EXPECTED_DATABASE;
    }
    if (suite.image) childEnv.UNIGO_TEST_IMAGE = imagePath;

    const child = spawnSync(process.execPath, [filename], {
        cwd: BACKEND,
        env: childEnv,
        encoding: 'utf8',
        windowsHide: true,
        timeout: 30 * 60 * 1000,
        maxBuffer: 12 * 1024 * 1024
    });

    if (child.stdout) process.stdout.write(safeOutput(child.stdout));
    if (child.stderr) process.stderr.write(safeOutput(child.stderr));

    const success = !child.error && typeof child.status === 'number' && child.status === 0;
    const detail = child.error
        ? child.error.code || child.error.message
        : `exitCode=${child.status === null ? 'unknown' : child.status}${child.signal ? ` signal=${child.signal}` : ''}`;
    RESULTS.push({ module: suite.module, status: success ? 'PASS' : 'FAIL', detail });
    console.log(`${success ? 'PASS' : 'FAIL'} MODULE ${suite.module} (${detail}).`);
}

async function main() {
    let catalogBefore;
    let imagePath;
    try {
        catalogBefore = await preflightAndSnapshotCatalog();
    } catch (error) {
        console.error(`NOT TESTED: database preflight blocked before any fixture writes: ${safeOutput(error.message)}`);
        for (const suite of SUITES) RESULTS.push({ module: suite.module, status: 'NOT TESTED', detail: 'database preflight did not pass' });
        printSummary();
        process.exitCode = 2;
        return;
    }

    try {
        imagePath = path.join(os.tmpdir(), `unigo-regression-${crypto.randomUUID()}.png`);
        await sharp({
            create: { width: 2, height: 2, channels: 4, background: { r: 16, g: 117, b: 255, alpha: 1 } }
        }).png().toFile(imagePath);
        console.log('Post Media rollback fixture PASS: generated a dedicated valid PNG in the OS temp directory.');

        for (const suite of SUITES) runSuite(suite, imagePath);

        try {
            await verifyCatalogUnchanged(catalogBefore);
            RESULTS.push({ module: 'Catalog seed preservation', status: 'PASS', detail: 'content and row counts unchanged' });
        } catch (error) {
            RESULTS.push({ module: 'Catalog seed preservation', status: 'FAIL', detail: error.message });
            console.error(`FAIL Catalog seed preservation: ${safeOutput(error.message)}`);
        }
    } catch (error) {
        RESULTS.push({ module: 'Runner setup', status: 'FAIL', detail: error.message });
        console.error(`FAIL Runner setup: ${safeOutput(error.message)}`);
    } finally {
        if (imagePath) {
            try { fs.rmSync(imagePath, { force: true }); }
            catch (error) { console.error(`Temporary image cleanup warning: ${safeOutput(error.message)}`); }
        }
    }

    for (const suite of SUITES) {
        if (!RESULTS.some(result => result.module === suite.module)) {
            RESULTS.push({ module: suite.module, status: 'NOT TESTED', detail: 'runner setup stopped before this suite' });
        }
    }

    RESULTS.push(
        { module: 'Authentication and real-session flow', status: 'SKIP', detail: 'previously verified by Chat integration; not repeated' },
        { module: 'Profile, Onboarding, and Avatar dedicated suites', status: 'NOT TESTED', detail: 'no standalone matching runner found' },
        { module: 'Password Reset', status: 'NOT TESTED', detail: 'run independently in account settings; not covered by this runner' },
        { module: 'University, Exam, and Chat suites', status: 'SKIP', detail: 'run independently; not covered by this runner' }
    );
    printSummary();
    if (RESULTS.some(result => result.status === 'FAIL') ||
        SUITES.some(suite => !RESULTS.some(result => result.module === suite.module && result.status === 'PASS'))) {
        process.exitCode = 1;
    }
}

function printSummary() {
    console.log('\nConsolidated module summary (suite counts are not combined into a test-case total):');
    for (const result of RESULTS) console.log(`${result.status.padEnd(10)} ${result.module}: ${result.detail}`);
    const counts = Object.fromEntries(['PASS', 'FAIL', 'SKIP', 'NOT TESTED'].map(status => [
        status,
        RESULTS.filter(result => result.status === status).length
    ]));
    console.log(`Modules: PASS=${counts.PASS}, FAIL=${counts.FAIL}, SKIP=${counts.SKIP}, NOT TESTED=${counts['NOT TESTED']}.`);
}

main().catch(error => {
    console.error(`Regression runner failed: ${safeOutput(error.stack || error.message)}`);
    process.exitCode = 1;
});
