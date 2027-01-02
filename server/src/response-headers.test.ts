import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { GOOGLE_RETURN_PATH } from '@didsheeat/shared';

import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { newTestFolder } from './testing/test-folder.ts';
import { startTestServer } from './testing/test-server.ts';

const POLICY_OF_A_PAGE_WITHOUT_STYLES =
  "default-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

const STANDARD_HEADERS = {
  'content-security-policy': POLICY_OF_A_PAGE_WITHOUT_STYLES,
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

/** What an answer says under each of the names of the standard headers. */
function standardHeadersOf({ headers }: Response) {
  return Object.fromEntries(
    Object.keys(STANDARD_HEADERS).map((name) => [name, headers.get(name)] as const),
  );
}

const ANSWERS: { name: string; path: string; init?: RequestInit; status: number }[] = [
  { name: 'the page', path: '/', status: 200 },
  { name: 'the page for a screen', path: '/some/screen', status: 200 },
  { name: 'the page Google returns to', path: `${GOOGLE_RETURN_PATH}?code=a-code`, status: 200 },
  { name: 'a static file', path: '/file.txt', status: 200 },
  { name: 'the service worker', path: '/app-shell-worker.js', status: 200 },
  { name: 'a folder of the website', path: '/folder', status: 200 },
  { name: 'a missing file', path: '/missing.js', status: 404 },
  { name: 'a malformed path', path: '/%E0%A4%A', status: 400 },
  { name: 'a form sent to the website', path: '/', init: { method: 'POST' }, status: 404 },
  { name: 'the methods of the website', path: '/', init: { method: 'OPTIONS' }, status: 200 },
  { name: 'an API route', path: '/api/health', status: 200 },
  { name: 'a missing API route', path: '/api/nothing-here', status: 404 },
  { name: 'a signed-out request', path: '/api/household', status: 401 },
  {
    name: 'a body that does not parse',
    path: '/api/sign-in',
    init: { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' },
    status: 400,
  },
];

for (const { name, path, init, status } of ANSWERS) {
  test(`the standard headers are on the answer for ${name}`, async (t) => {
    const server = await startTestServer();
    t.after(server.stop);

    const response = await server.request(path, { redirect: 'manual', ...init });

    assert.equal(response.status, status);
    assert.deepEqual(standardHeadersOf(response), STANDARD_HEADERS);
  });
}

test('the standard headers are on an answer that ends in an error', async (t) => {
  const closed_database = openSqliteDatabase(':memory:');
  closed_database.close();
  const server = await startTestServer({ database: closed_database });
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 500);
  assert.deepEqual(standardHeadersOf(response), STANDARD_HEADERS);
});

test('the standard headers are on a request the origin check refuses', async (t) => {
  const origin_check = { secrets: ['not-a-real-secret-'.repeat(2)], is_report_only: false };
  const server = await startTestServer({}, { origin_check });
  t.after(server.stop);

  for (const path of ['/', '/file.txt', '/api/household']) {
    const response = await server.request(path);
    assert.equal(response.status, 403);
    assert.deepEqual(standardHeadersOf(response), STANDARD_HEADERS);
  }
});

test('the standard headers are on a file the browser already has', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);
  const etag = (await server.request('/file.txt')).headers.get('etag') ?? '';

  // Without the second header, fetch adds one that asks for the whole file.
  const headers = { 'if-none-match': etag, 'cache-control': 'max-age=0' };
  const response = await server.request('/file.txt', { headers });

  assert.equal(response.status, 304);
  assert.deepEqual(standardHeadersOf(response), STANDARD_HEADERS);
});

test('a site opened over http does not ask for https', async (t) => {
  const server = await startTestServer({}, { public_url: 'http://127.0.0.1:3000' });
  t.after(server.stop);

  for (const path of ['/', '/file.txt', '/api/health']) {
    assert.deepEqual(standardHeadersOf(await server.request(path)), {
      ...STANDARD_HEADERS,
      'strict-transport-security': null,
    });
  }
});

/** The styles the policy allows by hash, when the website's page is the one given. */
async function hashesFor(t: TestContext, page: string) {
  const web_dir = await newTestFolder();
  await writeFile(join(web_dir, 'index.html'), page);
  const server = await startTestServer({}, { web_dir });
  t.after(server.stop);
  const response = await server.request('/');
  assert.equal(await response.text(), page);
  const policy = response.headers.get('content-security-policy') ?? '';
  return /style-src 'self' ([^;]+)/.exec(policy)?.[1]?.split(' ');
}

// The hashes here are from `printf 'a{color:red}' | openssl dgst -sha256 -binary | base64`.
const RED = "'sha256-6hWWMOcF+mJesSJGYhmK2lkIIEw9Xc5XKGLPVzh8yxs='";
const TWO_LINES = "'sha256-qCar8pRQiWlgDxN7Kk6boSJXmhcN4LB/65l3d2ZDO+g='";

test('each style in the page is allowed by the hash of its text', async (t) => {
  const page = '<style id="first">a{color:red}</style><p></p><STYLE>\na{}\n</STYLE>';
  assert.deepEqual(await hashesFor(t, page), [RED, TWO_LINES]);
});

test('a style is hashed with the line ends a browser reads', async (t) => {
  assert.deepEqual(await hashesFor(t, '<style>\r\na{}\r\n</style>'), [TWO_LINES]);
});
