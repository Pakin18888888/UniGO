'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');
const { prepareDatabase } = require('./initialize-database');

async function start() {
    await prepareDatabase();
    const backendDir = path.resolve(__dirname, '..');
    const server = spawn(process.execPath, ['src/server.js'], {
        cwd: backendDir,
        env: process.env,
        stdio: 'inherit',
        windowsHide: true
    });
    let stopping = false;
    const stop = signal => {
        if (stopping || server.killed) return;
        stopping = true;
        server.kill(signal);
    };
    process.once('SIGINT', () => stop('SIGINT'));
    process.once('SIGTERM', () => stop('SIGTERM'));
    server.once('error', error => {
        console.error('Backend process could not start:', error.message);
        process.exitCode = 1;
    });
    server.once('exit', (code, signal) => {
        process.exitCode = Number.isInteger(code) ? code : (signal ? 1 : 0);
    });
}

start().catch(error => {
    console.error('Startup stopped safely:', error.message);
    process.exitCode = 1;
});
