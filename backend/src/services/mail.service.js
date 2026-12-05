
'use strict';

require('../config/database');

const nodemailer = require('nodemailer');

async function sendResetEmail(email, token) {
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

module.exports = { sendResetEmail };
