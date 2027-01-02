import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { healthReplySchema } from '@didsheeat/shared';

import type { OriginSettings } from './origin-check.ts';
import { startTestServer, type TestServer } from './testing/test-server.ts';

const SECRET = 'not-a-real-secret-'.repeat(2);
const NEXT_SECRET = 'nor-is-the-next-one-'.repeat(2);

interface Asking {
  path: string;
  method?: string;
  headers?: [string, string][];
  body?: string;
}

async function ask(server: TestServer, { path, ...init }: Asking) {
  const response = await server.request(path, init);
  const cache = response.headers.get('cache-control');
  return { status: response.status, cache, body: await response.text() };
}

async function startWith(t: TestContext, origin_check?: OriginSettings) {
  const server = await startTestServer({}, { origin_check });
  t.after(server.stop);
  return server;
}

const JSON_BODY: [string, string][] = [['Content-Type', 'application/json']];

/** `fetch` joins two headers of one name as Node does when it reads two: with a comma and a space. */
const carrying = (...values: string[]) =>
  values.map((value): [string, string] => ['X-Origin-Auth', value]);

/** One of each kind of request, and how it is answered when it is let through. */
const REQUESTS: { name: string; asking: Asking; status: number }[] = [
  { name: 'the page', asking: { path: '/' }, status: 200 },
  { name: 'the page for a screen', asking: { path: '/some/screen' }, status: 200 },
  { name: 'a static file', asking: { path: '/file.txt' }, status: 200 },
  { name: 'a missing file', asking: { path: '/missing.js' }, status: 404 },
  { name: 'an API route', asking: { path: '/api/household' }, status: 401 },
  { name: 'an unknown API path', asking: { path: '/api/nothing-here' }, status: 404 },
  {
    name: 'a body that does not parse',
    asking: { path: '/api/sign-in', method: 'POST', headers: JSON_BODY, body: '{' },
    status: 400,
  },
];

const WRONG_HEADERS: { name: string; headers: [string, string][] }[] = [
  { name: 'no header', headers: [] },
  { name: 'an empty header', headers: carrying('') },
  { name: 'another value', headers: carrying(NEXT_SECRET) },
  { name: 'a value cut short', headers: carrying(SECRET.slice(0, -1)) },
  { name: 'a value too long', headers: carrying(`${SECRET}x`) },
  { name: 'the header twice', headers: carrying(SECRET, SECRET) },
  { name: 'a wrong header first', headers: carrying(NEXT_SECRET, SECRET) },
  { name: 'a wrong header last', headers: carrying(SECRET, NEXT_SECRET) },
];

const withHeaders = (asking: Asking, headers: [string, string][]): Asking => ({
  ...asking,
  headers: [...(asking.headers ?? []), ...headers],
});

for (const { name, asking, status } of REQUESTS) {
  test(`with no secret set, ${name} is answered with or without the header`, async (t) => {
    const server = await startWith(t);

    assert.equal((await ask(server, asking)).status, status);
    for (const { headers } of WRONG_HEADERS) {
      assert.equal((await ask(server, withHeaders(asking, headers))).status, status);
    }
  });

  test(`${name} is answered as before with the secret, and refused without it`, async (t) => {
    const without_check = await ask(await startWith(t), asking);
    const server = await startWith(t, { secrets: [SECRET], is_report_only: false });

    const let_through = await ask(server, withHeaders(asking, carrying(SECRET)));
    assert.equal(let_through.status, status);
    assert.deepEqual(let_through, without_check);

    for (const { name: wrong, headers } of WRONG_HEADERS) {
      assert.deepEqual(
        await ask(server, withHeaders(asking, headers)),
        { status: 403, cache: 'no-store', body: '{"error":"Refused."}' },
        wrong,
      );
    }
    assert.deepEqual(server.logged_errors, []);
  });
}

test('either of two secrets is enough', async (t) => {
  const server = await startWith(t, { secrets: [SECRET, NEXT_SECRET], is_report_only: false });

  for (const [value, status] of [
    [SECRET, 200],
    [NEXT_SECRET, 200],
    [`${SECRET},${NEXT_SECRET}`, 403],
  ] as const) {
    const answer = await ask(server, { path: '/', headers: carrying(value) });
    assert.equal(answer.status, status);
  }
});

test('a refusal waits for no body, and ends the connection', async (t) => {
  const server = await startWith(t, { secrets: [SECRET], is_report_only: false });
  const body = new ReadableStream({
    // The rest of the body never comes.
    start: (sending) => sending.enqueue(new TextEncoder().encode('{')),
  });

  const response = await server.request('/api/sign-in', {
    method: 'POST',
    headers: JSON_BODY,
    body,
    duplex: 'half',
    signal: AbortSignal.timeout(10_000),
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('connection'), 'close');
});

test('a refused request is no attempt at signing in', async (t) => {
  const server = await startWith(t, { secrets: [SECRET], is_report_only: false });
  const body = JSON.stringify({ email: 'nobody@example.com', password: 'not the password' });
  const asking = { path: '/api/sign-in', method: 'POST', headers: JSON_BODY, body };

  for (let sent = 0; sent < 40; sent += 1) {
    assert.equal((await ask(server, asking)).status, 403);
  }

  const answer = await ask(server, withHeaders(asking, carrying(SECRET)));
  assert.equal(answer.status, 401);
});

test('the health route answers without the header, and says nothing of the check', async (t) => {
  const without_check = await ask(await startWith(t), { path: '/api/health' });
  const server = await startWith(t, { secrets: [SECRET], is_report_only: false });

  for (const { headers } of [...WRONG_HEADERS, { headers: carrying(SECRET) }]) {
    assert.deepEqual(await ask(server, { path: '/api/health', headers }), without_check);
  }
  assert.equal(without_check.status, 200);
});

test('nothing but a GET of the health route goes without the header', async (t) => {
  const server = await startWith(t, { secrets: [SECRET], is_report_only: false });

  for (const [method, path] of [
    ['HEAD', '/api/health'],
    ['POST', '/api/health'],
    ['GET', '/api/health/'],
    ['GET', '/API/health'],
    ['GET', '/api/healthy'],
    ['GET', '/?/api/health'],
  ] as const) {
    assert.equal((await ask(server, { method, path })).status, 403, `${method} ${path}`);
  }
});

test('report mode refuses nothing, and the health route says what would have been', async (t) => {
  const server = await startWith(t, { secrets: [SECRET, NEXT_SECRET], is_report_only: true });
  const countNow = async () => {
    // Without the header, as the host asks. It is not counted.
    const { body } = await ask(server, { path: '/api/health' });
    return healthReplySchema.parse(JSON.parse(body)).requests_origin_check_would_refuse;
  };
  assert.equal(await countNow(), 0);

  for (const { asking, status } of REQUESTS) {
    for (const value of [SECRET, NEXT_SECRET]) {
      const sent = await ask(server, withHeaders(asking, carrying(value)));
      assert.equal(sent.status, status);
    }
  }
  assert.equal(await countNow(), 0);

  for (const { name, asking, status } of REQUESTS) {
    assert.equal((await ask(server, asking)).status, status, name);
  }
  assert.equal(await countNow(), REQUESTS.length);

  await ask(server, { path: '/', headers: carrying(SECRET, SECRET) });
  assert.equal(await countNow(), REQUESTS.length + 1);
});
