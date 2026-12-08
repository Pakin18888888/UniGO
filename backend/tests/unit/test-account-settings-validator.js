'use strict';

const assert = require('node:assert/strict');
const {
    validateUsernameChange,
    validatePasswordChange
} = require('../../src/validators/auth.validator');

const cases = [
    ['username trim and allowed characters', validateUsernameChange({ currentPassword: 'old-password', newUsername: '  user_22  ' }), true],
    ['reject role override', validateUsernameChange({ currentPassword: 'old-password', newUsername: 'user_22', role: 'admin' }), false],
    ['reject userId override', validateUsernameChange({ currentPassword: 'old-password', newUsername: 'user_22', userId: '1' }), false],
    ['reject invalid username', validateUsernameChange({ currentPassword: 'old-password', newUsername: 'ผู้ใช้' }), false],
    ['password confirmation', validatePasswordChange({ currentPassword: 'old-password', newPassword: 'new-password', confirmPassword: 'new-password' }), true],
    ['reject password mismatch', validatePasswordChange({ currentPassword: 'old-password', newPassword: 'new-password', confirmPassword: 'different' }), false],
    ['reject password role override', validatePasswordChange({ currentPassword: 'old-password', newPassword: 'new-password', confirmPassword: 'new-password', role: 'admin' }), false],
    ['reject password above bcrypt byte limit', validatePasswordChange({ currentPassword: 'old-password', newPassword: 'ก'.repeat(25), confirmPassword: 'ก'.repeat(25) }), false]
];

for (const [name, result, expected] of cases) {
    assert.equal(result.ok, expected, name);
    process.stdout.write(`PASS ${name}\n`);
}
process.stdout.write(`ACCOUNT_SETTINGS_VALIDATOR_TOTAL|${cases.length}|0|${cases.length}\n`);
