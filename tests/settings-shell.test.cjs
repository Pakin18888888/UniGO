const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
test('Shared settings loads once on the current page without navigating to profile', async () => {
  const scripts = [], inserted = [];
  let fetches = 0;
  const href = 'https://example.com/frontend/Social%20Community.html';
  const window = { location: { href } };
  const document = {
    currentScript: { src: 'https://example.com/frontend/assets/js/settings-shell.js' },
    styleSheets: [{ href: 'https://example.com/frontend/assets/css/peak-pages.css' }],
    body: { append: node => inserted.push(node) },
    createElement: tag => tag === 'template' ? { content: {} } : {},
    head: { append: script => {
      scripts.push(script.src);
      if (script.src.endsWith('/settings.js')) window.UniGoProfileSettings = { open() {} };
      queueMicrotask(() => script.onload());
    } }
  };
  const context = { document, window, URL, Promise, fetch: async () => {
    fetches++;
    return { ok: true, text: async () => '<dialog id="settings-dialog"></dialog>' };
  } };
  vm.runInNewContext(fs.readFileSync('frontend/assets/js/settings-shell.js', 'utf8'), context);
  await Promise.all([window.UniGoSettingsShell.load(), window.UniGoSettingsShell.load()]);
  await window.UniGoSettingsShell.load();
  assert.equal(fetches, 1);
  assert.equal(inserted.length, 1);
  assert.equal(scripts.length, 3);
  assert.equal(window.location.href, href);
});
