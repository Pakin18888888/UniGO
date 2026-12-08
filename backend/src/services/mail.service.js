// สารบัญฟังก์ชันในไฟล์นี้
// สถานะ ตัวกรอง และข้อมูลประกอบ
//   smtpTransport, deliver
// บันทึกและเปลี่ยนข้อมูล
//   sendVerification, sendChangeNotice, sendResetEmail

// เตรียมส่วนเชื่อมต่อและเงื่อนไขก่อนรับคำขอ

'use strict';

require('../config/database');

const nodemailer = require('nodemailer');

// เตรียมการเชื่อมต่อสำหรับส่งอีเมล
function smtpTransport() {
    // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน required
    const required = [
        'SMTP_HOST',
        'SMTP_PORT',
        'SMTP_USER',
        'SMTP_PASS',
        'SMTP_FROM',
        'FRONTEND_RESET_URL'
    ];

    // อ่าน required ทีละรายการแล้วทำคำสั่งในลูป
    for (const key of required) {
        // ถ้า process.env[key] เป็นค่าว่างหรือ false ให้ทำคำสั่งในเงื่อนไขนี้
        if (!process.env[key]) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error(`Missing mail configuration: ${key}`);
        }
    }

    // เรียก Number() โดยส่ง process.env.SMTP_PORT แล้วเก็บผลไว้ใน port
    const port = Number(process.env.SMTP_PORT);
    // เก็บ port === 465 ไว้ใน secure
    const secure = port === 465;

    // เรียก nodemailer.createTransport() โดยส่ง { host: process.env.SMTP_HOST, port, secure, requireTLS: !secure, auth: { user: process.env.SMT แล้วเก็บผลไว้ใน transporter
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

    // ส่งค่าใน transporter กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return transporter;
}

// ส่งอีเมลตามข้อความและปลายทางที่เตรียมไว้
async function deliver(email, subject, text) {
  // ค่าที่รับมา: email / subject / text = ข้อความที่ต้องแสดงหรือบันทึก

    // รอเรียก smtpTransport().sendMail() โดยส่ง { from: process.env.SMTP_FROM, to: { address: email, name: '' }, subject, text } และรอให้เสร็จ แล้วเก็บผลไว้ใน result
    const result = await smtpTransport().sendMail({ from: process.env.SMTP_FROM, to: { address: email, name: '' }, subject, text });
    // ถ้า result.rejected?.length เป็นจริงหรือมีค่า หรือ result.accepted?.length เป็นค่าว่างหรือ false ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (result.rejected?.length || !result.accepted?.length) throw new Error('Mail was not accepted');
}

// ส่งอีเมลพร้อมลิงก์ยืนยัน
async function sendVerification(email, token) {
  // ค่าที่รับมา: email / token = โทเคนสำหรับตรวจคำขอ

    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน link
    const link = new URL('/frontend/verify-email.html', process.env.FRONTEND_RESET_URL);
    // ถ้า ['http:', 'https:'].includes(link.protocol) เป็นค่าว่างหรือ false หรือ process.env.NODE_ENV เท่ากับ “production” และ link.protocol ไม่เท่ากับ “https:” ให้แจ้งข้อผิดพลาดและหยุดขั้นตอนนี้
    if (!['http:', 'https:'].includes(link.protocol) ||
        (process.env.NODE_ENV === 'production' && link.protocol !== 'https:')) throw new Error('Invalid verification origin');
    // เก็บค่าจาก token ไว้ใน link.hash
    link.hash = token;
    // เรียก deliver() เพื่อส่งอีเมลตามข้อความและปลายทางที่เตรียมไว้ ก่อนทำคำสั่งถัดไป
    await deliver(email, 'UniGO! — Verify email / ยืนยันอีเมล', 'Confirm within 15 minutes / ยืนยันภายใน 15 นาที\n' + link.href);
}

// แจ้งอีเมลเดิมเมื่อมีการเปลี่ยนข้อมูลอีเมล
async function sendChangeNotice(email) {
  // ค่าที่รับมา: email

    // เรียก deliver() เพื่อส่งอีเมลตามข้อความและปลายทางที่เตรียมไว้ ก่อนทำคำสั่งถัดไป
    await deliver(email, 'UniGO! — Email changed / เปลี่ยนอีเมลแล้ว', 'Your account email has changed. Contact an administrator if this was unexpected.');
}

// ส่งอีเมลสำหรับตั้งรหัสผ่านใหม่
async function sendResetEmail(email, token) {
  // ค่าที่รับมา: email / token = โทเคนสำหรับตรวจคำขอ

    // เรียก smtpTransport() เพื่อเตรียมการเชื่อมต่อสำหรับส่งอีเมล แล้วเก็บผลไว้ใน transporter
    const transporter = smtpTransport();
    // แยกที่อยู่เว็บออกเป็นส่วนต่าง ๆ เช่น พาธและคำค้น แล้วเก็บไว้ใน resetUrl
    const resetUrl = new URL(
        process.env.FRONTEND_RESET_URL
    );

    // ถ้า process.env.NODE_ENV เท่ากับ “production” และ resetUrl.protocol ไม่เท่ากับ “https:” ให้ทำคำสั่งในเงื่อนไขนี้
    if (
        process.env.NODE_ENV === 'production' &&
        resetUrl.protocol !== 'https:'
    ) {
        // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
        throw new Error('Reset URL must use HTTPS');
    }

    // เรียก resetUrl.searchParams.set() โดยส่ง “token”, token
    resetUrl.searchParams.set('token', token);

    // เรียก transporter.sendMail() โดยส่ง { from: process.env.SMTP_FROM, to: email, subject: 'UniGO! - Reset your password', text: 'You r และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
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
