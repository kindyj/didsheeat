import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { householdSchema, sessionReplySchema } from '@didsheeat/shared';

import { mailedToken } from '../testing/caregivers.ts';
import { ADAS_CLAIMS, signIdToken, signInWithGoogle, standInGoogle } from '../testing/google.ts';
import { startTestServer, type TestServer } from '../testing/test-server.ts';

const ADA = { email: ADAS_CLAIMS.email, password: 'ada-password-1' };
/** Google checked this address once, and does not run its mailbox. */
const MAILBOX_ELSEWHERE = { ...ADAS_CLAIMS, hd: undefined };

async function serverWithGoogle(t: TestContext, claims: Record<string, unknown> = ADAS_CLAIMS) {
  const google = standInGoogle(claims);
  const server = await startTestServer({ google });
  t.after(server.stop);
  return { server, google };
}

const post = (server: TestServer, path: string, body: unknown) =>
  server.api('POST', path, { body });

async function signUp(server: TestServer, { email, password } = ADA) {
  assert.equal((await post(server, '/sign-up', { email, password })).status, 204);
  return { token: mailedToken(server, email) };
}

async function signUpAndConfirm(server: TestServer, credentials = ADA) {
  const confirmation = await signUp(server, credentials);
  assert.equal((await post(server, '/sign-up/confirm', confirmation)).status, 204);
}

/** Who the session a sign-in answers with belongs to. */
async function signedInAs(server: TestServer, signing_in: Promise<Response>) {
  const response = await signing_in;
  assert.equal(response.status, 200);
  const { token } = sessionReplySchema.parse(await response.json());
  const household = await server.api('GET', '/household', { token });
  const { signed_in_caregiver_id, caregivers } = householdSchema.parse(await household.json());
  return { id: signed_in_caregiver_id, token, emails: caregivers.map(({ email }) => email) };
}

async function setPassword(server: TestServer, password: string) {
  assert.equal((await post(server, '/password-reset', { email: ADA.email })).status, 204);
  const body = { token: mailedToken(server, ADA.email), password };
  assert.equal((await post(server, '/password-reset/confirm', body)).status, 204);
}

const countRows = ({ database }: TestServer, table: string) =>
  database.all(`SELECT * FROM ${table}`).length;

test('a new Google account makes a caregiver in a household of their own, with no mail', async (t) => {
  const { server } = await serverWithGoogle(t, { ...ADAS_CLAIMS, email: 'Ada@Example.com' });

  const ada = await signedInAs(server, signInWithGoogle(server));

  assert.deepEqual(ada.emails, [ADA.email]);
  assert.deepEqual(server.mail.sent, []);
  assert.equal(countRows(server, 'households'), 1);
});

test('the same Google account is the same caregiver, whatever its address is now', async (t) => {
  const { server, google } = await serverWithGoogle(t);
  const first = await signedInAs(server, signInWithGoogle(server));
  await signUpAndConfirm(server, { email: 'bob@example.com', password: 'bob-password-1' });

  google.id_token = signIdToken({ ...ADAS_CLAIMS, email: 'bob@example.com' });
  const second = await signedInAs(server, signInWithGoogle(server));

  assert.equal(second.id, first.id);
  assert.deepEqual(second.emails, [ADA.email]);
});

for (const [name, email, hd] of [
  ['in a Google Workspace', ADA.email, 'example.com'],
  // Gmail allows no underscore in a new address, so this is nobody's.
  ['at Gmail', 'no_such_mailbox@gmail.com', undefined],
]) {
  test(`an address ${name} with a confirmed account signs into that account`, async (t) => {
    const credentials = { ...ADA, email: email ?? '' };
    const { server } = await serverWithGoogle(t, { ...ADAS_CLAIMS, email, hd });
    await signUpAndConfirm(server, credentials);
    const with_password = await signedInAs(server, post(server, '/sign-in', credentials));

    const with_google = await signedInAs(server, signInWithGoogle(server));

    assert.equal(with_google.id, with_password.id);
    assert.equal(countRows(server, 'caregivers'), 1);
    const again = await signedInAs(server, post(server, '/sign-in', credentials));
    assert.equal(again.id, with_password.id);
  });
}

for (const [name, email] of [
  ['whose mailbox is not at Google', ADA.email],
  ['that only resembles one at Gmail', 'ada@gmail.com.example.com'],
  ['at a domain ending as Gmail does', 'ada@notgmail.com'],
]) {
  test(`an address ${name} is not signed into the account it has`, async (t) => {
    const credentials = { ...ADA, email: email ?? '' };
    const { server } = await serverWithGoogle(t, { ...MAILBOX_ELSEWHERE, email });
    await signUpAndConfirm(server, credentials);

    const response = await signInWithGoogle(server);

    assert.equal(response.status, 409);
    assert.match(JSON.stringify(await response.json()), /already has an account.*password/);
    assert.equal(countRows(server, 'google_identities'), 0);
    assert.equal(countRows(server, 'sessions'), 0);
  });
}

test('an address whose mailbox is not at Google can still start an account', async (t) => {
  const { server } = await serverWithGoogle(t, MAILBOX_ELSEWHERE);
  const first = await signedInAs(server, signInWithGoogle(server));
  assert.deepEqual(first.emails, [ADA.email]);
  assert.equal((await signedInAs(server, signInWithGoogle(server))).id, first.id);
});

test('an account has one Google account at most', async (t) => {
  const { server, google } = await serverWithGoogle(t);
  const first = await signedInAs(server, signInWithGoogle(server));

  google.id_token = signIdToken({ ...ADAS_CLAIMS, sub: 'another-google-account' });
  assert.equal((await signInWithGoogle(server)).status, 409);

  google.id_token = signIdToken();
  assert.equal((await signedInAs(server, signInWithGoogle(server))).id, first.id);
});

for (const [name, claims] of [
  ['making an account', ADAS_CLAIMS],
  ['making one for a mailbox elsewhere', MAILBOX_ELSEWHERE],
] as const) {
  test(`${name} with Google ends the sign-ups its address never confirmed`, async (t) => {
    const { server } = await serverWithGoogle(t, claims);
    const confirmation = await signUp(server);
    const ada = await signedInAs(server, signInWithGoogle(server));

    assert.equal(countRows(server, 'sign_ups'), 0);
    assert.equal((await post(server, '/sign-up/confirm', confirmation)).status, 400);
    assert.equal((await post(server, '/sign-in', ADA)).status, 401);

    await server.api('DELETE', '/account', { token: ada.token });
    assert.equal((await post(server, '/sign-up/confirm', confirmation)).status, 400);
  });
}

test('joining an account ends the sign-ups made for its address since', async (t) => {
  const { server } = await serverWithGoogle(t);
  await signUpAndConfirm(server);
  assert.equal((await post(server, '/sign-up', ADA)).status, 204);
  assert.equal(countRows(server, 'sign_ups'), 1);

  await signedInAs(server, signInWithGoogle(server));

  assert.equal(countRows(server, 'sign_ups'), 0);
});

test('without a password, signing in with one answers as a wrong password does', async (t) => {
  const { server } = await serverWithGoogle(t);
  await signedInAs(server, signInWithGoogle(server));
  const bob = { email: 'bob@example.com', password: 'bob-password-1' };
  await signUpAndConfirm(server, bob);
  const answer = async (credentials: typeof ADA) => {
    const response = await post(server, '/sign-in', credentials);
    return { status: response.status, body: await response.json() };
  };

  const wrong = await answer({ ...bob, password: 'wrong' });

  assert.equal(wrong.status, 401);
  for (const password of ['', 'wrong', ADA.password]) {
    assert.deepEqual(await answer({ ...ADA, password }), wrong);
  }
});

test('a caregiver who signed up with Google can add a password, and use both', async (t) => {
  const { server } = await serverWithGoogle(t);
  const { id } = await signedInAs(server, signInWithGoogle(server));

  await setPassword(server, ADA.password);

  assert.equal((await signedInAs(server, post(server, '/sign-in', ADA))).id, id);
  assert.equal((await signedInAs(server, signInWithGoogle(server))).id, id);
});

test('a password set by mail ends the Google sign-in of a mailbox that is elsewhere', async (t) => {
  const { server } = await serverWithGoogle(t, MAILBOX_ELSEWHERE);
  const before = await signedInAs(server, signInWithGoogle(server));

  await setPassword(server, ADA.password);

  assert.equal((await server.api('GET', '/household', before)).status, 401);
  assert.equal((await signInWithGoogle(server)).status, 409);
  assert.equal((await signedInAs(server, post(server, '/sign-in', ADA))).id, before.id);
});

test('deleting an account takes the Google identity, and the next sign-in starts afresh', async (t) => {
  const { server } = await serverWithGoogle(t);
  const first = await signedInAs(server, signInWithGoogle(server));

  assert.equal((await server.api('DELETE', '/account', { token: first.token })).status, 204);

  for (const table of ['caregivers', 'households', 'google_identities', 'sessions']) {
    assert.equal(countRows(server, table), 0, table);
  }
  assert.notEqual((await signedInAs(server, signInWithGoogle(server))).id, first.id);
});

test('two first sign-ins at once make one caregiver', async (t) => {
  const { server } = await serverWithGoogle(t);
  const [one, two] = await Promise.all([
    signedInAs(server, signInWithGoogle(server)),
    signedInAs(server, signInWithGoogle(server)),
  ]);
  assert.equal(one.id, two.id);
  assert.equal(countRows(server, 'households'), 1);
});
