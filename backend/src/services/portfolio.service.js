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

async function getPortfolioExtensions(executor = pool) {
    const [rows] = await executor.execute(
        `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'portfolios'
           AND COLUMN_NAME IN ('university_id', 'faculty_id', 'cover_image_key')`
    );
    return new Set(rows.map(row => row.name));
}

async function assertPortfolioTarget(connection, universityId, facultyId) {
    if (facultyId !== null && universityId === null) throw createError(422, 'A faculty requires a university.');
    if (universityId !== null) {
        const [universities] = await connection.execute('SELECT id FROM universities WHERE id = ? LIMIT 1', [universityId]);
        if (!universities.length) throw createError(422, 'Selected university is unavailable.');
    }
    if (facultyId !== null) {
        const [faculties] = await connection.execute('SELECT id FROM faculties WHERE id = ? AND university_id = ? LIMIT 1', [facultyId, universityId]);
        if (!faculties.length) throw createError(422, 'Selected faculty does not belong to the selected university.');
    }
}

async function getPortfolioCapabilities() {
    const columns = await getPortfolioExtensions();
    const targetFields = ['university_id', 'faculty_id'].every(name => columns.has(name));
    return {
        targetUniversity: targetFields,
        separateCover: columns.has('cover_image_key')
    };
}

async function getUniversityPortfolioRanking() {
    const [columns] = await pool.execute(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'portfolios'
           AND COLUMN_NAME IN ('university_id', 'faculty_id')`
    );
    const hasTargetUniversity = columns.some(row => row.COLUMN_NAME === 'university_id');
    let rows;
    let basis;
    if (hasTargetUniversity) {
        [rows] = await pool.execute(
            `SELECT CAST(u.id AS CHAR) AS id, u.name_th AS name, u.logo_url AS logoUrl,
                    COUNT(DISTINCT p.id) AS portfolioCount
             FROM portfolios AS p
             INNER JOIN users AS owner ON owner.id = p.user_id AND owner.is_active = 1
             INNER JOIN universities AS u ON u.id = p.university_id
             WHERE p.visibility = 'public' AND p.deleted_at IS NULL
             GROUP BY u.id, u.name_th, u.logo_url
             ORDER BY portfolioCount DESC, u.id ASC
             LIMIT 3`
        );
        basis = 'portfolio_target_university';
    } else {
        [rows] = await pool.execute(
            `SELECT CAST(u.id AS CHAR) AS id, u.name_th AS name, u.logo_url AS logoUrl,
                    COUNT(DISTINCT p.id) AS portfolioCount
             FROM portfolios AS p
             INNER JOIN users AS owner ON owner.id = p.user_id AND owner.is_active = 1
             INNER JOIN profiles AS profile ON profile.user_id = owner.id
             INNER JOIN (
               SELECT normalized_name, MIN(id) AS university_id
               FROM (
                 SELECT BINARY LOWER(TRIM(name_th)) AS normalized_name, id FROM universities
                 UNION ALL
                 SELECT BINARY LOWER(TRIM(name_en)) AS normalized_name, id FROM universities
                  WHERE name_en IS NOT NULL AND TRIM(name_en) <> ''
               ) AS canonical_names
               GROUP BY BINARY normalized_name
               HAVING COUNT(DISTINCT id) = 1
             ) AS matched_name
               ON BINARY LOWER(TRIM(profile.university_name)) = matched_name.normalized_name
             INNER JOIN universities AS u ON u.id = matched_name.university_id
             WHERE p.visibility = 'public' AND p.deleted_at IS NULL
             GROUP BY u.id, u.name_th, u.logo_url
             ORDER BY portfolioCount DESC, u.id ASC
             LIMIT 3`
        );
        basis = 'author_profile_university_fallback';
    }
    return {
        basis,
        items: rows.map(row => ({ id: String(row.id), name: row.name, logoUrl: row.logoUrl, portfolioCount: Number(row.portfolioCount) }))
    };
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
    const extensions = await getPortfolioExtensions(connection);
    const university = extensions.has('university_id') ? 'CAST(university_id AS CHAR)' : 'NULL';
    const faculty = extensions.has('faculty_id') ? 'CAST(faculty_id AS CHAR)' : 'NULL';
    const cover = extensions.has('cover_image_key') ? 'cover_image_key' : 'NULL';
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, CAST(user_id AS CHAR) AS userId,
                title, summary, visibility, ${university} AS universityId,
                ${faculty} AS facultyId, ${cover} AS coverImageKey,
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
    const extensions = await getPortfolioExtensions();
    const university = extensions.has('university_id') ? 'CAST(university_id AS CHAR)' : 'NULL';
    const faculty = extensions.has('faculty_id') ? 'CAST(faculty_id AS CHAR)' : 'NULL';
    const cover = extensions.has('cover_image_key') ? 'cover_image_key' : 'NULL';
    const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, CAST(user_id AS CHAR) AS userId,
                title, summary, visibility, ${university} AS universityId,
                ${faculty} AS facultyId, ${cover} AS coverImageKey,
                DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt,
                DATE_FORMAT(deleted_at, '%Y-%m-%dT%H:%i:%sZ') AS deletedAt
         FROM portfolios WHERE user_id = ? LIMIT 1`,
        [String(userId)]
    );
    const row = rows[0];
    if (!row) return null;
    const { coverImageKey, ...portfolio } = row;
    return { ...portfolio, coverUrl: coverImageKey ? portfolioImageUrl(coverImageKey) : null };
}

async function getPublicPortfolio(userId) {
    const extensions = await getPortfolioExtensions();
    const university = extensions.has('university_id') ? 'CAST(p.university_id AS CHAR)' : 'NULL';
    const faculty = extensions.has('faculty_id') ? 'CAST(p.faculty_id AS CHAR)' : 'NULL';
    const cover = extensions.has('cover_image_key') ? 'p.cover_image_key' : 'NULL';
    const [rows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS id, CAST(p.user_id AS CHAR) AS userId,
                p.title, p.summary, p.visibility, ${university} AS universityId,
                ${faculty} AS facultyId, ${cover} AS coverImageKey,
                DATE_FORMAT(p.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt,
                DATE_FORMAT(p.updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updatedAt
         FROM portfolios AS p
         INNER JOIN users AS u ON u.id = p.user_id
         WHERE p.user_id = ? AND p.visibility = 'public'
           AND p.deleted_at IS NULL AND u.is_active = 1
         LIMIT 1`,
        [String(userId)]
    );
    const row = rows[0];
    if (!row) return null;
    const { coverImageKey, ...portfolio } = row;
    return { ...portfolio, coverUrl: coverImageKey ? portfolioImageUrl(coverImageKey) : null };
}

async function getPublicPortfolios({ limit, cursor, q = '' }) {
    const extensions = await getPortfolioExtensions();
    const university = extensions.has('university_id') ? 'CAST(p.university_id AS CHAR)' : 'NULL';
    const faculty = extensions.has('faculty_id') ? 'CAST(p.faculty_id AS CHAR)' : 'NULL';
    const cover = extensions.has('cover_image_key') ? 'p.cover_image_key' : 'NULL';
    const conditions = [
        "p.visibility = 'public'",
        'p.deleted_at IS NULL',
        'u.is_active = 1'
    ];
    const values = [];
    if (q) {
        conditions.push("(p.title LIKE ? ESCAPE '!' OR p.summary LIKE ? ESCAPE '!')");
        const term = `%${q.replace(/[!%_]/g, '!$&')}%`;
        values.push(term, term);
    }
    if (cursor !== null) {
        const cursorDate = cursor.createdAt.replace('T', ' ').replace('Z', '');
        conditions.push('(p.created_at < ? OR (p.created_at = ? AND p.id < ?))');
        values.push(cursorDate, cursorDate, cursor.id);
    }
    values.push(limit + 1);

    const [rows] = await pool.execute(
        `SELECT CAST(p.id AS CHAR) AS id,
                CAST(p.user_id AS CHAR) AS userId,
                p.title, p.summary, p.visibility, ${university} AS universityId,
                ${faculty} AS facultyId, ${cover} AS portfolioCoverImageKey,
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
            universityId: row.universityId,
            facultyId: row.facultyId,
            coverUrl: row.portfolioCoverImageKey
                ? portfolioImageUrl(row.portfolioCoverImageKey)
                : row.coverImageKey ? portfolioImageUrl(row.coverImageKey) : null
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
            const extensions = await getPortfolioExtensions(connection);
            const targetRequested = Object.hasOwn(data, 'universityId') || Object.hasOwn(data, 'facultyId');
            if (targetRequested && !['university_id', 'faculty_id', 'cover_image_key'].every(name => extensions.has(name))) {
                throw createError(503, 'Portfolio university fields are unavailable until the database schema is upgraded.');
            }
            if (extensions.has('university_id') && extensions.has('faculty_id') && extensions.has('cover_image_key')) {
                const universityId = data.universityId ?? null;
                const facultyId = data.facultyId ?? null;
                await assertPortfolioTarget(connection, universityId, facultyId);
                await connection.execute(
                    'INSERT INTO portfolios (user_id, title, summary, visibility, university_id, faculty_id) VALUES (?, ?, ?, ?, ?, ?)',
                    [String(userId), data.title, data.summary ?? null, data.visibility, universityId, facultyId]
                );
            } else {
                await connection.execute(
                    'INSERT INTO portfolios (user_id, title, summary, visibility) VALUES (?, ?, ?, ?)',
                    [String(userId), data.title, data.summary ?? null, data.visibility]
                );
            }
            const created = await lockOwnedPortfolio(connection, userId);
            const { coverImageKey, ...portfolio } = created;
            return { ...portfolio, coverUrl: coverImageKey ? portfolioImageUrl(coverImageKey) : null };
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
        const extensions = await getPortfolioExtensions(connection);
        const targetRequested = Object.hasOwn(data, 'universityId') || Object.hasOwn(data, 'facultyId');
        const hasAllExtensions = ['university_id', 'faculty_id', 'cover_image_key'].every(name => extensions.has(name));
        if (targetRequested && !hasAllExtensions) throw createError(503, 'Portfolio university fields are unavailable until the database schema is upgraded.');
        const columns = { title: 'title', summary: 'summary', visibility: 'visibility' };
        if (hasAllExtensions) {
            const universityId = Object.hasOwn(data, 'universityId') ? data.universityId : portfolio.universityId;
            const facultyId = Object.hasOwn(data, 'facultyId') ? data.facultyId : portfolio.facultyId;
            await assertPortfolioTarget(connection, universityId ?? null, facultyId ?? null);
            if (Object.hasOwn(data, 'universityId')) columns.universityId = 'university_id';
            if (Object.hasOwn(data, 'facultyId')) columns.facultyId = 'faculty_id';
        }
        const changes = Object.entries(data);
        await connection.execute(
            `UPDATE portfolios SET ${changes.map(([key]) => `${columns[key]} = ?`).join(', ')} WHERE id = ?`,
            [...changes.map(([, value]) => value), portfolio.id]
        );
        const updated = await lockOwnedPortfolio(connection, userId);
        return { id: updated.id, userId: updated.userId, title: updated.title, summary: updated.summary, visibility: updated.visibility, universityId: updated.universityId, facultyId: updated.facultyId, coverUrl: updated.coverImageKey ? portfolioImageUrl(updated.coverImageKey) : null, updatedAt: updated.updatedAt };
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
    const extensions = await getPortfolioExtensions();
    const coverCount = extensions.has('cover_image_key')
        ? '(SELECT COUNT(*) FROM portfolios WHERE cover_image_key = ?)'
        : '0';
    const values = extensions.has('cover_image_key') ? [imageKey, imageKey] : [imageKey];
    const [rows] = await pool.execute(`SELECT (SELECT COUNT(*) FROM portfolio_items WHERE image_key = ?) + ${coverCount} AS total`, values);
    return Number(rows[0].total);
}

async function replacePortfolioCover(userId, sessionVersion, file) {
    const extensions = await getPortfolioExtensions();
    if (!extensions.has('cover_image_key')) throw createError(503, 'Separate portfolio covers are unavailable until the database schema is upgraded.');
    let newKey = null;
    try {
        const buffer = await preparePostImage(file);
        newKey = generatePortfolioImageKey();
        let oldKey = null;
        await withTransaction(async connection => {
            await lockUser(connection, userId, sessionVersion);
            const portfolio = await lockOwnedPortfolio(connection, userId);
            if (!portfolio || portfolio.deletedAt !== null) throw createError(404, 'Portfolio unavailable.');
            oldKey = portfolio.coverImageKey;
            await savePreparedPortfolioImage(newKey, buffer);
            await connection.execute('UPDATE portfolios SET cover_image_key = ? WHERE id = ?', [newKey, portfolio.id]);
        });
        if (oldKey && oldKey !== newKey && await countImageReferences(oldKey) === 0) {
            await removePortfolioImage(oldKey).catch(error => console.error('Portfolio cover cleanup failed:', error.code || error.message));
        }
        return { coverUrl: portfolioImageUrl(newKey) };
    } catch (error) {
        if (newKey) {
            try { if (await countImageReferences(newKey) === 0) await removePortfolioImage(newKey); }
            catch (cleanupError) { console.error('Unreferenced portfolio cover cleanup failed:', cleanupError.code || cleanupError.message); }
        }
        throw error;
    }
}

async function deletePortfolioCover(userId, sessionVersion) {
    const extensions = await getPortfolioExtensions();
    if (!extensions.has('cover_image_key')) throw createError(503, 'Separate portfolio covers are unavailable until the database schema is upgraded.');
    let oldKey = null;
    await withTransaction(async connection => {
        await lockUser(connection, userId, sessionVersion);
        const portfolio = await lockOwnedPortfolio(connection, userId);
        if (!portfolio || portfolio.deletedAt !== null) throw createError(404, 'Portfolio unavailable.');
        oldKey = portfolio.coverImageKey;
        if (oldKey) await connection.execute('UPDATE portfolios SET cover_image_key = NULL WHERE id = ?', [portfolio.id]);
    });
    if (oldKey && await countImageReferences(oldKey) === 0) {
        await removePortfolioImage(oldKey).catch(error => console.error('Portfolio cover cleanup failed:', error.code || error.message));
    }
    return { coverUrl: null };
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
    const extensions = await getPortfolioExtensions();
    if (extensions.has('cover_image_key')) {
        const [coverRows] = await pool.execute(
            `SELECT p.cover_image_key AS imageKey FROM portfolios AS p
             INNER JOIN users AS u ON u.id = p.user_id
             WHERE p.cover_image_key = ? AND u.is_active = 1
               AND (p.user_id = ? OR (p.visibility = 'public' AND p.deleted_at IS NULL))
             LIMIT 1`,
            [key, viewerId === null ? null : String(viewerId)]
        );
        if (coverRows.length) return resolvePortfolioImagePath(coverRows[0].imageKey);
    }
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
    createError, getPortfolioCapabilities, getMyPortfolio, getPublicPortfolio, getPublicPortfolios, createPortfolio,
    updatePortfolio, deletePortfolio, restorePortfolio, getMyPortfolioItems,
    getPublicPortfolioItems, createPortfolioItem, updatePortfolioItem,
    deletePortfolioItem, restorePortfolioItem, reorderPortfolioItems,
    replacePortfolioItemImage, deletePortfolioItemImage, getPortfolioImagePath,
    getUniversityPortfolioRanking, replacePortfolioCover, deletePortfolioCover
};
