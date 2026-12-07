
'use strict';

require('../config/database');

const nodemailer = require('nodemailer');

function smtpTransport() {
    const required = [
        'SMTP_HOST',
        'SMTP_PORT',
        'SMTP_USER',
        'SMTP_PASS',
        'SMTP_FROM',
        'FRONTEND_RESET_URL'
    ];

    for (const key of required) {
        if (!process.env[key]) {
            throw new Error(`Missing mail configuration: ${key}`);
        }
    }

    const port = Number(process.env.SMTP_PORT);
    const secure = port === 465;

    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure,
        requireTLS: !secure,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });

    return transporter;
}

async function deliver(email, subject, text) {
    const result = await smtpTransport().sendMail({ from: process.env.SMTP_FROM, to: { address: email, name: '' }, subject, text });
    if (result.rejected?.length || !result.accepted?.length) throw new Error('Mail was not accepted');
}

async function sendVerification(email, token) {
    const link = new URL('/frontend/verify-email.html', process.env.FRONTEND_RESET_URL);
    if (!['http:', 'https:'].includes(link.protocol) ||
        (process.env.NODE_ENV === 'production' && link.protocol !== 'https:')) throw new Error('Invalid verification origin');
    link.hash = token;
    await deliver(email, 'UniGO! — Verify email / ยืนยันอีเมล', 'Confirm within 15 minutes / ยืนยันภายใน 15 นาที\n' + link.href);
}

async function sendChangeNotice(email) {
    await deliver(email, 'UniGO! — Email changed / เปลี่ยนอีเมลแล้ว', 'Your account email has changed. Contact an administrator if this was unexpected.');
}

async function sendResetEmail(email, token) {
    const transporter = smtpTransport();
    const resetUrl = new URL(
        process.env.FRONTEND_RESET_URL
    );

    if (
        process.env.NODE_ENV === 'production' &&
        resetUrl.protocol !== 'https:'
    ) {
        throw new Error('Reset URL must use HTTPS');
    }

    resetUrl.searchParams.set('token', token);

    await transporter.sendMail({
        from: process.env.SMTP_FROM,
        to: email,
        subject: 'UniGO! - Reset your password',
        text:
            'You requested a password reset.\n\n' +
            `Open this link:\n${resetUrl.toString()}\n\n` +
            'This link expires in 15 minutes.\n' +
            'If you did not request this, ignore this email.'
    });
}

module.exports = { sendResetEmail, sendVerification, sendChangeNotice };
