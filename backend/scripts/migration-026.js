'use strict';

// Metadata-only description of migration 026. Importing this module never opens
// a connection and never executes SQL; migrate.js integration is intentionally separate.
const STATES = Object.freeze({
  NOT_APPLIED: 'NOT_APPLIED',
  APPLIED_EXACTLY: 'APPLIED_EXACTLY',
  CONFLICTING: 'CONFLICTING',
});
const FILE_NAME = '026_add_portfolio_university_and_cover.sql';

// Keep this order and SQL aligned with database/migrations-mariadb/026_...sql.
// Each entry represents one ALTER TABLE statement. The portfolios ALTER is one
// indivisible classified operation containing all its clauses.
const OPERATIONS = Object.freeze([
  Object.freeze({
    id: 'faculties_unique_university_id_id',
    sql: 'ALTER TABLE faculties\n  ADD UNIQUE KEY uq_faculties_university_id_id (university_id, id);',
    kind: 'index', table: 'faculties', name: 'uq_faculties_university_id_id',
    expected: Object.freeze({ unique: true, columns: Object.freeze(['university_id', 'id']) }),
  }),
  Object.freeze({
    id: 'portfolios_add_university_faculty_cover_and_constraints',
    sql: 'ALTER TABLE portfolios\n  ADD COLUMN university_id INT UNSIGNED NULL,\n  ADD COLUMN faculty_id INT UNSIGNED NULL,\n  ADD COLUMN cover_image_key VARCHAR(500) NULL,\n  ADD INDEX idx_portfolios_university_visibility_deleted (university_id, visibility, deleted_at),\n  ADD CONSTRAINT fk_portfolios_university\n    FOREIGN KEY (university_id) REFERENCES universities(id)\n    ON DELETE RESTRICT ON UPDATE RESTRICT,\n  ADD CONSTRAINT fk_portfolios_faculty_university\n    FOREIGN KEY (university_id, faculty_id) REFERENCES faculties(university_id, id)\n    ON DELETE RESTRICT ON UPDATE RESTRICT,\n  ADD CONSTRAINT chk_portfolio_faculty_requires_university\n    CHECK (faculty_id IS NULL OR university_id IS NOT NULL);',
    kind: 'portfolio-definition', table: 'portfolios',
    expected: Object.freeze({
      columns: Object.freeze({
        university_id: Object.freeze({ type: 'int unsigned', nullable: true }),
        faculty_id: Object.freeze({ type: 'int unsigned', nullable: true }),
        cover_image_key: Object.freeze({ type: 'varchar(500)', nullable: true }),
      }),
      index: Object.freeze({ name: 'idx_portfolios_university_visibility_deleted', unique: false, columns: Object.freeze(['university_id', 'visibility', 'deleted_at']) }),
      foreignKeys: Object.freeze([
        Object.freeze({ name: 'fk_portfolios_university', columns: Object.freeze(['university_id']), referencedTable: 'universities', referencedColumns: Object.freeze(['id']), onDelete: 'RESTRICT', onUpdate: 'RESTRICT' }),
        Object.freeze({ name: 'fk_portfolios_faculty_university', columns: Object.freeze(['university_id', 'faculty_id']), referencedTable: 'faculties', referencedColumns: Object.freeze(['university_id', 'id']), onDelete: 'RESTRICT', onUpdate: 'RESTRICT' }),
      ]),
      check: Object.freeze({ name: 'chk_portfolio_faculty_requires_university', expression: 'faculty_id IS NULL OR university_id IS NOT NULL' }),
    }),
  }),
  Object.freeze({
    id: 'profiles_add_cover_url',
    sql: 'ALTER TABLE profiles\n  ADD COLUMN cover_url VARCHAR(500) NULL;',
    kind: 'column', table: 'profiles', name: 'cover_url',
    expected: Object.freeze({ type: 'varchar(500)', nullable: true }),
  }),
]);

function normalizeType(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/^int\(10\)(?=\s|$)/, 'int');
}

function normalizeColumns(value) {
  return Array.isArray(value) ? value.map((item) => String(item).toLowerCase()) : null;
}

function normalizeNullable(value) {
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['yes', 'true', '1'].includes(normalized)) return true;
  if (['no', 'false', '0'].includes(normalized)) return false;
  return null;
}

function normalizeCheck(value) {
  // This migration's expression contains only IS NULL and OR, so parentheses
  // and whitespace are metadata formatting rather than semantic differences.
  return String(value || '').toLowerCase().replace(/`/g, '').replace(/[()\s]+/g, '').trim();
}

function absentOrMatch(actual, expected, matches) {
  if (actual == null) return STATES.NOT_APPLIED;
  return matches(actual, expected) ? STATES.APPLIED_EXACTLY : STATES.CONFLICTING;
}

function sameColumn(actual, expected) {
  if (typeof actual === 'string') actual = { type: actual };
  const type = actual && (actual.columnType || actual.column_type || actual.type);
  const nullable = actual && (actual.nullable !== undefined ? actual.nullable : actual.isNullable !== undefined ? actual.isNullable : actual.is_nullable);
  return normalizeType(type) === normalizeType(expected.type) && normalizeNullable(nullable) === expected.nullable;
}

function sameIndex(actual, expected) {
  const unique = actual.unique !== undefined ? Boolean(actual.unique) : Number(actual.nonUnique ?? actual.non_unique) === 0;
  return unique === expected.unique && JSON.stringify(normalizeColumns(actual.columns)) === JSON.stringify(expected.columns);
}

function sameForeignKey(actual, expected) {
  return JSON.stringify(normalizeColumns(actual.columns)) === JSON.stringify(expected.columns)
    && String(actual.referencedTable || actual.referenced_table || '').toLowerCase() === expected.referencedTable
    && JSON.stringify(normalizeColumns(actual.referencedColumns || actual.referenced_columns)) === JSON.stringify(expected.referencedColumns)
    && String(actual.onDelete || actual.deleteRule || actual.delete_rule || '').toUpperCase() === expected.onDelete
    && String(actual.onUpdate || actual.updateRule || actual.update_rule || '').toUpperCase() === expected.onUpdate;
}

function inspectPortfolioDefinition(metadata, operation) {
  const expected = operation.expected;
  const checks = [];
  for (const [name, definition] of Object.entries(expected.columns)) {
    checks.push(absentOrMatch(metadata.getColumn(operation.table, name), definition, sameColumn));
  }
  checks.push(absentOrMatch(metadata.getIndex(operation.table, expected.index.name), expected.index, sameIndex));
  for (const fk of expected.foreignKeys) {
    checks.push(absentOrMatch(metadata.getForeignKey(operation.table, fk.name), fk, sameForeignKey));
  }
  checks.push(absentOrMatch(metadata.getCheck(operation.table, expected.check.name), expected.check.expression,
    (actual, expression) => normalizeCheck(typeof actual === 'string' ? actual : actual.expression || actual.checkClause || actual.check_clause) === normalizeCheck(expression)));
  if (checks.includes(STATES.CONFLICTING)) return STATES.CONFLICTING;
  if (checks.every((state) => state === STATES.NOT_APPLIED)) return STATES.NOT_APPLIED;
  if (checks.every((state) => state === STATES.APPLIED_EXACTLY)) return STATES.APPLIED_EXACTLY;
  return STATES.CONFLICTING;
}

function inspectOperation(operation, metadata) {
  if (!operation || !metadata || typeof metadata.getColumn !== 'function'
      || typeof metadata.getIndex !== 'function' || typeof metadata.getForeignKey !== 'function'
      || typeof metadata.getCheck !== 'function') {
    throw new TypeError('operation and complete metadata adapter are required');
  }
  if (operation.kind === 'portfolio-definition') return inspectPortfolioDefinition(metadata, operation);
  if (operation.kind === 'column') {
    return absentOrMatch(metadata.getColumn(operation.table, operation.name), operation.expected, sameColumn);
  }
  if (operation.kind === 'index') {
    return absentOrMatch(metadata.getIndex(operation.table, operation.name), operation.expected, sameIndex);
  }
  throw new TypeError(`unsupported migration operation: ${operation.kind}`);
}

function inspectMigration(metadata) {
  const results = OPERATIONS.map((operation) => ({
    id: operation.id,
    state: inspectOperation(operation, metadata),
  }));
  let foundUnapplied = false;
  for (const result of results) {
    if (result.state === STATES.NOT_APPLIED) foundUnapplied = true;
    else if (result.state === STATES.APPLIED_EXACTLY && foundUnapplied) result.state = STATES.CONFLICTING;
  }
  return results.map(result => Object.freeze(result));
}

module.exports = Object.freeze({ FILE_NAME, STATES, OPERATIONS, inspectOperation, inspectMigration });
