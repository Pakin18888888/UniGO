// เริ่มเซิร์ฟเวอร์และเตรียมการปิดระบบให้ครบขั้นตอน

'use strict';

const http = require('node:http');
const { execFile } = require('node:child_process');
const { Server: SocketServer } = require('socket.io');
const app = require('./app');
const { sessionMiddleware } = require('./config/session');
const registerChatSocket = require('./sockets/chat.socket');
if (typeof app !== 'function') {
    throw new Error(
        'Express app is missing. Check src/app.js'
    );
}

// Import Database Pool
const { pool } = require('./config/database');

// Import Session Store
const { sessionStore } = require('./config/session');

const HOST = process.env.APP_HOST || '127.0.0.1';
const PORT = Number(process.env.APP_PORT || 3000);
let browserLaunchAttempted = false;

// เปิดเว็บสำหรับการใช้งานระหว่างพัฒนา
function openDevelopmentBrowser() {
    // ถ้า process.env.NODE_ENV ไม่เท่ากับ “development” หรือ browserLaunchAttempted เป็นจริงหรือมีค่า ให้จบฟังก์ชันตรงนี้
    if (process.env.NODE_ENV !== 'development' || browserLaunchAttempted) return;

    // เก็บ true ไว้ใน browserLaunchAttempted
    browserLaunchAttempted = true;
    // เก็บ ข้อความที่ประกอบจากค่าตัวแปรในเครื่องหมาย ${...} ไว้ใน url
    const url = `http://${HOST}:${PORT}/frontend/index.html`;
    // เตรียมตัวแปร executable ไว้รับค่าภายหลัง
    let executable;
    // เตรียมตัวแปร args ไว้รับค่าภายหลัง
    let args;

    // ถ้า process.platform เท่ากับ “win32” ให้ทำคำสั่งในเงื่อนไขนี้
    if (process.platform === 'win32') {
        // เก็บ “rundll32.exe” ไว้ใน executable
        executable = 'rundll32.exe';
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน args
        args = ['url.dll,FileProtocolHandler', url];
    } else if (process.platform === 'darwin') {
        // เก็บ “open” ไว้ใน executable
        executable = 'open';
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน args
        args = [url];
    } else {
        // เก็บ “xdg-open” ไว้ใน executable
        executable = 'xdg-open';
        // เก็บ รายการค่าที่กำหนดในวงเล็บเหลี่ยม ไว้ใน args
        args = [url];
    }

    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // เรียก execFile() โดยส่ง executable, args, { windowsHide: true }
        execFile(executable, args, { windowsHide: true }, error => {
            // ถ้า error เป็นจริงหรือมีค่า ให้ทำคำสั่งในเงื่อนไขนี้
            if (error) {
                // เรียก console.warn() โดยส่ง `Could not open the development browser; open manually: ${url}`
                console.warn(`Could not open the development browser; open manually: ${url}`);
            }
        });
    } catch (_) {
        // เรียก console.warn() โดยส่ง `Could not open the development browser; open manually: http://${HOST}:${PORT}/frontend/index.h
        console.warn(`Could not open the development browser; open manually: http://${HOST}:${PORT}/frontend/index.html`);
    }
}

// เริ่มเว็บเซิร์ฟเวอร์และส่วนที่ต้องใช้ร่วมกัน
async function startServer() {
    // ลองทำงานใน try ถ้ามีข้อผิดพลาดให้ไปจัดการใน catch
    try {
        // ถ้า Number.isInteger(PORT) เป็นค่าว่างหรือ false หรือ PORT น้อยกว่า 1 หรือ PORT มากกว่า 65535 ให้ทำคำสั่งในเงื่อนไขนี้
        if (
            !Number.isInteger(PORT) ||
            PORT < 1 ||
            PORT > 65535
        ) {
            // หยุดขั้นตอนนี้แล้วส่งข้อผิดพลาดไปให้ catch หรือผู้เรียกจัดการ
            throw new Error('Invalid APP_PORT.');
        }

        // ตรวจ Database ก่อนเริ่มรับ Request
        await pool.query('SELECT 1 AS ok');

        // เรียก console.log() โดยส่ง “Database connection: READY”
        console.log('Database connection: READY');

        // เรียก http.createServer() โดยส่ง app แล้วเก็บผลไว้ใน server
        const server = http.createServer(app);

        // เรียก sessionStore.onReady() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await sessionStore.onReady();
        // เรียก console.log() โดยส่ง “Session Store: READY”
        console.log('Session Store: READY');

        // สร้าง Set สำหรับเก็บค่าโดยไม่ซ้ำ แล้วเก็บไว้ใน allowedOrigins
        const allowedOrigins = new Set(
            (process.env.POST_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean)
        );
        // ถ้า process.env.NODE_ENV เท่ากับ “development” ให้ทำคำสั่งในเงื่อนไขนี้
        if (process.env.NODE_ENV === 'development') {
            // เรียก allowedOrigins.add() โดยส่ง `http://127.0.0.1:${PORT}`
            allowedOrigins.add(`http://127.0.0.1:${PORT}`);
            // เรียก allowedOrigins.add() โดยส่ง `http://localhost:${PORT}`
            allowedOrigins.add(`http://localhost:${PORT}`);
            // ถ้า HOST ไม่เท่ากับ “0.0.0.0” และ HOST ไม่เท่ากับ “::” ให้ทำคำสั่งในเงื่อนไขนี้
            if (HOST !== '0.0.0.0' && HOST !== '::') allowedOrigins.add(`http://${HOST}:${PORT}`);
        }
        // สร้าง SocketServer ตามค่าที่ส่งเข้าไป แล้วเก็บไว้ใน io
        const io = new SocketServer(server, {
            cors: {
                credentials: true,
                // ตรวจแหล่งที่มาของการเชื่อมต่อ
                origin(origin, callback) {
                  // ค่าที่รับมา: origin / callback = ฟังก์ชันที่จะเรียกต่อ

                    // เรียก callback() โดยส่ง origin && !allowedOrigins.has(origin) ? new Error('Socket origin is not allowed.') : null, !origin || allowedOrigins.has(origin)
                    callback(origin && !allowedOrigins.has(origin) ? new Error('Socket origin is not allowed.') : null,
                        !origin || allowedOrigins.has(origin));
                }
            }
        });
        // เรียก io.engine.use() โดยส่ง sessionMiddleware
        io.engine.use(sessionMiddleware);
        // เรียก registerChatSocket() โดยส่ง io
        registerChatSocket(io);

        // เรียก server.listen() โดยส่ง PORT, HOST, () => { console.log('UniGO! Backend is running'); console.log(`Website: http://${HOST}:${PORT}/
        server.listen(PORT, HOST, () => {
            // เรียก console.log() โดยส่ง “UniGO! Backend is running”
            console.log('UniGO! Backend is running');
            // เรียก console.log() โดยส่ง `Website: http://${HOST}:${PORT}/frontend/index.html`
            console.log(`Website: http://${HOST}:${PORT}/frontend/index.html`);
            // เรียก console.log() โดยส่ง `Health: http://${HOST}:${PORT}/api/health`
            console.log(
                `Health: http://${HOST}:${PORT}/api/health`
            );
            // เรียก console.log() โดยส่ง “REST API: READY”
            console.log('REST API: READY');
            // เรียก console.log() โดยส่ง “Socket.IO: READY”
            console.log('Socket.IO: READY');
            // เรียก console.log() โดยส่ง “HTTP Server: READY”
            console.log('HTTP Server: READY');
            // เรียก openDevelopmentBrowser() เพื่อเปิดเว็บสำหรับการใช้งานระหว่างพัฒนา
            openDevelopmentBrowser();
        });

    } catch (error) {
        // เรียก console.error() โดยส่ง “Server startup failed:”, error.message
        console.error('Server startup failed:', error.message);
        // เก็บ 1 ไว้ใน process.exitCode
        process.exitCode = 1;
        // เรียก pool.end() และรอให้เสร็จ ก่อนทำคำสั่งถัดไป
        await pool.end();
    }
}

startServer();
