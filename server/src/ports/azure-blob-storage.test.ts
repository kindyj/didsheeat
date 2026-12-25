import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { inspect } from 'node:util';

import { blobStorageInMemory, TEST_CONTAINER } from '../testing/blob-storage.ts';
import { azureBlobStorage } from './azure-blob-storage.ts';
import { fixedClock } from './fixed-clock.ts';
import type { SendRequest } from './send-request.ts';

const NOW = '2026-01-02T03:04:05.000Z';
const clock = fixedClock(NOW);
const connect = (sendRequest: SendRequest, change = {}) =>
  azureBlobStorage({ ...TEST_CONTAINER, clock, sendRequest, ...change });

async function scratchFile(t: TestContext, contents: string) {
  const folder = await mkdtemp(join(tmpdir(), 'didsheeat-blob-'));
  t.after(() => rm(folder, { recursive: true, maxRetries: 5 }));
  const path = join(folder, 'upload');
  await writeFile(path, contents);
  return { folder, path };
}

test('a file that was uploaded comes back the same, and says when it was saved', async (t) => {
  const { folder, path } = await scratchFile(t, 'some bytes');
  const storage = connect(blobStorageInMemory(clock.now).sendRequest);

  assert.equal(await storage.savedAt('one.db'), undefined);
  await storage.upload('one.db', path);

  assert.deepEqual(await storage.savedAt('one.db'), new Date(NOW));
  await storage.download('one.db', join(folder, 'download'));
  assert.equal(await readFile(join(folder, 'download'), 'utf8'), 'some bytes');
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

test('a backup that is not there cannot be downloaded, and leaves no file', async (t) => {
  const { folder } = await scratchFile(t, '');
  const storage = connect(blobStorageInMemory(clock.now).sendRequest);
  await assert.rejects(storage.download('no.db', join(folder, 'no')), /no backup named no\.db/);
  assert.deepEqual(await readdir(folder), ['upload']);
});

test('without a managed identity nothing is sent', async () => {
  const storage = connect(() => assert.fail('sent'), { identity_endpoint: undefined });
  await assert.rejects(storage.savedAt('one.db'), /the web app has no managed identity/);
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
  await storage.savedAt('one.db');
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

const FAILURES: { name: string; answer: SendRequest; reason: string }[] = [
  {
    name: 'a token service that refuses',
    answer: async () => new Response(LEAK, { status: 400 }),
    reason: 'asking for a token was answered 400',
  },
  {
    name: 'a token service that sends no token',
    answer: async () => Response.json({ [LEAK]: LEAK }),
    reason: 'the answer holding its token could not be read',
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
    name: 'an answer without a time',
    answer: storageAnswers(() => new Response(null)),
    reason: 'it did not say when a backup was saved',
  },
];

for (const { name, answer, reason } of FAILURES) {
  test(`${name} is thrown without a secret in it, never taken for "no backup"`, async () => {
    await assert.rejects(connect(answer).savedAt('one.db'), (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, `Backup storage could not be used: ${reason}.`);
      const everything = inspect(error, { depth: null, showHidden: true });
      assert.ok(!everything.includes(TOKEN));
      assert.ok(!everything.includes(TEST_CONTAINER.identity_header));
      return true;
    });
  });
}
