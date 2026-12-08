// ตรวจอายุ session และกำหนดวันหมดอายุ
'use strict';
const DAY = 24 * 60 * 60 * 1000;
// กำหนดอายุเริ่มต้นให้ session
function startLifetime(session, rememberMe) {
  // ค่าที่รับมา: session / rememberMe

    // เก็บค่าจาก rememberMe ไว้ใน session.rememberMe
    session.rememberMe = rememberMe;
    // เก็บ Math.floor(Date.now() / 1000) * 1000 + (rememberMe ? 30 : 1) * DAY ไว้ใน session.expiresAt
    session.expiresAt = Math.floor(Date.now() / 1000) * 1000 + (rememberMe ? 30 : 1) * DAY;
    // เรียก fixCookie() เพื่อปรับค่าคุกกี้ให้ตรงกับอายุ session ที่ใช้
    fixCookie(session);
}
// ปรับค่าคุกกี้ให้ตรงกับอายุ session ที่ใช้
function fixCookie(session) {
  // ค่าที่รับมา: session

    // ถ้า session?.expiresAt เป็นค่าว่างหรือ false ให้จบฟังก์ชันตรงนี้
    if (!session?.expiresAt) return;
    // เก็บ ค่าที่เลือกตามเงื่อนไข session.rememberMe เป็นจริงหรือมีค่า ไว้ใน session.cookie.expires
    session.cookie.expires = session.rememberMe ? new Date(session.expiresAt) : null;
    // express-session touches cookies just before sending headers.
    // เรียก Object.defineProperty() โดยส่ง session, “touch”, { configurable: true, value() { return this; } }
    Object.defineProperty(session, 'touch', { configurable: true, value() { return this; } });
}
// เพิ่มการตรวจวันหมดอายุสูงสุดของ session
function withAbsoluteExpiry(Store) {
  // ค่าที่รับมา: Store

    // ส่ง class extends Store { set(id, session, callback) { if (!session.expiresAt) return super.set(id, กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return class extends Store {
        set(id, session, callback) {
            // ถ้า session.expiresAt เป็นค่าว่างหรือ false ให้ส่ง super.set(id, session, callback) กลับไปทันที
            if (!session.expiresAt) return super.set(id, session, callback);
            // mysql-store uses cookie.expires to compute its indexed expiry.
            // ส่ง เรียก super.set() โดยส่ง id, { ...session, cookie: { ...session.cookie.data, expires: new Date(session.expiresAt) } }, callback กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return super.set(id, { ...session, cookie: { ...session.cookie.data, expires: new Date(session.expiresAt) } }, callback);
        }
        get(id, callback) {
            // ถ้า typeof callback ไม่เท่ากับ “function” ให้ทำคำสั่งในเงื่อนไขนี้
            if (typeof callback !== 'function') {
                // ส่ง เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
                return new Promise((resolve, reject) => this.get(id, (error, saved) => error ? reject(error) : resolve(saved)));
            }
            // ส่ง เรียก super.get() โดยส่ง id, (err, saved) => { if (err) return callback(err); if (saved?.expiresAt && saved.expiresAt <= Dat กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return super.get(id, (err, saved) => {
                // ถ้า err เป็นจริงหรือมีค่า ให้ส่ง callback(err) กลับไปทันที
                if (err) return callback(err);
                // ถ้า saved?.expiresAt เป็นจริงหรือมีค่า และ saved.expiresAt ไม่เกิน Date.now() ให้ส่ง callback(null, null) กลับไปทันที
                if (saved?.expiresAt && saved.expiresAt <= Date.now()) return callback(null, null);
                // ถ้า saved?.expiresAt เป็นจริงหรือมีค่า และ saved.rememberMe เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
                if (saved?.expiresAt && !saved.rememberMe) saved.cookie.expires = null;
                // เรียก callback() โดยส่ง err, saved
                callback(err, saved);
            });
        }
    };
}
module.exports = { DAY, startLifetime, fixCookie, withAbsoluteExpiry };
