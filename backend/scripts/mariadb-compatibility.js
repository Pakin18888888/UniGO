'use strict';

const VERIFIED_MIGRATION_SERIES = Object.freeze({ major: 10, minor: 11, minimumPatch: 16 });
const READ_ONLY_SCHEMA_CANDIDATES = new Set(['10.4.32']);

function parseMariaDbVersion(value) {
    const text = String(value || '');
    if (!/mariadb/i.test(text)) return null;
    const match = text.match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!match) return null;
    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), version: `${match[1]}.${match[2]}.${match[3]}` };
}

function isMigrationCompatibleVersion(value) {
    const version = parseMariaDbVersion(value);
    return Boolean(version && version.major === VERIFIED_MIGRATION_SERIES.major &&
        version.minor === VERIFIED_MIGRATION_SERIES.minor &&
        version.patch >= VERIFIED_MIGRATION_SERIES.minimumPatch);
}

function classifyMariaDbVersion(value) {
    const parsed = parseMariaDbVersion(value);
    if (!parsed) return { status: 'UNSUPPORTED', version: null };
    if (isMigrationCompatibleVersion(value)) return { status: 'MIGRATION_SERIES', version: parsed.version };
    if (READ_ONLY_SCHEMA_CANDIDATES.has(parsed.version)) return { status: 'READ_ONLY_UNVERIFIED', version: parsed.version };
    return { status: 'UNSUPPORTED', version: parsed.version };
}

function assertMigrationCompatibleVersion(value, operation = 'Migration') {
    const classification = classifyMariaDbVersion(value);
    if (classification.status !== 'MIGRATION_SERIES') {
        const found = classification.version || 'unknown';
        throw new Error(`${operation} is authorized only by the MariaDB 10.11.x migration policy (baseline 10.11.16 or later patch); the exact runtime-tested version is 10.11.16. Detected ${found}. MariaDB 10.4.32 has not passed fresh-install and repeat-startup tests.`);
    }
    return classification;
}

module.exports = Object.freeze({
    VERIFIED_MIGRATION_SERIES,
    READ_ONLY_SCHEMA_CANDIDATES,
    parseMariaDbVersion,
    isMigrationCompatibleVersion,
    classifyMariaDbVersion,
    assertMigrationCompatibleVersion
});
