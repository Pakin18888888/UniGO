const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('ย่อข้อความเกิน 5 บรรทัด ขยายและย่อกลับได้ พร้อมวัดใหม่ตามพื้นที่แสดงผล', () => {
  const frames = [];
  const buttons = [];
  const context = vm.createContext({
    window: { addEventListener() {} },
    document: {
      querySelectorAll: () => buttons,
      createElement() {
        const listeners = {};
        const attributes = {};
        return {
          setAttribute(key, value) { attributes[key] = value; },
          getAttribute: key => attributes[key],
          addEventListener(name, handler) { listeners[name] = handler; },
          dispatchEvent(event) { listeners[event.type]?.(); },
        };
      },
    },
    Event: class { constructor(type) { this.type = type; } },
    getComputedStyle: () => ({ lineHeight: '24px' }),
    requestAnimationFrame: callback => frames.push(callback),
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend/assets/js/post-text.js'), 'utf8'), context);
  function content(height, width = 500) {
    const classes = new Set();
    return { id: 'content-' + height, isConnected: true, clientWidth: width, scrollHeight: height,
      textContent: 'ข้อความต้นฉบับ',
      classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); }, contains: name => classes.has(name) },
      after(button) { buttons.push(button); },
    };
  }
  const short = content(120);
  const long = content(144);
  const hidden = content(168, 0);
  const api = context.window.UniGoPostText;
  const shortButton = api.attach(short);
  const longButton = api.attach(long);
  const hiddenButton = api.attach(hidden);
  frames.forEach(frame => frame());
  assert.equal(shortButton.hidden, true);
  assert.equal(longButton.hidden, false);
  assert.equal(hiddenButton.hidden, true);
  assert.equal(longButton.textContent, 'แสดงเพิ่มเติม');
  longButton.dispatchEvent({ type: 'click' });
  assert.equal(long.classList.contains('is-collapsed'), false);
  assert.equal(longButton.textContent, 'แสดงน้อยลง');
  assert.equal(longButton.getAttribute('aria-expanded'), 'true');
  longButton.dispatchEvent({ type: 'click' });
  assert.equal(long.classList.contains('is-collapsed'), true);
  assert.equal(longButton.getAttribute('aria-expanded'), 'false');
  assert.equal(long.textContent, 'ข้อความต้นฉบับ');
  // จอกว้างขึ้นจนข้อความไม่เกิน 5 บรรทัด และแท็บที่ซ่อนไว้ถูกเปิด
  long.scrollHeight = 96;
  hidden.clientWidth = 300;
  api.refresh();
  assert.equal(longButton.hidden, true);
  assert.equal(hiddenButton.hidden, false);
});
