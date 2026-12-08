// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   createError, createPortfolio, updatePortfolio, deletePortfolio
//   restorePortfolio, createPortfolioItem, updatePortfolioItem, deletePortfolioItem
//   restorePortfolioItem, reorderPortfolioItems, replacePortfolioCover, deletePortfolioCover
//   replacePortfolioItemImage, deletePortfolioItemImage
// อ่านข้อมูลและเรียก API
//   getPortfolioExtensions, getPortfolioCapabilities, getUniversityPortfolioRanking, getMyPortfolio
//   getPublicPortfolio, getPublicPortfolios, getMyPortfolioItems, getPublicPortfolioItems
//   getPortfolioImagePath
// ตรวจข้อมูลและสิทธิ์
//   assertPortfolioTarget, lockUser, lockOwnedPortfolio, lockOwnedItem
//   lockActiveItems
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   begin, withTransaction, insertedId, mapItem
//   nextSortOrder, countImageReferences

// ทำงานและตรวจเงื่อนไขของพอร์ตโฟลิโอ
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

// สร้างข้อผิดพลาดพร้อมสถานะและข้อความอธิบาย
function createError(status, message) {
  // ค่าที่รับมา: status / message = ข้อความที่จะใช้แจ้งผล

    // สร้างข้อผิดพลาดพร้อมข้อความที่ระบุ แล้วเก็บไว้ใน error
    const error = new Error(message);
    // เก็บค่าจาก status ไว้ใน error.status
    error.status = status;
    // ส่งค่าใน error กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return error;
}

// ตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้
async function getPortfolioExtensions(executor = pool) {
  // ค่าที่รับมา: executor = ตัวที่ใช้ส่งคำสั่งฐานข้อมูล

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ name จากตาราง information_schema.COLUMNS; เงื่อนไข TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'p...
    const [rows] = await executor.execute(
        `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'portfolios'
           AND COLUMN_NAME IN ('university_id', 'faculty_id', 'cover_image_key')`
    );
    // ส่ง สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return new Set(rows.map(row => row.name));
}

// ตรวจว่ามหาวิทยาลัยกับคณะที่เลือกสัมพันธ์กัน
async function assertPortfolioTarget(connection, universityId, facultyId) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / universityId = รหัสมหาวิทยาลัย / facultyId = รหัสคณะ

    // ถ้า facultyId ไม่เท่ากับ null และ universityId เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (facultyId !== null && universityId === null) throw createError(422, 'A faculty requires a university.');
    // ถ้า universityId ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (universityId !== null) {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [universities]
        // CRUD: อ่านคอลัมน์ id จากตาราง universities; เงื่อนไข id = ?; ค่า universityId
        const [universities] = await connection.execute('SELECT id FROM universities WHERE id = ? LIMIT 1', [universityId]);
        // ถ้า universities.length เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!universities.length) throw createError(422, 'Selected university is unavailable.');
    }
    // ถ้า facultyId ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (facultyId !== null) {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [faculties]
        // CRUD: อ่านคอลัมน์ id จากตาราง faculties; เงื่อนไข id = ? AND university_id = ?; ค่า facultyId, universityId
        const [faculties] = await connection.execute('SELECT id FROM faculties WHERE id = ? AND university_id = ? LIMIT 1', [facultyId, universityId]);
        // ถ้า faculties.length เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!faculties.length) throw createError(422, 'Selected faculty does not belong to the selected university.');
    }
}

// อ่านความสามารถของพอร์ตจากโครงสร้างฐานข้อมูล
async function getPortfolioCapabilities() {
    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน columns
    const columns = await getPortfolioExtensions();
    // เก็บ ตรวจว่าทุกรายการใน ['university_id', 'faculty_id'] ผ่านเงื่อนไขหรือไม่ ไว้ใน targetFields
    const targetFields = ['university_id', 'faculty_id'].every(name => columns.has(name));
    // ส่ง ออบเจ็กต์ที่รวม targetUniversity, separateCover กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        targetUniversity: targetFields,
        separateCover: columns.has('cover_image_key')
    };
}

// นับพอร์ตสาธารณะและเรียงอันดับมหาวิทยาลัย
async function getUniversityPortfolioRanking() {
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [columns]
    // CRUD: อ่านคอลัมน์ COLUMN_NAME จากตาราง information_schema.COLUMNS; เงื่อนไข TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'p...
    const [columns] = await pool.execute(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'portfolios'
           AND COLUMN_NAME IN ('university_id', 'faculty_id')`
    );
    // เก็บ ตรวจว่าใน columns มีอย่างน้อยหนึ่งรายการที่ผ่านเงื่อนไขหรือไม่ ไว้ใน hasTargetUniversity
    const hasTargetUniversity = columns.some(row => row.COLUMN_NAME === 'university_id');
    // เตรียมตัวแปร rows ไว้รับค่าภายหลัง
    let rows;
    // เตรียมตัวแปร basis ไว้รับค่าภายหลัง
    let basis;
    // ถ้า hasTargetUniversity เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (hasTargetUniversity) {
        // เก็บ ผลจาก ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ไว้ใน [rows]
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
        // เก็บ “portfolio_target_university” ไว้ใน basis
        basis = 'portfolio_target_university';
    } else {
        // เก็บ ผลจาก ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ไว้ใน [rows]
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
        // เก็บ “author_profile_university_fallback” ไว้ใน basis
        basis = 'author_profile_university_fallback';
    }
    // ส่ง ออบเจ็กต์ที่รวม basis, items กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return {
        basis,
        items: rows.map(row => ({ id: String(row.id), name: row.name, logoUrl: row.logoUrl, portfolioCount: Number(row.portfolioCount) }))
    };
}

// เริ่ม transaction ของฐานข้อมูล
async function begin(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
    await connection.query("SET time_zone = '+00:00'");
    // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
    await connection.beginTransaction();
}

// ทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด
async function withTransaction(work) {
  // ค่าที่รับมา: work

  // สำเร็จจึง commit หากเกิดข้อผิดพลาดให้ rollback และคืนการเชื่อมต่อเสมอ

    const connection = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // เรียก begin() เพื่อเริ่ม transaction ของฐานข้อมูล ก่อนทำคำสั่งถัดไป
        await begin(connection);
        // รอเรียก work() โดยส่ง connection และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await work(connection);
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await connection.commit();
        // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return result;
    } catch (error) {
        // เรียก connection.rollback().catch() โดยส่ง () => {} และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await connection.rollback().catch(() => {});
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    } finally {
        // คืนการเชื่อมต่อฐานข้อมูลให้ส่วนกลางนำไปใช้ต่อ
        connection.release();
    }
}

// ล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล
async function lockUser(connection, userId, sessionVersion) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / userId = รหัสผู้ใช้ / sessionVersion

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ isActive, sessionVersion จากตาราง users; เงื่อนไข id = ?; ค่า String(userId)
    const [rows] = await connection.execute(
        `SELECT is_active AS isActive, session_version AS sessionVersion
         FROM users WHERE id = ? FOR UPDATE`,
        [String(userId)]
    );
    // เก็บ ค่า rows[0] ไว้ใน user
    const user = rows[0];
    // ถ้า user เป็นค่าว่างหรือ false หรือ Number(user.isActive) ไม่เท่ากับ 1 หรือ Number(user.sessionVersion) ไม่เท่ากับ Number(sessionVersion) ให้ทำคำสั่งในเงื่อนไขนี้
    if (!user || Number(user.isActive) !== 1 || Number(user.sessionVersion) !== Number(sessionVersion)) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw createError(401, 'Account or session is unavailable.');
    }
}

// ล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ
async function lockOwnedPortfolio(connection, userId) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / userId = รหัสผู้ใช้

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions(connection);
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('university_id') เป็นจริงหรือมีค่า ไว้ใน university
    const university = extensions.has('university_id') ? 'CAST(university_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('faculty_id') เป็นจริงหรือมีค่า ไว้ใน faculty
    const faculty = extensions.has('faculty_id') ? 'CAST(faculty_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('cover_image_key') เป็นจริงหรือมีค่า ไว้ใน cover
    const cover = extensions.has('cover_image_key') ? 'cover_image_key' : 'NULL';
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, userId, title, summary, visibility, universityId, ... จากตาราง portfolios; เงื่อนไข user_id = ?; ค่า String(userId)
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
    // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0] || null;
}

// ล็อกรายการผลงานที่บัญชีนี้เป็นเจ้าของ
async function lockOwnedItem(connection, portfolioId, itemId) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / portfolioId = รหัสพอร์ต / itemId = รหัสผลงาน

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, portfolioId, itemType, title, description, imageKey... จากตาราง portfolio_items; เงื่อนไข portfolio_id = ? AND id = ?; ค่า String(portfolioId), String(itemId)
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
    // ส่ง ค่า rows[0] ถ้าเป็นค่าว่างหรือ false จึงใช้ null กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0] || null;
}

// ตรวจรหัสที่ฐานข้อมูลคืนมาหลังเพิ่มรายการ
async function insertedId(connection) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านรหัสรายการล่าสุดที่เพิ่งเพิ่มจาก LAST_INSERT_ID()
    const [rows] = await connection.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    // ส่ง ค่า rows[0].id กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0].id;
}

// จัดข้อมูลรายการผลงานให้อยู่ในรูปแบบที่ API ใช้
function mapItem(row, includePortfolioId = true) {
  // ค่าที่รับมา: row / includePortfolioId

    // เก็บ ออบเจ็กต์ที่รวม id, itemType, title, description, imageUrl, externalUrl และข้อมูลอื่นในวงเล็บปีกกา ไว้ใน item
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
    // ส่งค่าใน item กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return item;
}

// หาลำดับถัดไปสำหรับเพิ่มผลงานใหม่
function nextSortOrder(rows) {
  // ค่าที่รับมา: rows

    // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน used
    const used = new Set(rows.map(row => Number(row.sortOrder)));
    // เก็บ 0 ไว้ใน value
    let value = 0;
    // ทำขั้นตอนในลูปซ้ำขณะที่ used.has(value) เป็นจริงหรือมีค่า
    while (used.has(value)) value++;
    // ส่งค่าใน value กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return value;
}

// ล็อกรายการผลงานที่ยังไม่ถูกลบก่อนแก้ลำดับ
async function lockActiveItems(connection, portfolioId) {
  // ค่าที่รับมา: connection = การเชื่อมต่อฐานข้อมูลที่ใช้งานอยู่ / portfolioId = รหัสพอร์ต

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, sortOrder จากตาราง portfolio_items; เงื่อนไข portfolio_id = ? AND deleted_at IS NULL; ค่า String(portfolioId)
    const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, sort_order AS sortOrder
         FROM portfolio_items
         WHERE portfolio_id = ? AND deleted_at IS NULL
         ORDER BY id ASC FOR UPDATE`,
        [String(portfolioId)]
    );
    // ส่งค่าใน rows กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows;
}

// อ่านพอร์ตของบัญชีปัจจุบัน
async function getMyPortfolio(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('university_id') เป็นจริงหรือมีค่า ไว้ใน university
    const university = extensions.has('university_id') ? 'CAST(university_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('faculty_id') เป็นจริงหรือมีค่า ไว้ใน faculty
    const faculty = extensions.has('faculty_id') ? 'CAST(faculty_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('cover_image_key') เป็นจริงหรือมีค่า ไว้ใน cover
    const cover = extensions.has('cover_image_key') ? 'cover_image_key' : 'NULL';
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, userId, title, summary, visibility, universityId, ... จากตาราง portfolios; เงื่อนไข user_id = ?; ค่า String(userId)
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
    // เก็บ ค่า rows[0] ไว้ใน row
    const row = rows[0];
    // ถ้า row เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!row) return null;
    // เก็บค่าจาก row ไว้ใน { coverImageKey, ...portfolio }
    const { coverImageKey, ...portfolio } = row;
    // ส่ง ออบเจ็กต์ที่รวม coverUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...portfolio, coverUrl: coverImageKey ? portfolioImageUrl(coverImageKey) : null };
}

// อ่านพอร์ตที่เจ้าของเปิดเป็นสาธารณะ
async function getPublicPortfolio(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('university_id') เป็นจริงหรือมีค่า ไว้ใน university
    const university = extensions.has('university_id') ? 'CAST(p.university_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('faculty_id') เป็นจริงหรือมีค่า ไว้ใน faculty
    const faculty = extensions.has('faculty_id') ? 'CAST(p.faculty_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('cover_image_key') เป็นจริงหรือมีค่า ไว้ใน cover
    const cover = extensions.has('cover_image_key') ? 'p.cover_image_key' : 'NULL';
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, userId, title, summary, visibility, universityId, ... จากตาราง portfolios, users; เงื่อนไข p.user_id = ? AND p.visibility = 'public' AND...; ค่า String(userId)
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
    // เก็บ ค่า rows[0] ไว้ใน row
    const row = rows[0];
    // ถ้า row เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!row) return null;
    // เก็บค่าจาก row ไว้ใน { coverImageKey, ...portfolio }
    const { coverImageKey, ...portfolio } = row;
    // ส่ง ออบเจ็กต์ที่รวม coverUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...portfolio, coverUrl: coverImageKey ? portfolioImageUrl(coverImageKey) : null };
}

// อ่านรายการพอร์ตสาธารณะตามตัวกรอง
async function getPublicPortfolios({ limit, cursor, q = '' }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ limit, cursor, q

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('university_id') เป็นจริงหรือมีค่า ไว้ใน university
    const university = extensions.has('university_id') ? 'CAST(p.university_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('faculty_id') เป็นจริงหรือมีค่า ไว้ใน faculty
    const faculty = extensions.has('faculty_id') ? 'CAST(p.faculty_id AS CHAR)' : 'NULL';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('cover_image_key') เป็นจริงหรือมีค่า ไว้ใน cover
    const cover = extensions.has('cover_image_key') ? 'p.cover_image_key' : 'NULL';
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน conditions
    const conditions = [
        "p.visibility = 'public'",
        'p.deleted_at IS NULL',
        'u.is_active = 1'
    ];
    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน values
    const values = [];
    // ถ้า q เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (q) {
        // เพิ่ม “(p.title LIKE ? ESCAPE '!' OR p.summary LIKE ? ESCAPE '!')” ต่อท้ายรายการ conditions
        conditions.push("(p.title LIKE ? ESCAPE '!' OR p.summary LIKE ? ESCAPE '!')");
        // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน term
        const term = `%${q.replace(/[!%_]/g, '!$&')}%`;
        // เพิ่ม term, term ต่อท้ายรายการ values
        values.push(term, term);
    }
    // ถ้า cursor ไม่เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor !== null) {
        // เรียก cursor.createdAt.replace('T', ' ').replace() โดยส่ง “Z”, “” แล้วเก็บผลไว้ใน cursorDate
        const cursorDate = cursor.createdAt.replace('T', ' ').replace('Z', '');
        // เพิ่ม “(p.created_at < ? OR (p.created_at = ? AND p.id < ?))” ต่อท้ายรายการ conditions
        conditions.push('(p.created_at < ? OR (p.created_at = ? AND p.id < ?))');
        // เพิ่ม cursorDate, cursorDate, cursor.id ต่อท้ายรายการ values
        values.push(cursorDate, cursorDate, cursor.id);
    }
    // เพิ่ม limit + 1 ต่อท้ายรายการ values
    values.push(limit + 1);

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ id, userId, title, summary, visibility, universityId, ... จากตาราง portfolios, users, profiles, portfolio_items; เงื่อนไข เงื่อนไขจากตัวกรองในโค้ด; ค่า values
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

    // เก็บ rows.length > limit ไว้ใน hasMore
    const hasMore = rows.length > limit;
    // เก็บ คัดลอกข้อมูลบางช่วงจาก rows โดยไม่ลบต้นฉบับ ไว้ใน pageRows
    const pageRows = rows.slice(0, limit);
    // ส่ง ออบเจ็กต์ที่รวม portfolios, nextCursor, hasMore กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

// สร้างพอร์ตหลักให้บัญชีปัจจุบัน
async function createPortfolio(userId, sessionVersion, data) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / data = ข้อมูลที่จะนำไปใช้

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // ส่ง ผลจาก เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return await withTransaction(async connection => {
            // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
            await lockUser(connection, userId, sessionVersion);
            // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน existing
            const existing = await lockOwnedPortfolio(connection, userId);
            // ถ้า existing เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (existing) throw createError(409, 'Portfolio already exists.');
            // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
            const extensions = await getPortfolioExtensions(connection);
            // เรียก Object.hasOwn() โดยส่ง data, “universityId” ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Object.hasOwn() โดยส่ง data, “facultyId” แล้วเก็บผลไว้ใน targetRequested
            const targetRequested = Object.hasOwn(data, 'universityId') || Object.hasOwn(data, 'facultyId');
            // ถ้า targetRequested เป็นจริงหรือมีค่า และ ['university_id', 'faculty_id', 'cover_image_key'].every(name => extensions.has(name)) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
            if (targetRequested && !['university_id', 'faculty_id', 'cover_image_key'].every(name => extensions.has(name))) {
                // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
                throw createError(503, 'Portfolio university fields are unavailable until the database schema is upgraded.');
            }
            // ถ้า extensions.has('university_id') เป็นจริงหรือมีค่า และ extensions.has('faculty_id') เป็นจริงหรือมีค่า และ extensions.has('cover_image_key') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (extensions.has('university_id') && extensions.has('faculty_id') && extensions.has('cover_image_key')) {
                // เก็บ ค่า data.universityId ถ้ายังไม่มีจึงใช้ null ไว้ใน universityId
                const universityId = data.universityId ?? null;
                // เก็บ ค่า data.facultyId ถ้ายังไม่มีจึงใช้ null ไว้ใน facultyId
                const facultyId = data.facultyId ?? null;
                // เรียก assertPortfolioTarget() เพื่อตรวจว่ามหาวิทยาลัยกับคณะที่เลือกสัมพันธ์กัน ก่อนทำคำสั่งถัดไป
                await assertPortfolioTarget(connection, universityId, facultyId);
                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: เพิ่มข้อมูลลงตาราง portfolios ในคอลัมน์ user_id, title, summary, visibility, university_id, faculty_id; ค่า String(userId), data.title, data.summary ?? null, data....
                await connection.execute(
                    'INSERT INTO portfolios (user_id, title, summary, visibility, university_id, faculty_id) VALUES (?, ?, ?, ?, ?, ?)',
                    [String(userId), data.title, data.summary ?? null, data.visibility, universityId, facultyId]
                );
            } else {
                // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
                // CRUD: เพิ่มข้อมูลลงตาราง portfolios ในคอลัมน์ user_id, title, summary, visibility; ค่า String(userId), data.title, data.summary ?? null, data....
                await connection.execute(
                    'INSERT INTO portfolios (user_id, title, summary, visibility) VALUES (?, ?, ?, ?)',
                    [String(userId), data.title, data.summary ?? null, data.visibility]
                );
            }
            // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน created
            const created = await lockOwnedPortfolio(connection, userId);
            // เก็บค่าจาก created ไว้ใน { coverImageKey, ...portfolio }
            const { coverImageKey, ...portfolio } = created;
            // ส่ง ออบเจ็กต์ที่รวม coverUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return { ...portfolio, coverUrl: coverImageKey ? portfolioImageUrl(coverImageKey) : null };
        });
    } catch (error) {
        // ถ้า error.code เท่ากับ “ER_DUP_ENTRY” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (error.code === 'ER_DUP_ENTRY') throw createError(409, 'Portfolio already exists.');
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// แก้ข้อมูลพอร์ตหลังตรวจสิทธิ์เจ้าของ
async function updatePortfolio(userId, sessionVersion, data) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / data = ข้อมูลที่จะนำไปใช้

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is soft-deleted.');
        // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
        const extensions = await getPortfolioExtensions(connection);
        // เรียก Object.hasOwn() โดยส่ง data, “universityId” ถ้าเป็นค่าว่างหรือ false จึงใช้ เรียก Object.hasOwn() โดยส่ง data, “facultyId” แล้วเก็บผลไว้ใน targetRequested
        const targetRequested = Object.hasOwn(data, 'universityId') || Object.hasOwn(data, 'facultyId');
        // เก็บ ตรวจว่าทุกรายการใน ['university_id', 'faculty_id', 'cover_image_key'] ผ่านเงื่อนไขหรือไม่ ไว้ใน hasAllExtensions
        const hasAllExtensions = ['university_id', 'faculty_id', 'cover_image_key'].every(name => extensions.has(name));
        // ถ้า targetRequested เป็นจริงหรือมีค่า และ hasAllExtensions เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (targetRequested && !hasAllExtensions) throw createError(503, 'Portfolio university fields are unavailable until the database schema is upgraded.');
        // เก็บ ออบเจ็กต์ที่รวม title, summary, visibility ไว้ใน columns
        const columns = { title: 'title', summary: 'summary', visibility: 'visibility' };
        // ถ้า hasAllExtensions เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (hasAllExtensions) {
            // เก็บ ค่าที่เลือกตามเงื่อนไข Object.hasOwn(data, 'universityId') เป็นจริงหรือมีค่า ไว้ใน universityId
            const universityId = Object.hasOwn(data, 'universityId') ? data.universityId : portfolio.universityId;
            // เก็บ ค่าที่เลือกตามเงื่อนไข Object.hasOwn(data, 'facultyId') เป็นจริงหรือมีค่า ไว้ใน facultyId
            const facultyId = Object.hasOwn(data, 'facultyId') ? data.facultyId : portfolio.facultyId;
            // เรียก assertPortfolioTarget() เพื่อตรวจว่ามหาวิทยาลัยกับคณะที่เลือกสัมพันธ์กัน ก่อนทำคำสั่งถัดไป
            await assertPortfolioTarget(connection, universityId ?? null, facultyId ?? null);
            // ถ้า Object.hasOwn(data, 'universityId') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (Object.hasOwn(data, 'universityId')) columns.universityId = 'university_id';
            // ถ้า Object.hasOwn(data, 'facultyId') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (Object.hasOwn(data, 'facultyId')) columns.facultyId = 'faculty_id';
        }
        // เรียก Object.entries() โดยส่ง data แล้วเก็บผลไว้ใน changes
        const changes = Object.entries(data);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขคอลัมน์ที่ระบุใน changes ของตาราง portfolios โดยใช้ค่า values และรหัสพอร์ต
        await connection.execute(
            `UPDATE portfolios SET ${changes.map(([key]) => `${columns[key]} = ?`).join(', ')} WHERE id = ?`,
            [...changes.map(([, value]) => value), portfolio.id]
        );
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน updated
        const updated = await lockOwnedPortfolio(connection, userId);
        // ส่ง ออบเจ็กต์ที่รวม id, userId, title, summary, visibility, universityId และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: updated.id, userId: updated.userId, title: updated.title, summary: updated.summary, visibility: updated.visibility, universityId: updated.universityId, facultyId: updated.facultyId, coverUrl: updated.coverImageKey ? portfolioImageUrl(updated.coverImageKey) : null, updatedAt: updated.updatedAt };
    });
}

// ลบพอร์ตตามกติกาที่ระบบรองรับ
async function deletePortfolio(userId, sessionVersion) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
        if (portfolio.deletedAt === null) {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง portfolios; กำหนด deleted_at = UTC_TIMESTAMP(); กรอง id = ?; ค่า portfolio.id
            await connection.execute('UPDATE portfolios SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [portfolio.id]);
        }
    });
}

// คืนพอร์ตที่ถูกลบไว้ชั่วคราว
async function restorePortfolio(userId, sessionVersion) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt === null) throw createError(409, 'Portfolio is not deleted.');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง portfolios; กำหนด deleted_at = NULL, visibility = 'private'; กรอง id = ?; ค่า portfolio.id
        await connection.execute(
            "UPDATE portfolios SET deleted_at = NULL, visibility = 'private' WHERE id = ?",
            [portfolio.id]
        );
        // ส่ง ออบเจ็กต์ที่รวม id, userId, title, visibility, deletedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: portfolio.id, userId: portfolio.userId, title: portfolio.title, visibility: 'private', deletedAt: null };
    });
}

// อ่านผลงานภายในพอร์ตของบัญชีปัจจุบัน
async function getMyPortfolioItems(userId, includeDeleted) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / includeDeleted

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ parentId, id, portfolioId, itemType, title, description... จากตาราง portfolios, portfolio_items; เงื่อนไข p.user_id = ? AND p.deleted_at IS NULL; ค่า String(userId)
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
    // ถ้า rows.length เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!rows.length) return null;
    // ส่ง ออบเจ็กต์ที่รวม items กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { items: rows.filter(row => row.id !== null).map(row => mapItem(row)) };
}

// อ่านผลงานในพอร์ตที่เปิดเป็นสาธารณะ
async function getPublicPortfolioItems(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ parentId, id, itemType, title, description, imageKey, ... จากตาราง portfolios, users, portfolio_items; เงื่อนไข p.user_id = ? AND u.is_active = 1 AND p.visib...; ค่า String(userId)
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
    // ถ้า rows.length เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!rows.length) return null;
    // ส่ง ออบเจ็กต์ที่รวม items กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { items: rows.filter(row => row.id !== null).map(row => ({ id: row.id, itemType: row.itemType, title: row.title, description: row.description, imageUrl: row.imageKey ? portfolioImageUrl(row.imageKey) : null, externalUrl: row.externalUrl, sortOrder: Number(row.sortOrder) })) };
}

// เพิ่มผลงานใหม่ภายในพอร์ต
async function createPortfolioItem(userId, sessionVersion, data) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / data = ข้อมูลที่จะนำไปใช้

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        // รอเรียก lockActiveItems() เพื่อล็อกรายการผลงานที่ยังไม่ถูกลบก่อนแก้ลำดับ แล้วเก็บผลไว้ใน activeItems
        const activeItems = await lockActiveItems(connection, portfolio.id);
        // ถ้า activeItems.length ไม่น้อยกว่า MAX_ACTIVE_ITEMS ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (activeItems.length >= MAX_ACTIVE_ITEMS) throw createError(409, 'Portfolio item limit reached.');
        // เรียก nextSortOrder() เพื่อหาลำดับถัดไปสำหรับเพิ่มผลงานใหม่ แล้วเก็บผลไว้ใน sortOrder
        const sortOrder = nextSortOrder(activeItems);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: เพิ่มข้อมูลลงตาราง portfolio_items ในคอลัมน์ portfolio_id, item_type, title, description, external_url, sor...; ค่า portfolio.id, data.itemType, data.title, data.descripti...
        await connection.execute(
            `INSERT INTO portfolio_items (portfolio_id, item_type, title, description, external_url, sort_order)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [portfolio.id, data.itemType, data.title, data.description ?? null, data.externalUrl ?? null, sortOrder]
        );
        // รอเรียก insertedId() เพื่อตรวจรหัสที่ฐานข้อมูลคืนมาหลังเพิ่มรายการ แล้วเก็บผลไว้ใน id
        const id = await insertedId(connection);
        // เรียก mapItem() เพื่อจัดข้อมูลรายการผลงานให้อยู่ในรูปแบบที่ API ใช้ แล้วเก็บผลไว้ใน item
        const item = mapItem(await lockOwnedItem(connection, portfolio.id, id));
        // ส่ง ออบเจ็กต์ที่รวม id, portfolioId, itemType, title, description, imageUrl และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

// แก้รายละเอียดผลงานที่ระบุ
async function updatePortfolioItem(userId, sessionVersion, itemId, data) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / itemId = รหัสผลงาน / data = ข้อมูลที่จะนำไปใช้

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        // รอเรียก lockOwnedItem() เพื่อล็อกรายการผลงานที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน item
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        // ถ้า item เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!item) throw createError(404, 'Item not found.');
        // ถ้า item.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (item.deletedAt !== null) throw createError(409, 'Item is inactive.');
        // เก็บ ออบเจ็กต์ที่รวม itemType, title, description, externalUrl ไว้ใน columns
        const columns = { itemType: 'item_type', title: 'title', description: 'description', externalUrl: 'external_url' };
        // เรียก Object.entries() โดยส่ง data แล้วเก็บผลไว้ใน changes
        const changes = Object.entries(data);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขคอลัมน์ที่ระบุใน changes ของตาราง portfolio_items โดยใช้ค่า values และรหัสรายการ
        await connection.execute(
            `UPDATE portfolio_items SET ${changes.map(([key]) => `${columns[key]} = ?`).join(', ')} WHERE id = ? AND portfolio_id = ?`,
            [...changes.map(([, value]) => value), item.id, portfolio.id]
        );
        // เรียก mapItem() เพื่อจัดข้อมูลรายการผลงานให้อยู่ในรูปแบบที่ API ใช้ แล้วเก็บผลไว้ใน updated
        const updated = mapItem(await lockOwnedItem(connection, portfolio.id, item.id), false);
        // ส่ง ออบเจ็กต์ที่รวม id, itemType, title, description, externalUrl, updatedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

// ลบผลงานที่ระบุออกจากพอร์ต
async function deletePortfolioItem(userId, sessionVersion, itemId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / itemId = รหัสผลงาน

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        // รอเรียก lockOwnedItem() เพื่อล็อกรายการผลงานที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน item
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        // ถ้า item เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!item) throw createError(404, 'Item not found.');
        // ถ้า item.deletedAt เท่ากับ null ให้ทำคำสั่งในเงื่อนไขนี้
        if (item.deletedAt === null) await connection.execute('UPDATE portfolio_items SET deleted_at = UTC_TIMESTAMP() WHERE id = ?', [item.id]);
    });
}

// คืนรายการผลงานที่ถูกลบไว้
async function restorePortfolioItem(userId, sessionVersion, itemId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / itemId = รหัสผลงาน

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        // รอเรียก lockOwnedItem() เพื่อล็อกรายการผลงานที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน item
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        // ถ้า item เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!item) throw createError(404, 'Item not found.');
        // ถ้า item.deletedAt เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (item.deletedAt === null) throw createError(409, 'Item is not deleted.');
        // รอเรียก lockActiveItems() เพื่อล็อกรายการผลงานที่ยังไม่ถูกลบก่อนแก้ลำดับ แล้วเก็บผลไว้ใน activeItems
        const activeItems = await lockActiveItems(connection, portfolio.id);
        // ถ้า activeItems.length ไม่น้อยกว่า MAX_ACTIVE_ITEMS ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (activeItems.length >= MAX_ACTIVE_ITEMS) throw createError(409, 'Portfolio item limit reached.');
        // เรียก nextSortOrder() เพื่อหาลำดับถัดไปสำหรับเพิ่มผลงานใหม่ แล้วเก็บผลไว้ใน sortOrder
        const sortOrder = nextSortOrder(activeItems);
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง portfolio_items; กำหนด deleted_at = NULL, sort_order = ?; กรอง id = ?; ค่า sortOrder, item.id
        await connection.execute('UPDATE portfolio_items SET deleted_at = NULL, sort_order = ? WHERE id = ?', [sortOrder, item.id]);
        // ส่ง ออบเจ็กต์ที่รวม id, title, deletedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: item.id, title: item.title, deletedAt: null };
    });
}

// บันทึกลำดับผลงานใหม่หลังตรวจรายการครบแล้ว
async function reorderPortfolioItems(userId, sessionVersion, itemIds) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / itemIds

    // ส่ง เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false หรือ portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio || portfolio.deletedAt !== null) throw createError(404, 'Portfolio unavailable.');
        // รอเรียก lockActiveItems() เพื่อล็อกรายการผลงานที่ยังไม่ถูกลบก่อนแก้ลำดับ แล้วเก็บผลไว้ใน activeItems
        const activeItems = await lockActiveItems(connection, portfolio.id);
        // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน activeIds
        const activeIds = new Set(activeItems.map(item => item.id));
        // ถ้า activeIds.size ไม่เท่ากับ itemIds.length หรือ itemIds.some(id => !activeIds.has(id)) เป็นจริงหรือมีค่า ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (activeIds.size !== itemIds.length || itemIds.some(id => !activeIds.has(id))) throw createError(409, 'Invalid or outdated item set.');
        // อ่าน itemIds.entries() ทีละรายการแล้วทำคำสั่งในลูป
        for (const [sortOrder, id] of itemIds.entries()) {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง portfolio_items; กำหนด sort_order = ?; กรอง id = ? AND portfolio_id = ?; ค่า sortOrder, id, portfolio.id
            await connection.execute('UPDATE portfolio_items SET sort_order = ? WHERE id = ? AND portfolio_id = ?', [sortOrder, id, portfolio.id]);
        }
        // ส่ง ออบเจ็กต์ที่รวม itemIds กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { itemIds };
    });
}

// นับจำนวนรายการที่ยังอ้างถึงไฟล์รูปนี้
async function countImageReferences(imageKey) {
  // ค่าที่รับมา: imageKey

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('cover_image_key') เป็นจริงหรือมีค่า ไว้ใน coverCount
    const coverCount = extensions.has('cover_image_key')
        ? '(SELECT COUNT(*) FROM portfolios WHERE cover_image_key = ?)'
        : '0';
    // เก็บ ค่าที่เลือกตามเงื่อนไข extensions.has('cover_image_key') เป็นจริงหรือมีค่า ไว้ใน values
    const values = extensions.has('cover_image_key') ? [imageKey, imageKey] : [imageKey];
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านจากตาราง ที่เกี่ยวข้อง; ค่า values
    const [rows] = await pool.execute(`SELECT (SELECT COUNT(*) FROM portfolio_items WHERE image_key = ?) + ${coverCount} AS total`, values);
    // ส่ง เรียก Number() โดยส่ง rows[0].total กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return Number(rows[0].total);
}

// เปลี่ยนไฟล์หน้าปกและอัปเดตข้อมูลพอร์ต
async function replacePortfolioCover(userId, sessionVersion, file) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / file = ไฟล์ที่เลือก

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // ถ้า extensions.has('cover_image_key') เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!extensions.has('cover_image_key')) throw createError(503, 'Separate portfolio covers are unavailable until the database schema is upgraded.');
    // เก็บ null ไว้ใน newKey
    let newKey = null;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก preparePostImage() โดยส่ง file และรอให้เสร็จ แล้วเก็บผลไว้ใน buffer
        const buffer = await preparePostImage(file);
        // เรียก generatePortfolioImageKey() แล้วเก็บผลไว้ใน newKey
        newKey = generatePortfolioImageKey();
        // เก็บ null ไว้ใน oldKey
        let oldKey = null;
        // เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด ก่อนทำคำสั่งถัดไป
        await withTransaction(async connection => {
            // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
            await lockUser(connection, userId, sessionVersion);
            // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
            const portfolio = await lockOwnedPortfolio(connection, userId);
            // ถ้า portfolio เป็นค่าว่างหรือ false หรือ portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!portfolio || portfolio.deletedAt !== null) throw createError(404, 'Portfolio unavailable.');
            // เก็บ ค่า portfolio.coverImageKey ไว้ใน oldKey
            oldKey = portfolio.coverImageKey;
            // เรียก savePreparedPortfolioImage() โดยส่ง newKey, buffer และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await savePreparedPortfolioImage(newKey, buffer);
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง portfolios; กำหนด cover_image_key = ?; กรอง id = ?; ค่า newKey, portfolio.id
            await connection.execute('UPDATE portfolios SET cover_image_key = ? WHERE id = ?', [newKey, portfolio.id]);
        });
        // ถ้า oldKey เป็นจริงหรือมีค่า และ oldKey ไม่เท่ากับ newKey และ await countImageReferences(oldKey) เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
        if (oldKey && oldKey !== newKey && await countImageReferences(oldKey) === 0) {
            // เรียก removePortfolioImage(oldKey).catch() โดยส่ง error => console.error('Portfolio cover cleanup failed:', error.code || error.message) และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await removePortfolioImage(oldKey).catch(error => console.error('Portfolio cover cleanup failed:', error.code || error.message));
        }
        // ส่ง ออบเจ็กต์ที่รวม coverUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { coverUrl: portfolioImageUrl(newKey) };
    } catch (error) {
        // ถ้า newKey เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (newKey) {
            // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
            try { if (await countImageReferences(newKey) === 0) await removePortfolioImage(newKey); }
            catch (cleanupError) { console.error('Unreferenced portfolio cover cleanup failed:', cleanupError.code || cleanupError.message); }
        }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// ลบหน้าปกที่แยกจากรูปผลงาน
async function deletePortfolioCover(userId, sessionVersion) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion

    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // ถ้า extensions.has('cover_image_key') เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!extensions.has('cover_image_key')) throw createError(503, 'Separate portfolio covers are unavailable until the database schema is upgraded.');
    // เก็บ null ไว้ใน oldKey
    let oldKey = null;
    // เรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด ก่อนทำคำสั่งถัดไป
    await withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false หรือ portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio || portfolio.deletedAt !== null) throw createError(404, 'Portfolio unavailable.');
        // เก็บ ค่า portfolio.coverImageKey ไว้ใน oldKey
        oldKey = portfolio.coverImageKey;
        // ถ้า oldKey เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (oldKey) await connection.execute('UPDATE portfolios SET cover_image_key = NULL WHERE id = ?', [portfolio.id]);
    });
    // ถ้า oldKey เป็นจริงหรือมีค่า และ await countImageReferences(oldKey) เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (oldKey && await countImageReferences(oldKey) === 0) {
        // เรียก removePortfolioImage(oldKey).catch() โดยส่ง error => console.error('Portfolio cover cleanup failed:', error.code || error.message) และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await removePortfolioImage(oldKey).catch(error => console.error('Portfolio cover cleanup failed:', error.code || error.message));
    }
    // ส่ง ออบเจ็กต์ที่รวม coverUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { coverUrl: null };
}

// เปลี่ยนไฟล์รูปของผลงานที่เลือก
async function replacePortfolioItemImage(userId, sessionVersion, itemId, file) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / itemId = รหัสผลงาน / file = ไฟล์ที่เลือก

    // เก็บ null ไว้ใน newKey
    let newKey = null;
    // เก็บ null ไว้ใน oldKey
    let oldKey = null;
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก preparePostImage() โดยส่ง file และรอให้เสร็จ แล้วเก็บผลไว้ใน buffer
        const buffer = await preparePostImage(file);
        // เรียก generatePortfolioImageKey() แล้วเก็บผลไว้ใน newKey
        newKey = generatePortfolioImageKey();
        // ส่ง ผลจาก เรียก withTransaction(async connection => { await lockUser(connection, userId, sessionVersion); const.then() โดยส่ง async result => { if (oldKey && oldKey !== newKey && await countImageReferences(oldKey) === 0) และรอให้เสร็จ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return await withTransaction(async connection => {
            // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
            await lockUser(connection, userId, sessionVersion);
            // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
            const portfolio = await lockOwnedPortfolio(connection, userId);
            // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!portfolio) throw createError(404, 'Portfolio not found.');
            // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
            // รอเรียก lockOwnedItem() เพื่อล็อกรายการผลงานที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน item
            const item = await lockOwnedItem(connection, portfolio.id, itemId);
            // ถ้า item เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!item) throw createError(404, 'Item not found.');
            // ถ้า item.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (item.deletedAt !== null) throw createError(409, 'Item is inactive.');
            // เก็บ ค่า item.imageKey ไว้ใน oldKey
            oldKey = item.imageKey;
            // เรียก savePreparedPortfolioImage() โดยส่ง newKey, buffer และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
            await savePreparedPortfolioImage(newKey, buffer);
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง portfolio_items; กำหนด image_key = ?; กรอง id = ?; ค่า newKey, item.id
            await connection.execute('UPDATE portfolio_items SET image_key = ? WHERE id = ?', [newKey, item.id]);
            // ส่ง ออบเจ็กต์ที่รวม itemId, imageUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return { itemId: item.id, imageUrl: portfolioImageUrl(newKey) };
        }).then(async result => {
            // ถ้า oldKey เป็นจริงหรือมีค่า และ oldKey ไม่เท่ากับ newKey และ await countImageReferences(oldKey) เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
            if (oldKey && oldKey !== newKey && await countImageReferences(oldKey) === 0) await removePortfolioImage(oldKey).catch(error => console.error('Portfolio image cleanup failed:', error.code || error.message));
            // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return result;
        });
    } catch (error) {
        // ถ้า newKey เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (newKey) {
            // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
            try {
                // ถ้า await countImageReferences(newKey) เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
                if (await countImageReferences(newKey) === 0) await removePortfolioImage(newKey);
            } catch (cleanupError) {
                // เรียก console.error() โดยส่ง “Unreferenced portfolio image cleanup failed:”, cleanupError.code || cleanupError.message
                console.error('Unreferenced portfolio image cleanup failed:', cleanupError.code || cleanupError.message);
            }
        }
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw error;
    }
}

// ลบรูปจากรายการผลงาน
async function deletePortfolioItemImage(userId, sessionVersion, itemId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้ / sessionVersion / itemId = รหัสผลงาน

    // เก็บ null ไว้ใน oldKey
    let oldKey = null;
    // รอเรียก withTransaction() เพื่อทำงานกับฐานข้อมูลแบบสำเร็จหรือย้อนกลับทั้งชุด แล้วเก็บผลไว้ใน result
    const result = await withTransaction(async connection => {
        // เรียก lockUser() เพื่อล็อกบัญชีที่จะทำรายการก่อนเปลี่ยนข้อมูล ก่อนทำคำสั่งถัดไป
        await lockUser(connection, userId, sessionVersion);
        // รอเรียก lockOwnedPortfolio() เพื่อล็อกพอร์ตที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน portfolio
        const portfolio = await lockOwnedPortfolio(connection, userId);
        // ถ้า portfolio เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!portfolio) throw createError(404, 'Portfolio not found.');
        // ถ้า portfolio.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (portfolio.deletedAt !== null) throw createError(409, 'Portfolio is inactive.');
        // รอเรียก lockOwnedItem() เพื่อล็อกรายการผลงานที่บัญชีนี้เป็นเจ้าของ แล้วเก็บผลไว้ใน item
        const item = await lockOwnedItem(connection, portfolio.id, itemId);
        // ถ้า item เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!item) throw createError(404, 'Item not found.');
        // ถ้า item.deletedAt ไม่เท่ากับ null ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (item.deletedAt !== null) throw createError(409, 'Item is inactive.');
        // เก็บ ค่า item.imageKey ไว้ใน oldKey
        oldKey = item.imageKey;
        // ถ้า oldKey เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (oldKey) await connection.execute('UPDATE portfolio_items SET image_key = NULL WHERE id = ?', [item.id]);
        // ส่ง ออบเจ็กต์ที่รวม itemId, imageUrl กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { itemId: item.id, imageUrl: null };
    });
    // ถ้า oldKey เป็นจริงหรือมีค่า และ await countImageReferences(oldKey) เท่ากับ 0 ให้ทำคำสั่งในเงื่อนไขนี้
    if (oldKey && await countImageReferences(oldKey) === 0) await removePortfolioImage(oldKey).catch(error => console.error('Portfolio image cleanup failed:', error.code || error.message));
    // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result;
}

// ตรวจสิทธิ์แล้วหาตำแหน่งไฟล์รูปพอร์ต
async function getPortfolioImagePath(filename, viewerId = null) {
  // ค่าที่รับมา: filename / viewerId

    // ถ้า typeof filename ไม่เท่ากับ “string” หรือ IMAGE_KEY_PATTERN.test(`portfolio/${filename}`) เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (typeof filename !== 'string' || !IMAGE_KEY_PATTERN.test(`portfolio/${filename}`)) return null;
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน key
    const key = `portfolio/${filename}`;
    // รอเรียก getPortfolioExtensions() เพื่อตรวจส่วนขยายฐานข้อมูลที่พอร์ตรองรับในขณะนี้ แล้วเก็บผลไว้ใน extensions
    const extensions = await getPortfolioExtensions();
    // ถ้า extensions.has('cover_image_key') เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (extensions.has('cover_image_key')) {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [coverRows]
        // CRUD: อ่านคอลัมน์ imageKey จากตาราง portfolios, users; เงื่อนไข p.cover_image_key = ? AND u.is_active = 1 AND...; ค่า key, viewerId === null ? null : String(viewerId)
        const [coverRows] = await pool.execute(
            `SELECT p.cover_image_key AS imageKey FROM portfolios AS p
             INNER JOIN users AS u ON u.id = p.user_id
             WHERE p.cover_image_key = ? AND u.is_active = 1
               AND (p.user_id = ? OR (p.visibility = 'public' AND p.deleted_at IS NULL))
             LIMIT 1`,
            [key, viewerId === null ? null : String(viewerId)]
        );
        // ถ้า coverRows.length เป็นจริงหรือมีค่า ให้ส่ง resolvePortfolioImagePath(coverRows[0].imageKey) กลับไปทันที
        if (coverRows.length) return resolvePortfolioImagePath(coverRows[0].imageKey);
    }
    // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
    // CRUD: อ่านคอลัมน์ imageKey จากตาราง portfolio_items, portfolios, users; เงื่อนไข i.image_key = ? AND u.is_active = 1 AND (p.us...; ค่า key, viewerId === null ? null : String(viewerId)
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
    // ถ้า rows.length เป็นค่าว่างหรือ false ให้ส่ง null กลับไปทันที
    if (!rows.length) return null;
    // ส่ง เรียก resolvePortfolioImagePath() โดยส่ง rows[0].imageKey กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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
