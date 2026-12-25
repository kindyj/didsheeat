import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';

import { healthReplySchema } from '@didsheeat/shared';

import { TEST_CONTAINER } from './blob-storage.ts';
import { PORTS_FETCH_REFUSES } from './test-server.ts';

const stand_in = pathToFileURL(join(import.meta.dirname, 'blob-storage-for-server.ts')).href;

/** Starts the real server as its own process, with a folder standing in for the storage. */
export async function startRunningServer(t: TestContext, { is_storage_down = false } = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'didsheeat-start-'));
  const blobs_folder = join(folder, 'blobs');
  await mkdir(blobs_folder);
  if (is_storage_down) await writeFile(join(blobs_folder, 'down'), '');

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
        BACKUP_CONTAINER_URL: TEST_CONTAINER.container_url,
        IDENTITY_ENDPOINT: TEST_CONTAINER.identity_endpoint,
        IDENTITY_HEADER: TEST_CONTAINER.identity_header,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const has_ended = new Promise((resolve) => server.once('close', resolve));
  t.after(async () => {
    server.kill();
    await has_ended;
    await rm(folder, { recursive: true, maxRetries: 5 });
  });
  let log = '';
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => (log += text));
  }

  /** Looks until there is something. The test's own time limit ends a wait for nothing. */
  async function waitFor<T>(look: () => T | Promise<T>): Promise<NonNullable<T>> {
    for (;;) {
      const found = await look();
      if (found) return found;
      if (server.exitCode !== null) assert.fail(`The server stopped: ${log}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  const port = Number(await waitFor(() => /port: (\d+)/.exec(log)?.[1]));
  if (PORTS_FETCH_REFUSES.includes(port)) return startRunningServer(t, { is_storage_down });

  return {
    blobs_folder,
    waitFor,
    log: () => log,
    async isBackupRecent(): Promise<boolean> {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      return healthReplySchema.parse(await response.json()).is_backup_recent;
    },
  };
}
