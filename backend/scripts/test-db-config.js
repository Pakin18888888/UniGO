'use strict';

const ALLOWED_DATABASES = new Set([
    'unigo_mariadb_test',
    'unigo_integration_test'
]);

const DB_NAME = process.env.UNIGO_TEST_DB_NAME || 'unigo_mariadb_test';
const DB_USER = process.env.UNIGO_TEST_DB_USER || 'unigo_media_test';
const DB_HOST = process.env.UNIGO_TEST_DB_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.UNIGO_TEST_DB_PORT || 3306);
const password = process.env.UNIGO_TEST_DB_PASSWORD;

if (!ALLOWED_DATABASES.has(DB_NAME)) {
    throw new Error('Test DB target is not allowlisted.');
}
if (!/^[A-Za-z0-9_]+$/.test(DB_USER)) {
    throw new Error('Test DB account name is invalid.');
}
if (!DB_HOST || !Number.isInteger(DB_PORT) || DB_PORT < 1 || DB_PORT > 65535) {
    throw new Error('Test DB connection settings are invalid.');
}
if (!password) {
    throw new Error('Test database password is required; use the PowerShell runner.');
}

module.exports = {
    DB_NAME,
    DB_USER,
    DB_HOST,
    DB_PORT,
    password,
    connectionOptions: {
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password,
        database: DB_NAME,
        charset: 'utf8mb4',
        supportBigNumbers: true,
        bigNumberStrings: true
    }
};
