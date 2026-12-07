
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

async function register(req, res) {
    const validation = validateRegister(req.body);

    if (!validation.ok) {
        const field = validation.message.startsWith('ชื่อผู้ใช้') ? 'username'
            : validation.message.startsWith('รูปแบบอีเมล') ? 'email' : null;
        return res.status(400).json({
            success: false,
            message: validation.message,
            ...(field ? { error: { field } } : {})
        });
    }

    try {
        const user = await registerUser(validation.data);

        await new Promise((resolve, reject) => {
            req.session.regenerate(error => error ? reject(error) : resolve());
        });
        require('../config/session-lifetime').startLifetime(req.session, false);
        req.session.userId = user.id;
        req.session.sessionVersion = user.sessionVersion;
        await new Promise((resolve, reject) => {
            req.session.save(error => error ? reject(error) : resolve());
        });

        return res.status(201).json({
            success: true,
            message: 'สมัครสมาชิกสำเร็จ',
            data: { user: { id: user.id, username: user.username, email: user.email, role: user.role } }
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            let fields = [];
            try {
                const [existing] = await pool.execute(
                    'SELECT username, email FROM users WHERE username = ? OR email = ? LIMIT 2',
                    [validation.data.username, validation.data.email]
                );
                if (existing.some(row => row.username === validation.data.username)) fields.push('username');
                if (existing.some(row => row.email === validation.data.email)) fields.push('email');
            } catch (lookupError) {
                console.error('Registration duplicate lookup failed:', lookupError.code || lookupError.message);
            }
            return res.status(409).json({
                success: false,
                message: fields.length === 2 ? 'ชื่อผู้ใช้และอีเมลนี้มีการใช้งานแล้ว'
                    : fields[0] === 'email' ? 'อีเมลนี้มีการใช้งานแล้ว'
                        : fields[0] === 'username' ? 'ชื่อผู้ใช้นี้มีการใช้งานแล้ว'
                            : 'ชื่อผู้ใช้หรืออีเมลนี้มีการใช้งานแล้ว',
                ...(fields.length ? { error: { fields } } : {})
            });
        }

        console.error('Register failed:', error.code || error.message);

        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่'
        });
    }
}

async function login(req, res) {
    const { identifier, password, rememberMe = false } = req.body || {};
    if (typeof rememberMe !== 'boolean' || Object.keys(req.body || {}).some(key => !['identifier', 'password', 'rememberMe'].includes(key))) {
        return res.status(400).json({ success: false, error: { code: 'INVALID_LOGIN_OPTIONS' }, message: 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง' });
    }

    if (
        typeof identifier !== 'string' ||
        !identifier.trim() ||
        identifier.length > 254 ||
        typeof password !== 'string' ||
        !password
    ) {
        return res.status(400).json({
            success: false,
            message: 'กรุณากรอก Username/Email และ Password'
        });
    }

    try {
        const user = await loginUser(
            identifier.trim(),
            password
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Username/Email หรือ Password ไม่ถูกต้อง'
            });
        }

        // เปลี่ยน Session ID หลัง Login สำเร็จ
        await new Promise((resolve, reject) => {
            req.session.regenerate(error => {
                if (error) reject(error);
                else resolve();
            });
        });

        require('../config/session-lifetime').startLifetime(req.session, rememberMe);
        req.session.userId = user.id;
        req.session.sessionVersion = user.sessionVersion;

        await new Promise((resolve, reject) => {
            req.session.save(error => {
                if (error) reject(error);
                else resolve();
            });
        });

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
        console.error('Login failed:', error.code || error.message);

        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่'
        });
    }
}

function sendAccountMutationError(res, error, fallbackMessage) {
    if (error.status && error.code) {
        return res.status(error.status).json({
            success: false,
            message: error.message,
            error: { code: error.code }
        });
    }
    console.error('Account security mutation failed:', error.code || 'INTERNAL_ERROR');
    return res.status(500).json({ success: false, message: fallbackMessage });
}

async function changeUsername(req, res) {
    const validation = validateUsernameChange(req.body);
    if (!validation.ok) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const user = await changeUsernameService(
            req.authUser.id,
            req.session.sessionVersion,
            validation.data.currentPassword,
            validation.data.newUsername
        );
        return res.status(200).json({
            success: true,
            message: 'เปลี่ยน Username สำเร็จ',
            data: { user }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Username นี้ถูกใช้งานแล้ว',
                error: { code: 'USERNAME_ALREADY_EXISTS' }
            });
        }
        return sendAccountMutationError(res, error, 'ไม่สามารถเปลี่ยน Username ได้ กรุณาลองใหม่');
    }
}

async function changePasswordController(req, res) {
    const validation = validatePasswordChange(req.body);
    if (!validation.ok) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    try {
        await changePasswordService(
            req.authUser.id,
            req.session.sessionVersion,
            validation.data.currentPassword,
            validation.data.newPassword
        );
        return req.session.destroy(error => {
            clearSessionCookie(res);
            if (error) {
                // session_version was committed with the password and still
                // invalidates this session if the store deletion fails.
                console.error('Password changed; session store cleanup failed:', error.code || 'SESSION_STORE_ERROR');
            }
            return res.status(200).json({
                success: true,
                message: 'เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบใหม่'
            });
        });
    } catch (error) {
        return sendAccountMutationError(res, error, 'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่');
    }
}

function me(req, res) {
    return res.status(200).json({
        success: true,
        data: {
            user: req.authUser
        }
    });
}

function logout(req, res, next) {
    if (!req.session) {
        clearSessionCookie(res);
        return res.status(200).json({
            success: true,
            message: 'ออกจากระบบสำเร็จ'
        });
    }

    req.session.destroy(error => {
        if (error) return next(error);

        clearSessionCookie(res);

        return res.status(200).json({
            success: true,
            message: 'ออกจากระบบสำเร็จ'
        });
    });
}

async function forgotPassword(req, res) {
    const email = req.body?.email;

    if (
        typeof email !== 'string' ||
        email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
        return res.status(400).json({
            success: false,
            message: 'รูปแบบ Email ไม่ถูกต้อง'
        });
    }

    try {
        await requestPasswordReset(
            email.trim().toLowerCase()
        );

        return res.status(200).json({
            success: true,
            message: 'หากอีเมลนี้มีบัญชีอยู่ ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้'
        });
    } catch (error) {
        console.error('Forgot password failed:', error.code || error.message);

        return res.status(500).json({
            success: false,
            message: 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่'
        });
    }
}

async function resetPasswordController(req, res) {
    const {
        token,
        newPassword,
        confirmPassword
    } = req.body || {};

    if (
        typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(token) ||
        typeof newPassword !== 'string' ||
        newPassword.length < 8 ||
        Buffer.byteLength(newPassword, 'utf8') > 72 ||
        newPassword !== confirmPassword
    ) {
        return res.status(400).json({
            success: false,
            message: 'Token หรือข้อมูลรหัสผ่านไม่ถูกต้อง'
        });
    }

    try {
        const success = await resetPassword(
            token,
            newPassword
        );

        if (!success) {
            return res.status(400).json({
                success: false,
                message: 'Token ไม่ถูกต้อง ถูกใช้แล้ว หรือหมดอายุ'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบใหม่'
        });
    } catch (error) {
        console.error('Reset password failed:', error.code || error.message);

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
