// เตรียมและตรวจฐานข้อมูลสำหรับ start
'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');
const { prepareDatabase } = require('./initialize-database');

// เริ่มระบบและเตรียมส่วนที่ต้องใช้ก่อนรับคำขอ
async function start() {
    // เรียก prepareDatabase() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
    await prepareDatabase();
    // เรียก path.resolve() โดยส่ง __dirname, “..” แล้วเก็บผลไว้ใน backendDir
    const backendDir = path.resolve(__dirname, '..');
    // เรียก spawn() โดยส่ง process.execPath, ['src/server.js'], { cwd: backendDir, env: process.env, stdio: 'inherit', windowsHide: true } แล้วเก็บผลไว้ใน server
    const server = spawn(process.execPath, ['src/server.js'], {
        cwd: backendDir,
        env: process.env,
        stdio: 'inherit',
        windowsHide: true
    });
    // เก็บ false ไว้ใน stopping
    let stopping = false;
    // ปิดการทำงานและคืนทรัพยากรที่เปิดไว้
    const stop = signal => {
      // ค่าที่รับมา: signal

        // ถ้า stopping เป็นจริงหรือมีค่า หรือ server.killed เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
        if (stopping || server.killed) return;
        // เก็บ true ไว้ใน stopping
        stopping = true;
        // เรียก server.kill() โดยส่ง signal
        server.kill(signal);
    };
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “SIGINT” จาก process
    process.once('SIGINT', () => stop('SIGINT'));
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “SIGTERM” จาก process
    process.once('SIGTERM', () => stop('SIGTERM'));
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “error” จาก server
    server.once('error', error => {
        // เรียก console.error() โดยส่ง “Backend process could not start:”, error.message
        console.error('Backend process could not start:', error.message);
        // เก็บ 1 ไว้ใน process.exitCode
        process.exitCode = 1;
    });
    // ผูกฟังก์ชันไว้รับเหตุการณ์ “exit” จาก server
    server.once('exit', (code, signal) => {
        // เก็บ ค่าที่เลือกตามเงื่อนไข Number.isInteger(code) เป็นจริงหรือมีค่า ไว้ใน process.exitCode
        process.exitCode = Number.isInteger(code) ? code : (signal ? 1 : 0);
    });
}

start().catch(error => {
    // เรียก console.error() โดยส่ง “Startup stopped safely:”, error.message
    console.error('Startup stopped safely:', error.message);
    // เก็บ 1 ไว้ใน process.exitCode
    process.exitCode = 1;
});
