
'use strict';

const { validateRegister } = require('../validators/auth.validator');
const { registerUser, loginUser } = require('../services/auth.service');
const { clearSessionCookie } =
    require('../middleware/require-auth');
const {
    requestPasswordReset,
    resetPassword
} = require('../services/password-reset.service');

async function register(req, res) {
    const validation = validateRegister(req.body);

    if (!validation.ok) {
        return res.status(400).json({
            success: false,
            message: validation.message
        });
    }

    try {
        const user = await registerUser(validation.data);

        return res.status(201).json({
            success: true,
            message: 'สมัครสมาชิกสำเร็จ',
            data: { user }
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Username หรือ Email นี้ถูกใช้งานแล้ว'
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
    const { identifier, password } = req.body || {};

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
    me,
    logout,
    forgotPassword,
    resetPasswordController
};