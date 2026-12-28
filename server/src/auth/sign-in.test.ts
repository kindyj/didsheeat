import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { householdSchema, sessionReplySchema } from '@didsheeat/shared';

import { mailedToken } from '../testing/caregivers.ts';
import { GOOGLE_SIGN_IN, standInGoogle } from '../testing/google.ts';
import { startTestServer, TEST_PUBLIC_URL } from '../testing/test-server.ts';
import { ATTEMPT_LIMITS } from './attempts.ts';
import { TOKEN_LIFETIMES_SECS } from './tokens.ts';

const ADA = { email: 'ada@example.test', password: 'ada-password-1' };

async function serverFor(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  return server;
}

async function serverWithAda(t: TestContext) {
  const server = await serverFor(t);
  assert.equal((await server.api('POST', '/sign-up', { body: ADA })).status, 204);
  const token = mailedToken(server, ADA.email);
  assert.equal((await server.api('POST', '/sign-up/confirm', { body: { token } })).status, 204);
  return server;
}

test('signing up, confirming and signing in gives a caregiver in a household of their own', async (t) => {
  const server = await serverFor(t);

  const sign_up = await server.api('POST', '/sign-up', {
    body: { ...ADA, email: ' Ada@Example.TEST' },
  });
  assert.equal(sign_up.status, 204);
  assert.equal((await server.api('POST', '/sign-in', { body: ADA })).status, 401);

  const token = mailedToken(server, ADA.email);
  assert.ok(server.mail.sent[0]?.text.includes(`${TEST_PUBLIC_URL}/confirm-email#token=${token}`));
  assert.equal((await server.api('POST', '/sign-up/confirm', { body: { token } })).status, 204);

  const sign_in = await server.api('POST', '/sign-in', { body: ADA });
  assert.equal(sign_in.status, 200);
  const session = sessionReplySchema.parse(await sign_in.json());
  const household = householdSchema.parse(
    await (await server.api('GET', '/household', session)).json(),
  );
  assert.equal(household.display_units, 'metric');
  assert.deepEqual(
    household.caregivers.map(({ email }) => email),
    [ADA.email],
  );
  assert.equal(household.caregivers[0]?.id, household.signed_in_caregiver_id);
});

test('a confirmation link works once, and not after it has expired', async (t) => {
  const server = await serverWithAda(t);
  const used = { token: mailedToken(server, ADA.email) };
  assert.equal((await server.api('POST', '/sign-up/confirm', { body: used })).status, 400);

  await server.api('POST', '/sign-up', { body: { ...ADA, email: 'bob@example.test' } });
  const late = { token: mailedToken(server, 'bob@example.test') };
  server.clock.advance(TOKEN_LIFETIMES_SECS.sign_up * 1000);
  assert.equal((await server.api('POST', '/sign-up/confirm', { body: late })).status, 400);
});

test('of two sign-ups with one address, the confirmed one sets the password', async (t) => {
  const server = await serverFor(t);
  await server.api('POST', '/sign-up', { body: ADA });
  const first = mailedToken(server, ADA.email);
  await server.api('POST', '/sign-up', { body: { ...ADA, password: 'another-password' } });
  const second = mailedToken(server, ADA.email);

  await server.api('POST', '/sign-up/confirm', { body: { token: first } });

  assert.equal((await server.api('POST', '/sign-in', { body: ADA })).status, 200);
  const late = await server.api('POST', '/sign-up/confirm', { body: { token: second } });
  assert.equal(late.status, 400);
});

test('signing up again with a confirmed address answers the same and changes nothing', async (t) => {
  const server = await serverWithAda(t);

  const again = await server.api('POST', '/sign-up', {
    body: { ...ADA, password: 'new-password' },
  });

  assert.equal(again.status, 204);
  assert.equal(server.mail.sent.length, 2);
  assert.match(server.mail.sent[1]?.text ?? '', /already have an account/);
  assert.doesNotMatch(server.mail.sent[1]?.text ?? '', /token/);
  assert.equal((await server.api('POST', '/sign-in', { body: ADA })).status, 200);
});

test('a wrong password and an unknown address get the same answer', async (t) => {
  const server = await serverWithAda(t);
  const wrong = await server.api('POST', '/sign-in', { body: { ...ADA, password: 'wrong' } });
  const unknown = await server.api('POST', '/sign-in', {
    body: { ...ADA, email: 'nobody@example.test' },
  });

  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await wrong.json(), await unknown.json());
});

test('the database holds neither a password nor a token', async (t) => {
  const server = await serverWithAda(t);
  const confirmation_token = mailedToken(server, ADA.email);
  const session = sessionReplySchema.parse(
    await (await server.api('POST', '/sign-in', { body: ADA })).json(),
  );
  await server.api('POST', '/password-reset', { body: { email: ADA.email } });

  const invited = 'bob@example.test';
  await server.api('POST', '/household/invitations', {
    token: session.token,
    body: { email: invited },
  });

  const tables = ['sign_ups', 'caregivers', 'sessions', 'password_resets', 'invitations'];
  const stored = JSON.stringify(
    tables.map((table) => server.database.all(`SELECT * FROM ${table}`)),
  );
  assert.match(stored, /token_hash/);
  const reset_token = mailedToken(server, ADA.email);
  const invitation_token = mailedToken(server, invited);
  const tokens = [session.token, confirmation_token, reset_token, invitation_token];
  for (const secret of [ADA.password, ...tokens]) {
    assert.ok(!stored.includes(secret));
  }
});

test('signing in fails when the password changes while it is being checked', async (t) => {
  const server = await serverWithAda(t);
  const { database } = server;
  database.interrupt(/^SELECT id, password_hash/, () => {
    database.run("UPDATE caregivers SET password_hash = 'changed'");
  });

  assert.equal((await server.api('POST', '/sign-in', { body: ADA })).status, 401);
  assert.deepEqual(database.all('SELECT * FROM sessions'), []);
});

test('signing out ends that session only', async (t) => {
  const server = await serverWithAda(t);
  const signIn = async () =>
    sessionReplySchema.parse(await (await server.api('POST', '/sign-in', { body: ADA })).json());
  const phone = await signIn();
  const laptop = await signIn();

  assert.equal((await server.api('POST', '/sign-out', phone)).status, 204);

  assert.equal((await server.api('GET', '/household', phone)).status, 401);
  assert.equal((await server.api('GET', '/household', laptop)).status, 200);
});

test('a session ends when it expires', async (t) => {
  const server = await serverWithAda(t);
  const sign_in = await server.api('POST', '/sign-in', { body: ADA });
  const { token, expires_at_ms } = sessionReplySchema.parse(await sign_in.json());

  server.clock.advance(expires_at_ms - server.clock.now().getTime() - 1);
  assert.equal((await server.api('GET', '/household', { token })).status, 200);
  server.clock.advance(1);
  assert.equal((await server.api('GET', '/household', { token })).status, 401);
});

test('refuses a body that is not what the route takes', async (t) => {
  const server = await serverFor(t);
  const short = await server.api('POST', '/sign-up', { body: { ...ADA, password: 'short' } });
  assert.equal(short.status, 400);
  assert.match(JSON.stringify(await short.json()), /password/);
  assert.equal((await server.api('POST', '/sign-in')).status, 400);
  assert.deepEqual(server.logged_errors, []);
});

const LIMITED_ROUTES = [
  { kind: 'sign_in', path: '/sign-in', body: { ...ADA, password: 'wrong' }, status: 401 },
  { kind: 'sign_in', path: '/sign-in/google', body: GOOGLE_SIGN_IN, status: 401 },
  { kind: 'sign_up', path: '/sign-up', body: ADA, status: 204 },
  { kind: 'password_reset', path: '/password-reset', body: { email: ADA.email }, status: 204 },
  {
    kind: 'password_reset',
    path: '/password-reset/confirm',
    body: { token: 'unknown', password: 'new-password' },
    status: 400,
  },
] as const;

for (const { kind, path, body, status } of LIMITED_ROUTES) {
  test(`${path} is limited for each visitor address`, async (t) => {
    const google = { ...standInGoogle(), exchangeCode: async () => undefined };
    const server = await startTestServer({ google }, { visitor_header: 'x-visitor' });
    t.after(server.stop);
    const send = (address: string) =>
      server.api('POST', path, { body, headers: { 'x-visitor': address } });
    const { max_attempts, window_secs } = ATTEMPT_LIMITS[kind];

    for (let made = 0; made < max_attempts; made += 1) {
      assert.equal((await send('192.0.2.1')).status, status);
    }
    const refused = await send('192.0.2.1');
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get('retry-after'), String(window_secs));
    assert.equal((await send('192.0.2.2')).status, status);
    server.clock.advance(window_secs * 1000);
    assert.equal((await send('192.0.2.1')).status, status);
  });
}

test('signing in with a password and with Google spend one allowance', async (t) => {
  const google = { ...standInGoogle(), exchangeCode: async () => undefined };
  const server = await startTestServer({ google });
  t.after(server.stop);
  for (let made = 0; made < ATTEMPT_LIMITS.sign_in.max_attempts; made += 1) {
    await server.api('POST', '/sign-in/google', { body: GOOGLE_SIGN_IN });
  }
  assert.equal((await server.api('POST', '/sign-in', { body: ADA })).status, 429);
});
