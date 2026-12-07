'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/database');
const { processImage } = require('./avatar.service');

const DEFAULT_DIR = path.resolve(__dirname, '../../uploads/profile-covers');
function resolveDirectory() {
    if (process.env.UNIGO_ISOLATED_TEST !== '1' || !process.env.UNIGO_TEST_PROFILE_COVER_DIR) return DEFAULT_DIR;
    const target = path.resolve(process.env.UNIGO_TEST_PROFILE_COVER_DIR);
    const relative = path.relative(path.resolve(os.tmpdir()), target);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error('Isolated profile-cover storage must be inside the system temp directory.');
    }
    return target;
}

const PROFILE_COVER_DIR = resolveDirectory();
const PREFIX = '/uploads/profile-covers/';
const FILE_PATTERN = /^\/uploads\/profile-covers\/([a-f0-9-]{36}\.webp)$/i;

async function hasCoverColumn(executor = pool) {
    const [rows] = await executor.execute(
        `SELECT 1 AS present FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'profiles' AND COLUMN_NAME = 'cover_url' LIMIT 1`
    );
    return rows.length > 0;
}

async function removeCover(url) {
    const match = typeof url === 'string' ? url.match(FILE_PATTERN) : null;
    if (!match) return;
    try { await fs.unlink(path.join(PROFILE_COVER_DIR, match[1])); }
    catch (error) { if (error.code !== 'ENOENT') console.error('Profile cover cleanup failed:', error.code); }
}

async function saveCover(userId, buffer) {
    const output = await processImage(buffer);
    await fs.mkdir(PROFILE_COVER_DIR, { recursive: true });
    const filename = `${randomUUID()}.webp`;
    const url = PREFIX + filename;
    const connection = await pool.getConnection();
    let previous = null;
    let written = false;
    let commitAttempted = false;
    try {
        await connection.beginTransaction();
        if (!await hasCoverColumn(connection)) {
            const error = new Error('Profile cover storage requires database migration 026.');
            error.status = 503;
            throw error;
        }
        const [rows] = await connection.execute('SELECT cover_url FROM profiles WHERE user_id = ? FOR UPDATE', [String(userId)]);
        if (!rows.length) { const error = new Error('Profile not found.'); error.status = 404; throw error; }
        previous = rows[0].cover_url;
        await fs.writeFile(path.join(PROFILE_COVER_DIR, filename), output, { flag: 'wx' });
        written = true;
        await connection.execute('UPDATE profiles SET cover_url = ? WHERE user_id = ?', [url, String(userId)]);
        commitAttempted = true;
        await connection.commit();
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (written && !commitAttempted) await removeCover(url);
        throw error;
    } finally { connection.release(); }
    await removeCover(previous);
    return url;
}

async function deleteCover(userId) {
    const connection = await pool.getConnection();
    let previous = null;
    try {
        await connection.beginTransaction();
        if (!await hasCoverColumn(connection)) {
            const error = new Error('Profile cover storage requires database migration 026.');
            error.status = 503;
            throw error;
        }
        const [rows] = await connection.execute('SELECT cover_url FROM profiles WHERE user_id = ? FOR UPDATE', [String(userId)]);
        if (!rows.length) { const error = new Error('Profile not found.'); error.status = 404; throw error; }
        previous = rows[0].cover_url;
        await connection.execute('UPDATE profiles SET cover_url = NULL WHERE user_id = ?', [String(userId)]);
        await connection.commit();
    } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
    } finally { connection.release(); }
    await removeCover(previous);
    return null;
}

module.exports = { PROFILE_COVER_DIR, hasCoverColumn, saveCover, deleteCover };
