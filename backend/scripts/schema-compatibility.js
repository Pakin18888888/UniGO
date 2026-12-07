'use strict';

const migration026 = require('./migration-026');

function validateRequiredCapabilities({ tables, migration026Metadata }) {
    if (!Array.isArray(tables) || tables.length !== 26) {
        throw new Error('Capability check requires exactly 26 application and migration tables.');
    }
    const incompatible = tables.find(table =>
        String(table.engine || '').toLowerCase() !== 'innodb' ||
        String(table.collation || '').toLowerCase() !== 'utf8mb4_unicode_ci'
    );
    if (incompatible) {
        throw new Error(`Required MariaDB capability mismatch for ${incompatible.name}: expected InnoDB and utf8mb4_unicode_ci.`);
    }
    const operations = migration026.inspectMigration(migration026Metadata);
    const invalid = operations.find(operation => operation.state !== migration026.STATES.APPLIED_EXACTLY);
    if (invalid) {
        throw new Error(`Required migration 026 capability/constraint is missing or conflicting: ${invalid.id} (${invalid.state}).`);
    }
    return { tables: tables.length, migration026Operations: operations.length, status: 'READY' };
}

async function readRequiredCapabilities(connection, database) {
    const [tables] = await connection.execute(
        `SELECT TABLE_NAME AS name, ENGINE AS engine, TABLE_COLLATION AS collation
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE'`, [database]
    );
    const [columns] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
                IS_NULLABLE AS nullable
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('faculties','portfolios','profiles')`, [database]
    );
    const [indexes] = await connection.execute(
        `SELECT TABLE_NAME AS tableName, INDEX_NAME AS indexName, NON_UNIQUE AS nonUnique,
                SEQ_IN_INDEX AS position, COLUMN_NAME AS columnName
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('faculties','portfolios')
         ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`, [database]
    );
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
    const [checkRows] = await connection.execute(
        `SELECT tc.TABLE_NAME AS tableName, tc.CONSTRAINT_NAME AS constraintName,
                cc.CHECK_CLAUSE AS checkClause
         FROM information_schema.TABLE_CONSTRAINTS AS tc
         JOIN information_schema.CHECK_CONSTRAINTS AS cc
           ON cc.CONSTRAINT_SCHEMA=tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME=tc.CONSTRAINT_NAME
         WHERE tc.CONSTRAINT_SCHEMA=? AND tc.TABLE_NAME='portfolios'
           AND tc.CONSTRAINT_TYPE='CHECK'`, [database]
    );
    const columnMap = new Map(columns.map(row => [
        `${row.tableName}.${row.columnName}`, { columnType: row.columnType, nullable: row.nullable }
    ]));
    const indexGroups = new Map();
    for (const row of indexes) {
        const key = `${row.tableName}.${row.indexName}`;
        if (!indexGroups.has(key)) indexGroups.set(key, { unique: Number(row.nonUnique) === 0, columns: [] });
        indexGroups.get(key).columns[Number(row.position) - 1] = row.columnName;
    }
    const foreignKeys = new Map();
    for (const row of foreignKeyRows) {
        const key = `${row.tableName}.${row.constraintName}`;
        if (!foreignKeys.has(key)) foreignKeys.set(key, {
            columns: [], referencedTable: row.referencedTable, referencedColumns: [],
            deleteRule: row.deleteRule, updateRule: row.updateRule
        });
        const fk = foreignKeys.get(key);
        fk.columns[Number(row.position) - 1] = row.columnName;
        fk.referencedColumns[Number(row.position) - 1] = row.referencedColumn;
    }
    const checks = new Map(checkRows.map(row => [`${row.tableName}.${row.constraintName}`, row.checkClause]));
    const metadata = {
        getColumn: (table, name) => columnMap.get(`${table}.${name}`) || null,
        getIndex: (table, name) => indexGroups.get(`${table}.${name}`) || null,
        getForeignKey: (table, name) => foreignKeys.get(`${table}.${name}`) || null,
        getCheck: (table, name) => checks.get(`${table}.${name}`) || null
    };
    return validateRequiredCapabilities({ tables, migration026Metadata: metadata });
}

module.exports = Object.freeze({ validateRequiredCapabilities, readRequiredCapabilities });
