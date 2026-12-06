'use strict';

const { pool } = require('../config/database');
const { MAX_ACTIVE_ITEMS, encodePublicPortfolioCursor } = require('../validators/portfolio.validator');
const { preparePostImage } = require('./post-image-storage');
const {
    IMAGE_KEY_PATTERN,
    generatePortfolioImageKey,
    resolvePortfolioImagePath,
    savePreparedPortfolioImage,
    removePortfolioImage,
    portfolioImageUrl
} = require('./portfolio-image-storage');

function createError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

async function begin(connection) {
    await connection.query("SET time_zone = '+00:00'");
    await connection.beginTransaction();
}

async function withTransaction(work) {
    const connection = await pool.getConnection();
    try {
        await begin(connection);
        const result = await work(connection);
        await connection.commit();
        return result;
    } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
    } finally {
        connection.release();
    }
}

async function lockUser(connection, userId, sessionVersion) {
    const [rows] = await connection.execute(
        `SELECT is_active AS isActive, session_version AS sessionVersion
         FROM users WHERE id = ? FOR UPDATE`,
        [String(userId)]
    );
    const user = rows[0];
    if (!user || Number(user.isActive) !== 1 || Number(user.sessionVersion) !== Number(sessionVersion)) {
        throw createError(401, 'Account or session is unavailable.');
    }
}

async function lockOwnedPortfolio(connection, userId) {
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, CAST(user_id AS CHAR) AS userId,
                title, summary, visibility,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt,
                DATE_FORMAT(deleted_at, '%Y-%m-%dT%H:%i:%sZ') AS deletedAt
         FROM portfolios WHERE user_id = ? FOR UPDATE`,
        [String(userId)]
    );
    return rows[0] || null;
}

async function lockOwnedItem(connection, portfolioId, itemId) {
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, CAST(portfolio_id AS CHAR) AS portfolioId,
                item_type AS itemType, title, description, image_key AS imageKey,
                external_url AS externalUrl, sort_order AS sortOrder,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt,
                DATE_FORMAT(deleted_at, '%Y-%m-%dT%H:%i:%sZ') AS deletedAt
         FROM portfolio_items WHERE portfolio_id = ? AND id = ? FOR UPDATE`,
        [String(portfolioId), String(itemId)]
    );
    return rows[0] || null;
}

async function insertedId(connection) {
    const [rows] = await connection.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    return rows[0].id;
}

function mapItem(row, includePortfolioId = true) {
    const item = {
        id: row.id,
        ...(includePortfolioId ? { portfolioId: row.portfolioId } : {}),
        itemType: row.itemType,
        title: row.title,
        description: row.description,
        imageUrl: row.imageKey ? portfolioImageUrl(row.imageKey) : null,
        externalUrl: row.externalUrl,
        sortOrder: Number(row.sortOrder),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        deletedAt: row.deletedAt
    };
    return item;
}

function nextSortOrder(rows) {
    const used = new Set(rows.map(row => Number(row.sortOrder)));
    let value = 0;
    while (used.has(value)) value++;
    return value;
}

async function lockActiveItems(connection, portfolioId) {
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, sort_order AS sortOrder
         FROM portfolio_items
         WHERE portfolio_id = ? AND deleted_at IS NULL
         ORDER BY id ASC FOR UPDATE`,
        [String(portfolioId)]
    );
    return rows;
}

async function getMyPortfolio(userId) {
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, CAST(user_id AS CHAR) AS userId,
                title, summary, visibility,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt,
                DATE_FORMAT(deleted_at, '%Y-%m-%dT%H:%i:%sZ') AS deletedAt
         FROM portfolios WHERE user_id = ? LIMIT 1`,
        [String(userId)]
    );
    return rows[0] || null;
}

async function getPublicPortfolio(userId) {
    const [rows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS id, CAST(p.user_id AS CHAR) AS userId,
                p.title, p.summary, p.visibility,
                DATE_FORMAT(p.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(p.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
         FROM portfolios AS p
         INNER JOIN users AS u ON u.id = p.user_id
         WHERE p.user_id = ? AND p.visibility = 'public'
           AND p.deleted_at IS NULL AND u.is_active = 1
         LIMIT 1`,
        [String(userId)]
    );
    return rows[0] || null;
}

async function getPublicPortfolios({ limit, cursor }) {
    const conditions = [
        "p.visibility = 'public'",
        'p.deleted_at IS NULL',
        'u.is_active = 1'
    ];
    const values = [];
    if (cursor !== null) {
        const cursorDate = cursor.createdAt.replace('T', ' ').replace('Z', '');
        conditions.push('(p.created_at < ? OR (p.created_at = ? AND p.id < ?))');
        values.push(cursorDate, cursorDate, cursor.id);
    }
    values.push(limit + 1);

    const [rows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS id,
                CAST(p.user_id AS CHAR) AS userId,
                p.title, p.summary, p.visibility,
                DATE_FORMAT(p.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                u.username,
                pr.display_name AS displayName,
                pr.avatar_url AS avatarUrl,
                cover.image_key AS coverImageKey
         FROM portfolios AS p
         INNER JOIN users AS u ON u.id = p.user_id
         INNER JOIN profiles AS pr ON pr.user_id = u.id
         LEFT JOIN portfolio_items AS cover ON cover.id = (
             SELECT candidate.id
             FROM portfolio_items AS candidate
             WHERE candidate.portfolio_id = p.id
               AND candidate.deleted_at IS NULL
               AND candidate.image_key IS NOT NULL
             ORDER BY candidate.sort_order ASC, candidate.id ASC
             LIMIT 1
         )
         WHERE ${conditions.join(' AND ')}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT ?`,
        values
    );

    const hasMore = rows.length > limit;
    const pageRows = rows.slice(0, limit);
    return {
        portfolios: pageRows.map(row => ({
            id: row.id,
            userId: row.userId,
            title: row.title,
            summary: row.summary,
            visibility: row.visibility,
            createdAt: row.createdAt,
            owner: {
                id: row.userId,
                username: row.username,
                displayName: row.displayName,
                avatarUrl: row.avatarUrl
            },
            coverUrl: row.coverImageKey ? portfolioImageUrl(row.coverImageKey) : null
        })),
        nextCursor: hasMore && pageRows.length
            ? encodePublicPortfolioCursor(pageRows[pageRows.length - 1].createdAt, pageRows[pageRows.length - 1].id)
            : null,
        hasMore
    };
}

async function createPortfolio(userId, sessionVersion, data) {
    try {
        return await withTransaction(async connection => {
            await lockUser(connection, userId, sessionVersion);
            const existing = await lockOwnedPortfolio(connection, userId);
            if (existing) throw createError(409, 'Portfolio already exists.');
            await connection.execute(
                'INSERT INTO portfolios (user_id, title, summary, visibility) VALUES (?, ?, ?, ?)',
                [String(userId), data.title, data.summary ?? null, data.visibility]
            );
            return lockOwnedPortfolio(connection, userId);
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') throw createError(409, 'Portfolio already exists.');
        throw error;
    }
}

async function updatePortfolio(userId, sessionVersion, data) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is soft-deleted.');
        const columns = { title: 'title', summary: 'summary', visibility: 'visibility' };
        const changes = Object.entries(data);
        await connection.execute(
            `UPDATE portfolios SET ${changes.map(([key]) => `${columns[key]} = ?`).join(', ')} WHERE id = ?`,
            [...changes.map(([, value]) => value), portfolio.id]
        );
        const updated = await lockOwnedPortfolio(connection, userId);
        return { id: updated.id, userId: updated.userId, title: updated.title, summary: updated.summary, visibility: updated.visibility, updatedAt: updated.updatedAt };
    });
}

async function deletePortfolio(userId, sessionVersion) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt === null) {
            await connection.execute('UPDATE portfolios SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [portfolio.id]);
        }
    });
}

async function restorePortfolio(userId, sessionVersion) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt === null) throw createError(409, 'Portfolio is not deleted.');
        await connection.execute(
            "UPDATE portfolios SET deleted_at = NULL, visibility = 'private' WHERE id = ?",
            [portfolio.id]
        );
        return { id: portfolio.id, userId: portfolio.userId, title: portfolio.title, visibility: 'private', deletedAt: null };
    });
}

async function getMyPortfolioItems(userId, includeDeleted) {
    const [rows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS parentId,
                CAST(i.id AS CHAR) AS id, CAST(i.portfolio_id AS CHAR) AS portfolioId,
                i.item_type AS itemType, i.title, i.description, i.image_key AS imageKey,
                i.external_url AS externalUrl, i.sort_order AS sortOrder,
                DATE_FORMAT(i.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(i.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt,
                DATE_FORMAT(i.deleted_at, '%Y-%m-%dT%H:%i:%sZ') AS deletedAt
         FROM portfolios AS p
         LEFT JOIN portfolio_items AS i
           ON i.portfolio_id = p.id ${includeDeleted ? '' : 'AND i.deleted_at IS NULL'}
         WHERE p.user_id = ? AND p.deleted_at IS NULL
         ORDER BY i.sort_order ASC, i.id ASC`,
        [String(userId)]
    );
    if (!rows.length) return null;
    return { items: rows.filter(row => row.id !== null).map(row => mapItem(row)) };
}

async function getPublicPortfolioItems(userId) {
    const [rows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS parentId,
                CAST(i.id AS CHAR) AS id,
                item_type AS itemType, i.title, i.description,
                image_key AS imageKey, external_url AS externalUrl,
                sort_order AS sortOrder
         FROM portfolios AS p
         INNER JOIN users AS u ON u.id = p.user_id
         LEFT JOIN portfolio_items AS i
           ON i.portfolio_id = p.id AND i.deleted_at IS NULL
         WHERE p.user_id = ? AND u.is_active = 1
           AND p.visibility = 'public' AND p.deleted_at IS NULL
         ORDER BY i.sort_order ASC, i.id ASC`,
        [String(userId)]
    );
    if (!rows.length) return null;
    return { items: rows.filter(row => row.id !== null).map(row => ({ id: row.id, itemType: row.itemType, title: row.title, description: row.description, imageUrl: row.imageKey ? portfolioImageUrl(row.imageKey) : null, externalUrl: row.externalUrl, sortOrder: Number(row.sortOrder) })) };
}

async function createPortfolioItem(userId, sessionVersion, data) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        const activeItems = await lockActiveItems(connection, portfolio.id);
        if (activeItems.length >= MAX_ACTIVE_ITEMS) throw createError(409, 'Portfolio item limit reached.');
        const sortOrder = nextSortOrder(activeItems);
        await connection.execute(
            `INSERT INTO portfolio_items (portfolio_id, item_type, title, description, external_url, sort_order)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [portfolio.id, data.itemType, data.title, data.description ?? null, data.externalUrl ?? null, sortOrder]
        );
        const id = await insertedId(connection);
        const item = mapItem(await lockOwnedItem(connection, portfolio.id, id));
        return {
            id: item.id,
            portfolioId: item.portfolioId,
            itemType: item.itemType,
            title: item.title,
            description: item.description,
            imageUrl: item.imageUrl,
            externalUrl: item.externalUrl,
            sortOrder: item.sortOrder,
            createdAt: item.createdAt
        };
    });
}

async function updatePortfolioItem(userId, sessionVersion, itemId, data) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        if (!item) throw createError(404, 'Item not found.');
        if (item.deletedAt !== null) throw createError(409, 'Item is inactive.');
        const columns = { itemType: 'item_type', title: 'title', description: 'description', externalUrl: 'external_url' };
        const changes = Object.entries(data);
        await connection.execute(
            `UPDATE portfolio_items SET ${changes.map(([key]) => `${columns[key]} = ?`).join(', ')} WHERE id = ? AND portfolio_id = ?`,
            [...changes.map(([, value]) => value), item.id, portfolio.id]
        );
        const updated = mapItem(await lockOwnedItem(connection, portfolio.id, item.id), false);
        return {
            id: updated.id,
            itemType: updated.itemType,
            title: updated.title,
            description: updated.description,
            externalUrl: updated.externalUrl,
            updatedAt: updated.updatedAt
        };
    });
}

async function deletePortfolioItem(userId, sessionVersion, itemId) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        if (!item) throw createError(404, 'Item not found.');
        if (item.deletedAt === null) await connection.execute('UPDATE portfolio_items SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [item.id]);
    });
}

async function restorePortfolioItem(userId, sessionVersion, itemId) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        if (!item) throw createError(404, 'Item not found.');
        if (item.deletedAt === null) throw createError(409, 'Item is not deleted.');
        const activeItems = await lockActiveItems(connection, portfolio.id);
        if (activeItems.length >= MAX_ACTIVE_ITEMS) throw createError(409, 'Portfolio item limit reached.');
        const sortOrder = nextSortOrder(activeItems);
        await connection.execute('UPDATE portfolio_items SET deleted_at = NULL, sort_order = ? WHERE id = ?', [sortOrder, item.id]);
        return { id: item.id, title: item.title, deletedAt: null };
    });
}

async function reorderPortfolioItems(userId, sessionVersion, itemIds) {
    return withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio || portfolio.deletedAt !== null) throw createError(404, 'Portfolio unavailable.');
        const activeItems = await lockActiveItems(connection, portfolio.id);
        const activeIds = new Set(activeItems.map(item => item.id));
        if (activeIds.size !== itemIds.length || itemIds.some(id => !activeIds.has(id))) throw createError(409, 'Invalid or outdated item set.');
        for (const [sortOrder, id] of itemIds.entries()) {
            await connection.execute('UPDATE portfolio_items SET sort_order = ? WHERE id = ? AND portfolio_id = ?', [sortOrder, id, portfolio.id]);
        }
        return { itemIds };
    });
}

async function countImageReferences(imageKey) {
    const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM portfolio_items WHERE image_key = ?', [imageKey]);
    return Number(rows[0].total);
}

async function replacePortfolioItemImage(userId, sessionVersion, itemId, file) {
    let newKey = null;
    let oldKey = null;
    try {
        const buffer = await preparePostImage(file);
        newKey = generatePortfolioImageKey();
        return await withTransaction(async connection => {
            await lockUser(connection, userId, sessionVersion);
            const portfolio = await lockOwnedPortfolio(connection, userId);
            if (!portfolio) throw createError(404, 'Portfolio not found.');
            if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
            const item = await lockOwnedItem(connection, portfolio.id, itemId);
            if (!item) throw createError(404, 'Item not found.');
            if (item.deletedAt !== null) throw createError(409, 'Item is inactive.');
            oldKey = item.imageKey;
            await savePreparedPortfolioImage(newKey, buffer);
            await connection.execute('UPDATE portfolio_items SET image_key = ? WHERE id = ?', [newKey, item.id]);
            return { itemId: item.id, imageUrl: portfolioImageUrl(newKey) };
        }).then(async result => {
            if (oldKey && oldKey !== newKey && await countImageReferences(oldKey) === 0) await removePortfolioImage(oldKey).catch(error => console.error('Portfolio image cleanup failed:', error.code || error.message));
            return result;
        });
    } catch (error) {
        if (newKey) {
            try {
                if (await countImageReferences(newKey) === 0) await removePortfolioImage(newKey);
            } catch (cleanupError) {
                console.error('Unreferenced portfolio image cleanup failed:', cleanupError.code || cleanupError.message);
            }
        }
        throw error;
    }
}

async function deletePortfolioItemImage(userId, sessionVersion, itemId) {
    let oldKey = null;
    const result = await withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        if (!item) throw createError(404, 'Item not found.');
        if (item.deletedAt !== null) throw createError(409, 'Item is inactive.');
        oldKey = item.imageKey;
        if (oldKey) await connection.execute('UPDATE portfolio_items SET image_key = NULL WHERE id = ?', [item.id]);
        return { itemId: item.id, imageUrl: null };
    });
    if (oldKey && await countImageReferences(oldKey) === 0) await removePortfolioImage(oldKey).catch(error => console.error('Portfolio image cleanup failed:', error.code || error.message));
    return result;
}

async function getPortfolioImagePath(filename, viewerId = null) {
    if (typeof filename !== 'string' || !IMAGE_KEY_PATTERN.test(`portfolio/${filename}`)) return null;
    const key = `portfolio/${filename}`;
    const [rows] = await pool.execute(
        `SELECT i.image_key AS imageKey
         FROM portfolio_items AS i
         INNER JOIN portfolios AS p ON p.id = i.portfolio_id
         INNER JOIN users AS u ON u.id = p.user_id
         WHERE i.image_key = ? AND u.is_active = 1
           AND (p.user_id = ? OR (p.visibility = 'public' AND p.deleted_at IS NULL AND i.deleted_at IS NULL))
         LIMIT 1`,
        [key, viewerId === null ? null : String(viewerId)]
    );
    if (!rows.length) return null;
    return resolvePortfolioImagePath(rows[0].imageKey);
}

module.exports = {
    createError, getMyPortfolio, getPublicPortfolio, getPublicPortfolios, createPortfolio,
    updatePortfolio, deletePortfolio, restorePortfolio, getMyPortfolioItems,
    getPublicPortfolioItems, createPortfolioItem, updatePortfolioItem,
    deletePortfolioItem, restorePortfolioItem, reorderPortfolioItems,
    replacePortfolioItemImage, deletePortfolioItemImage, getPortfolioImagePath
};
