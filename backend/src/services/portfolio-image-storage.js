'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const STORAGE_DIR = process.env.NODE_ENV === 'test' && process.env.UNIGO_PORTFOLIO_TEST_DIR
    ? path.resolve(process.env.UNIGO_PORTFOLIO_TEST_DIR)
    : path.resolve(__dirname, '../../uploads/portfolio');
const IMAGE_KEY_PATTERN = /^portfolio\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

function generatePortfolioImageKey() {
    return `portfolio/${randomUUID()}.webp`;
}

function resolvePortfolioImagePath(key) {
    if (typeof key !== 'string' || !IMAGE_KEY_PATTERN.test(key)) throw new Error('Invalid portfolio image key.');
    const filePath = path.resolve(STORAGE_DIR, path.basename(key));
    if (!filePath.startsWith(`${STORAGE_DIR}${path.sep}`)) throw new Error('Invalid portfolio image path.');
    return filePath;
}

async function savePreparedPortfolioImage(key, buffer) {
    await fs.mkdir(STORAGE_DIR, { recursive: true });
    const filePath = resolvePortfolioImagePath(key);
    const handle = await fs.open(filePath, 'wx');
    try {
        try { await handle.writeFile(buffer); }
        finally { await handle.close(); }
    } catch (error) {
        await fs.unlink(filePath).catch(() => {});
        throw error;
    }
}

async function removePortfolioImage(key) {
    const filePath = resolvePortfolioImagePath(key);
    try { await fs.unlink(filePath); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
}

function portfolioImageUrl(key) {
    resolvePortfolioImagePath(key);
    return `/uploads/portfolio/${path.basename(key)}`;
}

module.exports = { STORAGE_DIR, IMAGE_KEY_PATTERN, generatePortfolioImageKey, resolvePortfolioImagePath, savePreparedPortfolioImage, removePortfolioImage, portfolioImageUrl };
