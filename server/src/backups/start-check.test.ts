import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';

import { azureBlobStorage } from '../ports/azure-blob-storage.ts';
import { fixedClock } from '../ports/fixed-clock.ts';
import type { SendRequest } from '../ports/send-request.ts';
import { openSqliteDatabase } from '../ports/sqlite-database.ts';
import { TEST_CONTAINER } from '../testing/blob-storage.ts';
import { serverWithEntries } from '../testing/backups.ts';
import { startTestServer } from '../testing/test-server.ts';
import { startBackups } from './index.ts';

const SECOND_MS = 1000;

/** Lets a check that is under way end. It waits for no timer. */
const settle = async () => {
  for (let turn = 0; turn < 20; turn += 1) await nextTurn();
};

/** A server whose storage already holds today's backup, started with mocked timers. */
async function startedServer(t: TestContext, failed_token_answers: number) {
  const { database, clock, blobs } = await serverWithEntries(t);
  blobs.put('2026-01-02.db', 4096);
  let token_requests = 0;
  const sendRequest: SendRequest = (url, init) => {
    const is_token_request = url.startsWith(TEST_CONTAINER.identity_endpoint);
    if (is_token_request && ++token_requests <= failed_token_answers) {
      return Promise.resolve(new Response('', { status: 200 }));
    }
    return blobs.sendRequest(url, init);
  };
  const logged: string[] = [];
  const log_error = (error: unknown) => logged.push(String(error));
  let isRecent = () => false;
  const site = await startTestServer({}, { isBackupRecent: () => isRecent() });
  t.after(site.stop);

  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const backups = startBackups({
    ...{ database, clock, log_error },
    storage: azureBlobStorage({ ...TEST_CONTAINER, clock, sendRequest, log_error }),
  });
  t.after(backups.stop);
  isRecent = backups.isRecent;

  await settle();
  return {
    logged,
    tokenRequests: () => token_requests,
    async pass(secs: number) {
      t.mock.timers.tick(secs * SECOND_MS);
      await settle();
    },
    async saysRecent(): Promise<unknown> {
      const response = await site.request('/api/health');
      const reply = (await response.json()) as { is_backup_recent: unknown };
      return reply.is_backup_recent;
    },
  };
}

test('a first check that cannot read its token is made again seconds later', async (t) => {
  const server = await startedServer(t, 1);
  assert.equal(await server.saysRecent(), false);
  assert.match(server.logged[0] ?? '', /could not be read/);

  await server.pass(9);
  assert.equal(server.tokenRequests(), 1);
  await server.pass(1);
  assert.equal(await server.saysRecent(), true);

  for (const secs of [30, 60, 120, 240]) await server.pass(secs);
  assert.equal(server.tokenRequests(), 2);
});

test('while it goes on failing the waits grow, and then only the 15-minute check is left', async (t) => {
  const server = await startedServer(t, Number.POSITIVE_INFINITY);
  let tries = 1;
  for (const secs of [10, 30, 60, 120, 240]) {
    await server.pass(secs - 1);
    assert.equal(server.tokenRequests(), tries, `before the wait of ${secs} s ends`);
    await server.pass(1);
    tries += 1;
    assert.equal(server.tokenRequests(), tries, `after the wait of ${secs} s`);
  }
  await server.pass(15 * 60 - 460 - 1);
  assert.equal(server.tokenRequests(), tries);
  await server.pass(1);
  assert.equal(server.tokenRequests(), tries + 1);
});

/**
 * Backups whose token answer can never be read, with a count of the requests sent and of the waits
 * that ran out. A request is answered once `answered` resolves.
 */
async function startedFailing(t: TestContext, answered: Promise<void>) {
  // No server: the timers of its HTTP requests would be counted among the waits.
  const database = openSqliteDatabase(':memory:');
  t.after(() => database.close());
  const clock = fixedClock('2026-01-02T03:04:05.000Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const counts = { requests: 0, ended_waits: 0 };
  const mockedTimeout = globalThis.setTimeout;
  /** Counts only waits as long as those after a start, not the short ones of other code. */
  const counted = (run: () => void, wait_ms: number) =>
    mockedTimeout(() => {
      if (wait_ms >= 10 * SECOND_MS) counts.ended_waits += 1;
      run();
    }, wait_ms);
  globalThis.setTimeout = counted as typeof setTimeout;
  const backups = startBackups({
    ...{ database, clock, log_error: () => {} },
    storage: azureBlobStorage({
      ...{ ...TEST_CONTAINER, clock, log_error: () => {} },
      sendRequest: async () => {
        counts.requests += 1;
        await answered;
        return new Response('');
      },
    }),
  });
  await settle();
  return {
    backups,
    counts,
    /** Lets every wait after a start, and the 15 minutes, run out. */
    async passEveryWait() {
      for (const secs of [10, 30, 60, 120, 240, 15 * 60]) {
        t.mock.timers.tick(secs * SECOND_MS);
        await settle();
      }
      globalThis.setTimeout = mockedTimeout;
    },
  };
}

test('told to stop during a first check that fails, it asks the storage nothing more', async (t) => {
  const answer = Promise.withResolvers<void>();
  const { backups, counts, passEveryWait } = await startedFailing(t, answer.promise);
  const stopped = backups.stop();
  answer.resolve();
  await stopped;

  await passEveryWait();
  assert.deepEqual(counts, { requests: 1, ended_waits: 0 });
});

test('told to stop between two checks, it asks the storage nothing more', async (t) => {
  const { backups, counts, passEveryWait } = await startedFailing(t, Promise.resolve());
  await backups.stop();

  await passEveryWait();
  assert.deepEqual(counts, { requests: 1, ended_waits: 0 });
});
