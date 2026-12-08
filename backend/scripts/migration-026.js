// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   normalizeType, normalizeColumns, normalizeNullable, normalizeCheck
//   absentOrMatch, sameColumn, sameIndex, sameForeignKey
//   inspectPortfolioDefinition, inspectOperation, inspectMigration

// เตรียมและตรวจฐานข้อมูลสำหรับ migration-026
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

// จัดข้อความชนิดข้อมูลให้อยู่ในรูปแบบเดียวกันก่อนเทียบ
function normalizeType(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ส่ง เรียก String(value || '').trim().toLowerCase().replace(/\s+/g, ' ').replace() โดยส่ง /^int\(10\)(?=\s|$)/, “int” กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/^int\(10\)(?=\s|$)/, 'int');
}

// จัดรายชื่อคอลัมน์ให้อยู่ในรูปแบบเดียวกัน
function normalizeColumns(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ส่ง ค่าที่เลือกตามเงื่อนไข Array.isArray(value) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return Array.isArray(value) ? value.map((item) => String(item).toLowerCase()) : null;
}

// จัดค่าว่าอนุญาตให้ว่างได้หรือไม่ก่อนตรวจเทียบ
function normalizeNullable(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // ถ้า typeof value เท่ากับ “boolean” ให้ส่ง value กลับไปทันที
  if (typeof value === 'boolean') return value;
  // เรียก String(value).trim().toLowerCase() แล้วเก็บผลไว้ใน normalized
  const normalized = String(value).trim().toLowerCase();
  // ถ้า ['yes', 'true', '1'].includes(normalized) เป็นจริงหรือมีค่า ให้ส่ง true กลับไปทันที
  if (['yes', 'true', '1'].includes(normalized)) return true;
  // ถ้า ['no', 'false', '0'].includes(normalized) เป็นจริงหรือมีค่า ให้ส่ง false กลับไปทันที
  if (['no', 'false', '0'].includes(normalized)) return false;
  // ส่ง null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return null;
}

// จัดข้อความเงื่อนไขตรวจค่าก่อนนำไปเทียบ
function normalizeCheck(value) {
  // ค่าที่รับมา: value = ค่าที่ต้องการตรวจหรือใช้งาน

  // This migration's expression contains only IS NULL and OR, so parentheses
  // and whitespace are metadata formatting rather than semantic differences.
  // ส่ง ตัดช่องว่างหน้าและหลังข้อความใน String(value || '').toLowerCase().replace(/`/g, '').replace(/[()\s]+/g, '') กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return String(value || '').toLowerCase().replace(/`/g, '').replace(/[()\s]+/g, '').trim();
}

// ยอมรับเมื่อยังไม่มีรายการหรือมีค่าตรงตามที่กำหนด
function absentOrMatch(actual, expected, matches) {
  // ค่าที่รับมา: actual / expected / matches

  // ถ้า actual เท่ากับ null ให้ส่ง STATES.NOT_APPLIED กลับไปทันที
  if (actual == null) return STATES.NOT_APPLIED;
  // ส่ง ค่าที่เลือกตามเงื่อนไข matches(actual, expected) เป็นจริงหรือมีค่า กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return matches(actual, expected) ? STATES.APPLIED_EXACTLY : STATES.CONFLICTING;
}

// ตรวจว่าคอลัมน์จริงตรงกับโครงสร้างที่คาดไว้
function sameColumn(actual, expected) {
  // ค่าที่รับมา: actual / expected

  // ถ้า typeof actual เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
  if (typeof actual === 'string') actual = { type: actual };
  // เก็บ ผลตรวจเงื่อนไข actual เป็นจริงหรือมีค่า และ actual.columnType หรือ actual.column_type หรือ actual.type เป็นจริงหรือมีค่า ไว้ใน type
  const type = actual && (actual.columnType || actual.column_type || actual.type);
  // เก็บ ผลตรวจเงื่อนไข actual เป็นจริงหรือมีค่า และ actual.nullable !== undefined ? actual.nullable : actual.isNullable !== undefined ? actual.isNu เป็นจริงหรือมีค่า ไว้ใน nullable
  const nullable = actual && (actual.nullable !== undefined ? actual.nullable : actual.isNullable !== undefined ? actual.isNullable : actual.is_nullable);
  // ส่ง ผลตรวจเงื่อนไข normalizeType(type) เท่ากับ normalizeType(expected.type) และ normalizeNullable(nullable) เท่ากับ expected.nullable กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return normalizeType(type) === normalizeType(expected.type) && normalizeNullable(nullable) === expected.nullable;
}

// ตรวจว่าดัชนีจริงตรงกับโครงสร้างที่คาดไว้
function sameIndex(actual, expected) {
  // ค่าที่รับมา: actual / expected

  // เก็บ ค่าที่เลือกตามเงื่อนไข actual.unique ไม่เท่ากับ undefined ไว้ใน unique
  const unique = actual.unique !== undefined ? Boolean(actual.unique) : Number(actual.nonUnique ?? actual.non_unique) === 0;
  // ส่ง ผลตรวจเงื่อนไข unique เท่ากับ expected.unique และ JSON.stringify(normalizeColumns(actual.columns)) เท่ากับ JSON.stringify(expected.columns) กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return unique === expected.unique && JSON.stringify(normalizeColumns(actual.columns)) === JSON.stringify(expected.columns);
}

// ตรวจว่าความสัมพันธ์ตารางตรงกับโครงสร้างที่คาดไว้
function sameForeignKey(actual, expected) {
  // ค่าที่รับมา: actual / expected

  return JSON.stringify(normalizeColumns(actual.columns)) === JSON.stringify(expected.columns)
    && String(actual.referencedTable || actual.referenced_table || '').toLowerCase() === expected.referencedTable
    && JSON.stringify(normalizeColumns(actual.referencedColumns || actual.referenced_columns)) === JSON.stringify(expected.referencedColumns)
    && String(actual.onDelete || actual.deleteRule || actual.delete_rule || '').toUpperCase() === expected.onDelete
    && String(actual.onUpdate || actual.updateRule || actual.update_rule || '').toUpperCase() === expected.onUpdate;
}

// ตรวจโครงสร้างของพอร์ตสำหรับงานที่กำลังจะทำ
function inspectPortfolioDefinition(metadata, operation) {
  // ค่าที่รับมา: metadata = รายละเอียดโครงสร้างที่อ่านมา / operation = ชื่อขั้นตอนที่กำลังทำ

  // เก็บ ค่า operation.expected ไว้ใน expected
  const expected = operation.expected;
  // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน checks
  const checks = [];
  // อ่าน Object.entries(expected.columns) ทีละรายการแล้วทำคำสั่งในลูป
  for (const [name, definition] of Object.entries(expected.columns)) {
    // เพิ่ม absentOrMatch(metadata.getColumn(operation.table, name), definition, sameColumn) ต่อท้ายรายการ checks
    checks.push(absentOrMatch(metadata.getColumn(operation.table, name), definition, sameColumn));
  }
  // เพิ่ม absentOrMatch(metadata.getIndex(operation.table, expected.index.name), expected.index, sameInde ต่อท้ายรายการ checks
  checks.push(absentOrMatch(metadata.getIndex(operation.table, expected.index.name), expected.index, sameIndex));
  // อ่าน expected.foreignKeys ทีละรายการแล้วทำคำสั่งในลูป
  for (const fk of expected.foreignKeys) {
    // เพิ่ม absentOrMatch(metadata.getForeignKey(operation.table, fk.name), fk, sameForeignKey) ต่อท้ายรายการ checks
    checks.push(absentOrMatch(metadata.getForeignKey(operation.table, fk.name), fk, sameForeignKey));
  }
  // เพิ่ม absentOrMatch(metadata.getCheck(operation.table, expected.check.name), expected.check.expressio ต่อท้ายรายการ checks
  checks.push(absentOrMatch(metadata.getCheck(operation.table, expected.check.name), expected.check.expression,
    (actual, expression) => normalizeCheck(typeof actual === 'string' ? actual : actual.expression || actual.checkClause || actual.check_clause) === normalizeCheck(expression)));
  // ถ้า checks.includes(STATES.CONFLICTING) เป็นจริงหรือมีค่า ให้ส่ง STATES.CONFLICTING กลับไปทันที
  if (checks.includes(STATES.CONFLICTING)) return STATES.CONFLICTING;
  // ถ้า checks.every((state) => state === STATES.NOT_APPLIED) เป็นจริงหรือมีค่า ให้ส่ง STATES.NOT_APPLIED กลับไปทันที
  if (checks.every((state) => state === STATES.NOT_APPLIED)) return STATES.NOT_APPLIED;
  // ถ้า checks.every((state) => state === STATES.APPLIED_EXACTLY) เป็นจริงหรือมีค่า ให้ส่ง STATES.APPLIED_EXACTLY กลับไปทันที
  if (checks.every((state) => state === STATES.APPLIED_EXACTLY)) return STATES.APPLIED_EXACTLY;
  // ส่ง ค่า STATES.CONFLICTING กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return STATES.CONFLICTING;
}

// ตรวจองค์ประกอบที่แต่ละขั้นตอนปรับโครงสร้างต้องใช้
function inspectOperation(operation, metadata) {
  // ค่าที่รับมา: operation = ชื่อขั้นตอนที่กำลังทำ / metadata = รายละเอียดโครงสร้างที่อ่านมา

  // ถ้า !operation || !metadata || typeof metadata.getColumn !== 'function' หรือ typeof metadata.getIndex !== 'function' หรือ typeof metadata.getForeignKey ไม่เท่ากับ “function” หรือ typeof metadata.getCheck ไม่เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
  if (!operation || !metadata || typeof metadata.getColumn !== 'function'
      || typeof metadata.getIndex !== 'function' || typeof metadata.getForeignKey !== 'function'
      || typeof metadata.getCheck !== 'function') {
    // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
    throw new TypeError('operation and complete metadata adapter are required');
  }
  // ถ้า operation.kind เท่ากับ “portfolio-definition” ให้ส่ง inspectPortfolioDefinition(metadata, operation) กลับไปทันที
  if (operation.kind === 'portfolio-definition') return inspectPortfolioDefinition(metadata, operation);
  // ถ้า operation.kind เท่ากับ “column” ให้ทำคำสั่งในเงื่อนไขนี้
  if (operation.kind === 'column') {
    // ส่ง เรียก absentOrMatch() เพื่อยอมรับเมื่อยังไม่มีรายการหรือมีค่าตรงตามที่กำหนด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return absentOrMatch(metadata.getColumn(operation.table, operation.name), operation.expected, sameColumn);
  }
  // ถ้า operation.kind เท่ากับ “index” ให้ทำคำสั่งในเงื่อนไขนี้
  if (operation.kind === 'index') {
    // ส่ง เรียก absentOrMatch() เพื่อยอมรับเมื่อยังไม่มีรายการหรือมีค่าตรงตามที่กำหนด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return absentOrMatch(metadata.getIndex(operation.table, operation.name), operation.expected, sameIndex);
  }
  // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
  throw new TypeError(`unsupported migration operation: ${operation.kind}`);
}

// ตรวจว่าฐานข้อมูลพร้อมสำหรับการปรับโครงสร้างชุดนี้
function inspectMigration(metadata) {
  // ค่าที่รับมา: metadata = รายละเอียดโครงสร้างที่อ่านมา

  // แปลงแต่ละรายการใน OPERATIONS แล้วรวมเป็นรายการใหม่ แล้วเก็บไว้ใน results
  const results = OPERATIONS.map((operation) => ({
    id: operation.id,
    state: inspectOperation(operation, metadata),
  }));
  // เก็บ false ไว้ใน foundUnapplied
  let foundUnapplied = false;
  // อ่าน results ทีละรายการแล้วทำคำสั่งในลูป
  for (const result of results) {
    // ถ้า result.state เท่ากับ STATES.NOT_APPLIED ให้ทำคำสั่งในเงื่อนไขนี้
    if (result.state === STATES.NOT_APPLIED) foundUnapplied = true;
    else if (result.state === STATES.APPLIED_EXACTLY && foundUnapplied) result.state = STATES.CONFLICTING;
  }
  // ส่ง แปลงแต่ละรายการใน results แล้วรวมเป็นรายการใหม่ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
  return results.map(result => Object.freeze(result));
}

module.exports = Object.freeze({ FILE_NAME, STATES, OPERATIONS, inspectOperation, inspectMigration });
