// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   sendError, create, update, remove
//   restore, createItem, updateItem, removeItem
//   restoreItem, reorderItems, replaceImage, removeImage
//   replaceCover, removeCover
// ตรวจข้อมูลและสิทธิ์
//   validateItemId
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   jsonOnly, universityRanking, capabilities, serveImage
// อ่านข้อมูลและเรียก API
//   call, getMine, listPublic, getPublic
//   getMyItems, getPublicItems

// รับคำขอและส่งผลตอบกลับของพอร์ตโฟลิโอ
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

// ส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน
function sendError(res, error, label) {
  // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ / error = ข้อผิดพลาดที่เกิดขึ้น / label = ข้อความหัวข้อ

    // ถ้า [401, 403, 404, 409, 413, 415, 422, 503].includes(error.status) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if ([401, 403, 404, 409, 413, 415, 422, 503].includes(error.status)) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(error.status).json({ success: false, message: error.message });
    }
    // เรียก console.error() โดยส่ง label, error.code || error.message
    console.error(label, error.code || error.message);
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({ success: false, message: 'Internal server error.' });
}

// ตรวจรหัสรายการผลงานก่อนใช้
function validateItemId(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // ถ้า validatePortfolioId(req.params.itemId) เป็นค่าว่างหรือ false ให้ส่ง res.status(400).json({ success: false, message: 'Invalid itemId.' }) กลับไปทันที
    if (!validatePortfolioId(req.params.itemId)) return res.status(400).json({ success: false, message: 'Invalid itemId.' });
    // ส่ง เรียก next() กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return next();
}

// รับเฉพาะคำขอที่ส่งข้อมูลเป็น JSON
function jsonOnly(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า req.is('application/json') เป็นจริงหรือมีค่า ให้ส่ง true กลับไปทันที
    if (req.is('application/json')) return true;
    // แปลงผลตอบกลับเป็นข้อมูล JavaScript
    res.status(400).json({ success: false, message: 'Use application/json.' });
    // ส่ง false กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return false;
}

// เรียกบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ
async function call(req, res, { label, message, operation, dataKey, status = 200, notFound = false }) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / แยกค่าจากออบเจ็กต์ label, message, operation, dataKey, status, notFound

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก operation() และรอให้เสร็จ แล้วเก็บผลไว้ใน data
        const data = await operation();
        // ถ้า notFound เป็นจริงหรือมีค่า และ data เท่ากับ null ให้ส่ง res.status(404).json({ success: false, message: 'Portfolio not found or unavailable.' }) กลับไปทันที
        if (notFound && data === null) return res.status(404).json({ success: false, message: 'Portfolio not found or unavailable.' });
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(status).json({ success: true, message, data: dataKey ? { [dataKey]: data } : data });
    } catch (error) {
        // ส่ง เรียก sendError() เพื่อส่งข้อผิดพลาดกลับในรูปแบบมาตรฐาน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendError(res, error, label);
    }
}

// โหลดพอร์ตของเราพร้อมรูปผลงาน
function getMine(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Get my portfolio failed:', message: messages.myPortfolio, dataKey: 'portfolio', notFound: true, operation: () => service.getMyPortfolio(req.authUser.id) });
}

// โหลดพอร์ตสาธารณะตามคำค้นและหน้าที่ต้องการ
function listPublic(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validatePublicPortfolioQuery() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validatePublicPortfolioQuery(req.query);
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, {
        label: 'List public portfolios failed:',
        message: messages.publicPortfolios,
        // ครอบขั้นตอนทำงานเพื่อจัดการผลสำเร็จและข้อผิดพลาด
        operation: () => service.getPublicPortfolios(validation.data)
    });
}

// อ่านอันดับมหาวิทยาลัยจากพอร์ตสาธารณะ
function universityRanking(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, {
        label: 'Get university portfolio ranking failed:',
        message: 'University portfolio ranking retrieved successfully.',
        // ครอบขั้นตอนทำงานเพื่อจัดการผลสำเร็จและข้อผิดพลาด
        operation: () => service.getUniversityPortfolioRanking()
    });
}

// แจ้งความสามารถที่โครงสร้างข้อมูลปัจจุบันรองรับ
function capabilities(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, {
        label: 'Get portfolio capabilities failed:',
        message: 'Portfolio capabilities retrieved successfully.',
        // ครอบขั้นตอนทำงานเพื่อจัดการผลสำเร็จและข้อผิดพลาด
        operation: () => service.getPortfolioCapabilities()
    });
}

// โหลดพอร์ตสาธารณะของเจ้าของที่ระบุ
async function getPublic(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า validatePortfolioId(req.params.userId) เป็นค่าว่างหรือ false ให้ส่ง res.status(400).json({ success: false, message: 'Invalid userId.' }) กลับไปทันที
    if (!validatePortfolioId(req.params.userId)) return res.status(400).json({ success: false, message: 'Invalid userId.' });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Get public portfolio failed:', message: messages.publicPortfolio, dataKey: 'portfolio', notFound: true, operation: () => service.getPublicPortfolio(req.params.userId) });
}

// รับข้อมูลเพื่อสร้างรายการใหม่
function create(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า jsonOnly(req, res) เป็นค่าว่างหรือ false ให้ส่ง undefined กลับไปทันที
    if (!jsonOnly(req, res)) return undefined;
    // เรียก validateMainPortfolio() โดยส่ง req.body, “create” แล้วเก็บผลไว้ใน validation
    const validation = validateMainPortfolio(req.body, 'create');
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Create portfolio failed:', message: messages.createdPortfolio, dataKey: 'portfolio', status: 201, operation: () => service.createPortfolio(req.authUser.id, req.session.sessionVersion, validation.data) });
}

// รับข้อมูลเพื่อแก้ไขรายการเดิม
function update(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า jsonOnly(req, res) เป็นค่าว่างหรือ false ให้ส่ง undefined กลับไปทันที
    if (!jsonOnly(req, res)) return undefined;
    // เรียก validateMainPortfolio() โดยส่ง req.body, “update” แล้วเก็บผลไว้ใน validation
    const validation = validateMainPortfolio(req.body, 'update');
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Update portfolio failed:', message: messages.updatedPortfolio, dataKey: 'portfolio', operation: () => service.updatePortfolio(req.authUser.id, req.session.sessionVersion, validation.data) });
}

// นำรายการที่ระบุออกจากที่จัดเก็บ
function remove(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Delete portfolio failed:', message: messages.deletedPortfolio, operation: async () => { await service.deletePortfolio(req.authUser.id, req.session.sessionVersion); return null; } });
}

// คืนรายการที่ลบไว้ชั่วคราว
function restore(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Restore portfolio failed:', message: messages.restoredPortfolio, dataKey: 'portfolio', operation: () => service.restorePortfolio(req.authUser.id, req.session.sessionVersion) });
}

// อ่านรายการผลงานภายในพอร์ตของเรา
function getMyItems(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateIncludeDeleted() โดยส่ง req.query แล้วเก็บผลไว้ใน validation
    const validation = validateIncludeDeleted(req.query);
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Get portfolio items failed:', message: messages.myItems, notFound: true, operation: () => service.getMyPortfolioItems(req.authUser.id, validation.data.includeDeleted) });
}

// อ่านรูปและรายการผลงานในพอร์ตสาธารณะ
async function getPublicItems(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า validatePortfolioId(req.params.userId) เป็นค่าว่างหรือ false ให้ส่ง res.status(400).json({ success: false, message: 'Invalid userId.' }) กลับไปทันที
    if (!validatePortfolioId(req.params.userId)) return res.status(400).json({ success: false, message: 'Invalid userId.' });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Get public portfolio items failed:', message: messages.publicItems, notFound: true, operation: () => service.getPublicPortfolioItems(req.params.userId) });
}

// เพิ่มรายการผลงานใหม่เข้าในพอร์ต
function createItem(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า jsonOnly(req, res) เป็นค่าว่างหรือ false ให้ส่ง undefined กลับไปทันที
    if (!jsonOnly(req, res)) return undefined;
    // เรียก validatePortfolioItem() โดยส่ง req.body, “create” แล้วเก็บผลไว้ใน validation
    const validation = validatePortfolioItem(req.body, 'create');
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Create portfolio item failed:', message: messages.createdItem, dataKey: 'item', status: 201, operation: () => service.createPortfolioItem(req.authUser.id, req.session.sessionVersion, validation.data) });
}

// บันทึกรายการผลงานที่แก้ไข
function updateItem(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า jsonOnly(req, res) เป็นค่าว่างหรือ false ให้ส่ง undefined กลับไปทันที
    if (!jsonOnly(req, res)) return undefined;
    // เรียก validatePortfolioItem() โดยส่ง req.body, “update” แล้วเก็บผลไว้ใน validation
    const validation = validatePortfolioItem(req.body, 'update');
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Update portfolio item failed:', message: messages.updatedItem, dataKey: 'item', operation: () => service.updatePortfolioItem(req.authUser.id, req.session.sessionVersion, req.params.itemId, validation.data) });
}

// ลบรายการผลงานออกจากพอร์ต
function removeItem(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Delete portfolio item failed:', message: messages.deletedItem, operation: async () => { await service.deletePortfolioItem(req.authUser.id, req.session.sessionVersion, req.params.itemId); return null; } });
}

// คืนรายการผลงานที่ลบไว้
function restoreItem(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Restore portfolio item failed:', message: messages.restoredItem, dataKey: 'item', operation: () => service.restorePortfolioItem(req.authUser.id, req.session.sessionVersion, req.params.itemId) });
}

// ตรวจรายการรหัสแล้วบันทึกลำดับผลงาน
function reorderItems(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ถ้า jsonOnly(req, res) เป็นค่าว่างหรือ false ให้ส่ง undefined กลับไปทันที
    if (!jsonOnly(req, res)) return undefined;
    // เรียก validateOrder() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateOrder(req.body);
    // ถ้า validation.valid เป็นค่าว่างหรือ false ให้ส่ง res.status(validation.status).json({ success: false, message: validation.message }) กลับไปทันที
    if (!validation.valid) return res.status(validation.status).json({ success: false, message: validation.message });
    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Reorder portfolio items failed:', message: messages.orderedItems, operation: () => service.reorderPortfolioItems(req.authUser.id, req.session.sessionVersion, validation.data.itemIds) });
}

// เปลี่ยนรูปของรายการผลงานที่เลือก
function replaceImage(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Save portfolio item image failed:', message: messages.savedImage, operation: () => service.replacePortfolioItemImage(req.authUser.id, req.session.sessionVersion, req.params.itemId, req.file) });
}

// นำรูปออกจากรายการผลงาน
function removeImage(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, { label: 'Delete portfolio item image failed:', message: messages.deletedImage, operation: () => service.deletePortfolioItemImage(req.authUser.id, req.session.sessionVersion, req.params.itemId) });
}

// เปลี่ยนรูปปกพอร์ตเป็นรูปใหม่
function replaceCover(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, {
        label: 'Save portfolio cover failed:',
        message: 'Portfolio cover saved successfully.',
        // ครอบขั้นตอนทำงานเพื่อจัดการผลสำเร็จและข้อผิดพลาด
        operation: () => service.replacePortfolioCover(req.authUser.id, req.session.sessionVersion, req.file)
    });
}

// นำรูปปกพอร์ตที่แยกไว้ต่างหากออก
function removeCover(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง เรียก call() เพื่อบริการแล้วส่งผลตอบกลับตามรูปแบบของระบบ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return call(req, res, {
        label: 'Remove portfolio cover failed:',
        message: 'Portfolio cover removed successfully.',
        // ครอบขั้นตอนทำงานเพื่อจัดการผลสำเร็จและข้อผิดพลาด
        operation: () => service.deletePortfolioCover(req.authUser.id, req.session.sessionVersion)
    });
}

// อ่านไฟล์รูปที่มีสิทธิ์เข้าถึงแล้วส่งกลับ
async function serveImage(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก service.getPortfolioImagePath() โดยส่ง req.params.filename, req.authUser?.id ?? null และรอให้เสร็จ แล้วเก็บผลไว้ใน filePath
        const filePath = await service.getPortfolioImagePath(req.params.filename, req.authUser?.id ?? null);
        // ถ้า filePath เป็นค่าว่างหรือ false ให้ส่ง res.status(404).end() กลับไปทันที
        if (!filePath) return res.status(404).end();
        // เรียก res.setHeader() โดยส่ง “X-Content-Type-Options”, “nosniff”
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // เรียก res.setHeader() โดยส่ง “Cache-Control”, “private, no-store”
        res.setHeader('Cache-Control', 'private, no-store');
        // เรียก res.type() โดยส่ง “image/webp”
        res.type('image/webp');
        // ส่ง เรียก res.sendFile() โดยส่ง filePath กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.sendFile(filePath);
    } catch (error) {
        // เรียก console.error() โดยส่ง “Serve portfolio image failed:”, error.code || error.message
        console.error('Serve portfolio image failed:', error.code || error.message);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
}

module.exports = { validateItemId, getMine, listPublic, universityRanking, capabilities, getPublic, create, update, remove, restore, getMyItems, getPublicItems, createItem, updateItem, removeItem, restoreItem, reorderItems, replaceImage, removeImage, replaceCover, removeCover, serveImage };
