// เตรียมและตรวจฐานข้อมูลสำหรับ schema-compatibility
'use strict';

const migration026 = require('./migration-026');

// ตรวจว่าฐานข้อมูลรองรับความสามารถที่แอปต้องใช้
function validateRequiredCapabilities({ tables, migration026Metadata }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ tables, migration026Metadata

    // ถ้า Array.isArray(tables) เป็นค่าว่างหรือ false หรือ tables.length ไม่เท่ากับ 26 ให้ทำคำสั่งในเงื่อนไขนี้
    if (!Array.isArray(tables) || tables.length !== 26) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Capability check requires exactly 26 application and migration tables.');
    }
    // หาตัวแรกใน tables ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน incompatible
    const incompatible = tables.find(table =>
        String(table.engine || '').toLowerCase() !== 'innodb' ||
        String(table.collation || '').toLowerCase() !== 'utf8mb4_unicode_ci'
    );
    // ถ้า incompatible เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (incompatible) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`Required MariaDB capability mismatch for ${incompatible.name}: expected InnoDB and utf8mb4_unicode_ci.`);
    }
    // เรียก migration026.inspectMigration() โดยส่ง migration026Metadata แล้วเก็บผลไว้ใน operations
    const operations = migration026.inspectMigration(migration026Metadata);
    // หาตัวแรกใน operations ที่ตรงกับเงื่อนไข แล้วเก็บไว้ใน invalid
    const invalid = operations.find(operation => operation.state !== migration026.STATES.APPLIED_EXACTLY);
    // ถ้า invalid เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (invalid) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error(`Required migration 026 capability/constraint is missing or conflicting: ${invalid.id} (${invalid.state}).`);
    }
    // ส่ง ออบเจ็กต์ที่รวม tables, migration026Operations, status กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { tables: tables.length, migration026Operations: operations.length, status: 'READY' };
}

// อ่านสถานะความสามารถจากฐานข้อมูลที่เชื่อมต่อ
async function readRequiredCapabilities(connection, database) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / database

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [tables]
    const [tables] = await connection.execute(
        `SELECT TABLE_NAME AS name, ENGINE AS engine, TABLE_COLLATION AS collation
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE'`, [database]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [columns]
    const [columns] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
                IS_NULLABLE AS nullable
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('faculties','portfolios','profiles')`, [database]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [indexes]
    const [indexes] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, INDEX_NAME AS indexName, NON_UNIQUE AS nonUnique,
                SEQ_IN_INDEX AS position, COLUMN_NAME AS columnName
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('faculties','portfolios')
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`, [database]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [foreignKeyRows]
    const [foreignKeyRows] = await connection.execute(
        `SELECT kcu.TABLE_NAME AS tableName, kcu.CONSTRAINT_NAME AS constraintName,
                kcu.COLUMN_NAME AS columnName, kcu.REFERENCED_TABLE_NAME AS referencedTable,
                kcu.REFERENCED_COLUMN_NAME AS referencedColumn, kcu.ORDINAL_POSITION AS position,
                rc.DELETE_RULE AS deleteRule, rc.UPDATE_RULE AS updateRule
         FROM information_schema.KEY_COLUMN_USAGE AS kcu
         JOIN information_schema.REFERENTIAL_CONSTRAINTS AS rc
           ON rc.CONSTRAINT_SCHEMA=kcu.CONSTRAINT_SCHEMA AND rc.CONSTRAINT_NAME=kcu.CONSTRAINT_NAME
          AND rc.TABLE_NAME=kcu.TABLE_NAME
         WHERE kcu.TABLE_SCHEMA=? AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
           AND kcu.TABLE_NAME='portfolios'
         ORDER BY kcu.CONSTRAINT_NAME, kcu.ORDINAL_POSITION`, [database]
    );
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [checkRows]
    const [checkRows] = await connection.execute(
        `SELECT tc.TABLE_NAME AS tableName, tc.CONSTRAINT_NAME AS constraintName,
                cc.CHECK_CLAUSE AS checkClause
         FROM information_schema.TABLE_CONSTRAINTS AS tc
         JOIN information_schema.CHECK_CONSTRAINTS AS cc
           ON cc.CONSTRAINT_SCHEMA=tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME=tc.CONSTRAINT_NAME
         WHERE tc.CONSTRAINT_SCHEMA=? AND tc.TABLE_NAME='portfolios'
           AND tc.CONSTRAINT_TYPE='CHECK'`, [database]
    );
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน columnMap
    const columnMap = new Map(columns.map(row => [
        `${row.tableName}.${row.columnName}`, { columnType: row.columnType, nullable: row.nullable }
    ]));
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน indexGroups
    const indexGroups = new Map();
    // อ่าน indexes ทีละรายการแล้วทำคำสั่งในลูป
    for (const row of indexes) {
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
        const key = `${row.tableName}.${row.indexName}`;
        // ถ้า indexGroups.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!indexGroups.has(key)) indexGroups.set(key, { unique: Number(row.nonUnique) === 0, columns: [] });
        // เก็บ ค่า row.columnName ไว้ใน indexGroups.get(key).columns[Number(row.position) - 1]
        indexGroups.get(key).columns[Number(row.position) - 1] = row.columnName;
    }
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน foreignKeys
    const foreignKeys = new Map();
    // อ่าน foreignKeyRows ทีละรายการแล้วทำคำสั่งในลูป
    for (const row of foreignKeyRows) {
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
        const key = `${row.tableName}.${row.constraintName}`;
        // ถ้า foreignKeys.has(key) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!foreignKeys.has(key)) foreignKeys.set(key, {
            columns: [], referencedTable: row.referencedTable, referencedColumns: [],
            deleteRule: row.deleteRule, updateRule: row.updateRule
        });
        // เรียก foreignKeys.get() โดยส่ง key แล้วเก็บผลไว้ใน fk
        const fk = foreignKeys.get(key);
        // เก็บ ค่า row.columnName ไว้ใน fk.columns[Number(row.position) - 1]
        fk.columns[Number(row.position) - 1] = row.columnName;
        // เก็บ ค่า row.referencedColumn ไว้ใน fk.referencedColumns[Number(row.position) - 1]
        fk.referencedColumns[Number(row.position) - 1] = row.referencedColumn;
    }
    // สร้าง Map สำหรับจับคู่คีย์กับข้อมูล แล้วเก็บไว้ใน checks
    const checks = new Map(checkRows.map(row => [`${row.tableName}.${row.constraintName}`, row.checkClause]));
    // เก็บ ออบเจ็กต์ที่รวม getColumn, getIndex, getForeignKey, getCheck ไว้ใน metadata
    const metadata = {
        // หาข้อมูลคอลัมน์ตามชื่อที่ต้องการตรวจ
        getColumn: (table, name) => columnMap.get(`${table}.${name}`) || null,
        // หาข้อมูลดัชนีตามชื่อที่ต้องการตรวจ
        getIndex: (table, name) => indexGroups.get(`${table}.${name}`) || null,
        // อ่านข้อกำหนดความสัมพันธ์ระหว่างตาราง
        getForeignKey: (table, name) => foreignKeys.get(`${table}.${name}`) || null,
        // อ่านเงื่อนไขตรวจค่าของตาราง
        getCheck: (table, name) => checks.get(`${table}.${name}`) || null
    };
    // ส่ง เรียก validateRequiredCapabilities() เพื่อตรวจว่าฐานข้อมูลรองรับความสามารถที่แอปต้องใช้ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return validateRequiredCapabilities({ tables, migration026Metadata: metadata });
}

module.exports = Object.freeze({ validateRequiredCapabilities, readRequiredCapabilities });
