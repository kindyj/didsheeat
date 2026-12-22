import assert from 'node:assert/strict';
import { test } from 'node:test';

import { credentialsSchema, emailSchema, newPasswordSchema } from './index.ts';

test('an email address is trimmed and lower-cased', () => {
  assert.equal(emailSchema.parse('  Ada@Example.TEST '), 'ada@example.test');
});

for (const email of ['', 'ada', 'ada@', 'a@example.test\nBcc: b@example.test']) {
  test(`refuses ${JSON.stringify(email)} as an email address`, () => {
    assert.equal(emailSchema.safeParse(email).success, false);
  });
}

test('a new password has 10 to 200 characters, kept as typed', () => {
  assert.equal(newPasswordSchema.safeParse('a'.repeat(9)).success, false);
  assert.equal(newPasswordSchema.safeParse('a'.repeat(201)).success, false);
  assert.equal(newPasswordSchema.parse(' spaces kept '), ' spaces kept ');
});

test('signing in accepts a password shorter than a new one may be', () => {
  const credentials = { email: 'ada@example.test', password: 'short' };
  assert.deepEqual(credentialsSchema.parse(credentials), credentials);
});
