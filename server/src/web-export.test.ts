import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startTestServer } from './testing/test-server.ts';

test('the worker and the manifest are sent as what they are', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  for (const [path, type] of [
    ['/app-shell-worker.js', 'text/javascript; charset=utf-8'],
    ['/manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
    ['/', 'text/html; charset=utf-8'],
    ['/some/screen', 'text/html; charset=utf-8'],
  ] as const) {
    const response = await server.request(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-type'), type, path);
  }
});

test('a file the build does not have is not answered with the page', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  for (const path of [
    '/sw.js',
    '/service-worker.js',
    '/manifest.json',
    '/other/manifest.webmanifest',
    '/_expo/static/js/web/entry-0123.js',
    '/icon-192.png',
  ]) {
    const response = await server.request(path);
    assert.equal(response.status, 404, path);
    assert.match(response.headers.get('content-type') ?? '', /^application\/json/, path);
    assert.equal(response.headers.get('cache-control'), 'no-store', path);
    assert.deepEqual(await response.json(), { error: 'Not found.' });
  }
  assert.deepEqual(server.logged_errors, []);
});

test('a dot earlier in a path does not make it a file', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);
  assert.equal((await server.request('/v1.2/screen')).status, 200);
});
