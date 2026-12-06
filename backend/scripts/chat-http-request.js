'use strict';

async function readInput() {
  let value = '';
  for await (const chunk of process.stdin) value += chunk;
  return JSON.parse(value);
}

function buildFetchOptions(input, signal) {
  const method = String(input.method || 'GET').toUpperCase();
  const headers = {};
  if (input.cookie) headers.Cookie = String(input.cookie);
  if (input.headers && input.headers.Origin) headers.Origin = String(input.headers.Origin);
  if (input.headers && input.headers['X-UniGO-CSRF']) {
    headers['X-UniGO-CSRF'] = String(input.headers['X-UniGO-CSRF']);
  }

  const options = { method, headers };
  if (signal) options.signal = signal;

  const canHaveBody = method !== 'GET' && method !== 'HEAD';
  const hasBody = canHaveBody && input.bodyPresent === true &&
    input.body !== null && input.body !== undefined;
  if (hasBody) {
    // Keep caller-provided JSON strings intact; stringify object payloads exactly once.
    options.body = typeof input.body === 'string'
      ? input.body
      : JSON.stringify(input.body);
    headers['Content-Type'] = 'application/json';
  }

  return options;
}

function safeError(error) {
  const type = error && error.name ? String(error.name) : 'Error';
  const message = error && error.message ? String(error.message) : 'HTTP request failed';
  const inner = error && error.cause
    ? `${error.cause.name || 'Error'}: ${error.cause.message || 'request failed'}`
    : '';
  const redact = value => String(value)
    .replace(/(cookie|password|token|secret|authorization)\s*[:=]\s*[^\s,;]+/ig, '$1=[REDACTED]')
    .replace(/unigo\.sid=[^;,\s]+/ig, 'unigo.sid=[REDACTED]')
    .slice(0, 300);
  return {
    exceptionType: type.slice(0, 100),
    exceptionMessage: redact(message),
    innerException: inner ? redact(inner) : ''
  };
}

async function run() {
  let stage = 'request construction';
  let status = 0;
  let contentType = '';
  let setCookie = '';
  let body = null;
  let timeoutHandle = null;

  try {
    const input = await readInput();
    const url = new URL(input.url);
    const controller = new AbortController();
    timeoutHandle = setTimeout(() => controller.abort(), 12000);

    stage = 'transport';
    const response = await fetch(url, buildFetchOptions(input, controller.signal));
    status = response.status;
    contentType = response.headers.get('content-type') || '';
    setCookie = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie().join(', ')
      : (response.headers.get('set-cookie') || '');

    stage = 'response body';
    const responseText = await response.text();
    if (responseText) {
      stage = 'JSON parsing';
      try {
        body = JSON.parse(responseText);
      } catch (error) {
        const safe = safeError(error);
        process.stdout.write(JSON.stringify({
          status, body: null, contentType, setCookie,
          failureStage: stage,
          exceptionType: safe.exceptionType,
          exceptionMessage: safe.exceptionMessage,
          innerException: safe.innerException
        }));
        process.exitCode = 2;
        return;
      }
    }

    process.stdout.write(JSON.stringify({
      status, body, contentType, setCookie,
      failureStage: null,
      exceptionType: null,
      exceptionMessage: null,
      innerException: null
    }));
  } catch (error) {
    const safe = safeError(error);
    process.stdout.write(JSON.stringify({
      status, body, contentType, setCookie,
      failureStage: stage,
      exceptionType: safe.exceptionType,
      exceptionMessage: safe.exceptionMessage,
      innerException: safe.innerException
    }));
    process.exitCode = 2;
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

if (require.main === module) run();

module.exports = { buildFetchOptions };
