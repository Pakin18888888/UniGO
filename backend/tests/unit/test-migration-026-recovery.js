'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { OPERATIONS } = require('../../scripts/migration-026');
const { validate025UpgradeState } = require('../../scripts/migration-026-recovery');

const BASE_MIGRATIONS = Array.from({ length: 25 }, (_, index) => ({
    file: `${String(index + 1).padStart(3, '0')}_baseline_${index + 1}.sql`,
    hash: `base-${index + 1}`
}));
const MIGRATION_026 = { file: '026_add_portfolio_university_and_cover.sql', hash: 'migration-026-hash', special: 'portfolio-026' };
const MIGRATIONS = [...BASE_MIGRATIONS, MIGRATION_026];
const HISTORY_025 = BASE_MIGRATIONS.map(({ file, hash }) => ({ file_name: file, checksum: hash }));
const TABLES = ['schema_migrations', ...Array.from({ length: 25 }, (_, index) => `table_${String(index + 1).padStart(2, '0')}`)];

function emptyMetadata() {
    return {
        getColumn: () => null,
        getIndex: () => null,
        getForeignKey: () => null,
        getCheck: () => null
    };
}

function completeMetadata() {
    const columns = new Map(), indexes = new Map(), foreignKeys = new Map(), checks = new Map();
    for (const operation of OPERATIONS) {
        if (operation.kind === 'index') indexes.set(`${operation.table}.${operation.name}`, operation.expected);
        else if (operation.kind === 'column') columns.set(`${operation.table}.${operation.name}`, operation.expected);
        else {
            for (const [name, value] of Object.entries(operation.expected.columns)) columns.set(`${operation.table}.${name}`, value);
            indexes.set(`${operation.table}.${operation.expected.index.name}`, operation.expected.index);
            for (const fk of operation.expected.foreignKeys) foreignKeys.set(`${operation.table}.${fk.name}`, fk);
            checks.set(`${operation.table}.${operation.expected.check.name}`, operation.expected.check.expression);
        }
    }
    return fromMaps(columns, indexes, foreignKeys, checks);
}

function fromMaps(columns, indexes, foreignKeys, checks) {
    return {
        getColumn: (table, name) => columns.get(`${table}.${name}`) || null,
        getIndex: (table, name) => indexes.get(`${table}.${name}`) || null,
        getForeignKey: (table, name) => foreignKeys.get(`${table}.${name}`) || null,
        getCheck: (table, name) => checks.get(`${table}.${name}`) || null
    };
}

function input(overrides = {}) {
    return {
        databaseName: 'unigo_account_test',
        expectedDatabaseName: 'unigo_account_test',
        tableNames: TABLES,
        expectedTableNames: TABLES,
        history: HISTORY_025,
        migrations: MIGRATIONS,
        metadata: emptyMetadata(),
        primaryKeyCount: 26,
        foreignKeyCount: 28,
        ...overrides
    };
}

function firstOperationMetadata() {
    const indexes = new Map([[`faculties.${OPERATIONS[0].name}`, OPERATIONS[0].expected]]);
    return fromMaps(new Map(), indexes, new Map(), new Map());
}

function firstTwoOperationsMetadata() {
    const full = completeMetadata();
    return {
        ...full,
        getColumn: (table, name) => table === 'profiles' ? null : full.getColumn(table, name),
    };
}

test('accepts a clean migration 025 baseline', () => {
    assert.equal(validate025UpgradeState(input()).state, 'BASELINE_025');
});

test('accepts operation 1 applied with the 025 foreign-key count', () => {
    assert.equal(validate025UpgradeState(input({ metadata: firstOperationMetadata() })).state, 'VALID_PARTIAL_PREFIX');
});

test('accepts operations 1 and 2 applied only with 30 foreign keys', () => {
    const result = validate025UpgradeState(input({ metadata: firstTwoOperationsMetadata(), foreignKeyCount: 30 }));
    assert.equal(result.state, 'VALID_PARTIAL_PREFIX');
    assert.equal(result.expectedForeignKeys, 30);
});

test('accepts all operations applied before migration 026 history was recorded', () => {
    assert.equal(validate025UpgradeState(input({ metadata: completeMetadata(), foreignKeyCount: 30 })).state, 'ALL_OPERATIONS_APPLIED_UNRECORDED');
});

test('accepts an already recorded and exact migration 026 as completed', () => {
    const history = [...HISTORY_025, { file_name: MIGRATION_026.file, checksum: MIGRATION_026.hash }];
    const result = validate025UpgradeState(input({ history, metadata: completeMetadata(), foreignKeyCount: 30 }));
    assert.equal(result.state, 'COMPLETED');
    assert.equal(result.migration026Recorded, true);
    assert.throws(() => validate025UpgradeState(input({ history, metadata: emptyMetadata() })), /recorded but its complete schema is not present/);
});

test('rejects an unexpected foreign-key count', () => {
    assert.throws(() => validate025UpgradeState(input({ foreignKeyCount: 29 })), /foreign keys/);
    assert.throws(() => validate025UpgradeState(input({ metadata: firstOperationMetadata(), foreignKeyCount: 30 })), /foreign keys/);
    assert.throws(() => validate025UpgradeState(input({ metadata: firstTwoOperationsMetadata(), foreignKeyCount: 28 })), /foreign keys/);
});

test('rejects a conflicting migration definition', () => {
    const full = completeMetadata();
    const conflict = {
        ...full,
        getColumn: (table, name) => table === 'profiles' && name === 'cover_url'
            ? { type: 'varchar(255)', nullable: true } : full.getColumn(table, name)
    };
    assert.throws(() => validate025UpgradeState(input({ metadata: conflict, foreignKeyCount: 30 })), /conflicting or out-of-order/);
});

test('rejects a checksum mismatch, including a recorded 026 mismatch', () => {
    const badBaseline = HISTORY_025.map(row => ({ ...row }));
    badBaseline[10].checksum = 'wrong';
    assert.throws(() => validate025UpgradeState(input({ history: badBaseline })), /checksum mismatch/);
    const recorded = [...HISTORY_025, { file_name: MIGRATION_026.file, checksum: 'wrong' }];
    assert.throws(() => validate025UpgradeState(input({ history: recorded, metadata: completeMetadata(), foreignKeyCount: 30 })), /checksum mismatch/);
});

test('rejects a wrong database target and unexpected table or primary-key count', () => {
    assert.throws(() => validate025UpgradeState(input({ databaseName: 'unigo_db' })), /Wrong database target/);
    assert.throws(() => validate025UpgradeState(input({ tableNames: [...TABLES, 'unexpected_table'] })), /exact 025 application schema/);
    assert.throws(() => validate025UpgradeState(input({ primaryKeyCount: 25 })), /26 primary keys/);
});

