
'use strict';

function validateRegister(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { ok: false, message: 'ข้อมูลสมัครสมาชิกไม่ถูกต้อง' };
    }

    const {
        firstName,
        lastName,
        nickname,
        username,
        email,
        password,
        confirmPassword,
        acceptTerms
    } = body;

    const validString = value => typeof value === 'string';

    if (![firstName, lastName, username, email, password, confirmPassword]
        .every(validString)) {
        return { ok: false, message: 'กรุณากรอกข้อมูลให้ครบทุกช่อง' };
    }

    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const cleanNickname = nickname === undefined ? cleanFirstName : typeof nickname === 'string' ? nickname.trim() : '';
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
        !cleanFirstName ||
        !cleanLastName ||
        cleanFirstName.length > 100 ||
        cleanLastName.length > 100 || !cleanNickname || cleanNickname.length > 100
    ) {
        return { ok: false, message: 'ชื่อหรือนามสกุลไม่ถูกต้อง' };
    }

    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
        return {
            ok: false,
            message: 'ชื่อผู้ใช้ต้องมี 3–30 ตัว และใช้ภาษาอังกฤษ ตัวเลข หรือ _'
        };
    }

    if (
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
        return { ok: false, message: 'รูปแบบอีเมลไม่ถูกต้อง' };
    }

    if (
        password.length < 8 ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        return {
            ok: false,
            message: 'Password ต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 72 ไบต์'
        };
    }

    if (password !== confirmPassword) {
        return { ok: false, message: 'ยืนยันรหัสผ่านไม่ตรงกัน' };
    }

    if (acceptTerms !== true) {
        return { ok: false, message: 'กรุณายอมรับข้อกำหนดการใช้งาน' };
    }

    return {
        ok: true,
        data: {
            firstName: cleanFirstName,
            lastName: cleanLastName,
            nickname: cleanNickname,
            username: cleanUsername,
            email: cleanEmail,
            password
        }
    };
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;

function isPlainBody(body) {
    return Boolean(body && typeof body === 'object' && !Array.isArray(body));
}

function validateUsernameChange(body) {
    if (!isPlainBody(body)) {
        return { ok: false, status: 400, message: 'ข้อมูลคำขอไม่ถูกต้อง' };
    }
    const allowed = new Set(['currentPassword', 'newUsername']);
    if (Object.keys(body).some(key => !allowed.has(key))) {
        return { ok: false, status: 400, message: 'มีฟิลด์ที่ไม่อนุญาตในคำขอ' };
    }
    if (typeof body.currentPassword !== 'string' || !body.currentPassword ||
        Buffer.byteLength(body.currentPassword, 'utf8') > 72) {
        return { ok: false, status: 422, message: 'กรุณากรอกรหัสผ่านปัจจุบันให้ถูกต้อง' };
    }
    if (typeof body.newUsername !== 'string') {
        return { ok: false, status: 422, message: 'Username ไม่ถูกต้อง' };
    }
    const newUsername = body.newUsername.trim();
    if (!USERNAME_PATTERN.test(newUsername)) {
        return {
            ok: false,
            status: 422,
            message: 'Username ต้องมี 3–30 ตัว และใช้ภาษาอังกฤษ ตัวเลข หรือ _'
        };
    }
    return { ok: true, data: { currentPassword: body.currentPassword, newUsername } };
}

function validatePasswordChange(body) {
    if (!isPlainBody(body)) {
        return { ok: false, status: 400, message: 'ข้อมูลคำขอไม่ถูกต้อง' };
    }
    const allowed = new Set(['currentPassword', 'newPassword', 'confirmPassword']);
    if (Object.keys(body).some(key => !allowed.has(key))) {
        return { ok: false, status: 400, message: 'มีฟิลด์ที่ไม่อนุญาตในคำขอ' };
    }
    const { currentPassword, newPassword, confirmPassword } = body;
    if (typeof currentPassword !== 'string' || !currentPassword ||
        Buffer.byteLength(currentPassword, 'utf8') > 72) {
        return { ok: false, status: 422, message: 'กรุณากรอกรหัสผ่านปัจจุบันให้ถูกต้อง' };
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 ||
        Buffer.byteLength(newPassword, 'utf8') > 72) {
        return {
            ok: false,
            status: 422,
            message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 72 ไบต์'
        };
    }
    if (typeof confirmPassword !== 'string' || newPassword !== confirmPassword) {
        return { ok: false, status: 422, message: 'ยืนยันรหัสผ่านใหม่ไม่ตรงกัน' };
    }
    return { ok: true, data: { currentPassword, newPassword } };
}

function validateSecurityAction(action, body) {
    const fields = { requestEmail: ['currentPassword', 'newEmail'], confirmEmail: ['token'], deactivate: ['currentPassword', 'confirm'] }[action];
    const invalid = (code, status = 422) => ({ ok: false, code, status });
    if (!fields || !isPlainBody(body) || Object.keys(body).some(key => !fields.includes(key))) return invalid('INVALID_FIELDS', 400);
    if (action === 'confirmEmail') return typeof body.token === 'string' && /^[a-f0-9]{64}$/.test(body.token)
        ? { ok: true, token: body.token } : invalid('INVALID_VERIFICATION', 400);
    const password = body.currentPassword;
    if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) return invalid('PASSWORD_REQUIRED');
    if (action === 'deactivate') return body.confirm === true ? { ok: true, password } : invalid('CONFIRM_REQUIRED');
    const email = typeof body.newEmail === 'string' && body.newEmail.trim().toLowerCase();
    // A single mailbox, never an SMTP recipient list or formatted address.
    if (!email || email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) return invalid('INVALID_EMAIL');
    return { ok: true, password, email };
}

module.exports = { validateSecurityAction, validateRegister, validateUsernameChange, validatePasswordChange };
