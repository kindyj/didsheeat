import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';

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
