'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const { isMariaDbVersion } = require('./mariadb-compatibility');
const { readRequiredCapabilities } = require('./schema-compatibility');

const PROJECT_DIR = path.resolve(__dirname, '..', '..');
const MIGRATIONS_DIR = path.join(PROJECT_DIR, 'database', 'migrations-mariadb');

function splitSql(source) {
    const sql = source.replace(/^\uFEFF/, '');
    const statements = [];
    let current = '';
    let quote = null;
    for (let i = 0; i < sql.length; i += 1) {
        const ch = sql[i];
        const next = sql[i + 1];
        if (quote) {
            current += ch;
            if (ch === '\\' && quote !== '`' && next) {
                current += next;
                i += 1;
            } else if (ch === quote) {
                if (next === quote) {
                    current += next;
                    i += 1;
                } else quote = null;
            }
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') {
            quote = ch;
            current += ch;
            continue;
        }
        if (ch === '#' || (ch === '-' && next === '-' && (!sql[i + 2] || /\s/.test(sql[i + 2])))) {
            while (i < sql.length && sql[i] !== '\n') i += 1;
            current += '\n';
            continue;
        }
        if (ch === '/' && next === '*') {
            const end = sql.indexOf('*/', i + 2);
            if (end < 0) throw new Error('SQL backup contains an unterminated comment.');
            if (sql[i + 2] === '!') {
                const executable = sql.slice(i + 3, end).replace(/^\s*\d{5,6}\s*/, '');
                current += ` ${executable} `;
            }
            i = end + 1;
            continue;
        }
        if (ch === ';') {
            if (current.trim()) statements.push(current.trim());
            current = '';
            continue;
        }
        current += ch;
    }
    if (quote) throw new Error('SQL backup contains an unterminated quoted value or identifier.');
    if (/^\s*DELIMITER\s+/im.test(sql)) throw new Error('SQL backups with stored routines or custom DELIMITER directives require a manual reviewed import.');
    if (current.trim()) statements.push(current.trim());
    return statements;
}

function validateStatements(statements, databaseName) {
    const allowed = /^(?:CREATE\s+TABLE\b|INSERT\s+INTO\b|ALTER\s+TABLE\b|LOCK\s+TABLES\b|UNLOCK\s+TABLES\b|SET\b|START\s+TRANSACTION\b|BEGIN\b|COMMIT\b)/i;
    const forbidden = /^(?:USE\b|CREATE\s+(?:DATABASE|USER|ROLE)\b|DROP\b|TRUNCATE\b|GRANT\b|REVOKE\b|ALTER\s+DATABASE\b|SET\s+(?:GLOBAL|PERSIST)\b|LOAD\s+DATA\b|CALL\b|SOURCE\b|SYSTEM\b)/i;
    for (const statement of statements) {
        if (forbidden.test(statement) || !allowed.test(statement)) {
            throw new Error('SQL backup contains a statement outside the safe table/data restore allowlist.');
        }
        if (/^SET\b/i.test(statement) && /\b(?:PASSWORD|SQL_LOG_BIN)\b/i.test(statement)) {
            throw new Error('SQL backup contains a restricted server/session security setting.');
        }
        for (const qualifier of referencedSchemas(statement)) {
            if (qualifier !== databaseName) throw new Error('SQL backup references a different database/schema.');
        }
    }
    if (statements.length === 0) throw new Error('SQL backup contains no executable statements.');
}

// Tokenize only enough MySQL syntax to identify schema-qualified table names.
// Numeric literals, strings, and comments are never considered identifiers.
function sqlTokens(sql) {
    const tokens = [];
    for (let i = 0; i < sql.length;) {
        const ch = sql[i];
        const next = sql[i + 1];
        if (/\s/.test(ch)) { i += 1; continue; }
        if (ch === '#' || (ch === '-' && next === '-' && (!sql[i + 2] || /\s/.test(sql[i + 2])))) {
            while (i < sql.length && sql[i] !== '\n') i += 1;
            continue;
        }
        if (ch === '/' && next === '*') {
            const end = sql.indexOf('*/', i + 2);
            if (end < 0) throw new Error('SQL backup contains an unterminated comment.');
            i = end + 2;
            continue;
        }
        if (ch === "'" || ch === '"') {
            const quote = ch;
            i += 1;
            let value = '';
            let closed = false;
            while (i < sql.length) {
                if (sql[i] === '\\' && i + 1 < sql.length) {
                    value += sql[i + 1];
                    i += 2;
                    continue;
                }
                if (sql[i] === quote) {
                    if (sql[i + 1] === quote) { value += quote; i += 2; continue; }
                    i += 1;
                    closed = true;
                    break;
                }
                value += sql[i];
                i += 1;
            }
            if (!closed) throw new Error('SQL backup contains an unterminated quoted value.');
            // Double quotes are string delimiters in the default MySQL mode,
            // but may quote identifiers under ANSI_QUOTES. Treat them as an
            // identifier candidate only when table-name grammar uses a dot.
            tokens.push(quote === '"' ? { type: 'identifier', value } : { type: 'value' });
            continue;
        }
        if (ch === '`') {
            i += 1;
            let value = '';
            let closed = false;
            while (i < sql.length) {
                if (sql[i] === '`') {
                    if (sql[i + 1] === '`') { value += '`'; i += 2; continue; }
                    i += 1;
                    closed = true;
                    break;
                }
                value += sql[i];
                i += 1;
            }
            if (!closed) throw new Error('SQL backup contains an unterminated quoted identifier.');
            tokens.push({ type: 'identifier', value });
            continue;
        }
        const numeric = sql.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
        if (numeric) { tokens.push({ type: 'value' }); i += numeric[0].length; continue; }
        const word = sql.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
        if (word) { tokens.push({ type: 'word', value: word[0] }); i += word[0].length; continue; }
        tokens.push({ type: ch === '.' ? 'dot' : ch === ',' ? 'comma' : 'symbol', value: ch });
        i += 1;
    }
    return tokens;
}

function referencedSchemas(statement) {
    const tokens = sqlTokens(statement);
    const schemas = [];
    const isIdentifier = token => token && (token.type === 'word' || token.type === 'identifier');
    const schemaAt = index => {
        const schema = tokens[index];
        if (isIdentifier(schema) && tokens[index + 1]?.type === 'dot' && isIdentifier(tokens[index + 2])) {
            schemas.push(schema.value);
        }
    };

    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        if (token.type !== 'word') continue;
        const keyword = token.value.toUpperCase();
        if (['INTO', 'REFERENCES', 'FROM', 'JOIN'].includes(keyword)) schemaAt(i + 1);
        if (keyword === 'TABLE' && ['CREATE', 'ALTER'].includes(tokens[i - 1]?.value?.toUpperCase())) {
            let targetIndex = i + 1;
            if (tokens[targetIndex]?.value?.toUpperCase() === 'IF') targetIndex += 3;
            schemaAt(targetIndex);
        }
        if (keyword === 'TABLES' && tokens[i - 1]?.value?.toUpperCase() === 'LOCK') {
            for (let j = i + 1; j < tokens.length; j += 1) schemaAt(j);
        }
    }
    return schemas;
}

function expectedMigrations() {
    const files = fs.readdirSync(MIGRATIONS_DIR).filter(file => file.endsWith('.sql')).sort();
    if (files.length !== 26 || files[25] !== '026_add_portfolio_university_and_cover.sql' ||
        files.slice(0, 25).some((file, index) => !new RegExp(`^${String(index + 1).padStart(3, '0')}_create_[a-z][a-z0-9_]*\\.sql$`).test(file))) {
        throw new Error('Restore verification requires the exact MariaDB migration set 001–026.');
    }
    return files.map(file => ({
        file,
        checksum: crypto.createHash('sha256').update(fs.readFileSync(path.join(MIGRATIONS_DIR, file))).digest('hex')
    }));
}

async function verifyImportedSchema(connection, migrations) {
    const db = process.env.RESTORE_DB_NAME;
    const [objects] = await connection.execute('SELECT TABLE_NAME AS name, TABLE_TYPE AS type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [db]);
    const expectedNames = ['schema_migrations', ...migrations.slice(0, 25).map(item => item.file.match(/^\d{3}_create_(.+)\.sql$/)?.[1])].sort();
    const actualNames = objects.filter(item => item.type === 'BASE TABLE').map(item => item.name).sort();
    if (objects.length !== 26 || JSON.stringify(actualNames) !== JSON.stringify(expectedNames)) throw new Error('Restored schema table inventory does not match migrations 001–026.');
    const [history] = await connection.query('SELECT file_name, checksum FROM schema_migrations');
    const hashes = new Map(migrations.map(item => [item.file, item.checksum]));
    if (history.length !== 26 || history.some(row => hashes.get(row.file_name) !== row.checksum)) throw new Error('Restored migration history is incomplete or checksum validation failed.');
    const [[counts]] = await connection.execute(
        `SELECT
          (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE='PRIMARY KEY') AS pk_count,
          (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND CONSTRAINT_TYPE='FOREIGN KEY') AS fk_count`, [db, db]
    );
    if (Number(counts.pk_count) !== 26 || Number(counts.fk_count) !== 30) throw new Error('Restored database key counts do not match the expected schema.');
    await readRequiredCapabilities(connection, db);

    const [foreignKeys] = await connection.execute(`
      SELECT TABLE_NAME AS child_table, CONSTRAINT_NAME AS constraint_name,
             COLUMN_NAME AS child_column, REFERENCED_TABLE_NAME AS parent_table,
             REFERENCED_COLUMN_NAME AS parent_column, ORDINAL_POSITION AS position
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME IS NOT NULL
      ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION
    `, [db]);
    const groups = new Map();
    for (const row of foreignKeys) {
        const key = `${row.child_table}.${row.constraint_name}`;
        if (!groups.has(key)) groups.set(key, { child: row.child_table, parent: row.parent_table, columns: [], refs: [] });
        groups.get(key).columns.push(row.child_column);
        groups.get(key).refs.push(row.parent_column);
    }
    const quote = name => `\`${String(name).replace(/`/g, '``')}\``;
    for (const fk of groups.values()) {
        const join = fk.columns.map((column, index) => `p.${quote(fk.refs[index])}=c.${quote(column)}`).join(' AND ');
        const nonNull = fk.columns.map(column => `c.${quote(column)} IS NOT NULL`).join(' AND ');
        const [[orphans]] = await connection.query(
            `SELECT COUNT(*) AS n FROM ${quote(fk.child)} c LEFT JOIN ${quote(fk.parent)} p ON ${join} WHERE ${nonNull} AND p.${quote(fk.refs[0])} IS NULL`
        );
        if (Number(orphans.n) !== 0) throw new Error(`Restored data violates a foreign key relationship in ${fk.child}.`);
    }
}

async function restore(fileArgument) {
    dotenv.config({ path: path.resolve(__dirname, '..', '.env.app') });
    const filePath = path.resolve(fileArgument || '');
    if (!fileArgument || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) throw new Error('Pass an existing SQL file path, quoted if it contains spaces.');
    const sql = fs.readFileSync(filePath, 'utf8');
    const statements = splitSql(sql);
    const db = process.env.RESTORE_DB_NAME;
    if (!db || !/^[A-Za-z0-9_]+$/.test(db) || db !== process.env.APP_DB_NAME ||
        !process.env.RESTORE_DB_USER || process.env.RESTORE_DB_USER === 'root' ||
        !process.env.RESTORE_DB_PASSWORD || !process.env.RESTORE_DB_HOST ||
        !Number.isInteger(Number(process.env.RESTORE_DB_PORT)) || Number(process.env.RESTORE_DB_PORT) < 1 || Number(process.env.RESTORE_DB_PORT) > 65535) {
        throw new Error('Configure dedicated RESTORE_DB_* credentials and a target matching APP_DB_NAME in backend/.env.app.');
    }
    validateStatements(statements, db);

    const connection = await mysql.createConnection({
        host: process.env.RESTORE_DB_HOST, port: Number(process.env.RESTORE_DB_PORT),
        user: process.env.RESTORE_DB_USER, password: process.env.RESTORE_DB_PASSWORD,
        database: db, charset: 'utf8mb4', multipleStatements: false
    });
    let locked = false;
    let importStarted = false;
    const lockName = `unigo_restore_${crypto.createHash('sha256').update(db).digest('hex').slice(0, 24)}`;
    try {
        const [[identity]] = await connection.query('SELECT DATABASE() AS db, CURRENT_USER() AS account, VERSION() AS version');
        if (identity.db !== db || identity.account.split('@')[0] !== process.env.RESTORE_DB_USER ||
            !isMariaDbVersion(identity.version)) {
            throw new Error('Restore requires the configured account connected to the explicitly selected target on a MariaDB server. This MariaDB version is not runtime-verified; actual SQL/schema checks will determine compatibility.');
        }
        if (!/^10\.11\.16(?:-|$)/.test(identity.version)) console.warn(`Restore compatibility warning: MariaDB ${identity.version} is not runtime-verified; import will stop on SQL errors and the resulting schema must pass full verification.`);
        const [[lock]] = await connection.query('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
        if (lock.acquired !== 1) throw new Error('Could not acquire the restore lock.');
        locked = true;
        const [[empty]] = await connection.execute('SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [db]);
        if (Number(empty.n) !== 0) throw new Error('Restore target is not empty; import refused.');

        const digest = crypto.createHash('sha256').update(sql).digest('hex');
        const prompt = readline.createInterface({ input: stdin, output: stdout });
        try {
            const answer = await prompt.question(`Backup SHA-256 ${digest.slice(0, 16)}…; type RESTORE ${db} to import into this empty database: `);
            if (answer !== `RESTORE ${db}`) throw new Error('Restore confirmation did not match; no SQL was executed.');
        } finally {
            prompt.close();
        }
        importStarted = true;
        for (const statement of statements) await connection.query(statement);
        await connection.query('SET SESSION FOREIGN_KEY_CHECKS=1');
        const [tables] = await connection.execute("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME='sessions'", [db]);
        if (Number(tables[0].n) === 1) await connection.query('DELETE FROM sessions');
        await verifyImportedSchema(connection, expectedMigrations());
        console.log(`Restore verified: ${db}; 26 tables, 26 PK, 30 FK, 26 migrations. Imported sessions were invalidated.`);
    } catch (error) {
        if (importStarted) error.message += ' Restore may have partially applied DDL/data; do not rerun on this target until it is inspected.';
        throw error;
    } finally {
        try {
            if (locked) await connection.query('SELECT RELEASE_LOCK(?)', [lockName]);
        } finally {
            await connection.end();
        }
    }
}

module.exports = { splitSql, validateStatements, restore };

if (require.main === module) {
    restore(process.argv[2]).catch(error => {
        console.error('Database restore stopped:', error.message);
        process.exitCode = 1;
    });
}
