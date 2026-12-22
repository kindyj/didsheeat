import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspect } from 'node:util';

import { googleHttp } from './google-http.ts';
import type { SendRequest } from './send-request.ts';

const CLIENT = {
  client_id: '1234567890-abc123.apps.googleusercontent.com',
  client_secret: 'not-a-google-client-secret',
};
const GRANT = {
  code: '4/a-code-from-google',
  code_verifier: 'a-verifier-made-by-the-website',
  redirect_uri: 'https://example.com/google-sign-in',
};
const SIGNING_KEY = { kid: 'key-1', kty: 'RSA', alg: 'RS256', use: 'sig', n: 'AQAB', e: 'AQAB' };
const PUBLISHED_KEY = { kid: 'key-1', n: 'AQAB', e: 'AQAB' };

/** Google over HTTP, with `answer` in place of the network. */
function connect(answer: SendRequest) {
  const requests: { url: string; init: RequestInit }[] = [];
  const google = googleHttp({
    ...CLIENT,
    sendRequest: (url, init) => {
      requests.push({ url, init });
      return answer(url, init);
    },
  });
  return { google, requests };
}

test('trades a code for an id token as Google documents it, and keeps nothing else', async () => {
  const { google, requests } = connect(async () =>
    Response.json({ id_token: 'an.id.token', access_token: 'unused', expires_in: 3599 }),
  );

  assert.equal(await google.exchangeCode(GRANT), 'an.id.token');

  const [{ url, init } = assert.fail()] = requests;
  assert.equal(url, 'https://oauth2.googleapis.com/token');
  assert.equal(init.method, 'POST');
  assert.ok(init.body instanceof URLSearchParams);
  assert.deepEqual(Object.fromEntries(init.body), {
    ...CLIENT,
    ...GRANT,
    grant_type: 'authorization_code',
  });
});

for (const [name, headers, max_age_secs] of [
  ['the age it names', { 'cache-control': 'public, max-age=19116, must-revalidate' }, 19116],
  ['less the time a cache has held it', { 'cache-control': 'max-age=100', age: '40' }, 60],
  ['nothing when it is older than that', { 'cache-control': 'max-age=100', age: '400' }, 0],
  ['nothing when it names no age', {}, 0],
  ['nothing when it may not be kept', { 'cache-control': 'no-store, max-age=100' }, 0],
] as const) {
  test(`reads the key set, to be kept for ${name}`, async () => {
    const { google, requests } = connect(async () =>
      Response.json({ keys: [SIGNING_KEY] }, { headers }),
    );
    assert.deepEqual(await google.fetchKeySet(), { keys: [PUBLISHED_KEY], max_age_secs });
    assert.equal(requests[0]?.url, 'https://www.googleapis.com/oauth2/v3/certs');
  });
}

test('leaves out a key that is not for RS256 signatures', async () => {
  const others = [{ alg: 'HS256' }, { kty: 'oct' }, { use: 'enc' }, { kid: undefined }];
  const keys = [...others.map((change) => ({ ...SIGNING_KEY, ...change })), SIGNING_KEY];
  const { google } = connect(async () => Response.json({ keys }));
  assert.deepEqual((await google.fetchKeySet()).keys, [PUBLISHED_KEY]);
});

test('a code Google refuses gives no id token', async () => {
  const { google } = connect(async () =>
    Response.json({ error: 'invalid_grant', error_description: 'Bad Request' }, { status: 400 }),
  );
  assert.equal(await google.exchangeCode(GRANT), undefined);
});

const everythingIn = (error: unknown) => inspect(error, { depth: null, showHidden: true });
const LEAK = Object.values({ ...CLIENT, ...GRANT }).join(' ');

const FAILURES: { name: string; answer: SendRequest; reason: string }[] = [
  {
    name: 'a refusal of this server',
    answer: async () =>
      Response.json({ error: 'invalid_client', error_description: LEAK }, { status: 401 }),
    reason: 'it answered 401 (invalid_client)',
  },
  {
    name: 'an answer that is not JSON',
    answer: async () => new Response(`<p>${LEAK}</p>`, { status: 502 }),
    reason: 'it answered 502 (no reason given)',
  },
  {
    name: 'a success that is not JSON',
    answer: async () => new Response(`<p>${LEAK}</p>`),
    reason: 'its answer could not be read',
  },
  {
    name: 'a success without what was asked for',
    answer: async () => Response.json({ [LEAK]: LEAK }),
    reason: 'its answer could not be read',
  },
  {
    name: 'a network error',
    answer: async () => {
      const cause = Object.assign(new Error(LEAK), { code: 'ENOTFOUND' });
      throw new TypeError(`fetch failed ${LEAK}`, { cause });
    },
    reason: 'it could not be reached (ENOTFOUND)',
  },
  {
    name: 'no answer in time',
    answer: async () => {
      throw new DOMException(LEAK, 'TimeoutError');
    },
    reason: 'it could not be reached (TimeoutError)',
  },
];

const CALLS = {
  'a code': (answer: SendRequest) => connect(answer).google.exchangeCode(GRANT),
  'the key set': (answer: SendRequest) => connect(answer).google.fetchKeySet(),
};

for (const [asked, call] of Object.entries(CALLS)) {
  for (const { name, answer, reason } of FAILURES) {
    test(`asking for ${asked}, ${name} is thrown without a secret in it`, async () => {
      await assert.rejects(call(answer), (error) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, `Google could not be used: ${reason}.`);
        assert.ok(!('status' in error));
        for (const secret of [CLIENT.client_secret, GRANT.code, GRANT.code_verifier]) {
          assert.ok(!everythingIn(error).includes(secret));
        }
        return true;
      });
    });
  }

  test(`asking for ${asked} has a time limit and follows no redirect`, async () => {
    let sent: RequestInit = {};
    const answer: SendRequest = async (_url, init) => {
      sent = init;
      return Response.json({ id_token: 'an.id.token', keys: [SIGNING_KEY] });
    };
    await call(answer);
    assert.ok(sent.signal instanceof AbortSignal);
    assert.equal(sent.redirect, 'error');
  });
}
