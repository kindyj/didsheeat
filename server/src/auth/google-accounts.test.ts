import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { householdSchema, sessionReplySchema } from '@didsheeat/shared';

import { addCaregiver, mailedToken } from '../testing/caregivers.ts';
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

/** Ada's account with a password, a session of it, and no mail yet but what signing up sent. */
async function serverWithAdasPassword(t: TestContext) {
  const { server } = await serverWithGoogle(t);
  await signUpAndConfirm(server);
  const before = await signedInAs(server, post(server, '/sign-in', ADA));
  server.mail.sent.length = 0;
  return { server, before };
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

test('a caregiver who signed up with Google can add a password, until Google joins again', async (t) => {
  const { server } = await serverWithGoogle(t);
  const { id } = await signedInAs(server, signInWithGoogle(server));

  await setPassword(server, ADA.password);

  assert.equal((await signedInAs(server, post(server, '/sign-in', ADA))).id, id);
  assert.equal((await signedInAs(server, signInWithGoogle(server))).id, id);
  assert.equal((await post(server, '/sign-in', ADA)).status, 401);
  assert.match(server.mail.sent.at(-1)?.subject ?? '', /Google sign-in was added/);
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

test('joining an account ends its password, which then answers as a wrong one does', async (t) => {
  const { server } = await serverWithAdasPassword(t);
  const wrong = await post(server, '/sign-in', { ...ADA, password: 'wrong' });

  await signedInAs(server, signInWithGoogle(server));

  const old = await post(server, '/sign-in', ADA);
  assert.equal(old.status, 401);
  assert.deepEqual(await old.json(), await wrong.json());
});

test('joining an account ends every session it had, and starts one', async (t) => {
  const { server, before } = await serverWithAdasPassword(t);
  const another = await signedInAs(server, post(server, '/sign-in', ADA));

  await signedInAs(server, signInWithGoogle(server));

  for (const { token } of [before, another]) {
    assert.equal((await server.api('GET', '/household', { token })).status, 401);
  }
  assert.equal(countRows(server, 'sessions'), 1);
});

test('joining an account mails its address a notice, with no link in it', async (t) => {
  const { server } = await serverWithAdasPassword(t);

  await signedInAs(server, signInWithGoogle(server));

  const [notice, ...others] = server.mail.sent;
  assert.deepEqual(others, []);
  assert.equal(notice?.to, ADA.email);
  assert.equal(notice.subject, 'Google sign-in was added to your Did She Eat account');
  assert.match(notice.text, /old password no longer works/);
  assert.match(notice.text, /other devices were signed out/);
  assert.match(notice.text, /set a new password with “Forgot your password\?” on the sign-in page/);
  assert.match(notice.text, /^If this was not you, write to contact@didsheeat\.com\.$/m);
  assert.deepEqual(notice.text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g), ['contact@didsheeat.com']);
  assert.doesNotMatch(notice.text, /https?:|token/);
});

test('a notice that cannot be sent is logged without the address, and the join stands', async (t) => {
  const { server, before } = await serverWithAdasPassword(t);
  server.mail.send = async () => {
    throw new Error('mail is down');
  };

  const joined = await signedInAs(server, signInWithGoogle(server));

  assert.equal(joined.id, before.id);
  assert.equal(countRows(server, 'google_identities'), 1);
  assert.equal((await post(server, '/sign-in', ADA)).status, 401);
  assert.deepEqual(server.logged_errors.map(String), ['Error: mail is down']);
});

test('signing in does not wait for the notice', { timeout: 10_000 }, async (t) => {
  const { server, before } = await serverWithAdasPassword(t);
  server.mail.send = () => new Promise(() => {});

  assert.equal((await signedInAs(server, signInWithGoogle(server))).id, before.id);
});

test('a join that fails mails nothing', async (t) => {
  const { server } = await serverWithAdasPassword(t);
  server.database.interrupt(/^INSERT INTO sessions/, () => {
    throw new Error('the disk is full');
  });

  assert.equal((await signInWithGoogle(server)).status, 500);

  assert.deepEqual(server.mail.sent, []);
});

test('a later Google sign-in changes nothing in the account and mails nothing', async (t) => {
  const { server } = await serverWithAdasPassword(t);
  const joined = await signedInAs(server, signInWithGoogle(server));
  const rows = () =>
    ['caregivers', 'google_identities'].map((table) =>
      server.database.all(`SELECT * FROM ${table}`),
    );
  const after_joining = rows();
  server.mail.sent.length = 0;

  await signedInAs(server, signInWithGoogle(server));

  assert.deepEqual(rows(), after_joining);
  assert.equal((await server.api('GET', '/household', joined)).status, 200);
  assert.deepEqual(server.mail.sent, []);
});

test('joining an account leaves the others in its household as they were', async (t) => {
  const { server } = await serverWithAdasPassword(t);
  const [household] = server.database.all('SELECT id FROM households');
  const bob = addCaregiver(server, 'bob@example.com', String(household?.id));
  const bobsRow = () => server.database.get('SELECT * FROM caregivers WHERE id = ?', bob.id);
  const before = bobsRow();

  await signedInAs(server, signInWithGoogle(server));

  assert.deepEqual(bobsRow(), before);
  assert.equal((await bob.api('GET', '/household')).status, 200);
});

test('after joining, a password can be set by mail', async (t) => {
  const { server, before } = await serverWithAdasPassword(t);
  await signedInAs(server, signInWithGoogle(server));

  await setPassword(server, 'ada-password-2');

  const credentials = { ...ADA, password: 'ada-password-2' };
  assert.equal((await signedInAs(server, post(server, '/sign-in', credentials))).id, before.id);
});

test('after joining, the account can be deleted', async (t) => {
  const { server } = await serverWithAdasPassword(t);
  const { token } = await signedInAs(server, signInWithGoogle(server));

  assert.equal((await server.api('DELETE', '/account', { token })).status, 204);

  for (const table of ['caregivers', 'households', 'google_identities', 'sessions']) {
    assert.equal(countRows(server, table), 0, table);
  }
});
