'use strict';
const service = require('../services/account-security.service');
const { validateSecurityAction } = require('../validators/auth.validator');
const { clearSessionCookie } = require('../middleware/require-auth');
const { pool } = require('../config/database');

async function pending(req, res) {
    const [[row]] = await pool.execute(
        'SELECT new_email AS email FROM email_change_tokens WHERE user_id = ? AND session_version = ? AND expires_at > UTC_TIMESTAMP()',
        [req.authUser.id, req.session.sessionVersion]);
    res.set('Cache-Control', 'no-store').json({ success: true, data: { pendingEmail: row?.email || null } });
}

function mutate(action) {
    return async (req, res) => {
        const input = validateSecurityAction(action, req.body);
        if (!input.ok) return res.status(input.status).json({ success: false, error: { code: input.code }, message: 'ข้อมูลคำขอไม่ถูกต้อง' });
        const { id } = req.authUser;
        const version = req.session.sessionVersion;
        try {
            if (action === 'requestEmail') {
                await service.requestEmail(id, version, input.password, input.email);
                return res.json({ success: true, data: { pendingEmail: input.email } });
            }
            const data = {};
            if (action === 'confirmEmail') data.notificationAccepted = await service.confirmEmail(id, version, input.token);
            else await service.deactivate(id, version, input.password);
            // The committed version change also rejects any session surviving a store failure.
            await new Promise(resolve => req.session.destroy(resolve));
            clearSessionCookie(res);
            return res.json({ success: true, data });
        } catch (error) {
            if (error.status) return res.status(error.status).json({ success: false, error: { code: error.code }, message: error.message });
            return res.status(500).json({ success: false, error: { code: 'ACCOUNT_UPDATE_FAILED' }, message: 'ไม่สามารถแก้ไขบัญชีได้' });
        }
    };
}

module.exports = { pending, mutate };
