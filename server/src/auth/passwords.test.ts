import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hashPassword, isPasswordCorrect } from './passwords.ts';

test('accepts the password that was hashed and no other', async () => {
  const password_hash = await hashPassword('correct horse');
  assert.equal(await isPasswordCorrect('correct horse', password_hash), true);
  assert.equal(await isPasswordCorrect('correct horsE', password_hash), false);
});

test('the same password hashes differently each time, and is not in the hash', async () => {
  const [first, second] = await Promise.all([
    hashPassword('abcdefghij'),
    hashPassword('abcdefghij'),
  ]);
  assert.notEqual(first, second);
  assert.doesNotMatch(first, /abcdefghij/);
});

test('an accented password matches however the device composes the accent', async () => {
  const password_hash = await hashPassword('caf\u00e9 au lait');
  assert.equal(await isPasswordCorrect('cafe\u0301 au lait', password_hash), true);
});

test('with no hash to check against, no password is correct', async () => {
  assert.equal(await isPasswordCorrect('anything at all', undefined), false);
});
