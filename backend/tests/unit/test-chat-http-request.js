'use strict';

const assert = require('node:assert/strict');
const { buildFetchOptions } = require('../helpers/chat-http-request');

let passed = 0;
const cases = [];

function check(name, callback) {
  callback();
  passed += 1;
  cases.push(name);
  process.stdout.write(`PASS ${name}\n`);
}

for (const method of ['GET', 'HEAD']) {
  for (const [label, value] of [['empty string', ''], ['empty object', {}], ['null', null]]) {
    check(`${method} omits body for ${label}`, () => {
      const options = buildFetchOptions({ method: method.toLowerCase(), bodyPresent: true, body: value });
      assert.equal(options.method, method);
      assert.equal(Object.prototype.hasOwnProperty.call(options, 'body'), false);
      assert.equal(options.headers['Content-Type'], undefined);
    });
  }
}

check('POST preserves raw JSON string without double serialization', () => {
  const json = '{"content":"hello"}';
  const options = buildFetchOptions({ method: 'post', bodyPresent: true, body: json });
  assert.equal(options.method, 'POST');
  assert.equal(options.body, json);
  assert.equal(options.headers['Content-Type'], 'application/json');
});

check('PUT serializes object body once', () => {
  const options = buildFetchOptions({ method: 'put', bodyPresent: true, body: { content: 'hello' } });
  assert.equal(options.method, 'PUT');
  assert.equal(options.body, '{"content":"hello"}');
  assert.equal(options.headers['Content-Type'], 'application/json');
});

check('GET retains session, CSRF and Origin headers without a body', () => {
  const options = buildFetchOptions({
    method: 'GET',
    bodyPresent: true,
    body: {},
    cookie: 'unigo.sid=synthetic-test-cookie',
    headers: { Origin: 'http://127.0.0.1:3108', 'X-UniGO-CSRF': '1' }
  });
  assert.equal(options.headers.Cookie, 'unigo.sid=synthetic-test-cookie');
  assert.equal(options.headers.Origin, 'http://127.0.0.1:3108');
  assert.equal(options.headers['X-UniGO-CSRF'], '1');
  assert.equal(Object.prototype.hasOwnProperty.call(options, 'body'), false);
});

process.stdout.write(`Chat HTTP request construction: ${passed}/${cases.length} PASS\n`);
