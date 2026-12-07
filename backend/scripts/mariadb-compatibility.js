'use strict';

const RUNTIME_VERIFIED_VERSION = '10.11.16';

function parseMariaDbVersion(value) {
    const text = String(value || '');
    if (!/mariadb/i.test(text)) return null;
    const match = text.match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!match) return null;
    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), version: `${match[1]}.${match[2]}.${match[3]}` };
}

function isMariaDbVersion(value) {
    // This means the server identifies as MariaDB. Actual DDL support is
    // determined by running the checked migration and verifying capabilities.
    return Boolean(parseMariaDbVersion(value));
}

function classifyMariaDbVersion(value) {
    const parsed = parseMariaDbVersion(value);
    if (!parsed) return { status: 'UNSUPPORTED', version: null };
    return {
        status: parsed.version === RUNTIME_VERIFIED_VERSION ? 'RUNTIME_VERIFIED' : 'MARIADB_UNVERIFIED',
        version: parsed.version
    };
}

function assertMariaDbVersion(value, operation = 'Migration') {
    const classification = classifyMariaDbVersion(value);
    if (classification.status === 'UNSUPPORTED') {
        throw new Error(`${operation} requires a MariaDB server; detected ${classification.version || 'unknown database server'}.`);
    }
    return classification;
}

module.exports = Object.freeze({
    RUNTIME_VERIFIED_VERSION,
    parseMariaDbVersion,
    isMariaDbVersion,
    classifyMariaDbVersion,
    assertMariaDbVersion
});
