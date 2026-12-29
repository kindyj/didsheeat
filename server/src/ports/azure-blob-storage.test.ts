import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { inspect } from 'node:util';

import { blobStorageInMemory, TEST_CONTAINER } from '../testing/blob-storage.ts';
import { azureBlobStorage } from './azure-blob-storage.ts';
import { fixedClock } from './fixed-clock.ts';
import type { SendRequest } from './send-request.ts';
import { newTestFolder } from '../testing/test-folder.ts';

const NOW = '2026-01-02T03:04:05.000Z';
const clock = fixedClock(NOW);
const connect = (sendRequest: SendRequest, change = {}) =>
  azureBlobStorage({
    ...{ ...TEST_CONTAINER, clock, sendRequest },
    log_error: (error) => assert.fail(String(error)),
    ...change,
  });

async function scratchFile(t: TestContext, contents: string) {
  const folder = await newTestFolder();
  t.after(() => rm(folder, { recursive: true, maxRetries: 5 }));
  const path = join(folder, 'upload');
  await writeFile(path, contents);
  return { path };
}

test('a file is uploaded whole, and is then in the list with the time it was saved', async (t) => {
  const { path } = await scratchFile(t, 'some bytes');
  const blobs = blobStorageInMemory(clock.now);
  const storage = connect(blobs.sendRequest);

  assert.deepEqual(await storage.list(), []);
  await storage.upload('one.db', path);

  assert.deepEqual(await storage.list(), [
    { name: 'one.db', saved_at: new Date(NOW), size_bytes: 'some bytes'.length },
  ]);
  assert.equal(blobs.contents('one.db').toString(), 'some bytes');
});

test('a list that comes in several pages is read to its end', async () => {
  const blobs = blobStorageInMemory(clock.now, { page_size: 2 });
  const names = ['1.db', '2.db', '3.db', '4.db', '5.db'];
  for (const name of names) blobs.put(name, 1);
  const backups = await connect(blobs.sendRequest).list();
  assert.deepEqual(
    backups.map(({ name }) => name),
    names,
  );
});

test('a blob in the list that cannot be read is left out and counted, and the others are not', async () => {
  const time = '<Creation-Time>Fri, 02 Jan 2026 03:04:05 GMT</Creation-Time>';
  const size = '<Content-Length>9</Content-Length>';
  const blobs = [
    `<Name>no-size</Name>${time}`,
    `<Name>no-time</Name>${size}`,
    `<Name>bad-time</Name><Creation-Time>soon</Creation-Time>${size}`,
    `<Name></Name>${time}${size}`,
    `<Name>one.db</Name>${time}${size}`,
  ].map((blob) => `<Blob>${blob}</Blob>`);
  const logged: string[] = [];
  const storage = connect(
    storageAnswers(
      () =>
        new Response(`<EnumerationResults><Blobs>${blobs.join('')}</Blobs></EnumerationResults>`),
    ),
    { log_error: (error: unknown) => logged.push(String(error)) },
  );
  assert.deepEqual(await storage.list(), [
    { name: 'one.db', saved_at: new Date(NOW), size_bytes: 9 },
  ]);
  assert.deepEqual(logged, ['Error: Skipped 4 files in the backup storage: unreadable entry.']);
});

test('a backup is never uploaded over another', async (t) => {
  const { path } = await scratchFile(t, 'the first');
  const blobs = blobStorageInMemory(clock.now);
  const storage = connect(blobs.sendRequest);
  await storage.upload('one.db', path);
  await writeFile(path, 'the second');

  await assert.rejects(storage.upload('one.db', path), /answered 412 \(ConditionNotMet\)/);
  assert.equal(blobs.contents('one.db').toString(), 'the first');
});

test('a request under way ends when it is told to stop', async () => {
  const stopping = new AbortController();
  const storage = connect(
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason));
      }),
  );
  const listing = storage.list(stopping.signal);
  stopping.abort();
  await assert.rejects(listing, /it could not be reached/);
});

test('without a managed identity nothing is sent', async () => {
  const storage = connect(() => assert.fail('sent'), { identity_endpoint: undefined });
  await assert.rejects(storage.list(), /the web app has no managed identity/);
});

test('every request has a time limit and follows no redirect', async (t) => {
  const { path } = await scratchFile(t, 'some bytes');
  const blobs = blobStorageInMemory(clock.now);
  const sent: RequestInit[] = [];
  const storage = connect((url, init) => {
    sent.push(init);
    return blobs.sendRequest(url, init);
  });
  await storage.upload('one.db', path);
  await storage.list();
  assert.equal(sent.length, 4);
  for (const { redirect, signal } of sent) {
    assert.equal(redirect, 'error');
    assert.ok(signal instanceof AbortSignal);
  }
});

const TOKEN = 'a-token-to-keep-secret';
const LEAK = `${TOKEN} ${TEST_CONTAINER.identity_header}`;

/** The token service works, and the storage gives this answer. */
const storageAnswers =
  (answer: () => Response): SendRequest =>
  async (url) =>
    url.startsWith(TEST_CONTAINER.identity_endpoint)
      ? Response.json({ access_token: TOKEN })
      : answer();

const UNREADABLE = 'the answer holding its token could not be read (status 200, content type';

const FAILURES: { name: string; answer: SendRequest; reason: string }[] = [
  {
    name: 'a token service that refuses',
    answer: async () => new Response(LEAK, { status: 400 }),
    reason: 'asking for a token was answered 400',
  },
  {
    name: 'a token service that sends no token',
    answer: async () => Response.json({ [LEAK]: LEAK }),
    reason: `${UNREADABLE} application/json, access_token failed as invalid_type)`,
  },
  {
    name: 'a token service whose token is empty',
    answer: async () => Response.json({ access_token: '', [LEAK]: LEAK }),
    reason: `${UNREADABLE} application/json, access_token failed as too_small)`,
  },
  {
    name: 'a token service that sends no object',
    answer: async () => Response.json(LEAK),
    reason: `${UNREADABLE} application/json, the body failed as invalid_type)`,
  },
  {
    name: 'a token service that sends a web page',
    answer: async () =>
      new Response(LEAK, { headers: { 'content-type': 'text/html; charset=utf-8' } }),
    reason: `${UNREADABLE} text/html, reading its body failed with SyntaxError)`,
  },
  {
    name: 'a token service that names an odd content type',
    answer: async () =>
      new Response(LEAK, { status: 203, headers: { 'content-type': `text/${TOKEN}` } }),
    reason:
      'the answer holding its token could not be read (status 203, content type another, reading its body failed with SyntaxError)',
  },
  {
    name: 'a token service whose answer breaks off',
    answer: async () =>
      new Response(
        new ReadableStream({
          pull(controller) {
            const cause = Object.assign(new Error(LEAK), { code: 'UND_ERR_SOCKET' });
            controller.error(new TypeError(LEAK, { cause }));
          },
        }),
      ),
    reason: `${UNREADABLE} none, reading its body failed with UND_ERR_SOCKET)`,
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
    name: 'a role that does not allow it',
    answer: storageAnswers(
      () =>
        new Response(null, {
          status: 403,
          headers: { 'x-ms-error-code': 'AuthorizationPermissionMismatch' },
        }),
    ),
    reason: 'it answered 403 (AuthorizationPermissionMismatch)',
  },
  {
    name: 'a refusal with an odd reason',
    answer: storageAnswers(
      () => new Response(null, { status: 503, headers: { 'x-ms-error-code': LEAK } }),
    ),
    reason: 'it answered 503 (no reason given)',
  },
  {
    name: 'a list that is cut off',
    answer: storageAnswers(() => new Response(`<EnumerationResults><Blobs>${LEAK}`)),
    reason: 'its list could not be read',
  },
];

for (const { name, answer, reason } of FAILURES) {
  test(`${name} is thrown without a secret in it, never taken for "no backup"`, async () => {
    await assert.rejects(connect(answer).list(), (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, `Backup storage could not be used: ${reason}.`);
      const everything = inspect(error, { depth: null, showHidden: true });
      assert.ok(!everything.includes(TOKEN));
      assert.ok(!everything.includes(TEST_CONTAINER.identity_header));
      return true;
    });
  });
}
