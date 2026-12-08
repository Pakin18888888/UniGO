// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   error, makePage, dashboard, withAdminTransaction
//   audit, dismissReport, actionTaken
// อ่านข้อมูลและเรียก API
//   readRows, listReports, getReport, getPost
//   listUsers, getUser, listAudit, getAudit
// แสดงผลและสร้างส่วนหน้าจอ
//   hidePost
// บันทึกและเปลี่ยนข้อมูล
//   restorePost, setUserActive
// ตรวจข้อมูลและสิทธิ์
//   safeMetadata

// ทำงานและตรวจเงื่อนไขของส่วนแอดมิน
'use strict';

const { pool } = require('../config/database');
const { encodeCursor } = require('../validators/admin.validator');

// เลือกข้อความข้อผิดพลาดให้ตรงกับภาษาที่ใช้อยู่
function error(status, message) { const e = new Error(message); e.status = status; return e; }
// จัดรายการและข้อมูลหน้าถัดไปในผลตอบกลับ
function makePage(rows, limit, filters, key = 'rows') {
  // ค่าที่รับมา: rows / limit = จำนวนรายการต่อหน้า / filters / key

    // เก็บ rows.length > limit ไว้ใน hasMore
    const hasMore = rows.length > limit;
    // เก็บ คัดลอกข้อมูลบางช่วงจาก rows โดยไม่ลบต้นฉบับ ไว้ใน items
    const items = rows.slice(0, limit);
    // เก็บ ค่า items[items.length - 1] ไว้ใน last
    const last = items[items.length - 1];
    // เก็บ ออบเจ็กต์ที่รวม key, nextCursor, hasMore ไว้ใน data
    const data = { [key]: items, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id, filters) : null, hasMore };
    // ส่งค่าใน data กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return data;
}
// อ่านแถวข้อมูลจากฐานข้อมูล
async function readRows(sql, params = []) {
  // ค่าที่รับมา: sql / params

    // รอขอการเชื่อมต่อฐานข้อมูลสำหรับทำรายการ แล้วเก็บผลไว้ใน c
    const c = await pool.getConnection();
    // ลองทำงานใน try ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await c.query("SET time_zone = '+00:00'");
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        const [rows] = await c.execute(sql, params);
        // ส่งค่าใน rows กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return rows;
    } finally { c.release(); }
}

// อ่านข้อมูลสรุปที่ใช้ในหน้าแอดมิน
async function dashboard() {
    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(
        `SELECT
          (SELECT COUNT(*) FROM users WHERE is_active = 1) AS activeUsers,
          (SELECT COUNT(*) FROM posts p JOIN users u ON u.id = p.user_id WHERE p.moderation_status = 'visible' AND p.deleted_at IS NULL AND u.is_active = 1) AS visiblePosts,
          (SELECT COUNT(*) FROM post_reports WHERE status = 'pending') AS pendingReports,
          (SELECT COUNT(*) FROM portfolios p JOIN users u ON u.id = p.user_id WHERE p.visibility = 'public' AND p.deleted_at IS NULL AND u.is_active = 1) AS publicPortfolios,
          DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS generatedAt`
    );
    // เก็บ ค่า rows[0] ไว้ใน r
    const r = rows[0];
    // ส่ง ออบเจ็กต์ที่รวม activeUsers, visiblePosts, pendingReports, publicPortfolios, generatedAt กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { activeUsers: Number(r.activeUsers), visiblePosts: Number(r.visiblePosts), pendingReports: Number(r.pendingReports), publicPortfolios: Number(r.publicPortfolios), generatedAt: r.generatedAt };
}

// อ่านรายงานตามตัวกรองและลำดับรายการ
async function listReports({ status, limit, cursor, filters }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ status, limit, cursor, filters

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน where / เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน params
    const where = [], params = [];
    // ถ้า status เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (status) { where.push('r.status = ?'); params.push(status); }
    // ถ้า cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor) { const dt = cursor.date.replace('T', ' ').replace('Z', ''); where.push('(r.created_at < ? OR (r.created_at = ? AND r.id < ?))'); params.push(dt, dt, cursor.id); }
    // เพิ่ม limit + 1 ต่อท้ายรายการ params
    params.push(limit + 1);
    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(r.id AS CHAR) id, CAST(r.post_id AS CHAR) postId,
      r.reason, r.status, DATE_FORMAT(r.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt,
      DATE_FORMAT(r.reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt
      FROM post_reports r ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY r.created_at DESC, r.id DESC LIMIT ?`, params);
    // ส่ง เรียก makePage() เพื่อจัดรายการและข้อมูลหน้าถัดไปในผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return makePage(rows, limit, filters, 'reports');
}
// อ่านรายละเอียดรายงานที่เลือก
async function getReport(reportId) {
  // ค่าที่รับมา: reportId

    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(r.id AS CHAR) id, CAST(r.post_id AS CHAR) postId,
      CAST(r.reporter_id AS CHAR) reporterId, u.username reporterUsername,
      r.reason, r.description, r.status, r.admin_note adminNote,
      CAST(r.reviewed_by AS CHAR) reviewedBy,
      DATE_FORMAT(r.reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt,
      DATE_FORMAT(r.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt
      FROM post_reports r JOIN users u ON u.id = r.reporter_id WHERE r.id = ? LIMIT 1`, [reportId]);
    // เก็บ ค่า rows[0] ไว้ใน r
    const r = rows[0];
    // ถ้า r เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!r) throw error(404, 'Report not found.');
    // ส่ง ออบเจ็กต์ที่รวม id, postId, reporter, reason, description, status และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { id: r.id, postId: r.postId, reporter: { id: r.reporterId, username: r.reporterUsername }, reason: r.reason, description: r.description, status: r.status, adminNote: r.adminNote, reviewedBy: r.reviewedBy, reviewedAt: r.reviewedAt, createdAt: r.createdAt };
}
// โหลดข้อมูลล่าสุดของโพสต์ที่ระบุ
async function getPost(postId) {
  // ค่าที่รับมา: postId = รหัสโพสต์

    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(id AS CHAR) id, CAST(user_id AS CHAR) userId, content,
      moderation_status moderationStatus, DATE_FORMAT(deleted_at, '%Y-%m-%dT%H:%i:%sZ') deletedAt,
      DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt,
      DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') updatedAt FROM posts WHERE id = ? LIMIT 1`, [postId]);
    // ถ้า rows[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!rows[0]) throw error(404, 'Post not found.');
    // ส่ง ค่า rows[0] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return rows[0];
}
// ค้นหารายชื่อผู้ใช้พร้อมข้อมูลแบ่งหน้า
async function listUsers({ query, status, limit, cursor, filters }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ query, status, limit, cursor, filters

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน where / เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน params
    const where = [], params = [];
    // ถ้า status เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (status) { where.push('u.is_active = ?'); params.push(status === 'active' ? 1 : 0); }
    // ถ้า query เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (query) { where.push('u.username LIKE ? ESCAPE \'!\''); params.push(`%${query.replace(/[!%_]/g, '!$&')}%`); }
    // ถ้า cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor) { const dt = cursor.date.replace('T', ' ').replace('Z', ''); where.push('(u.created_at < ? OR (u.created_at = ? AND u.id < ?))'); params.push(dt, dt, cursor.id); }
    // เพิ่ม limit + 1 ต่อท้ายรายการ params
    params.push(limit + 1);
    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(u.id AS CHAR) id, u.username, p.display_name displayName,
      u.role, u.is_active isActive, DATE_FORMAT(u.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt
      FROM users u LEFT JOIN profiles p ON p.user_id = u.id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY u.created_at DESC, u.id DESC LIMIT ?`, params);
    // ส่ง เรียก makePage() เพื่อจัดรายการและข้อมูลหน้าถัดไปในผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return makePage(rows.map(r => ({ ...r, isActive: Boolean(Number(r.isActive)) })), limit, filters, 'users');
}
// อ่านข้อมูลผู้ใช้ที่ระบุ
async function getUser(userId) {
  // ค่าที่รับมา: userId = รหัสผู้ใช้

    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(u.id AS CHAR) id, u.username, p.display_name displayName,
      u.role, u.is_active isActive, DATE_FORMAT(u.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt
      FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ? LIMIT 1`, [userId]);
    // ถ้า rows[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!rows[0]) throw error(404, 'User not found.');
    // ส่ง ออบเจ็กต์ที่รวม isActive กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { ...rows[0], isActive: Boolean(Number(rows[0].isActive)) };
}

// ทำรายการของแอดมินภายใน transaction เดียวกัน
async function withAdminTransaction(actorId, sessionVersion, work) {
  // ค่าที่รับมา: actorId / sessionVersion / work

  // ทำรายการและบันทึกประวัติภายใต้ transaction เดียวกัน เพื่อให้ตรวจย้อนหลังตรงกับข้อมูลที่เปลี่ยนจริง

    const c = await pool.getConnection();
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch ส่วน finally จะทำเสมอทั้งกรณีสำเร็จและผิดพลาด
    try {
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        await c.query("SET time_zone = '+00:00'");
        // เริ่มชุดบันทึกฐานข้อมูลที่ย้อนกลับได้เมื่อมีข้อผิดพลาด ก่อนทำคำสั่งถัดไป
        await c.beginTransaction();
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [actors]
        // CRUD: อ่านคอลัมน์ id, role, is_active, session_version จากตาราง users; เงื่อนไข id = ?; ค่า String(actorId)
        const [actors] = await c.execute('SELECT id, role, is_active, session_version FROM users WHERE id = ? FOR UPDATE', [String(actorId)]);
        // เก็บ ค่า actors[0] ไว้ใน actor
        const actor = actors[0];
        // ถ้า actor เป็นค่าว่างหรือ false หรือ Number(actor.is_active) ไม่เท่ากับ 1 หรือ Number(actor.session_version) ไม่เท่ากับ Number(sessionVersion) ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!actor || Number(actor.is_active) !== 1 || Number(actor.session_version) !== Number(sessionVersion)) throw error(401, 'Account or session is unavailable.');
        // ถ้า actor.role ไม่เท่ากับ “admin” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (actor.role !== 'admin') throw error(403, 'Admin permission required.');
        // รอเรียก work() โดยส่ง c, actor และรอให้เสร็จ แล้วเก็บผลไว้ใน result
        const result = await work(c, actor);
        // ยืนยันการบันทึกฐานข้อมูลทั้งชุด ก่อนทำคำสั่งถัดไป
        await c.commit();
        // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return result;
    } catch (e) { await c.rollback().catch(() => { }); throw e; }
    finally { c.release(); }
}
// บันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล
async function audit(c, actorId, action, type, targetId, metadata, requestId) {
  // ค่าที่รับมา: c / actorId / action / type = ชนิดของรายการ / targetId / metadata = รายละเอียดโครงสร้างที่อ่านมา / requestId

    // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
    // CRUD: เพิ่มข้อมูลลงตาราง admin_audit_logs ในคอลัมน์ actor_user_id, action, target_type, target_id, result, metadat...; ค่า String(actorId), action, type, targetId === null ? null...
    await c.execute(`INSERT INTO admin_audit_logs (actor_user_id, action, target_type, target_id, result, metadata, request_id)
      VALUES (?, ?, ?, ?, 'success', ?, ?)`, [String(actorId), action, type, targetId === null ? null : String(targetId), metadata ? JSON.stringify(metadata) : null, requestId || null]);
}
// ยกเลิกรายงานพร้อมเก็บเหตุผลการตรวจสอบ
async function dismissReport(actorId, version, reportId, note, requestId) {
  // ค่าที่รับมา: actorId / version / reportId / note / requestId

    // ส่ง เรียก withAdminTransaction() เพื่อทำรายการของแอดมินภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withAdminTransaction(actorId, version, async (c, actor) => {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, status จากตาราง post_reports; เงื่อนไข id = ?; ค่า reportId
        const [rows] = await c.execute('SELECT id, status FROM post_reports WHERE id = ? FOR UPDATE', [reportId]);
        // ถ้า rows[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!rows[0]) throw error(404, 'Report not found.');
        // ถ้า rows[0].status ไม่เท่ากับ “pending” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (rows[0].status !== 'pending') throw error(409, 'Report already reviewed.');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง post_reports; กำหนด status = 'dismissed', reviewed_by = ?, reviewed_at = UT...; กรอง id = ?; ค่า String(actor.id), note, reportId
        await c.execute("UPDATE post_reports SET status = 'dismissed', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), admin_note = ? WHERE id = ?", [String(actor.id), note, reportId]);
        // เรียก audit() เพื่อบันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล ก่อนทำคำสั่งถัดไป
        await audit(c, actor.id, 'report.dismiss', 'report', reportId, { adminNote: note }, requestId);
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [updated]
        // CRUD: อ่านคอลัมน์ CAST(id AS CHAR) id, CAST(post_id AS CHAR) postId, stat... จากตาราง post_reports; เงื่อนไข id = ?; ค่า reportId
        const [updated] = await c.execute(`SELECT CAST(id AS CHAR) id, CAST(post_id AS CHAR) postId, status, CAST(reviewed_by AS CHAR) reviewedBy, DATE_FORMAT(reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt FROM post_reports WHERE id = ?`, [reportId]);
        // ส่ง ค่า updated[0] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return updated[0];
    });
}
// ซ่อนโพสต์ตามคำสั่งของแอดมิน
async function hidePost(actorId, version, postId, body, requestId) {
  // ค่าที่รับมา: actorId / version / postId = รหัสโพสต์ / body = ข้อมูลคำขอที่จะบันทึก / requestId

    // ส่ง เรียก withAdminTransaction() เพื่อทำรายการของแอดมินภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withAdminTransaction(actorId, version, async (c, actor) => {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
        // CRUD: อ่านคอลัมน์ id, moderation_status, deleted_at จากตาราง posts; เงื่อนไข id = ?; ค่า postId
        const [posts] = await c.execute('SELECT id, moderation_status, deleted_at FROM posts WHERE id = ? FOR UPDATE', [postId]);
        // ถ้า posts[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!posts[0]) throw error(404, 'Post not found.');
        // ถ้า posts[0].deleted_at เป็นจริงหรือมีค่า หรือ posts[0].moderation_status ไม่เท่ากับ “visible” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (posts[0].deleted_at || posts[0].moderation_status !== 'visible') throw error(409, 'Post is already hidden or deleted.');
        // เก็บ null ไว้ใน report
        let report = null;
        // ถ้า body.reportId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (body.reportId) {
            // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [reports]
            // CRUD: อ่านคอลัมน์ id, post_id, status จากตาราง post_reports; เงื่อนไข id = ?; ค่า body.reportId
            const [reports] = await c.execute('SELECT id, post_id, status FROM post_reports WHERE id = ? FOR UPDATE', [body.reportId]);
            // ถ้า reports[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (!reports[0]) throw error(404, 'Linked report not found.');
            // ถ้า String(reports[0].post_id) ไม่เท่ากับ String(postId) ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (String(reports[0].post_id) !== String(postId)) throw error(400, 'Report does not belong to this post.');
            // ถ้า reports[0].status ไม่เท่ากับ “pending” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
            if (reports[0].status !== 'pending') throw error(409, 'Linked report already reviewed.');
            // เก็บ ค่า reports[0] ไว้ใน report
            report = reports[0];
        }
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง posts; กำหนด moderation_status = 'hidden'; กรอง id = ?; ค่า postId
        await c.execute("UPDATE posts SET moderation_status = 'hidden' WHERE id = ?", [postId]);
        // เรียก audit() เพื่อบันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล ก่อนทำคำสั่งถัดไป
        await audit(c, actor.id, 'post.hide', 'post', postId, { adminNote: body.adminNote }, requestId);
        // ถ้า report เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
        if (report) {
            // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
            // CRUD: แก้ไขตาราง post_reports; กำหนด status = 'action_taken', reviewed_by = ?, reviewed_at =...; กรอง id = ?; ค่า String(actor.id), body.adminNote, body.reportId
            await c.execute("UPDATE post_reports SET status = 'action_taken', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), admin_note = ? WHERE id = ?", [String(actor.id), body.adminNote, body.reportId]);
            // เรียก audit() เพื่อบันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล ก่อนทำคำสั่งถัดไป
            await audit(c, actor.id, 'report.action_taken', 'report', body.reportId, { adminNote: body.adminNote }, requestId);
        }
        // ส่ง ออบเจ็กต์ที่รวม post, report กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { post: { id: String(postId), moderationStatus: 'hidden' }, report: report ? { id: String(report.id), status: 'action_taken' } : null };
    });
}
// คืนสถานะโพสต์ที่ถูกซ่อนหรือลบตามกติกาของส่วนนี้
async function restorePost(actorId, version, postId, note, requestId) {
  // ค่าที่รับมา: actorId / version / postId = รหัสโพสต์ / note / requestId

    // ส่ง เรียก withAdminTransaction() เพื่อทำรายการของแอดมินภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withAdminTransaction(actorId, version, async (c, actor) => {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, moderation_status, deleted_at จากตาราง posts; เงื่อนไข id = ?; ค่า postId
        const [rows] = await c.execute('SELECT id, moderation_status, deleted_at FROM posts WHERE id = ? FOR UPDATE', [postId]);
        // ถ้า rows[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!rows[0]) throw error(404, 'Post not found.');
        // ถ้า rows[0].deleted_at เป็นจริงหรือมีค่า หรือ rows[0].moderation_status ไม่เท่ากับ “hidden” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (rows[0].deleted_at || rows[0].moderation_status !== 'hidden') throw error(409, 'Only hidden, non-deleted posts can be restored.');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง posts; กำหนด moderation_status = 'visible'; กรอง id = ?; ค่า postId
        await c.execute("UPDATE posts SET moderation_status = 'visible' WHERE id = ?", [postId]);
        // เรียก audit() เพื่อบันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล ก่อนทำคำสั่งถัดไป
        await audit(c, actor.id, 'post.restore', 'post', postId, { adminNote: note }, requestId);
        // ส่ง ออบเจ็กต์ที่รวม id, moderationStatus กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: String(postId), moderationStatus: 'visible' };
    });
}
// บันทึกว่าดำเนินการกับรายงานแล้ว
async function actionTaken(actorId, version, reportId, note, requestId) {
  // ค่าที่รับมา: actorId / version / reportId / note / requestId

    // ส่ง เรียก withAdminTransaction() เพื่อทำรายการของแอดมินภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withAdminTransaction(actorId, version, async (c, actor) => {
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [peek]
        // CRUD: อ่านคอลัมน์ post_id จากตาราง post_reports; เงื่อนไข id = ?; ค่า reportId
        const [peek] = await c.execute('SELECT post_id FROM post_reports WHERE id = ?', [reportId]);
        // ถ้า peek[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!peek[0]) throw error(404, 'Report not found.');
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [posts]
        // CRUD: อ่านคอลัมน์ id, moderation_status จากตาราง posts; เงื่อนไข id = ?; ค่า String(peek[0].post_id)
        const [posts] = await c.execute('SELECT id, moderation_status FROM posts WHERE id = ? FOR UPDATE', [String(peek[0].post_id)]);
        // ถ้า posts[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!posts[0]) throw error(404, 'Post not found.');
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [reports]
        // CRUD: อ่านคอลัมน์ id, post_id, status จากตาราง post_reports; เงื่อนไข id = ?; ค่า reportId
        const [reports] = await c.execute('SELECT id, post_id, status FROM post_reports WHERE id = ? FOR UPDATE', [reportId]);
        // ถ้า reports[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!reports[0]) throw error(404, 'Report not found.');
        // ถ้า reports[0].status ไม่เท่ากับ “pending” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (reports[0].status !== 'pending') throw error(409, 'Report already reviewed.');
        // ถ้า posts[0].moderation_status ไม่เท่ากับ “hidden” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (posts[0].moderation_status !== 'hidden') throw error(409, 'Linked post is not hidden.');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง post_reports; กำหนด status = 'action_taken', reviewed_by = ?, reviewed_at =...; กรอง id = ?; ค่า String(actor.id), note, reportId
        await c.execute("UPDATE post_reports SET status = 'action_taken', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), admin_note = ? WHERE id = ?", [String(actor.id), note, reportId]);
        // เรียก audit() เพื่อบันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล ก่อนทำคำสั่งถัดไป
        await audit(c, actor.id, 'report.action_taken', 'report', reportId, { adminNote: note }, requestId);
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [updated]
        // CRUD: อ่านคอลัมน์ CAST(id AS CHAR) id, CAST(post_id AS CHAR) postId, stat... จากตาราง post_reports; เงื่อนไข id = ?; ค่า reportId
        const [updated] = await c.execute(`SELECT CAST(id AS CHAR) id, CAST(post_id AS CHAR) postId, status, CAST(reviewed_by AS CHAR) reviewedBy, DATE_FORMAT(reviewed_at, '%Y-%m-%dT%H:%i:%sZ') reviewedAt FROM post_reports WHERE id = ?`, [reportId]);
        // ส่ง ค่า updated[0] กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return updated[0];
    });
}
// เปิดหรือปิดสถานะใช้งานของผู้ใช้
async function setUserActive(actorId, version, userId, active, body, requestId) {
  // ค่าที่รับมา: actorId / version / userId = รหัสผู้ใช้ / active / body = ข้อมูลคำขอที่จะบันทึก / requestId

    // ส่ง เรียก withAdminTransaction() เพื่อทำรายการของแอดมินภายใน transaction เดียวกัน กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return withAdminTransaction(actorId, version, async (c, actor) => {
        // ถ้า String(actorId) เท่ากับ String(userId) ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (String(actorId) === String(userId)) throw error(403, 'Admins cannot change their own account status.');
        // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [rows]
        // CRUD: อ่านคอลัมน์ id, username, role, is_active จากตาราง users; เงื่อนไข id = ?; ค่า userId
        const [rows] = await c.execute('SELECT id, username, role, is_active FROM users WHERE id = ? FOR UPDATE', [userId]);
        // ถ้า rows[0] เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (!rows[0]) throw error(404, 'User not found.');
        // ถ้า rows[0].role ไม่เท่ากับ “user” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (rows[0].role !== 'user') throw error(403, 'Admin accounts are protected.');
        // ถ้า Number(rows[0].is_active) เท่ากับ Number(active) ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
        if (Number(rows[0].is_active) === Number(active)) throw error(409, active ? 'Account is already active.' : 'Account is already inactive.');
        // ส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล ก่อนทำคำสั่งถัดไป
        // CRUD: แก้ไขตาราง users; กำหนด is_active = ?, session_version = session_version + 1; กรอง id = ?; ค่า active ? 1 : 0, userId
        await c.execute('UPDATE users SET is_active = ?, session_version = session_version + 1 WHERE id = ?', [active ? 1 : 0, userId]);
        // เก็บ ค่าที่เลือกตามเงื่อนไข active เป็นจริงหรือมีค่า ไว้ใน action
        const action = active ? 'user.reactivate' : 'user.deactivate';
        // เรียก audit() เพื่อบันทึกเหตุการณ์ที่แอดมินทำกับข้อมูล ก่อนทำคำสั่งถัดไป
        await audit(c, actor.id, action, 'user', userId, { reasonCode: body.reasonCode, ...(body.adminNote ? { adminNote: body.adminNote } : {}) }, requestId);
        // ส่ง ออบเจ็กต์ที่รวม id, username, isActive กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return { id: String(userId), username: rows[0].username, isActive: Boolean(active) };
    });
}

// อ่านบันทึกการทำงานของแอดมินตามเงื่อนไข
async function listAudit({ actorUserId, action, targetType, result, startDate, endDate, limit, cursor, filters }) {
  // ค่าที่รับมา: แยกค่าจากออบเจ็กต์ actorUserId, action, targetType, result, startDate, endDate, limit, cursor, filters

    // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน where / เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน params
    const where = [], params = [];
    // ถ้า actorUserId เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (actorUserId) { where.push('l.actor_user_id = ?'); params.push(actorUserId); }
    // ถ้า action เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (action) { where.push('l.action = ?'); params.push(action); }
    // ถ้า targetType เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (targetType) { where.push('l.target_type = ?'); params.push(targetType); }
    // ถ้า result เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (result) { where.push('l.result = ?'); params.push(result); }
    // ถ้า startDate เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (startDate) { where.push('l.created_at >= ?'); params.push(startDate.replace('T', ' ').replace('Z', '').replace(/\.\d{3}$/, '')); }
    // ถ้า endDate เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (endDate) { where.push('l.created_at <= ?'); params.push(endDate.replace('T', ' ').replace('Z', '').replace(/\.\d{3}$/, '')); }
    // ถ้า cursor เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (cursor) { const dt = cursor.date.replace('T', ' ').replace('Z', ''); where.push('(l.created_at < ? OR (l.created_at = ? AND l.id < ?))'); params.push(dt, dt, cursor.id); }
    // เพิ่ม limit + 1 ต่อท้ายรายการ params
    params.push(limit + 1);
    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(l.id AS CHAR) id, CAST(l.actor_user_id AS CHAR) actorId, u.username actorUsername,
      l.action, l.target_type targetType, CAST(l.target_id AS CHAR) targetId, l.result,
      DATE_FORMAT(l.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt FROM admin_audit_logs l
      LEFT JOIN users u ON u.id = l.actor_user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY l.created_at DESC, l.id DESC LIMIT ?`, params);
    // ส่ง เรียก makePage() เพื่อจัดรายการและข้อมูลหน้าถัดไปในผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return makePage(rows.map(r => ({ id: r.id, actor: { id: r.actorId, username: r.actorUsername }, action: r.action, targetType: r.targetType, targetId: r.targetId, result: r.result, createdAt: r.createdAt })), limit, filters, 'logs');
}
// คัดข้อมูลประกอบที่อนุญาตให้เก็บในประวัติ
function safeMetadata(action, raw) {
  // ค่าที่รับมา: action / raw

    // เก็บค่าจาก raw ไว้ใน obj
    let obj = raw;
    // ถ้า typeof raw เท่ากับ “string” ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch { return {}; } }
    // ถ้า obj เป็นค่าว่างหรือ false หรือ typeof obj ไม่เท่ากับ “object” หรือ Array.isArray(obj) เป็นจริงหรือมีค่า ให้ส่ง {} กลับไปทันที
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
    // เก็บ ค่าที่เลือกตามเงื่อนไข action.startsWith('user.') เป็นจริงหรือมีค่า ไว้ใน allowed
    const allowed = action.startsWith('user.') ? ['reasonCode', 'adminNote'] : ['adminNote'];
    // เก็บ ออบเจ็กต์ที่รวม ไว้ใน result
    const result = {};
    // อ่าน allowed ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of allowed) if (typeof obj[key] === 'string') result[key] = obj[key].slice(0, 1000);
    // ส่งค่าใน result กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return result;
}
// อ่านบันทึกการทำงานตามรหัสเหตุการณ์
async function getAudit(auditId) {
  // ค่าที่รับมา: auditId

    // รอเรียก readRows() เพื่ออ่านแถวข้อมูลจากฐานข้อมูล แล้วเก็บผลไว้ใน rows
    const rows = await readRows(`SELECT CAST(l.id AS CHAR) id, CAST(l.actor_user_id AS CHAR) actorId, u.username actorUsername,
      l.action, l.target_type targetType, CAST(l.target_id AS CHAR) targetId, l.result, l.metadata, l.request_id requestId,
      DATE_FORMAT(l.created_at, '%Y-%m-%dT%H:%i:%sZ') createdAt FROM admin_audit_logs l
      LEFT JOIN users u ON u.id = l.actor_user_id WHERE l.id = ? LIMIT 1`, [auditId]);
    // เก็บ ค่า rows[0] ไว้ใน r
    const r = rows[0];
    // ถ้า r เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!r) throw error(404, 'Audit log not found.');
    // ส่ง ออบเจ็กต์ที่รวม id, actor, action, targetType, targetId, result และข้อมูลอื่นในวงเล็บปีกกา กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return { id: r.id, actor: { id: r.actorId, username: r.actorUsername }, action: r.action, targetType: r.targetType, targetId: r.targetId, result: r.result, metadata: safeMetadata(r.action, r.metadata), requestId: r.requestId, createdAt: r.createdAt };
}

module.exports = { dashboard, listReports, getReport, getPost, listUsers, getUser, dismissReport, hidePost, restorePost, actionTaken, setUserActive, listAudit, getAudit };
