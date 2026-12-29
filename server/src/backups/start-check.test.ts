import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';

import { azureBlobStorage } from '../ports/azure-blob-storage.ts';
import type { SendRequest } from '../ports/send-request.ts';
import { TEST_CONTAINER } from '../testing/blob-storage.ts';
import { serverWithEntries } from '../testing/backups.ts';
import { startTestServer } from '../testing/test-server.ts';
import { startBackups } from './index.ts';

const SECOND_MS = 1000;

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

  /** Lets a check that is under way end. It waits for no timer. */
  const settle = async () => {
    for (let turn = 0; turn < 20; turn += 1) await nextTurn();
  };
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
