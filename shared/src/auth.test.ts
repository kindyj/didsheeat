import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  credentialsSchema,
  emailSchema,
  googleSignInRequestSchema,
  newPasswordSchema,
} from './index.ts';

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

const GOOGLE_SIGN_IN = {
  code: '4/0-a_code.from~Google',
  code_verifier: 'v'.repeat(43),
  nonce: 'n'.repeat(43),
};

test('signing in with Google takes a code, its verifier and a nonce, and nothing else', () => {
  assert.deepEqual(
    googleSignInRequestSchema.parse({ ...GOOGLE_SIGN_IN, redirect_uri: 'https://example.com' }),
    GOOGLE_SIGN_IN,
  );
});

for (const [name, wrong] of Object.entries({
  'an empty code': { code: '' },
  'a code with a space': { code: 'two words' },
  'a code over 512 characters': { code: 'c'.repeat(513) },
  'a verifier under 43 characters': { code_verifier: 'v'.repeat(42) },
  'a verifier over 128 characters': { code_verifier: 'v'.repeat(129) },
  'a verifier with a character no address may hold': { code_verifier: `${'v'.repeat(43)}&` },
  'a nonce under 43 characters': { nonce: 'n'.repeat(42) },
  'no nonce': { nonce: undefined },
})) {
  test(`signing in with Google refuses ${name}`, () => {
    const sent = { ...GOOGLE_SIGN_IN, ...wrong };
    assert.equal(googleSignInRequestSchema.safeParse(sent).success, false);
  });
}
