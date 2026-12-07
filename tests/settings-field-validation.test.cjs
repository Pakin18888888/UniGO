const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('frontend/assets/js/settings.js', 'utf8');
function setup() {
  const errors = [];
  const context = {
    username: { value: 'same_name' }, usernamePassword: { value: '' },
    currentPassword: { value: 'current' }, newPassword: { value: 'a'.repeat(23) }, confirmPassword: { value: 'a'.repeat(23) },
    formStatus: {}, clearErrors() {}, uiText: value => value,
    usernameDirty: () => false, setFieldError: (...args) => errors.push(args)
  };
  vm.createContext(context);
  const start = source.indexOf('  async function saveUsername()');
  const end = source.indexOf('  function activateTab(', start);
  vm.runInContext(source.slice(start, end), context);
  return { context, errors };
}
test('Unchanged username error belongs under the username field', async () => {
  const { context, errors } = setup();
  await context.saveUsername();
  assert.equal(errors[0][0], 'settings-username');
  assert.equal(context.formStatus.textContent, '');
});
test('Passwords longer than 22 characters are rejected beneath the new-password field', async () => {
  const { context, errors } = setup();
  await context.savePassword();
  assert.equal(errors[0][0], 'settings-new-password');
  assert.match(errors[0][2], /8–22/);
});
