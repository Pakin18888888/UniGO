const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('shared profile helpers initialize and export avatar/name renderers', () => {
  const window = {
    UniGoProfileStore: {
      getVerifiedCurrentProfile: () => null,
      getState: () => ({ profile: { userId: '' }, preferences: {} }),
      getDisplayName: () => '',
      identityStatus: 'guest',
    },
    UniGoPreferences: { t: (value) => value },
    addEventListener() {},
  };
  const document = {
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const context = { window, document, console };

  assert.doesNotThrow(() => vm.runInNewContext(read('frontend/assets/js/public-profiles.js'), context));
  assert.equal(typeof window.UniGoPublicProfiles?.renderAvatar, 'function');
  assert.equal(typeof window.UniGoPublicProfiles?.getDisplayName, 'function');
});

test('Social Feed and Live Chat load shared profile helpers before renderers', () => {
  const cases = [
    ['frontend/Social Community.html', 'assets/js/post-card.js'],
    ['frontend/Live Chat.html', 'assets/js/chat/chat-messages.js'],
  ];

  for (const [page, consumer] of cases) {
    const scripts = [...read(page).matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
      .map((match) => match[1]);
    const storeIndex = scripts.indexOf('assets/js/profile-store.js');
    const helpersIndex = scripts.indexOf('assets/js/public-profiles.js');
    const consumerIndex = scripts.indexOf(consumer);
    assert.ok(storeIndex >= 0 && helpersIndex > storeIndex && consumerIndex > helpersIndex, `${page}: profile helper order`);
  }
});
