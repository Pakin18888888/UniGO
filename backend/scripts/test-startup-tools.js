'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyObjects, validateHistory, authorizedFreshMode } = require('./initialize-database');
const { splitSql, validateStatements } = require('./restore-database');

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
    assert.equal(authorizedFreshMode({ ...base, NODE_ENV: 'development', UNIGO_AUTO_INIT_EMPTY_DB: '1', UNIGO_FRESH_INSTALL_CONFIRM: 'unigo_db', UNIGO_MAIN_FRESH_INSTALL_VERIFIED: '1', MIGRATION_DB_NAME: 'unigo_db' }), 'fresh-main-install');
    assert.equal(authorizedFreshMode({ ...base, NODE_ENV: 'development', UNIGO_AUTO_INIT_EMPTY_DB: '1', UNIGO_FRESH_INSTALL_CONFIRM: 'unigo_db', MIGRATION_DB_NAME: 'unigo_db' }), null);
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

test('SQL backup parser rejects custom delimiters and malformed quotes', () => {
    assert.throws(() => splitSql('DELIMITER //\nCREATE PROCEDURE p() BEGIN SELECT 1; END//'), /DELIMITER/);
    assert.throws(() => splitSql("INSERT INTO t VALUES ('unterminated)"), /unterminated/);
});
