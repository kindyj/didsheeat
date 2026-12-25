import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

import { everythingInFile } from './testing/backups.ts';
import { startRunningServer } from './testing/running-server.ts';
import { leftInTemporaryFolder } from './testing/test-folder.ts';

test('the server backs up its database as it starts, and then says so', async (t) => {
  const { blobs_folder, waitFor, isBackupRecent } = await startRunningServer(t, 'works');
  await waitFor(isBackupRecent);

  const [name = '', ...others] = await readdir(blobs_folder);
  assert.match(name, /^\d{4}-\d{2}-\d{2}\.db$/);
  assert.deepEqual(others, []);
  assert.deepEqual(everythingInFile(join(blobs_folder, name)).rows.caregivers, []);
});

test('the server does not say so while the storage cannot be reached', async (t) => {
  const running = await startRunningServer(t, 'is-down');
  await running.waitFor(() => running.log().includes('NO RECENT BACKUP'));
  assert.equal(await running.isBackupRecent(), false);
  assert.deepEqual(await readdir(running.blobs_folder), []);
});

test('the server breaks off a backup under way when it is told to stop', async (t) => {
  const { blobs_folder, ended } = await startRunningServer(t, 'stops-server');
  assert.equal(await ended(), 0);
  assert.deepEqual(await readdir(blobs_folder), ['broken-off']);
  assert.deepEqual(leftInTemporaryFolder(), []);
});
