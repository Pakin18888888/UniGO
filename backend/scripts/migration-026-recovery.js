// เตรียมและตรวจฐานข้อมูลสำหรับ migration-026-recovery
'use strict';

const migration026 = require('./migration-026');

// ตรวจสถานะก่อนอัปเกรดจากโครงสร้างชุด 025
function validate025UpgradeState({
    databaseName,
    expectedDatabaseName,
    tableNames,
    expectedTableNames,
    history,
    migrations,
    metadata,
    primaryKeyCount,
    foreignKeyCount
}) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ databaseName, expectedDatabaseName, tableNames, expectedTableNames, history, migrations, metadata, primaryKeyCount, foreignKeyCount

    // ถ้า databaseName ไม่เท่ากับ expectedDatabaseName ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (databaseName !== expectedDatabaseName) throw new Error('Wrong database target.');

    // เก็บ เรียงลำดับ [...tableNames] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน actualTables
    const actualTables = [...tableNames].sort();
    // เก็บ เรียงลำดับ [...expectedTableNames] ตามกติกาในฟังก์ชันเปรียบเทียบ ไว้ใน expectedTables
    const expectedTables = [...expectedTableNames].sort();
    // ถ้า JSON.stringify(actualTables) ไม่เท่ากับ JSON.stringify(expectedTables) ให้ทำคำสั่งในเงื่อนไขนี้
    if (JSON.stringify(actualTables) !== JSON.stringify(expectedTables)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration 026 recovery requires the exact 025 application schema.');
    }
    // ถ้า Number(primaryKeyCount) ไม่เท่ากับ 26 ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (Number(primaryKeyCount) !== 26) throw new Error('Migration 026 recovery requires exactly 26 primary keys.');

    // คัดรายการใน migrations ให้เหลือเฉพาะตัวที่ผ่านเงื่อนไขด้านใน แล้วเก็บไว้ใน baseMigrations
    const baseMigrations = migrations.filter(migration => !migration.special);
    // เก็บ ค่า migration026.FILE_NAME ไว้ใน migration026File
    const migration026File = migration026.FILE_NAME;
    // หาตัวแรกใน migrations ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน migration026Entry
    const migration026Entry = migrations.find(migration => migration.special === 'portfolio-026');
    // ถ้า migration026Entry เป็นค่าว่างหรือ false หรือ migration026Entry.file ไม่เท่ากับ migration026File หรือ baseMigrations.length ไม่เท่ากับ 25 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!migration026Entry || migration026Entry.file !== migration026File || baseMigrations.length !== 25) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration files do not match the expected 025 baseline and controlled 026 entry.');
    }

    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน applied
    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    // เรียก applied.has() โดยส่ง migration026File แล้วเก็บผลไว้ใน migration026Recorded
    const migration026Recorded = applied.has(migration026File);
    // ถ้า history.length ไม่เท่ากับ migration026Recorded ? 26 : 25 ให้ทำคำสั่งในเงื่อนไขนี้
    if (history.length !== (migration026Recorded ? 26 : 25)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration history is not an exact 025 baseline or a completed 026 history.');
    }
    // เก็บ ค่าที่เลือกตามเงื่อนไข migration026Recorded เป็นจริงหรือมีค่า ไว้ใน expectedHistory
    const expectedHistory = migration026Recorded ? migrations : baseMigrations;
    // ถ้า expectedHistory.some(migration => applied.get(migration.file) !== migration.hash) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (expectedHistory.some(migration => applied.get(migration.file) !== migration.hash)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration checksum mismatch during 026 recovery preflight.');
    }

    // เรียก migration026.inspectMigration() โดยส่ง metadata แล้วเก็บผลไว้ใน operations
    const operations = migration026.inspectMigration(metadata);
    // ถ้า operations.some(operation => operation.state === migration026.STATES.CONFLICTING) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (operations.some(operation => operation.state === migration026.STATES.CONFLICTING)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration 026 recovery found conflicting or out-of-order schema definitions.');
    }

    // เก็บ operations[1]?.state === migration026.STATES.APPLIED_EXACTLY ไว้ใน operationTwoApplied
    const operationTwoApplied = operations[1]?.state === migration026.STATES.APPLIED_EXACTLY;
    // เก็บ ค่าที่เลือกตามเงื่อนไข operationTwoApplied เป็นจริงหรือมีค่า ไว้ใน expectedForeignKeys
    const expectedForeignKeys = operationTwoApplied ? 30 : 28;
    // ถ้า Number(foreignKeyCount) ไม่เท่ากับ expectedForeignKeys ให้ทำคำสั่งในเงื่อนไขนี้
    if (Number(foreignKeyCount) !== expectedForeignKeys) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`Migration 026 recovery expected ${expectedForeignKeys} foreign keys for the inspected operation prefix.`);
    }

    // เก็บ ตรวจว่าทุกรายการใน operations ผ่านเงื่อนไขหรือไม่ ไว้ใน allApplied
    const allApplied = operations.every(operation => operation.state === migration026.STATES.APPLIED_EXACTLY);
    // ถ้า migration026Recorded เป็นจริงหรือมีค่า และ allApplied เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (migration026Recorded && !allApplied) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Migration 026 is recorded but its complete schema is not present.');
    }

    // เก็บ ค่าที่เลือกตามเงื่อนไข migration026Recorded เป็นจริงหรือมีค่า ไว้ใน state
    const state = migration026Recorded
        ? 'COMPLETED'
        : allApplied ? 'ALL_OPERATIONS_APPLIED_UNRECORDED'
            : operations.some(operation => operation.state === migration026.STATES.APPLIED_EXACTLY)
                ? 'VALID_PARTIAL_PREFIX' : 'BASELINE_025';

    // ส่ง เรียก Object.freeze() โดยส่ง { state, migration026Recorded, expectedForeignKeys, operationStates: Object.freeze(operations.m กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Object.freeze({
        state,
        migration026Recorded,
        expectedForeignKeys,
        operationStates: Object.freeze(operations.map(operation => operation.state))
    });
}

module.exports = Object.freeze({ validate025UpgradeState });
