import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { everythingInFile } from './testing/backups.ts';
import { startRunningServer } from './testing/running-server.ts';

const LIMIT = { timeout: 60_000 };

test('the server backs up its database as it starts, and then says so', LIMIT, async (t) => {
  const { blobs_folder, waitFor, isBackupRecent } = await startRunningServer(t);
  await waitFor(isBackupRecent);

  const [name = '', ...others] = await readdir(blobs_folder);
  assert.match(name, /^\d{4}-\d{2}-\d{2}\.db$/);
  assert.deepEqual(others, []);
  assert.deepEqual(everythingInFile(join(blobs_folder, name)).rows.caregivers, []);
});

test('the server does not say so while the storage cannot be reached', LIMIT, async (t) => {
  const running = await startRunningServer(t, { is_storage_down: true });
  await running.waitFor(() => running.log().includes('NO RECENT BACKUP'));
  assert.equal(await running.isBackupRecent(), false);
  assert.deepEqual(await readdir(running.blobs_folder), ['down']);
});
