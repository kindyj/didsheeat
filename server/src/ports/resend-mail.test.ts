import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { inspect } from 'node:util';

import { addCaregiver } from '../testing/caregivers.ts';
import { startTestServer, TEST_PUBLIC_URL } from '../testing/test-server.ts';
import { resendMail } from './resend-mail.ts';
import type { SendRequest } from './send-request.ts';

const API_KEY = 're_not_a_key';
const FROM = 'Did She Eat <no-reply@mail.example.com>';
const ADA = { email: 'ada@example.com', password: 'ada-password-1' };
const MESSAGE = { to: ADA.email, subject: 'Hello', text: 'Hello\n' };

const accept: SendRequest = async () => Response.json({ id: 'an-id' });

/** The whole app sending through Resend, with `answer` in place of the network. */
async function startServer(t: TestContext, answer: SendRequest) {
  const requests: { url: string; init: RequestInit }[] = [];
  const mail = resendMail({
    api_key: API_KEY,
    from: FROM,
    sendRequest: (url, init) => {
      requests.push({ url, init });
      return answer(url, init);
    },
  });
  const server = await startTestServer({ mail });
  t.after(() => server.stop());
  return { server, requests };
}

type Started = Awaited<ReturnType<typeof startServer>>;

const MAILS = [
  {
    name: 'a sign-up confirmation',
    to: ADA.email,
    subject: 'Confirm your email address for Did She Eat',
    path: '/confirm-email',
    ask: ({ server }: Started) => server.api('POST', '/sign-up', { body: ADA }),
  },
  {
    name: 'a password reset',
    to: ADA.email,
    subject: 'Choose a new password for Did She Eat',
    path: '/reset-password',
    ask: ({ server }: Started) => {
      addCaregiver(server, ADA.email);
      return server.api('POST', '/password-reset', { body: { email: ADA.email } });
    },
  },
  {
    name: 'an invitation',
    to: 'bob@example.com',
    subject: 'You are invited to a household on Did She Eat',
    path: '/accept-invitation',
    ask: ({ server }: Started) =>
      addCaregiver(server, ADA.email).api('POST', '/household/invitations', {
        email: 'bob@example.com',
      }),
  },
];

for (const { name, to, subject, path, ask } of MAILS) {
  test(`sends ${name} as Resend's API expects it`, async (t) => {
    const started = await startServer(t, accept);

    assert.equal((await ask(started)).status, 204);

    assert.equal(started.requests.length, 1);
    const [{ url, init } = assert.fail()] = started.requests;
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(init.method, 'POST');
    assert.deepEqual(init.headers, {
      authorization: `Bearer ${API_KEY}`,
      'content-type': 'application/json',
      'user-agent': 'didsheeat',
    });
    const { text, ...fields } = JSON.parse(String(init.body));
    assert.deepEqual(fields, { from: FROM, to, subject });
    assert.ok(text.includes(`${TEST_PUBLIC_URL}${path}#token=`));
    assert.ok(!String(init.body).includes(API_KEY));
  });
}

/** Everything a log could show of an error, its cause and hidden properties included. */
const everythingIn = (error: unknown) => inspect(error, { depth: null, showHidden: true });

const FAILURES: { name: string; answer: SendRequest; message: string }[] = [
  {
    name: 'a refusal',
    answer: async () =>
      Response.json(
        { statusCode: 403, name: 'validation_error', message: `${API_KEY} for ${ADA.email}` },
        { status: 403 },
      ),
    message: 'Mail was not sent: Resend answered 403 (validation_error).',
  },
  {
    name: 'an answer that is not JSON',
    answer: async () => new Response(`<p>${API_KEY}</p>`, { status: 502 }),
    message: 'Mail was not sent: Resend answered 502 (no reason given).',
  },
  {
    name: 'a network error',
    answer: async () => {
      const cause = Object.assign(new Error(`lookup for ${API_KEY}`), { code: 'ENOTFOUND' });
      throw new TypeError(`fetch failed ${API_KEY}`, { cause });
    },
    message: 'Mail was not sent: Resend could not be reached (ENOTFOUND).',
  },
  {
    name: 'no answer in time',
    answer: async () => {
      throw new DOMException(`timed out ${API_KEY}`, 'TimeoutError');
    },
    message: 'Mail was not sent: Resend could not be reached (TimeoutError).',
  },
];

for (const { name, answer, message } of FAILURES) {
  test(`${name} is thrown without the key or the recipient`, async () => {
    const mail = resendMail({ api_key: API_KEY, from: FROM, sendRequest: answer });
    await assert.rejects(mail.send(MESSAGE), (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, message);
      assert.ok(!everythingIn(error).includes(API_KEY));
      assert.ok(!everythingIn(error).includes(ADA.email));
      return true;
    });
  });

  test(`${name} leaves the answers the same whoever has the address, and is logged`, async (t) => {
    const { server, requests } = await startServer(t, answer);
    addCaregiver(server, ADA.email);
    const reply = async (path: string, body: unknown) => {
      const response = await server.api('POST', path, { body });
      return { status: response.status, text: await response.text() };
    };
    const other = { ...ADA, email: 'bob@example.com' };

    const sign_up = await reply('/sign-up', ADA);
    assert.deepEqual(sign_up, await reply('/sign-up', other));
    assert.deepEqual(sign_up, {
      status: 500,
      text: JSON.stringify({ error: 'Something went wrong. Try again.' }),
    });
    const reset = await reply('/password-reset', { email: ADA.email });
    assert.deepEqual(reset, await reply('/password-reset', { email: other.email }));
    assert.deepEqual(reset, { status: 204, text: '' });

    assert.equal(requests.length, 3);
    assert.equal(server.logged_errors.length, 3);
    assert.ok(!everythingIn(server.logged_errors).includes(API_KEY));
  });
}

test('puts a time limit on the request', async () => {
  let signal: AbortSignal | null | undefined;
  const sendRequest: SendRequest = async (_url, init) => {
    signal = init.signal;
    return Response.json({ id: 'an-id' });
  };
  await resendMail({ api_key: API_KEY, from: FROM, sendRequest }).send(MESSAGE);
  assert.ok(signal instanceof AbortSignal);
});
