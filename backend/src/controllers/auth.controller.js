// สารบัญฟังก์ชันในไฟล์นี้
// บันทึกและเปลี่ยนข้อมูล
//   register, login, sendAccountMutationError, changeUsername
//   changePasswordController, logout, resetPasswordController
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   me, forgotPassword

// รับคำขอและส่งผลตอบกลับของบัญชีและการเข้าสู่ระบบ

'use strict';

const {
    validateRegister,
    validateUsernameChange,
    validatePasswordChange
} = require('../validators/auth.validator');
const {
    registerUser,
    loginUser,
    changeUsername: changeUsernameService,
    changePassword: changePasswordService
} = require('../services/auth.service');
const { clearSessionCookie } =
    require('../middleware/require-auth');
const { pool } = require('../config/database');
const {
    requestPasswordReset,
    resetPassword
} = require('../services/password-reset.service');

// ส่งข้อมูลเพื่อสมัครบัญชีใหม่
async function register(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateRegister() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateRegister(req.body);

    // ถ้า validation.ok เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.ok) {
        // เก็บ ค่าที่เลือกตามเงื่อนไข validation.message.startsWith('ชื่อผู้ใช้') เป็นจริงหรือมีค่า ไว้ใน field
        const field = validation.message.startsWith('ชื่อผู้ใช้') ? 'username'
            : validation.message.startsWith('รูปแบบอีเมล') ? 'email' : null;
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: validation.message,
            ...(field ? { error: { field } } : {})
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก registerUser() โดยส่ง validation.data และรอให้เสร็จ แล้วเก็บผลไว้ใน user
        const user = await registerUser(validation.data);

        // เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject ก่อนทำคำสั่งถัดไป
        await new Promise((resolve, reject) => {
            // เรียก req.session.regenerate() โดยส่ง error => error ? reject(error) : resolve()
            req.session.regenerate(error => error ? reject(error) : resolve());
        });
        // เรียก require('../config/session-lifetime').startLifetime() โดยส่ง req.session, false
        require('../config/session-lifetime').startLifetime(req.session, false);
        // เก็บ ค่า user.id ไว้ใน req.session.userId
        req.session.userId = user.id;
        // เก็บ ค่า user.sessionVersion ไว้ใน req.session.sessionVersion
        req.session.sessionVersion = user.sessionVersion;
        // เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject ก่อนทำคำสั่งถัดไป
        await new Promise((resolve, reject) => {
            // เรียก req.session.save() โดยส่ง error => error ? reject(error) : resolve()
            req.session.save(error => error ? reject(error) : resolve());
        });

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(201).json({
            success: true,
            message: 'สมัครสมาชิกสำเร็จ',
            data: { user: { id: user.id, username: user.username, email: user.email, role: user.role } }
        });

    } catch (error) {
        // ถ้า error.code เท่ากับ “ER_DUP_ENTRY” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.code === 'ER_DUP_ENTRY') {
            // เก็บ รายการว่างสำหรับเก็บข้อมูล ไว้ใน fields
            let fields = [];
            // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
            try {
                // รอส่งคำสั่ง SQL พร้อมค่าที่แทนเครื่องหมาย ? ไปยังฐานข้อมูล แล้วรอข้อมูล แล้วเก็บผลไว้ใน [existing]
                // CRUD: อ่านคอลัมน์ username, email จากตาราง users; เงื่อนไข username = ? OR email = ?; ค่า validation.data.username, validation.data.email
                const [existing] = await pool.execute(
                    'SELECT username, email FROM users WHERE username = ? OR email = ? LIMIT 2',
                    [validation.data.username, validation.data.email]
                );
                // ถ้า existing.some(row => row.username === validation.data.username) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (existing.some(row => row.username === validation.data.username)) fields.push('username');
                // ถ้า existing.some(row => row.email === validation.data.email) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (existing.some(row => row.email === validation.data.email)) fields.push('email');
            } catch (lookupError) {
                // เรียก console.error() โดยส่ง “Registration duplicate lookup failed:”, lookupError.code || lookupError.message
                console.error('Registration duplicate lookup failed:', lookupError.code || lookupError.message);
            }
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(409).json({
                success: false,
                message: fields.length === 2 ? 'ชื่อผู้ใช้และอีเมลนี้มีการใช้งานแล้ว'
                    : fields[0] === 'email' ? 'อีเมลนี้มีการใช้งานแล้ว'
                        : fields[0] === 'username' ? 'ชื่อผู้ใช้นี้มีการใช้งานแล้ว'
                            : 'ชื่อผู้ใช้หรืออีเมลนี้มีการใช้งานแล้ว',
                ...(fields.length ? { error: { fields } } : {})
            });
        }

        // เรียก console.error() โดยส่ง “Register failed:”, error.code || error.message
        console.error('Register failed:', error.code || error.message);

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่'
        });
    }
}

// ตรวจข้อมูลเข้าสู่ระบบและเปิด session ของบัญชี
async function login(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.body ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน { identifier, password, rememberMe = false }
    const { identifier, password, rememberMe = false } = req.body || {};
    // ถ้า typeof rememberMe ไม่เท่ากับ “boolean” หรือ Object.keys(req.body || {}).some(key => !['identifier', 'password', 'rememberMe'].includes(key) เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (typeof rememberMe !== 'boolean' || Object.keys(req.body || {}).some(key => !['identifier', 'password', 'rememberMe'].includes(key))) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({ success: false, error: { code: 'INVALID_LOGIN_OPTIONS' }, message: 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง' });
    }

    // ถ้า typeof identifier !== 'string' || !identifier.trim() หรือ identifier.length > 254 หรือ typeof password ไม่เท่ากับ “string” หรือ password เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof identifier !== 'string' ||
        !identifier.trim() ||
        identifier.length > 254 ||
        typeof password !== 'string' ||
        !password
    ) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'กรุณากรอก Username/Email และ Password'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก loginUser() โดยส่ง identifier.trim(), password และรอให้เสร็จ แล้วเก็บผลไว้ใน user
        const user = await loginUser(
            identifier.trim(),
            password
        );

        // ถ้า user เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!user) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(401).json({
                success: false,
                message: 'Username/Email หรือ Password ไม่ถูกต้อง'
            });
        }

        // เปลี่ยน Session ID หลัง Login สำเร็จ
        await new Promise((resolve, reject) => {
            // เรียก req.session.regenerate() โดยส่ง error => { if (error) reject(error); else resolve(); }
            req.session.regenerate(error => {
                // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (error) reject(error);
                else resolve();
            });
        });

        // เรียก require('../config/session-lifetime').startLifetime() โดยส่ง req.session, rememberMe
        require('../config/session-lifetime').startLifetime(req.session, rememberMe);
        // เก็บ ค่า user.id ไว้ใน req.session.userId
        req.session.userId = user.id;
        // เก็บ ค่า user.sessionVersion ไว้ใน req.session.sessionVersion
        req.session.sessionVersion = user.sessionVersion;

        // เริ่มงานที่ต้องรอผล แล้วแจ้งสำเร็จด้วย resolve หรือผิดพลาดด้วย reject ก่อนทำคำสั่งถัดไป
        await new Promise((resolve, reject) => {
            // เรียก req.session.save() โดยส่ง error => { if (error) reject(error); else resolve(); }
            req.session.save(error => {
                // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
                if (error) reject(error);
                else resolve();
            });
        });

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'เข้าสู่ระบบสำเร็จ',
            data: {
                user: {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    role: user.role
                }
            }
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Login failed:”, error.code || error.message
        console.error('Login failed:', error.code || error.message);

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่'
        });
    }
}

// แปลงข้อผิดพลาดของการเปลี่ยนข้อมูลบัญชีเป็นผลตอบกลับ
function sendAccountMutationError(res, error, fallbackMessage) {
  // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ / error = ข้อผิดพลาดที่เกิดขึ้น / fallbackMessage

    // ถ้า error.status เป็นจริงหรือมีค่า และ error.code เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
    if (error.status && error.code) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(error.status).json({
            success: false,
            message: error.message,
            error: { code: error.code }
        });
    }
    // เรียก console.error() โดยส่ง “Account security mutation failed:”, error.code || 'INTERNAL_ERROR'
    console.error('Account security mutation failed:', error.code || 'INTERNAL_ERROR');
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(500).json({ success: false, message: fallbackMessage });
}

// ขอเปลี่ยนชื่อผู้ใช้หลังยืนยันรหัสผ่านปัจจุบัน
async function changeUsername(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validateUsernameChange() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validateUsernameChange(req.body);
    // ถ้า validation.ok เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.ok) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก changeUsernameService() โดยส่ง req.authUser.id, req.session.sessionVersion, validation.data.currentPassword และรอให้เสร็จ แล้วเก็บผลไว้ใน user
        const user = await changeUsernameService(
            req.authUser.id,
            req.session.sessionVersion,
            validation.data.currentPassword,
            validation.data.newUsername
        );
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'เปลี่ยน Username สำเร็จ',
            data: { user }
        });
    } catch (error) {
        // ถ้า error.code เท่ากับ “ER_DUP_ENTRY” ให้ทำคำสั่งในเงื่อนไขนี้
        if (error.code === 'ER_DUP_ENTRY') {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(409).json({
                success: false,
                message: 'Username นี้ถูกใช้งานแล้ว',
                error: { code: 'USERNAME_ALREADY_EXISTS' }
            });
        }
        // ส่ง เรียก sendAccountMutationError() เพื่อแปลงข้อผิดพลาดของการเปลี่ยนข้อมูลบัญชีเป็นผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendAccountMutationError(res, error, 'ไม่สามารถเปลี่ยน Username ได้ กรุณาลองใหม่');
    }
}

// รับคำขอเปลี่ยนรหัสผ่านแล้วส่งต่อให้บริการบัญชี
async function changePasswordController(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เรียก validatePasswordChange() โดยส่ง req.body แล้วเก็บผลไว้ใน validation
    const validation = validatePasswordChange(req.body);
    // ถ้า validation.ok เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!validation.ok) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก changePasswordService() โดยส่ง req.authUser.id, req.session.sessionVersion, validation.data.currentPassword และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await changePasswordService(
            req.authUser.id,
            req.session.sessionVersion,
            validation.data.currentPassword,
            validation.data.newPassword
        );
        // ส่ง เรียก req.session.destroy() โดยส่ง error => { clearSessionCookie(res); if (error) { // session_version was committed with the pass กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return req.session.destroy(error => {
            // เรียก clearSessionCookie() โดยส่ง res
            clearSessionCookie(res);
            // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (error) {
                // session_version was committed with the password and still
                // invalidates this session if the store deletion fails.
                // เรียก console.error() โดยส่ง “Password changed; session store cleanup failed:”, error.code || 'SESSION_STORE_ERROR'
                console.error('Password changed; session store cleanup failed:', error.code || 'SESSION_STORE_ERROR');
            }
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(200).json({
                success: true,
                message: 'เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบใหม่'
            });
        });
    } catch (error) {
        // ส่ง เรียก sendAccountMutationError() เพื่อแปลงข้อผิดพลาดของการเปลี่ยนข้อมูลบัญชีเป็นผลตอบกลับ กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return sendAccountMutationError(res, error, 'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่');
    }
}

// อ่านข้อมูลบัญชีที่ผูกกับ session ปัจจุบัน
function me(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(200).json({
        success: true,
        data: {
            user: req.authUser
        }
    });
}

// ออกจากระบบและล้างข้อมูลบัญชีที่หน้าเว็บจำไว้
function logout(req, res, next) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ / next = คำสั่งไป middleware ถัดไป

    // ถ้า req.session เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (!req.session) {
        // เรียก clearSessionCookie() โดยส่ง res
        clearSessionCookie(res);
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'ออกจากระบบสำเร็จ'
        });
    }

    // เรียก req.session.destroy() โดยส่ง error => { if (error) return next(error); clearSessionCookie(res); return res.status(200).json(
    req.session.destroy(error => {
        // ถ้า error เป็นจริงหรือมีค่า ให้ส่ง next(error) กลับไปทันที
        if (error) return next(error);

        // เรียก clearSessionCookie() โดยส่ง res
        clearSessionCookie(res);

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'ออกจากระบบสำเร็จ'
        });
    });
}

// รับอีเมลเพื่อขอส่งลิงก์ตั้งรหัสผ่านใหม่
async function forgotPassword(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ req.body?.email ไว้ใน email
    const email = req.body?.email;

    // ถ้า typeof email ไม่เท่ากับ “string” หรือ email.trim().length มากกว่า 254 หรือ /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof email !== 'string' ||
        email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'รูปแบบ Email ไม่ถูกต้อง'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก requestPasswordReset() โดยส่ง email.trim().toLowerCase() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await requestPasswordReset(
            email.trim().toLowerCase()
        );

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'หากอีเมลนี้มีบัญชีอยู่ ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้'
        });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Forgot password failed:”, error.code || error.message
        console.error('Forgot password failed:', error.code || error.message);

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่'
        });
    }
}

// ตรวจคำขอตั้งรหัสผ่านใหม่แล้วส่งต่อให้บริการบัญชี
async function resetPasswordController(req, res) {
  // ค่าที่รับมา: req = คำขอที่ส่งมาจากหน้าเว็บ / res = ตัวส่งผลตอบกลับไปหน้าเว็บ

    // เก็บ ค่า req.body ถ้าเป็นค่าว่างหรือ false จึงใช้ ออบเจ็กต์ที่รวม ไว้ใน { token, newPassword, confirmPassword }
    const {
        token,
        newPassword,
        confirmPassword
    } = req.body || {};

    // ถ้า typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token) || typeof newPassword !== 'string' หรือ newPassword.length < 8 หรือ Buffer.byteLength(newPassword, 'utf8') มากกว่า 72 หรือ newPassword ไม่เท่ากับ confirmPassword ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(token) ||
        typeof newPassword !== 'string' ||
        newPassword.length < 8 ||
        Buffer.byteLength(newPassword, 'utf8') > 72 ||
        newPassword !== confirmPassword
    ) {
        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(400).json({
            success: false,
            message: 'Token หรือข้อมูลรหัสผ่านไม่ถูกต้อง'
        });
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // รอเรียก resetPassword() โดยส่ง token, newPassword และรอให้เสร็จ แล้วเก็บผลไว้ใน success
        const success = await resetPassword(
            token,
            newPassword
        );

        // ถ้า success เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!success) {
            // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
            return res.status(400).json({
                success: false,
                message: 'Token ไม่ถูกต้อง ถูกใช้แล้ว หรือหมดอายุ'
            });
        }

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(200).json({
            success: true,
            message: 'เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบใหม่'
        });
    } catch (error) {
        // เรียก console.error() โดยส่ง “Reset password failed:”, error.code || error.message
        console.error('Reset password failed:', error.code || error.message);

        // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่'
        });
    }
}

module.exports = {
    register,
    login,
    changeUsername,
    changePasswordController,
    me,
    logout,
    forgotPassword,
    resetPasswordController
};
