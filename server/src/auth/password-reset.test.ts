import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import type { Mail } from '../ports/index.ts';
import { addCaregiver, mailedToken } from '../testing/caregivers.ts';
import { startTestServer, TEST_PUBLIC_URL, type TestServer } from '../testing/test-server.ts';
import { TOKEN_LIFETIMES_SECS } from './tokens.ts';

const EMAIL = 'ada@example.test';

async function serverWithAda(t: TestContext) {
  const server = await startTestServer();
  t.after(server.stop);
  return { server, ada: addCaregiver(server, EMAIL) };
}

async function askForReset(server: TestServer) {
  const response = await server.api('POST', '/password-reset', { body: { email: EMAIL } });
  assert.equal(response.status, 204);
  return mailedToken(server, EMAIL);
}

function setPassword(server: TestServer, token: string, password: string) {
  return server.api('POST', '/password-reset/confirm', { body: { token, password } });
}

test('a reset link sets the password and ends every session', async (t) => {
  const { server, ada } = await serverWithAda(t);
  const token = await askForReset(server);
  const link = `${TEST_PUBLIC_URL}/reset-password#token=${token}`;
  assert.ok(server.mail.sent[0]?.text.includes(link));

  assert.equal((await setPassword(server, token, 'new-password')).status, 204);

  assert.equal((await ada.api('GET', '/household')).status, 401);
  const body = { email: EMAIL, password: 'new-password' };
  assert.equal((await server.api('POST', '/sign-in', { body })).status, 200);
});

test('using one reset link ends it and every other one', async (t) => {
  const { server } = await serverWithAda(t);
  const first = await askForReset(server);
  const second = await askForReset(server);

  assert.equal((await setPassword(server, second, 'new-password')).status, 204);

  assert.equal((await setPassword(server, second, 'newer-password')).status, 400);
  assert.equal((await setPassword(server, first, 'newer-password')).status, 400);
});

test('a reset link sent twice at once is used once', async (t) => {
  const { server } = await serverWithAda(t);
  const token = await askForReset(server);

  const responses = await Promise.all([
    setPassword(server, token, 'password-one'),
    setPassword(server, token, 'password-two'),
  ]);

  assert.deepEqual(responses.map(({ status }) => status).sort(), [204, 400]);
});

test('a reset link expires', async (t) => {
  const { server } = await serverWithAda(t);
  const token = await askForReset(server);
  server.clock.advance(TOKEN_LIFETIMES_SECS.password_reset * 1000);
  assert.equal((await setPassword(server, token, 'new-password')).status, 400);
});

test('an unknown address gets the same answer, and no mail', async (t) => {
  const { server } = await serverWithAda(t);
  const response = await server.api('POST', '/password-reset', {
    body: { email: 'nobody@example.test' },
  });
  assert.equal(response.status, 204);
  assert.deepEqual(server.mail.sent, []);
});

test('mail that fails is logged, and the answer stays the same', async (t) => {
  const failing_mail: Mail = {
    async send() {
      throw new Error('mail is down');
    },
  };
  const server = await startTestServer({ mail: failing_mail });
  t.after(server.stop);
  addCaregiver(server, EMAIL);

  const response = await server.api('POST', '/password-reset', { body: { email: EMAIL } });

  assert.equal(response.status, 204);
  assert.match(String(server.logged_errors[0]), /mail is down/);
});
