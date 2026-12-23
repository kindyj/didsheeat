import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';

import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { startTestServer } from './testing/test-server.ts';

test('serves the web export, with its page for every path that is not a file', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  assert.equal(await (await server.request('/file.txt')).text(), 'a file\n');
  for (const path of ['/', '/some/screen']) {
    const response = await server.request(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
    assert.equal(await response.text(), '<title>page</title>\n');
  }
});

test('no request made by the page Google sends the browser back to names its address', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  for (const query of ['', '?code=a-code&state=a-state', '?error=access_denied']) {
    const response = await server.request(`${GOOGLE_RETURN_PATH}${query}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(await response.text(), '<title>page</title>\n');
  }
});

test('answers an unknown API path with JSON, not the page', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/api/nothing-here');

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'Not found.' });
});

test("answers a malformed path as the caller's mistake, and logs nothing", async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/%E0%A4%A');

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Something went wrong. Try again.' });
  assert.deepEqual(server.logged_errors, []);
});

const API_ANSWERS: { name: string; path: string; init?: RequestInit; status: number }[] = [
  { name: 'the health check', path: '/api/health', status: 200 },
  { name: 'an unknown path', path: '/api/nothing-here', status: 404 },
  { name: 'a malformed path', path: '/api/babies/%E0%A4%A', status: 400 },
  { name: 'a signed-out request', path: '/api/household', status: 401 },
  {
    name: 'a body that does not parse',
    path: '/api/sign-in',
    init: { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' },
    status: 400,
  },
];

for (const { name, path, init, status } of API_ANSWERS) {
  test(`says no-store on the answer to ${name}`, async (t) => {
    const server = await startTestServer();
    t.after(server.stop);

    const response = await server.request(path, init);

    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
}

test('says no-store when a route throws', async (t) => {
  const closed_database = openSqliteDatabase(':memory:');
  closed_database.close();
  const server = await startTestServer({ database: closed_database });
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('says of each part of the website how long it may be kept', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  for (const [path, rule] of [
    ['/', 'no-cache'],
    ['/some/screen', 'no-cache'],
    ['/manifest.webmanifest', 'no-cache'],
    ['/app-shell-worker.js', 'no-store'],
    ['/file.txt', 'public, max-age=0'],
  ] as const) {
    const response = await server.request(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('cache-control'), rule, path);
  }
});
