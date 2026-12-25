import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';

import { healthReplySchema } from '@didsheeat/shared';

import { TEST_CONTAINER } from './blob-storage.ts';
import { newTestFolder } from './test-folder.ts';
import { PORTS_FETCH_REFUSES } from './test-server.ts';

const WAIT_LIMIT_MS = 30_000;
const stand_in = pathToFileURL(join(import.meta.dirname, 'blob-storage-for-server.ts')).href;

/** `stops-server` tells the server to stop while it uploads, and never answers. */
export type StorageBehaviour = 'works' | 'is-down' | 'stops-server';

/** Starts the real server as its own process, with a folder standing in for the storage. */
export async function startRunningServer(t: TestContext, storage: StorageBehaviour) {
  const folder = await newTestFolder();
  const blobs_folder = join(folder, 'blobs');
  await mkdir(blobs_folder);

  const server = spawn(
    process.execPath,
    ['--import', 'tsx', '--import', stand_in, join(import.meta.dirname, '..', 'index.ts')],
    {
      env: {
        ...process.env,
        DATA_DIR: folder,
        DATABASE_PATH: join(folder, 'live.db'),
        // The website is not built when the tests run in CI.
        WEB_DIR: join(import.meta.dirname, 'web-export'),
        PORT: '0',
        BLOBS_FOLDER: blobs_folder,
        STORAGE_BEHAVIOUR: storage,
        BACKUP_CONTAINER_URL: TEST_CONTAINER.container_url,
        IDENTITY_ENDPOINT: TEST_CONTAINER.identity_endpoint,
        IDENTITY_HEADER: TEST_CONTAINER.identity_header,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const has_ended = new Promise((resolve) => server.once('close', resolve));
  t.after(async () => {
    // Not asked to stop, as one that hangs would not.
    server.kill('SIGKILL');
    await has_ended;
    await rm(folder, { recursive: true, maxRetries: 5 });
  });
  let log = '';
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => (log += text));
  }

  /** Looks until there is something. Fails when the server has ended, or after half a minute. */
  async function waitFor<T>(look: () => T | Promise<T>): Promise<NonNullable<T>> {
    const limit = AbortSignal.timeout(WAIT_LIMIT_MS);
    for (;;) {
      const found = await look();
      if (found) return found;
      // Windows gives a server that was killed a signal and no exit code.
      const has_stopped = server.exitCode !== null || server.signalCode !== null;
      if (has_stopped) assert.fail(`The server stopped: ${log}`);
      if (limit.aborted) assert.fail(`Waited in vain. The server says: ${log}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  const port = Number(await waitFor(() => /port: (\d+)/.exec(log)?.[1]));
  if (PORTS_FETCH_REFUSES.includes(port)) return startRunningServer(t, storage);

  return {
    blobs_folder,
    waitFor,
    log: () => log,
    /** Resolves with its exit code once it has ended by itself. */
    async ended(): Promise<number | null> {
      const limit = AbortSignal.timeout(WAIT_LIMIT_MS);
      while (server.exitCode === null && server.signalCode === null) {
        if (limit.aborted) assert.fail(`The server goes on. It says: ${log}`);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return server.exitCode;
    },
    async isBackupRecent(): Promise<boolean> {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
        signal: AbortSignal.timeout(WAIT_LIMIT_MS),
      });
      return healthReplySchema.parse(await response.json()).is_backup_recent;
    },
  };
}
