'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { OPERATIONS, STATES, inspectMigration, inspectOperation } = require('../../scripts/migration-026');

function metadataFrom(values = {}) {
  const key = (table, name) => `${table}.${name}`;
  return {
    getColumn: (table, name) => values.columns?.[key(table, name)] ?? null,
    getIndex: (table, name) => values.indexes?.[key(table, name)] ?? null,
    getForeignKey: (table, name) => values.foreignKeys?.[key(table, name)] ?? null,
    getCheck: (table, name) => values.checks?.[key(table, name)] ?? null,
  };
}

function exactMetadata() {
  const values = { columns: {}, indexes: {}, foreignKeys: {}, checks: {} };
  for (const operation of OPERATIONS) {
    if (operation.kind === 'index') {
      values.indexes[`${operation.table}.${operation.name}`] = operation.expected;
    } else if (operation.kind === 'column') {
      values.columns[`${operation.table}.${operation.name}`] = operation.expected;
    } else {
      const expected = operation.expected;
      for (const [name, definition] of Object.entries(expected.columns)) values.columns[`${operation.table}.${name}`] = definition;
      values.indexes[`${operation.table}.${expected.index.name}`] = expected.index;
      for (const fk of expected.foreignKeys) values.foreignKeys[`${operation.table}.${fk.name}`] = fk;
      values.checks[`${operation.table}.${expected.check.name}`] = expected.check.expression;
    }
  }
  return metadataFrom(values);
}

test('classifies an untouched schema as NOT_APPLIED', () => {
  assert.deepEqual(inspectMigration(metadataFrom()), OPERATIONS.map(({ id }) => ({ id, state: STATES.NOT_APPLIED })));
});

test('operation SQL exactly matches the ordered statements in migration 026', () => {
  const sqlPath = path.resolve(__dirname, '../../../database/migrations-mariadb/026_add_portfolio_university_and_cover.sql');
  const source = fs.readFileSync(sqlPath, 'utf8').replace(/\r\n/g, '\n').trim();
  const statements = source.split(';').map(statement => statement.trim()).filter(Boolean);
  assert.deepEqual(statements, OPERATIONS.map(operation => operation.sql.replace(/\r\n/g, '\n').replace(/;$/, '').trim()));
});

test('classifies all exact migration 026 definitions as APPLIED_EXACTLY', () => {
  assert.deepEqual(inspectMigration(exactMetadata()), OPERATIONS.map(({ id }) => ({ id, state: STATES.APPLIED_EXACTLY })));
});

test('recognizes earlier ALTER statements applied while later statements remain unapplied', () => {
  const values = exactMetadata();
  const partial = {
    ...values,
    getColumn: (table, name) => table === 'portfolios' || table === 'profiles' ? null : values.getColumn(table, name),
    getIndex: (table, name) => table === 'portfolios' ? null : values.getIndex(table, name),
    getForeignKey: (table, name) => table === 'portfolios' ? null : values.getForeignKey(table, name),
    getCheck: (table, name) => table === 'portfolios' ? null : values.getCheck(table, name),
  };
  assert.deepEqual(inspectMigration(partial), [
    { id: OPERATIONS[0].id, state: STATES.APPLIED_EXACTLY },
    { id: OPERATIONS[1].id, state: STATES.NOT_APPLIED },
    { id: OPERATIONS[2].id, state: STATES.NOT_APPLIED },
  ]);
});

test('rejects an out-of-order schema where a later ALTER exists before an earlier one', () => {
  const full = exactMetadata();
  const laterOnly = {
    ...full,
    getIndex: (table, name) => table === 'faculties' ? null : full.getIndex(table, name),
  };
  assert.deepEqual(inspectMigration(laterOnly).map(result => result.state), [
    STATES.NOT_APPLIED, STATES.CONFLICTING, STATES.CONFLICTING,
  ]);
});

test('classifies partially applied clauses within one ALTER as CONFLICTING', () => {
  const full = exactMetadata();
  const partial = {
    ...full,
    getColumn: (table, name) => table === 'portfolios' && name === 'faculty_id' ? null : full.getColumn(table, name),
  };
  assert.equal(inspectOperation(OPERATIONS[1], partial), STATES.CONFLICTING);
});

test('rejects a definition that differs from migration 026', () => {
  const full = exactMetadata();
  const conflict = {
    ...full,
    getColumn: (table, name) => table === 'profiles' && name === 'cover_url'
      ? { type: 'varchar(255)', nullable: true }
      : full.getColumn(table, name),
  };
  assert.equal(inspectOperation(OPERATIONS[2], conflict), STATES.CONFLICTING);
});

test('CHECK metadata comparison accepts harmless case and parenthesis formatting', () => {
  const full = exactMetadata();
  const withServerFormatting = {
    ...full,
    getCheck: (table, name) => table === 'portfolios'
      ? '(`faculty_id` IS NULL OR (`university_id` IS NOT NULL))'
      : full.getCheck(table, name),
  };
  assert.equal(inspectOperation(OPERATIONS[1], withServerFormatting), STATES.APPLIED_EXACTLY);
});
