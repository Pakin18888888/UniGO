'use strict';

const migration026 = require('./migration-026');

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
    if (databaseName !== expectedDatabaseName) throw new Error('Wrong database target.');

    const actualTables = [...tableNames].sort();
    const expectedTables = [...expectedTableNames].sort();
    if (JSON.stringify(actualTables) !== JSON.stringify(expectedTables)) {
        throw new Error('Migration 026 recovery requires the exact 025 application schema.');
    }
    if (Number(primaryKeyCount) !== 26) throw new Error('Migration 026 recovery requires exactly 26 primary keys.');

    const baseMigrations = migrations.filter(migration => !migration.special);
    const migration026File = migration026.FILE_NAME;
    const migration026Entry = migrations.find(migration => migration.special === 'portfolio-026');
    if (!migration026Entry || migration026Entry.file !== migration026File || baseMigrations.length !== 25) {
        throw new Error('Migration files do not match the expected 025 baseline and controlled 026 entry.');
    }

    const applied = new Map(history.map(row => [row.file_name, row.checksum]));
    const migration026Recorded = applied.has(migration026File);
    if (history.length !== (migration026Recorded ? 26 : 25)) {
        throw new Error('Migration history is not an exact 025 baseline or a completed 026 history.');
    }
    const expectedHistory = migration026Recorded ? migrations : baseMigrations;
    if (expectedHistory.some(migration => applied.get(migration.file) !== migration.hash)) {
        throw new Error('Migration checksum mismatch during 026 recovery preflight.');
    }

    const operations = migration026.inspectMigration(metadata);
    if (operations.some(operation => operation.state === migration026.STATES.CONFLICTING)) {
        throw new Error('Migration 026 recovery found conflicting or out-of-order schema definitions.');
    }

    const operationTwoApplied = operations[1]?.state === migration026.STATES.APPLIED_EXACTLY;
    const expectedForeignKeys = operationTwoApplied ? 30 : 28;
    if (Number(foreignKeyCount) !== expectedForeignKeys) {
        throw new Error(`Migration 026 recovery expected ${expectedForeignKeys} foreign keys for the inspected operation prefix.`);
    }

    const allApplied = operations.every(operation => operation.state === migration026.STATES.APPLIED_EXACTLY);
    if (migration026Recorded && !allApplied) {
        throw new Error('Migration 026 is recorded but its complete schema is not present.');
    }

    const state = migration026Recorded
        ? 'COMPLETED'
        : allApplied ? 'ALL_OPERATIONS_APPLIED_UNRECORDED'
            : operations.some(operation => operation.state === migration026.STATES.APPLIED_EXACTLY)
                ? 'VALID_PARTIAL_PREFIX' : 'BASELINE_025';

    return Object.freeze({
        state,
        migration026Recorded,
        expectedForeignKeys,
        operationStates: Object.freeze(operations.map(operation => operation.state))
    });
}

module.exports = Object.freeze({ validate025UpgradeState });
