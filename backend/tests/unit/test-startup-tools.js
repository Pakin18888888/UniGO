'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    classifyObjects, validateHistory, authorizedFreshMode,
    parseMariaDbVersion, isMariaDbVersion, classifyMariaDbVersion, assertMariaDbVersion
} = require('../../scripts/initialize-database');
const { splitSql, validateStatements } = require('../../scripts/restore-database');
const { validateRequiredCapabilities } = require('../../scripts/schema-compatibility');

const migrations = Array.from({ length: 26 }, (_, index) => ({
    file: index === 25 ? '026_add_portfolio_university_and_cover.sql' :
        `${String(index + 1).padStart(3, '0')}_create_table_${index + 1}.sql`,
    checksum: `hash-${index + 1}`
}));

test('startup classifies only a truly empty schema as fresh', () => {
    assert.equal(classifyObjects([], migrations), 'EMPTY');
    assert.throws(() => classifyObjects([{ name: 'users', type: 'BASE TABLE' }], migrations), /partial or incompatible/);
});

test('startup accepts exact migration history and rejects a checksum mismatch', () => {
    const history = migrations.map(({ file, checksum }) => ({ file_name: file, checksum }));
    assert.doesNotThrow(() => validateHistory(history, migrations));
    const changed = history.map(row => ({ ...row }));
    changed[0].checksum = 'altered';
    assert.throws(() => validateHistory(changed, migrations), /checksum verification failed/);
    assert.throws(() => validateHistory(history.slice(0, -1), migrations), /incomplete/);
});

test('fresh migration authorization is explicit and separates isolated from main targets', () => {
    const base = {
        MIGRATION_DB_NAME: 'unigo_account_test', MIGRATION_DB_HOST: '127.0.0.1',
        MIGRATION_DB_PORT: '3306', MIGRATION_DB_USER: 'unigo_migrator', MIGRATION_DB_PASSWORD: 'test-only'
    };
    assert.equal(authorizedFreshMode({ ...base, NODE_ENV: 'test', UNIGO_ISOLATED_TEST: '1', UNIGO_INITIALIZE_ISOLATED_TEST: '1' }), 'fresh-account');
    assert.equal(authorizedFreshMode({ ...base, NODE_ENV: 'test', UNIGO_ISOLATED_TEST: '1' }), null);
    assert.equal(authorizedFreshMode({ ...base, NODE_ENV: 'development', UNIGO_AUTO_INIT_EMPTY_DB: '1', MIGRATION_DB_NAME: 'unigo_db' }), 'fresh-main-install');
    assert.equal(authorizedFreshMode({ ...base, NODE_ENV: 'development', MIGRATION_DB_NAME: 'unigo_db' }), null);
});

test('MariaDB versions are capability-tested rather than rejected by release number', () => {
    assert.equal(parseMariaDbVersion('10.11.16-MariaDB').version, '10.11.16');
    assert.equal(isMariaDbVersion('10.11.16-MariaDB-ubu2204'), true);
    assert.equal(isMariaDbVersion('10.11.23-MariaDB'), true);
    for (const version of ['10.4.32-MariaDB', '10.6.21-MariaDB', '10.11.16-MariaDB', '11.4.5-MariaDB']) {
        assert.equal(isMariaDbVersion(version), true);
        assert.doesNotThrow(() => assertMariaDbVersion(version, 'Fresh database migration'));
    }
    assert.equal(classifyMariaDbVersion('10.11.16-MariaDB').status, 'RUNTIME_VERIFIED');
    assert.equal(classifyMariaDbVersion('10.4.32-MariaDB').status, 'MARIADB_UNVERIFIED');
    assert.equal(classifyMariaDbVersion('11.4.5-MariaDB').status, 'MARIADB_UNVERIFIED');
    assert.equal(isMariaDbVersion('8.0.36'), false);
    assert.throws(() => assertMariaDbVersion('8.0.36', 'Fresh database migration'), /requires a MariaDB server/);
});

function migration026Metadata() {
    const columns = new Map([
        ['portfolios.university_id', { columnType: 'int unsigned', nullable: 'YES' }],
        ['portfolios.faculty_id', { columnType: 'int unsigned', nullable: 'YES' }],
        ['portfolios.cover_image_key', { columnType: 'varchar(500)', nullable: 'YES' }],
        ['profiles.cover_url', { columnType: 'varchar(500)', nullable: 'YES' }]
    ]);
    const indexes = new Map([
        ['faculties.uq_faculties_university_id_id', { unique: true, columns: ['university_id', 'id'] }],
        ['portfolios.idx_portfolios_university_visibility_deleted', { unique: false, columns: ['university_id', 'visibility', 'deleted_at'] }]
    ]);
    const foreignKeys = new Map([
        ['portfolios.fk_portfolios_university', { columns: ['university_id'], referencedTable: 'universities', referencedColumns: ['id'], deleteRule: 'RESTRICT', updateRule: 'RESTRICT' }],
        ['portfolios.fk_portfolios_faculty_university', { columns: ['university_id', 'faculty_id'], referencedTable: 'faculties', referencedColumns: ['university_id', 'id'], deleteRule: 'RESTRICT', updateRule: 'RESTRICT' }]
    ]);
    const checks = new Map([['portfolios.chk_portfolio_faculty_requires_university', 'faculty_id IS NULL OR university_id IS NOT NULL']]);
    return {
        getColumn: (table, name) => columns.get(`${table}.${name}`) || null,
        getIndex: (table, name) => indexes.get(`${table}.${name}`) || null,
        getForeignKey: (table, name) => foreignKeys.get(`${table}.${name}`) || null,
        getCheck: (table, name) => checks.get(`${table}.${name}`) || null
    };
}

test('schema capability validation checks InnoDB, utf8mb4 collation, FK/index/column/CHECK definitions', () => {
    const tables = Array.from({ length: 26 }, (_, index) => ({ name: `table_${index}`, engine: 'InnoDB', collation: 'utf8mb4_unicode_ci' }));
    assert.deepEqual(validateRequiredCapabilities({ tables, migration026Metadata: migration026Metadata() }), {
        tables: 26, migration026Operations: 3, status: 'READY'
    });
    assert.throws(() => validateRequiredCapabilities({
        tables: tables.map((table, index) => index === 3 ? { ...table, engine: 'MyISAM' } : table),
        migration026Metadata: migration026Metadata()
    }), /expected InnoDB/);
    const broken = migration026Metadata();
    assert.throws(() => validateRequiredCapabilities({
        tables, migration026Metadata: { ...broken, getCheck: () => null }
    }), /missing or conflicting/);
});

test('SQL backup statement parsing preserves semicolons within quoted values', () => {
    const statements = splitSql("-- heading\nINSERT INTO t VALUES ('one;two', 'it\\'s ok'); /*!40101 SET NAMES utf8mb4 */;");
    assert.equal(statements.length, 2);
    assert.match(statements[0], /one;two/);
    assert.match(statements[1], /SET NAMES utf8mb4/);
});

test('SQL backup parser allows table/data statements but rejects database switching and destructive statements', () => {
    assert.doesNotThrow(() => validateStatements([
        'CREATE TABLE t (id INT PRIMARY KEY)',
        "INSERT INTO t VALUES ('x; y')",
        'SET NAMES utf8mb4'
    ], 'unigo_db'));
    for (const statement of ['USE other_db', 'CREATE DATABASE other_db', 'GRANT ALL ON *.* TO x', 'DROP TABLE t', 'SET GLOBAL time_zone = \'UTC\'']) {
        assert.throws(() => validateStatements([statement], 'unigo_db'));
    }
    assert.throws(() => validateStatements(['INSERT INTO other_db.t VALUES (1)'], 'unigo_db'), /different database/);
});

test('SQL schema validation ignores decimal values, quoted strings and comments', () => {
    assert.doesNotThrow(() => validateStatements([
        "INSERT INTO prices (amount, note) VALUES (0.00, 'other_db.table'), (3.50, \"quoted.schema\") /* other_db.hidden */",
        'CREATE TABLE `unigo_db`.`allowed_table` (amount DECIMAL(4,2)) -- other_db.fake_table\n'
    ], 'unigo_db'));
});

test('SQL schema validation rejects cross-database table and foreign-key references', () => {
    for (const statement of [
        'INSERT INTO other_db.users (id) VALUES (1)',
        'CREATE TABLE `other_db`.`users` (id INT)',
        'ALTER TABLE other_db.users ADD COLUMN display_name VARCHAR(20)',
        'INSERT INTO archive SELECT id FROM other_db.users',
        'CREATE TABLE child (id INT, FOREIGN KEY (id) REFERENCES `other_db`.`users` (id))',
        'CREATE TABLE child (id INT, FOREIGN KEY (id) REFERENCES "other_db"."users" (id))',
        'LOCK TABLES other_db.users WRITE'
    ]) {
        assert.throws(() => validateStatements([statement], 'unigo_db'), /different database/);
    }
});

test('SQL backup parser rejects custom delimiters and malformed quotes', () => {
    assert.throws(() => splitSql('DELIMITER //\nCREATE PROCEDURE p() BEGIN SELECT 1; END//'), /DELIMITER/);
    assert.throws(() => splitSql("INSERT INTO t VALUES ('unterminated)"), /unterminated/);
});
