import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

import { everythingIn, everythingInFile, serverWithEntries } from './testing/backups.ts';

const run = (...values: string[]) =>
  spawnSync(
    process.execPath,
    ['--import', 'tsx', join(import.meta.dirname, 'restore-backup.ts'), ...values],
    { env: { ...process.env, BACKUP_CONTAINER_URL: undefined }, encoding: 'utf8', timeout: 60_000 },
  );

test('the command restores a file, says how many rows it holds, and replaces only when told', async (t) => {
  const { folder, database } = await serverWithEntries(t);
  const backup_path = join(folder, 'backup.db');
  const restored_path = join(folder, 'restored.db');
  await database.copyTo(backup_path);

  const first = run(backup_path, restored_path);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /feedings: 1/);
  assert.match(first.stdout, /RESTORED .+, and checked\./);
  assert.ok(!first.stdout.includes('example.com'));
  assert.deepEqual(everythingInFile(restored_path), everythingIn(database));

  const second = run(backup_path, restored_path);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /NOT RESTORED: There is already a file/);

  const third = run(backup_path, restored_path, '--replace');
  assert.equal(third.status, 0, third.stderr);
  assert.match(third.stdout, /The database it replaced is kept: .+replaced-\d+/);
});

test('the command explains itself when used wrongly, and needs a container for a day', () => {
  assert.match(run('2026-01-02').stderr, /NOT RESTORED: Usage/);
  assert.match(run('2026-01-02', 'unused.db').stderr, /NOT RESTORED: BACKUP_CONTAINER_URL/);
});
