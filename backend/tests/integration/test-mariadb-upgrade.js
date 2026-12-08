'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../..');
const BACKEND = path.resolve(ROOT, 'backend');
const BASELINE_REF = '50316e5';
const DATABASE = 'unigo_upgrade_test';
const MIGRATION_COUNT = 25;
const KIN_MIGRATION_COUNT = 15;
const EXPECTED_TABLES = [
    'users', 'profiles', 'posts', 'post_media', 'comments', 'post_likes',
    'follows', 'hashtags', 'post_hashtags', 'post_reports', 'portfolios',
    'portfolio_items', 'password_reset_tokens', 'sessions', 'admin_audit_logs',
    'universities', 'faculties', 'programs', 'admission_details',
    'exam_categories', 'exams', 'chat_rooms', 'chat_participants', 'chat_messages', 'email_change_tokens'
];

function sourceMigrationNames(directory) {
    return fs.readdirSync(directory)
        .filter(name => name.endsWith('.sql'))
        .sort();
}

function expectedMigrationName(index) {
    return `${String(index).padStart(3, '0')}_create_${EXPECTED_TABLES[index - 1]}.sql`;
}

function removeSqlComments(sql) {
    return sql.replace(/^\s*--.*$/gm, '').trim();
}

function inspectMigration(file, sql) {
    const statement = removeSqlComments(sql);
    const statements = statement.split(';').map(part => part.trim()).filter(Boolean);
    assert.equal(statements.length, 1, `${file} must contain exactly one SQL statement.`);

    const create = statements[0].match(/^CREATE\s+TABLE\s+`?([a-z][a-z0-9_]*)`?\s*\(/i);
    assert(create, `${file} must contain one CREATE TABLE statement.`);

    const expectedTable = file.match(/^\d{3}_create_([a-z][a-z0-9_]*)\.sql$/)?.[1];
    assert.equal(create[1], expectedTable, `${file} table name must match its filename.`);

    const lines = statement.split(/\r?\n/);
    const countLines = expression => lines.filter(line => expression.test(line)).length;

    return {
        table: create[1],
        primaryKeys: countLines(/^\s*(?:CONSTRAINT\s+`?\w+`?\s+)?PRIMARY\s+KEY\b/i),
        foreignKeys: countLines(/^\s*(?:CONSTRAINT\s+`?\w+`?\s+)?FOREIGN\s+KEY\b/i),
        uniqueConstraints: countLines(/^\s*(?:CONSTRAINT\s+`?\w+`?\s+)?UNIQUE\b/i),
        ordinaryIndexes: countLines(/^\s*(?:KEY|INDEX)\s+`?\w+`?\b/i),
        uniqueKeyIndexes: countLines(/^\s*UNIQUE\s+(?:KEY|INDEX)\s+`?\w+`?\b/i)
    };
}

function gitBytes(relativePath) {
    return execFileSync('git', ['show', `${BASELINE_REF}:${relativePath}`], {
        cwd: ROOT,
        encoding: 'buffer',
        stdio: ['ignore', 'pipe', 'pipe']
    });
}

function normalizeNewlines(value) {
    return value.toString('utf8').replace(/\r\n/g, '\n');
}

function validateSourceMigrations() {
    const directories = [
        path.join(ROOT, 'database/migrations'),
        path.join(ROOT, 'database/migrations-mariadb')
    ];
    const allMetrics = [];

    for (const directory of directories) {
        const relativeDirectory = path.relative(ROOT, directory).split(path.sep).join('/');
        const names = sourceMigrationNames(directory);
        assert.equal(names.length, MIGRATION_COUNT, `${relativeDirectory} must contain 25 migrations.`);

        const metrics = [];
        for (let index = 1; index <= MIGRATION_COUNT; index++) {
            const expected = expectedMigrationName(index);
            assert.equal(names[index - 1], expected, `${relativeDirectory} has a gap or unexpected file at ${expected}.`);
            const currentBytes = fs.readFileSync(path.join(directory, expected));
            const sql = currentBytes.toString('utf8');
            metrics.push(inspectMigration(expected, sql));

            if (index <= KIN_MIGRATION_COUNT) {
                const baselineBytes = gitBytes(`${relativeDirectory}/${expected}`);
                assert.equal(
                    normalizeNewlines(currentBytes),
                    normalizeNewlines(baselineBytes),
                    `${relativeDirectory}/${expected} content differs from the Kin baseline.`
                );
            }
        }

        allMetrics.push({ relativeDirectory, metrics });
    }

    const maria = allMetrics.find(entry => entry.relativeDirectory.endsWith('migrations-mariadb')).metrics;
    const mysqlMetrics = allMetrics.find(entry => entry.relativeDirectory.endsWith('/migrations')).metrics;
    assert.deepEqual(
        maria.map(row => row.table),
        mysqlMetrics.map(row => row.table),
        'MySQL and MariaDB migration table order must match.'
    );
    assert.deepEqual(
        maria,
        mysqlMetrics,
        'MySQL and MariaDB migration key/index structures must match.'
    );

    const sum = key => maria.reduce((total, row) => total + row[key], 0);
    const sourceSummary = {
        migrations: maria.length,
        applicationTables: maria.length,
        primaryKeys: sum('primaryKeys'),
        foreignKeys: sum('foreignKeys'),
        uniqueConstraints: sum('uniqueConstraints'),
        ordinaryIndexes: sum('ordinaryIndexes'),
        uniqueKeyIndexes: sum('uniqueKeyIndexes')
    };
    assert.equal(sourceSummary.primaryKeys, 25, 'Expected one primary key per application table.');
    assert.equal(sourceSummary.foreignKeys, 28, 'Foreign-key source count differs from the integrated schema.');
    assert.equal(sourceSummary.uniqueConstraints, 11, 'Unique constraint source count differs from the integrated schema.');
    assert.equal(sourceSummary.ordinaryIndexes, 30, 'Ordinary index source count differs from the integrated schema.');
    assert.equal(sourceSummary.uniqueKeyIndexes, 3, 'Unique-key index source count differs from the integrated schema.');

    return sourceSummary;
}

function baselineBytesFor(index) {
    const file = expectedMigrationName(index);
    // Use the checked-out baseline bytes so the migration checksum matches
    // the line-ending convention used by this Windows working tree.
    return fs.readFileSync(path.join(ROOT, 'database/migrations-mariadb', file));
}

function makeStagedDirectories(root) {
    const baselineDirectory = path.join(root, 'migrations-001-015');
    const combinedDirectory = path.join(root, 'migrations-001-025');
    fs.mkdirSync(baselineDirectory, { recursive: true });
    fs.mkdirSync(combinedDirectory, { recursive: true });

    for (let index = 1; index <= KIN_MIGRATION_COUNT; index++) {
        const name = expectedMigrationName(index);
        const bytes = baselineBytesFor(index);
        fs.writeFileSync(path.join(baselineDirectory, name), bytes);
        fs.writeFileSync(path.join(combinedDirectory, name), bytes);
    }

    const currentMariaDirectory = path.join(ROOT, 'database/migrations-mariadb');
    for (let index = KIN_MIGRATION_COUNT + 1; index <= MIGRATION_COUNT; index++) {
        const name = expectedMigrationName(index);
        fs.copyFileSync(
            path.join(currentMariaDirectory, name),
            path.join(combinedDirectory, name)
        );
    }

    return { baselineDirectory, combinedDirectory };
}

function migrationHash(name, directory) {
    return crypto.createHash('sha256')
        .update(fs.readFileSync(path.join(directory, name)))
        .digest('hex');
}

function runMigration(directory) {
    const child = spawnSync(process.execPath, [path.join(BACKEND, 'scripts/migrate.js')], {
        cwd: BACKEND,
        encoding: 'utf8',
        windowsHide: true,
        env: {
            ...process.env,
            DB_DIALECT: 'mariadb',
            DB_NAME: DATABASE,
            DB_MIGRATION_TARGET: DATABASE,
            DB_MIGRATION_DIRECTORY: directory,
            UNIGO_MIGRATION_TEST_MODE: 'upgrade',
            NODE_ENV: 'test'
        }
    });

    const output = `${child.stdout || ''}${child.stderr || ''}`;
    if (output) process.stdout.write(output);
    if (child.error) throw new Error(`Migration runner could not start: ${child.error.message}`);
    assert.equal(child.status, 0, `Migration runner exited with status ${child.status}.`);
    return output;
}

async function getIdentity(connection) {
    const [[row]] = await connection.query(
        'SELECT DATABASE() AS databaseName, CURRENT_USER() AS account, VERSION() AS version'
    );
    return row;
}

async function assertIdentity(connection, expectedUser) {
    const identity = await getIdentity(connection);
    assert.equal(identity.databaseName, DATABASE, 'Connected database does not match the isolated target.');
    assert.equal(
        identity.account.split('@')[0].toLowerCase(),
        expectedUser.toLowerCase(),
        'Connected database account does not match the supplied runtime account.'
    );
    assert.match(identity.version, /^10\.11\.16.*mariadb/i, 'Expected MariaDB 10.11.16.');
    return identity;
}

async function getTableNames(connection) {
    const [rows] = await connection.execute(
        `SELECT TABLE_NAME AS name
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
         ORDER BY TABLE_NAME`,
        [DATABASE]
    );
    return rows.map(row => row.name);
}

async function getSchemaObjectCount(connection) {
    const [[row]] = await connection.execute(
        'SELECT COUNT(*) AS total FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
        [DATABASE]
    );
    return Number(row.total);
}

async function assertSchemaState(connection, expectedMigrationCount) {
    const names = await getTableNames(connection);
    assert.equal(names.length, expectedMigrationCount + 1, 'Unexpected total table count.');
    assert(names.includes('schema_migrations'), 'Migration tracker is missing.');
    assert.deepEqual(
        names.filter(name => name !== 'schema_migrations').sort(),
        EXPECTED_TABLES.slice(0, expectedMigrationCount).slice().sort(),
        'Application table names differ from the expected migration stage.'
    );

    const [history] = await connection.execute(
        'SELECT file_name, checksum FROM schema_migrations ORDER BY file_name'
    );
    assert.equal(history.length, expectedMigrationCount, 'Unexpected migration history count.');

    const [[primaryKeys]] = await connection.execute(
        `SELECT COUNT(*) AS total
         FROM information_schema.TABLE_CONSTRAINTS
         WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'PRIMARY KEY'`,
        [DATABASE]
    );
    const [[foreignKeys]] = await connection.execute(
        `SELECT COUNT(*) AS total
         FROM information_schema.TABLE_CONSTRAINTS
         WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
        [DATABASE]
    );
    assert.equal(Number(primaryKeys.total), expectedMigrationCount + 1, 'Unexpected primary key count.');

    if (expectedMigrationCount === MIGRATION_COUNT) {
        assert.equal(Number(foreignKeys.total), 28, 'Unexpected foreign-key count.');
    }

    return {
        tables: names.length,
        migrations: history.length,
        primaryKeys: Number(primaryKeys.total),
        foreignKeys: Number(foreignKeys.total),
        history
    };
}

async function assertChecksums(history, directory, count) {
    for (let index = 1; index <= count; index++) {
        const file = expectedMigrationName(index);
        const stored = history.find(row => row.file_name === file)?.checksum;
        assert.equal(stored, migrationHash(file, directory), `Checksum changed for ${file}.`);
    }
}

async function snapshotBaselineCounts(connection) {
    const counts = new Map();
    for (const table of EXPECTED_TABLES.slice(0, KIN_MIGRATION_COUNT)) {
        const [[row]] = await connection.query(`SELECT COUNT(*) AS total FROM \`${table}\``);
        counts.set(table, Number(row.total));
    }
    return counts;
}

async function verifyFixture(connection, username, email) {
    const [rows] = await connection.execute(
        `SELECT id, username, email, role, is_active, session_version
         FROM users WHERE username = ? AND email = ?`,
        [username, email]
    );
    assert.equal(rows.length, 1, 'Upgrade sentinel user was not preserved exactly once.');
    assert.equal(rows[0].username, username);
    assert.equal(rows[0].email, email);
    assert.equal(rows[0].role, 'user');
    assert.equal(Number(rows[0].is_active), 1);
    assert.equal(Number(rows[0].session_version), 0);
    const [profiles] = await connection.execute(
        'SELECT first_name, last_name, display_name FROM profiles WHERE user_id = ?',
        [rows[0].id]
    );
    assert.equal(profiles.length, 1, 'Upgrade sentinel profile was not preserved exactly once.');
    assert.equal(profiles[0].first_name, 'Upgrade');
    assert.equal(profiles[0].last_name, 'Fixture');
    return String(rows[0].id);
}

async function runDatabaseUpgrade(sourceSummary) {
    const user = process.env.DB_USER;
    const password = process.env.DB_PASSWORD;
    const host = process.env.DB_HOST || '127.0.0.1';
    const port = Number(process.env.DB_PORT || 3306);
    assert(user && !/^(root|unigo_app)$/i.test(user), 'A dedicated isolated migration account is required.');
    assert(password, 'DB_PASSWORD is required.');
    assert(Number.isInteger(port) && port >= 1 && port <= 65535, 'DB_PORT is invalid.');

    const mysql = require('mysql2/promise');
    const connection = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database: DATABASE,
        supportBigNumbers: true,
        bigNumberStrings: true,
        multipleStatements: false
    });

    const runDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'unigo-upgrade-'));
    let fixture;
    try {
        const identity = await assertIdentity(connection, user);
        console.log(`Verified isolated target ${identity.databaseName}; MariaDB 10.11.16; account identity matches.`);

        assert.equal(
            await getSchemaObjectCount(connection),
            0,
            'Refusing to write: unigo_upgrade_test is not empty. Use a newly prepared isolated database.'
        );
        console.log('Verified isolated database is empty before migration.');

        const { baselineDirectory, combinedDirectory } = makeStagedDirectories(runDirectory);
        const baselineOutput = runMigration(baselineDirectory);
        assert.match(baselineOutput, /Done\. New migrations: 15\b/);
        let summary = await assertSchemaState(connection, KIN_MIGRATION_COUNT);
        await assertChecksums(summary.history, baselineDirectory, KIN_MIGRATION_COUNT);
        console.log(`PASS baseline stage: ${summary.tables} tables, ${summary.migrations} migration records, ${summary.primaryKeys} primary keys.`);

        const token = crypto.randomBytes(8).toString('hex');
        const username = `upgrade_${token}`;
        const email = `upgrade-${token}@example.invalid`;
        await connection.execute(
            `INSERT INTO users
                (username, email, password_hash, role, is_active, session_version)
             VALUES (?, ?, ?, 'user', TRUE, 0)`,
            [username, email, 'not-a-login-hash-upgrade-test-fixture']
        );
        fixture = { username, email };
        const [createdUsers] = await connection.execute(
            'SELECT id FROM users WHERE username = ? AND email = ?',
            [username, email]
        );
        assert.equal(createdUsers.length, 1, 'Could not read the generated upgrade fixture ID.');
        fixture.id = String(createdUsers[0].id);
        await connection.execute(
            `INSERT INTO profiles (user_id, first_name, last_name, display_name)
             VALUES (?, 'Upgrade', 'Fixture', ?)`,
            [fixture.id, `Upgrade ${token}`]
        );
        await verifyFixture(connection, username, email);
        const baselineCounts = await snapshotBaselineCounts(connection);
        console.log('PASS unique user/profile baseline fixtures created with tracked identifiers.');

        const upgradeOutput = runMigration(combinedDirectory);
        assert.match(upgradeOutput, /Done\. New migrations: 10\b/);
        summary = await assertSchemaState(connection, MIGRATION_COUNT);
        await assertChecksums(summary.history, combinedDirectory, MIGRATION_COUNT);
        assert.equal(await verifyFixture(connection, username, email), fixture.id, 'Sentinel ID changed during additive upgrade.');

        const afterUpgradeCounts = await snapshotBaselineCounts(connection);
        for (const [table, count] of baselineCounts) {
            assert.equal(afterUpgradeCounts.get(table), count, `Baseline table row count changed: ${table}.`);
        }
        console.log(`PASS upgrade stage: ${summary.tables} tables, ${summary.migrations} migration records, ${summary.primaryKeys} primary keys, ${summary.foreignKeys} foreign keys.`);
        console.log('PASS Kin migrations 001–015 checksums and baseline table row counts preserved.');

        const repeatOutput = runMigration(combinedDirectory);
        assert.match(repeatOutput, /Done\. New migrations: 0\b/);
        summary = await assertSchemaState(connection, MIGRATION_COUNT);
        await assertChecksums(summary.history, combinedDirectory, MIGRATION_COUNT);
        assert.equal(await verifyFixture(connection, username, email), fixture.id, 'Sentinel data changed after repeated migration.');
        const afterRepeatCounts = await snapshotBaselineCounts(connection);
        for (const [table, count] of baselineCounts) {
            assert.equal(afterRepeatCounts.get(table), count, `Baseline table row count changed on rerun: ${table}.`);
        }
        console.log('PASS repeated migration: zero new migrations and no baseline data/checksum changes.');
        console.log(`Verified schema source: ${sourceSummary.applicationTables} application tables, ${sourceSummary.foreignKeys} foreign keys, ${sourceSummary.uniqueConstraints} unique constraints, ${sourceSummary.ordinaryIndexes} ordinary indexes, ${sourceSummary.uniqueKeyIndexes} UNIQUE KEY indexes.`);
    } finally {
        if (fixture) {
            try {
                const identity = await assertIdentity(connection, user);
                if (identity.databaseName === DATABASE) {
                    if (fixture.id) {
                        await connection.execute('DELETE FROM profiles WHERE user_id = ?', [fixture.id]);
                    }
                    if (fixture.id) {
                        await connection.execute(
                            'DELETE FROM users WHERE id = ? AND username = ? AND email = ?',
                            [fixture.id, fixture.username, fixture.email]
                        );
                    } else {
                        await connection.execute(
                            'DELETE FROM users WHERE username = ? AND email = ?',
                            [fixture.username, fixture.email]
                        );
                    }
                    console.log('Fixture cleanup: removed only this run’s tracked user/profile fixtures.');
                }
            } catch (cleanupError) {
                console.error(`Fixture cleanup warning: ${cleanupError.message}`);
            }
        }
        await connection.end();
        fs.rmSync(runDirectory, { recursive: true, force: true });
    }
}

async function main() {
    const sourceSummary = validateSourceMigrations();
    console.log(
        `Offline migration validation: PASS (${sourceSummary.migrations} files in each directory; ` +
        '001–015 content matches baseline after line-ending normalization; matching table order; SQL structure and counts verified).'
    );
    console.log(
        `Static schema counts: ${sourceSummary.applicationTables} application tables, ` +
        `${sourceSummary.primaryKeys} primary keys, ${sourceSummary.foreignKeys} foreign keys, ` +
        `${sourceSummary.uniqueConstraints} unique constraints/indexes, ` +
        `${sourceSummary.ordinaryIndexes} ordinary secondary indexes.`
    );

    if (process.argv.includes('--offline')) return;
    await runDatabaseUpgrade(sourceSummary);
}

main().catch(error => {
    const password = process.env.DB_PASSWORD;
    const message = password ? String(error.message).split(password).join('[REDACTED]') : error.message;
    console.error(`Upgrade test failed: ${message}`);
    process.exitCode = 1;
});
