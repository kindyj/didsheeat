import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test, type TestContext } from 'node:test';

import { sessionReplySchema } from '@didsheeat/shared';

import {
  ADAS_CLAIMS,
  ANOTHER_KEY,
  GOOGLE_KEY,
  GOOGLE_SIGN_IN,
  signIdToken,
  signInWithGoogle,
  standInGoogle,
} from '../testing/google.ts';
import { startTestServer, TEST_PUBLIC_URL } from '../testing/test-server.ts';

const REFUSAL = { error: 'Signing in with Google did not work. Try again.' };

async function serverWithGoogle(t: TestContext, claims?: Record<string, unknown>) {
  const google = standInGoogle(claims);
  const server = await startTestServer({ google });
  t.after(server.stop);
  return { server, google };
}

test('signing in with Google gives a session, and stores neither token', async (t) => {
  const { server, google } = await serverWithGoogle(t);

  const response = await signInWithGoogle(server);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('set-cookie'), null);
  const session = sessionReplySchema.strict().parse(await response.json());
  assert.equal((await server.api('GET', '/household', session)).status, 200);
  const stored = JSON.stringify(
    ['caregivers', 'google_identities', 'sessions'].map((table) =>
      server.database.all(`SELECT * FROM ${table}`),
    ),
  );
  assert.match(stored, /token_hash/);
  for (const secret of [session.token, google.id_token ?? '', GOOGLE_SIGN_IN.code]) {
    assert.ok(!stored.includes(secret));
  }
});

test('the code goes to Google with its verifier and the page it was sent back to', async (t) => {
  const { server, google } = await serverWithGoogle(t);

  await signInWithGoogle(server, { ...GOOGLE_SIGN_IN, redirect_uri: 'https://example.com' });

  const { code, code_verifier } = GOOGLE_SIGN_IN;
  const redirect_uri = `${TEST_PUBLIC_URL}/google-sign-in`;
  assert.deepEqual(google.grants, [{ code, code_verifier, redirect_uri }]);
});

test('anybody may read the client id, and nothing else of the settings', async (t) => {
  const { server } = await serverWithGoogle(t);
  const response = await server.api('GET', '/sign-in/google');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { client_id: ADAS_CLAIMS.aud });
});

test('without Google in the settings there is no client id, and no signing in with it', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);
  const setup = await server.api('GET', '/sign-in/google');
  assert.equal(setup.status, 200);
  assert.deepEqual(await setup.json(), { client_id: null });
  const response = await signInWithGoogle(server);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'Not found.' });
});

for (const [name, change] of Object.entries({
  'the other name Google gives itself': { iss: 'accounts.google.com' },
  'an issue time within a minute ahead': { iat: ADAS_CLAIMS.iat + 60 },
  'a last second before it expires': { exp: ADAS_CLAIMS.iat + 1 },
  'email_verified as text, as in the example in its documentation': { email_verified: 'true' },
})) {
  test(`accepts an id token with ${name}`, async (t) => {
    const { server } = await serverWithGoogle(t, { ...ADAS_CLAIMS, ...change });
    assert.equal((await signInWithGoogle(server)).status, 200);
  });
}

const [HEADER = '', PAYLOAD = '', SIGNATURE = ''] = signIdToken().split('.');
const [, OTHER_PAYLOAD = ''] = signIdToken({ ...ADAS_CLAIMS, sub: 'another' }).split('.');
const HMAC_HEADER = signIdToken(ADAS_CLAIMS, { header: { alg: 'HS256' } }).split('.')[0];
const PUBLIC_PEM = GOOGLE_KEY.publicKey.export({ type: 'spki', format: 'pem' });
const HMAC = createHmac('sha256', PUBLIC_PEM).update(`${HMAC_HEADER}.${PAYLOAD}`);
const NOT_JSON = ['not', 'JSON', 'here']
  .map((part) => Buffer.from(part).toString('base64url'))
  .join('.');

const changed = (claims: Record<string, unknown>) => signIdToken({ ...ADAS_CLAIMS, ...claims });
const headed = (header: object) => signIdToken(ADAS_CLAIMS, { header });

const REFUSED_TOKENS: Record<string, { id_token: string; reason: string }> = {
  'signed by another key': {
    id_token: signIdToken(ADAS_CLAIMS, { key: ANOTHER_KEY.privateKey }),
    reason: 'signature',
  },
  'whose claims were changed': {
    id_token: `${HEADER}.${OTHER_PAYLOAD}.${SIGNATURE}`,
    reason: 'signature',
  },
  'without a signature': { id_token: `${HEADER}.${PAYLOAD}.`, reason: 'form' },
  'of algorithm none': { id_token: headed({ alg: 'none' }), reason: 'alg' },
  'of algorithm HS256': {
    id_token: `${HMAC_HEADER}.${PAYLOAD}.${HMAC.digest('base64url')}`,
    reason: 'alg',
  },
  'of algorithm RS512': { id_token: headed({ alg: 'RS512' }), reason: 'alg' },
  'with no algorithm': { id_token: headed({ alg: undefined }), reason: 'alg' },
  'that names a header extension': { id_token: headed({ crit: ['exp'] }), reason: 'crit' },
  'with no key named': { id_token: headed({ kid: undefined }), reason: 'kid' },
  'of a key Google does not publish': { id_token: headed({ kid: 'key-9' }), reason: 'kid' },
  'of another issuer': { id_token: changed({ iss: 'https://example.com' }), reason: 'iss' },
  'for another client': { id_token: changed({ aud: `9${ADAS_CLAIMS.aud}` }), reason: 'aud' },
  'for several clients': { id_token: changed({ aud: [ADAS_CLAIMS.aud] }), reason: 'aud' },
  'that has just expired': { id_token: changed({ exp: ADAS_CLAIMS.iat }), reason: 'exp' },
  'that never expires': { id_token: changed({ exp: undefined }), reason: 'exp' },
  'issued over a minute ahead': { id_token: changed({ iat: ADAS_CLAIMS.iat + 61 }), reason: 'iat' },
  'with no issue time': { id_token: changed({ iat: undefined }), reason: 'iat' },
  'with an unverified address': {
    id_token: changed({ email_verified: false }),
    reason: 'email_verified',
  },
  'silent on whether the address is verified': {
    id_token: changed({ email_verified: undefined }),
    reason: 'email_verified',
  },
  'with no account id': { id_token: changed({ sub: undefined }), reason: 'sub' },
  'with an empty account id': { id_token: changed({ sub: '' }), reason: 'sub' },
  'with no address': { id_token: changed({ email: undefined }), reason: 'email' },
  'with another nonce': { id_token: changed({ nonce: `${ADAS_CLAIMS.nonce}x` }), reason: 'nonce' },
  'with no nonce': { id_token: changed({ nonce: undefined }), reason: 'nonce' },
  'that is not one': { id_token: 'not an id token', reason: 'form' },
  'whose parts are not JSON': { id_token: NOT_JSON, reason: 'form' },
  'over 8192 characters': { id_token: changed({ name: 'a'.repeat(8192) }), reason: 'form' },
};

for (const [name, { id_token, reason }] of Object.entries(REFUSED_TOKENS)) {
  test(`refuses an id token ${name}, in the same words as any other`, async (t) => {
    const { server, google } = await serverWithGoogle(t);
    google.id_token = id_token;

    const response = await signInWithGoogle(server);

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), REFUSAL);
    for (const table of ['caregivers', 'households', 'google_identities', 'sessions']) {
      assert.deepEqual(server.database.all(`SELECT * FROM ${table}`), [], table);
    }
    // The log says which part was wrong, and nothing of what was in the token.
    assert.deepEqual(server.logged_errors.map(String), [
      `Error: Google's id token was refused for its ${reason}.`,
    ]);
  });
}

test('refuses a code that Google refuses, in the same words, and logs nothing', async (t) => {
  const { server, google } = await serverWithGoogle(t);
  google.id_token = undefined;

  const response = await signInWithGoogle(server);

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), REFUSAL);
  assert.deepEqual(server.logged_errors, []);
});

test('time is counted from when Google has answered', async (t) => {
  const { server, google } = await serverWithGoogle(t);
  const { fetchKeySet } = google;
  google.fetchKeySet = () => {
    server.clock.advance((ADAS_CLAIMS.exp - ADAS_CLAIMS.iat) * 1000);
    return fetchKeySet();
  };
  assert.equal((await signInWithGoogle(server)).status, 401);
});
