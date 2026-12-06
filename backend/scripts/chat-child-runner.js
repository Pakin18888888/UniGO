'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const targetScript = process.argv[2];
const childArgs = process.argv.slice(3);

function writeExitMarker(code, signal) {
  const knownCode = Number.isInteger(code) && code >= 0 && code <= 255;
  const safeSignal = typeof signal === 'string' && /^[A-Z0-9_]+$/i.test(signal) ? signal : 'none';
  process.stdout.write('CHAT_CHILD_EXIT|code=' + (knownCode ? code : 'unknown') + '|signal=' + safeSignal + '\n');
  process.exitCode = knownCode ? code : 1;
}

if (!targetScript) {
  process.stderr.write('Chat child runner requires a target script.\n');
  writeExitMarker(null, null);
} else {
  const resolvedScript = path.resolve(targetScript);
  const child = spawn(process.execPath, [resolvedScript, ...childArgs], {
    cwd: process.cwd(),
    env: process.env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  process.stdout.write('CHAT_CHILD_PROCESS|pid=' + String(child.pid || 'unknown') + '|script=' + resolvedScript + '\n');
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
  child.once('error', error => {
    const code = String(error && (error.code || error.name) || 'ERROR').replace(/[^A-Z0-9_]/gi, '').slice(0, 40) || 'ERROR';
    process.stderr.write('CHAT_CHILD_START_ERROR|code=' + code + '\n');
  });
  child.once('close', (code, signal) => writeExitMarker(code, signal));
}
