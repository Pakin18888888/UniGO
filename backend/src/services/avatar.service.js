'use strict';

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

const { pool } = require('../config/database');

const DEFAULT_AVATAR_DIR = path.resolve(
    __dirname,
    '../../uploads/avatars'
);

function resolveAvatarDirectory() {
    if (process.env.UNIGO_ISOLATED_TEST !== '1' || !process.env.UNIGO_TEST_AVATAR_DIR) {
        return DEFAULT_AVATAR_DIR;
    }
    const testDirectory = path.resolve(process.env.UNIGO_TEST_AVATAR_DIR);
    const relative = path.relative(path.resolve(os.tmpdir()), testDirectory);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error('Isolated avatar storage must be a dedicated directory under the system temp directory.');
    }
    return testDirectory;
}

const AVATAR_DIR = resolveAvatarDirectory();

const AVATAR_PREFIX = '/uploads/avatars/';

function detectFormat(buffer) {
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return 'jpeg';
    }

    if (
        buffer.subarray(0, 8).toString('hex') ===
        '89504e470d0a1a0a'
    ) {
        return 'png';
    }

    if (
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
        return 'webp';
    }

    return null;
}

async function processImage(buffer) {
    const format = detectFormat(buffer);

    if (!format) {
        const error = new Error('Unsupported image format.');
        error.status = 415;
        throw error;
    }

    try {
        const image = sharp(buffer, {
            failOn: 'warning',
            limitInputPixels: 16000000
        });

        const metadata = await image.metadata();

        if (
            metadata.format !== format ||
            (metadata.pages || 1) > 1
        ) {
            throw new Error('Invalid image.');
        }

        return await image
            .rotate()
            .resize(512, 512, {
                fit: 'cover',
                position: 'centre'
            })
            .webp({ quality: 85 })
            .toBuffer();

    } catch {
        const error = new Error('Invalid or damaged image.');
        error.status = 422;
        throw error;
    }
}

async function removeLocalAvatar(avatarUrl) {
    if (typeof avatarUrl !== 'string') return;

    const pattern =
        /^\/uploads\/avatars\/([a-f0-9-]{36}\.webp)$/i;

    const match = avatarUrl.match(pattern);

    if (!match) return;

    try {
        await fs.unlink(path.join(AVATAR_DIR, match[1]));
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.error(
                'Avatar cleanup failed:',
                error.code
            );
        }
    }
}

async function saveAvatar(userId, buffer) {
    const output = await processImage(buffer);

    await fs.mkdir(AVATAR_DIR, {
        recursive: true
    });

    const filename = `${randomUUID()}.webp`;
    const avatarUrl = AVATAR_PREFIX + filename;

    const connection = await pool.getConnection();

    let previousAvatar = null;
    let fileWritten = false;
    let commitAttempted = false;

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT avatar_url
       FROM profiles
       WHERE user_id = ?
       FOR UPDATE`,
            [String(userId)]
        );

        if (rows.length === 0) {
            const error = new Error('Profile not found.');
            error.status = 404;
            throw error;
        }

        previousAvatar = rows[0].avatar_url;

        await fs.writeFile(
            path.join(AVATAR_DIR, filename),
            output,
            { flag: 'wx' }
        );

        fileWritten = true;

        await connection.execute(
            `UPDATE profiles
       SET avatar_url = ?
       WHERE user_id = ?`,
            [avatarUrl, String(userId)]
        );

        commitAttempted = true;
        await connection.commit();

    } catch (error) {
        await connection.rollback().catch(() => { });

        if (fileWritten && !commitAttempted) {
            await removeLocalAvatar(avatarUrl);
        }

        throw error;

    } finally {
        connection.release();
    }

    await removeLocalAvatar(previousAvatar);

    return avatarUrl;
}

async function deleteAvatar(userId) {
    const connection = await pool.getConnection();

    let previousAvatar = null;

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT avatar_url
       FROM profiles
       WHERE user_id = ?
       FOR UPDATE`,
            [String(userId)]
        );

        if (rows.length === 0) {
            const error = new Error('Profile not found.');
            error.status = 404;
            throw error;
        }

        previousAvatar = rows[0].avatar_url;

        await connection.execute(
            `UPDATE profiles
       SET avatar_url = NULL
       WHERE user_id = ?`,
            [String(userId)]
        );

        await connection.commit();

    } catch (error) {
        await connection.rollback().catch(() => { });
        throw error;

    } finally {
        connection.release();
    }

    await removeLocalAvatar(previousAvatar);

    return null;
}

module.exports = {
    AVATAR_DIR,
    processImage,
    saveAvatar,
    removeLocalAvatar,
    deleteAvatar
};
