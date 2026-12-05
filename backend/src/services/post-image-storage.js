'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');

const STORAGE_DIR = path.resolve(
    __dirname,
    '../../uploads/posts'
);

const ALLOWED_TYPES = new Map([
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp']
]);

function imageError(status, message) {
    const error = new Error(message);
    error.status = status;

    return error;
}

async function preparePostImage(file) {
    if (!file || !Buffer.isBuffer(file.buffer)) {
        throw imageError(
            400,
            'Image file is required.'
        );
    }

    if (file.buffer.length > 5 * 1024 * 1024) {
        throw imageError(
            413,
            'Image exceeds 5 MB.'
        );
    }

    const declaredType = file.mimetype;

    if (
        ![...ALLOWED_TYPES.values()]
            .includes(declaredType)
    ) {
        throw imageError(
            415,
            'Unsupported image format.'
        );
    }

    try {
        const image = sharp(file.buffer, {
            limitInputPixels: 16_000_000,
            failOn: 'warning'
        });

        const metadata = await image.metadata();

        if (
            !ALLOWED_TYPES.has(metadata.format) ||
            ALLOWED_TYPES.get(metadata.format) !==
            declaredType
        ) {
            throw imageError(
                415,
                'Unsupported image format or MIME type.'
            );
        }

        if (
            !metadata.width ||
            !metadata.height ||
            (metadata.pages || 1) > 1
        ) {
            throw imageError(
                422,
                'Invalid or animated image.'
            );
        }

        return await image
            .rotate()
            .resize({
                width: 1600,
                height: 1600,
                fit: 'inside',
                withoutEnlargement: true
            })
            .webp({
                quality: 82
            })
            .toBuffer();

    } catch (error) {
        if (error.status) {
            throw error;
        }

        throw imageError(
            422,
            'Invalid or corrupted image.'
        );
    }
}

function generatePostImageKey() {
    return `posts/${randomUUID()}.webp`;
}

function resolvePostImagePath(fileKey) {
    if (
        typeof fileKey !== 'string' ||
        !/^posts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i
            .test(fileKey)
    ) {
        throw new Error(
            'Invalid post image storage key.'
        );
    }

    return path.join(
        STORAGE_DIR,
        path.basename(fileKey)
    );
}

async function savePreparedPostImage(
    fileKey,
    buffer
) {
    await fs.mkdir(STORAGE_DIR, {
        recursive: true
    });

    const filePath =
        resolvePostImagePath(fileKey);

    // Exclusive creation prevents overwrite.
    const handle = await fs.open(
        filePath,
        'wx'
    );

    try {
        try {
            await handle.writeFile(buffer);
        } finally {
            await handle.close();
        }

    } catch (error) {
        await fs.unlink(filePath).catch(() => { });
        throw error;
    }
}

async function removePostImage(fileKey) {
    const filePath =
        resolvePostImagePath(fileKey);

    try {
        await fs.unlink(filePath);

    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }
}

function postImageUrl(fileKey) {
    resolvePostImagePath(fileKey);

    return `/uploads/${fileKey}`;
}

module.exports = {
    preparePostImage,
    generatePostImageKey,
    savePreparedPostImage,
    removePostImage,
    postImageUrl
};