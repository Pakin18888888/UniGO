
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

function openDevelopmentBrowser() {
    if (process.env.NODE_ENV !== 'development' || browserLaunchAttempted) return;

    browserLaunchAttempted = true;
    const url = `http://${HOST}:${PORT}/frontend/index.html`;
    let executable;
    let args;

    if (process.platform === 'win32') {
        executable = 'rundll32.exe';
        args = ['url.dll,FileProtocolHandler', url];
    } else if (process.platform === 'darwin') {
        executable = 'open';
        args = [url];
    } else {
        executable = 'xdg-open';
        args = [url];
    }

    try {
        execFile(executable, args, { windowsHide: true }, error => {
            if (error) {
                console.warn(`Could not open the development browser; open manually: ${url}`);
            }
        });
    } catch (_) {
        console.warn(`Could not open the development browser; open manually: http://${HOST}:${PORT}/frontend/index.html`);
    }
}

async function startServer() {
    try {
        if (
            !Number.isInteger(PORT) ||
            PORT < 1 ||
            PORT > 65535
        ) {
            throw new Error('Invalid APP_PORT.');
        }

        // ตรวจ Database ก่อนเริ่มรับ Request
        await pool.query('SELECT 1 AS ok');

        console.log('Database connection: READY');

        const server = http.createServer(app);

        await sessionStore.onReady();
        console.log('Session Store: READY');

        const allowedOrigins = new Set(
            (process.env.POST_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean)
        );
        if (process.env.NODE_ENV === 'development') {
            allowedOrigins.add(`http://127.0.0.1:${PORT}`);
            allowedOrigins.add(`http://localhost:${PORT}`);
            if (HOST !== '0.0.0.0' && HOST !== '::') allowedOrigins.add(`http://${HOST}:${PORT}`);
        }
        const io = new SocketServer(server, {
            cors: {
                credentials: true,
                origin(origin, callback) {
                    callback(origin && !allowedOrigins.has(origin) ? new Error('Socket origin is not allowed.') : null,
                        !origin || allowedOrigins.has(origin));
                }
            }
        });
        io.engine.use(sessionMiddleware);
        registerChatSocket(io);

        server.listen(PORT, HOST, () => {
            console.log('UniGO! Backend is running');
            console.log(`Website: http://${HOST}:${PORT}/frontend/index.html`);
            console.log(
                `Health: http://${HOST}:${PORT}/api/health`
            );
            console.log('REST API: READY');
            console.log('Socket.IO: READY');
            console.log('HTTP Server: READY');
            openDevelopmentBrowser();
        });

    } catch (error) {
        console.error('Server startup failed:', error.message);
        process.exitCode = 1;
        await pool.end();
    }
}

startServer();
