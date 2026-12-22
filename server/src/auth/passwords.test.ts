import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hashPassword, hashWithNoPassword, isPasswordCorrect } from './passwords.ts';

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

test('a hash with no password matches none, costs the same to check, and is new each time', async () => {
  const password_hash = hashWithNoPassword();
  for (const password of ['', 'anything at all', password_hash]) {
    assert.equal(await isPasswordCorrect(password, password_hash), false);
  }
  const costAndSizes = (hash: string) =>
    hash.replaceAll(/[A-Za-z0-9+/]{20,}/g, ({ length }) => `${length}`);
  assert.equal(costAndSizes(password_hash), costAndSizes(await hashPassword('correct horse')));
  assert.notEqual(password_hash, hashWithNoPassword());
});
