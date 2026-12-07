'use strict';

const service = require('../services/portfolio.service');
const {
    validatePortfolioId,
    validateMainPortfolio,
    validateIncludeDeleted,
    validatePortfolioItem,
    validateOrder,
    validatePublicPortfolioQuery
} = require('../validators/portfolio.validator');

const messages = {
    myPortfolio: 'Portfolio retrieved successfully.',
    publicPortfolio: 'Public portfolio retrieved successfully.',
    publicPortfolios: 'Public portfolios retrieved successfully.',
    createdPortfolio: 'Portfolio created successfully.',
    updatedPortfolio: 'Portfolio updated successfully.',
    deletedPortfolio: 'Portfolio deleted successfully.',
    restoredPortfolio: 'Portfolio restored successfully.',
    myItems: 'Portfolio items retrieved successfully.',
    publicItems: 'Public portfolio items retrieved successfully.',
    createdItem: 'Portfolio item created successfully.',
    updatedItem: 'Portfolio item updated successfully.',
    deletedItem: 'Portfolio item deleted successfully.',
    restoredItem: 'Portfolio item restored successfully.',
    orderedItems: 'Portfolio items reordered successfully.',
    savedImage: 'Portfolio item image saved successfully.',
    deletedImage: 'Portfolio item image removed successfully.'
};

function sendError(res, error, label) {
    if ([401, 403, 404, 409, 413, 415, 422, 503].includes(error.status)) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error(label, error.code || error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
}

function validateItemId(req, res, next) {
    if (!validatePortfolioId(req.params.itemId)) return res.status(400).json({ success: false, message: 'Invalid itemId.' });
    return next();
}

function jsonOnly(req, res) {
    if (req.is('application/json')) return true;
    res.status(400).json({ success: false, message: 'Use application/json.' });
    return false;
}

async function call(req, res, { label, message, operation, dataKey, status = 200, notFound = false }) {
    try {
        const data = await operation();
        if (notFound && data === null) return res.status(404).json({ success: false, message: 'Portfolio not found or unavailable.' });
        return res.status(status).json({ success: true, message, data: dataKey ? { [dataKey]: data } : data });
    } catch (error) {
        return sendError(res, error, label);
    }
}

function getMine(req, res) {
    return call(req, res, { label: 'Get my portfolio failed:', message: messages.myPortfolio, dataKey: 'portfolio', notFound: true, operation: () => service.getMyPortfolio(req.authUser.id) });
}

function listPublic(req, res) {
    const validation = validatePublicPortfolioQuery(req.query);
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, {
        label: 'List public portfolios failed:',
        message: messages.publicPortfolios,
        operation: () => service.getPublicPortfolios(validation.data)
    });
}

function universityRanking(req, res) {
    return call(req, res, {
        label: 'Get university portfolio ranking failed:',
        message: 'University portfolio ranking retrieved successfully.',
        operation: () => service.getUniversityPortfolioRanking()
    });
}

function capabilities(req, res) {
    return call(req, res, {
        label: 'Get portfolio capabilities failed:',
        message: 'Portfolio capabilities retrieved successfully.',
        operation: () => service.getPortfolioCapabilities()
    });
}

async function getPublic(req, res) {
    if (!validatePortfolioId(req.params.userId)) return res.status(400).json({ success: false, message: 'Invalid userId.' });
    return call(req, res, { label: 'Get public portfolio failed:', message: messages.publicPortfolio, dataKey: 'portfolio', notFound: true, operation: () => service.getPublicPortfolio(req.params.userId) });
}

function create(req, res) {
    if (!jsonOnly(req, res)) return undefined;
    const validation = validateMainPortfolio(req.body, 'create');
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, { label: 'Create portfolio failed:', message: messages.createdPortfolio, dataKey: 'portfolio', status: 201, operation: () => service.createPortfolio(req.authUser.id, req.session.sessionVersion, validation.data) });
}

function update(req, res) {
    if (!jsonOnly(req, res)) return undefined;
    const validation = validateMainPortfolio(req.body, 'update');
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, { label: 'Update portfolio failed:', message: messages.updatedPortfolio, dataKey: 'portfolio', operation: () => service.updatePortfolio(req.authUser.id, req.session.sessionVersion, validation.data) });
}

function remove(req, res) {
    return call(req, res, { label: 'Delete portfolio failed:', message: messages.deletedPortfolio, operation: async () => { await service.deletePortfolio(req.authUser.id, req.session.sessionVersion); return null; } });
}

function restore(req, res) {
    return call(req, res, { label: 'Restore portfolio failed:', message: messages.restoredPortfolio, dataKey: 'portfolio', operation: () => service.restorePortfolio(req.authUser.id, req.session.sessionVersion) });
}

function getMyItems(req, res) {
    const validation = validateIncludeDeleted(req.query);
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, { label: 'Get portfolio items failed:', message: messages.myItems, notFound: true, operation: () => service.getMyPortfolioItems(req.authUser.id, validation.data.includeDeleted) });
}

async function getPublicItems(req, res) {
    if (!validatePortfolioId(req.params.userId)) return res.status(400).json({ success: false, message: 'Invalid userId.' });
    return call(req, res, { label: 'Get public portfolio items failed:', message: messages.publicItems, notFound: true, operation: () => service.getPublicPortfolioItems(req.params.userId) });
}

function createItem(req, res) {
    if (!jsonOnly(req, res)) return undefined;
    const validation = validatePortfolioItem(req.body, 'create');
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, { label: 'Create portfolio item failed:', message: messages.createdItem, dataKey: 'item', status: 201, operation: () => service.createPortfolioItem(req.authUser.id, req.session.sessionVersion, validation.data) });
}

function updateItem(req, res) {
    if (!jsonOnly(req, res)) return undefined;
    const validation = validatePortfolioItem(req.body, 'update');
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, { label: 'Update portfolio item failed:', message: messages.updatedItem, dataKey: 'item', operation: () => service.updatePortfolioItem(req.authUser.id, req.session.sessionVersion, req.params.itemId, validation.data) });
}

function removeItem(req, res) {
    return call(req, res, { label: 'Delete portfolio item failed:', message: messages.deletedItem, operation: async () => { await service.deletePortfolioItem(req.authUser.id, req.session.sessionVersion, req.params.itemId); return null; } });
}

function restoreItem(req, res) {
    return call(req, res, { label: 'Restore portfolio item failed:', message: messages.restoredItem, dataKey: 'item', operation: () => service.restorePortfolioItem(req.authUser.id, req.session.sessionVersion, req.params.itemId) });
}

function reorderItems(req, res) {
    if (!jsonOnly(req, res)) return undefined;
    const validation = validateOrder(req.body);
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    return call(req, res, { label: 'Reorder portfolio items failed:', message: messages.orderedItems, operation: () => service.reorderPortfolioItems(req.authUser.id, req.session.sessionVersion, validation.data.itemIds) });
}

function replaceImage(req, res) {
    return call(req, res, { label: 'Save portfolio item image failed:', message: messages.savedImage, operation: () => service.replacePortfolioItemImage(req.authUser.id, req.session.sessionVersion, req.params.itemId, req.file) });
}

function removeImage(req, res) {
    return call(req, res, { label: 'Delete portfolio item image failed:', message: messages.deletedImage, operation: () => service.deletePortfolioItemImage(req.authUser.id, req.session.sessionVersion, req.params.itemId) });
}

function replaceCover(req, res) {
    return call(req, res, {
        label: 'Save portfolio cover failed:',
        message: 'Portfolio cover saved successfully.',
        operation: () => service.replacePortfolioCover(req.authUser.id, req.session.sessionVersion, req.file)
    });
}

function removeCover(req, res) {
    return call(req, res, {
        label: 'Remove portfolio cover failed:',
        message: 'Portfolio cover removed successfully.',
        operation: () => service.deletePortfolioCover(req.authUser.id, req.session.sessionVersion)
    });
}

async function serveImage(req, res) {
    try {
        const filePath = await service.getPortfolioImagePath(req.params.filename, req.authUser?.id ?? null);
        if (!filePath) return res.status(404).end();
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.type('image/webp');
        return res.sendFile(filePath);
    } catch (error) {
        console.error('Serve portfolio image failed:', error.code || error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { validateItemId, getMine, listPublic, universityRanking, capabilities, getPublic, create, update, remove, restore, getMyItems, getPublicItems, createItem, updateItem, removeItem, restoreItem, reorderItems, replaceImage, removeImage, replaceCover, removeCover, serveImage };
