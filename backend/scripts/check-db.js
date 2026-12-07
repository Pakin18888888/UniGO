
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../src/config/database');

const MIGRATIONS_DIR = path.resolve(__dirname, '../../database/migrations-mariadb');

async function checkDatabase() {
  try {
    const [serverRows] = await pool.query(`
      SELECT
        CURRENT_USER() AS account,
        DATABASE() AS database_name,
        VERSION() AS version
    `);

    const server = serverRows[0];

    if (
      server.account !== 'unigo_app@127.0.0.1' ||
      server.database_name !== 'unigo_db' ||
      !/^10\.11\.16(?:[-.]|$).*mariadb/i.test(server.version)
    ) {
      throw new Error('Connected to an unexpected database.');
    }

    const [tableRows] = await pool.execute(`
      SELECT COUNT(*) AS total_tables
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = ?
        AND TABLE_TYPE = 'BASE TABLE'
    `, ['unigo_db']);

    const [userRows] = await pool.query(`
      SELECT COUNT(*) AS total_users
      FROM users
    `);

    console.log('Database connection: SUCCESS');
    console.log('Account:', server.account);
    console.log('Database:', server.database_name);
    console.log('Server:', server.version);
    const migrationFiles = fs.readdirSync(MIGRATIONS_DIR).filter(file => file.endsWith('.sql')).sort();
    const expectedHistory = new Map(migrationFiles.map(file => [
      file, crypto.createHash('sha256').update(fs.readFileSync(path.join(MIGRATIONS_DIR, file))).digest('hex')
    ]));
    const [history] = await pool.query('SELECT file_name, checksum FROM schema_migrations ORDER BY file_name');
    const [[keys]] = await pool.execute(`
      SELECT SUM(CONSTRAINT_TYPE='PRIMARY KEY') AS primary_keys,
             SUM(CONSTRAINT_TYPE='FOREIGN KEY') AS foreign_keys
      FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=?
    `, ['unigo_db']);
    const validHistory = history.length === 26 && history.every(row => expectedHistory.get(row.file_name) === row.checksum);
    console.log('Tables:', tableRows[0].total_tables);
    console.log('Migrations:', history.length);
    console.log('Primary keys:', keys.primary_keys);
    console.log('Foreign keys:', keys.foreign_keys);
    console.log('Users:', userRows[0].total_users);

    if (Number(tableRows[0].total_tables) !== 26 || Number(keys.primary_keys) !== 26 ||
        Number(keys.foreign_keys) !== 30 || !validHistory) {
      throw new Error('Schema verification failed: expected 26 tables, 26 PK, 30 FK and matching migrations 001–026.');
    }

    console.log('Database check passed.');
  } catch (error) {
    console.error('Database check failed:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

checkDatabase();
